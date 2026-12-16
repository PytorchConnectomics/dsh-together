/** Recover configured member launches from the host session log. */
import { SessionLogOffset, type Session, type SessionEvent, type UserMessage } from '@deepseek-ai/dsh-session'
import { z } from 'zod'
import { memberSnapshotFromTask, stripMemberSnapshot, TEAM_PROVIDER, type TeamMemberSnapshot } from './team-settings.ts'

/** @param session Candidate child. @returns Whether its official descriptor names this backend. */
export function isFederatedMember(session: Session): boolean {
  const events: readonly { type: string; data: unknown }[] = session.snapshotEvents()
  const descriptor = events.findLast(event => event.type === 'subagent/descriptor')
  return descriptor !== undefined && z.object({ provider: z.literal(TEAM_PROVIDER) }).safeParse(descriptor.data).success
}

/** @param session Child log. @returns The offset immediately after its own configured member descriptor, or undefined when absent. */
export function memberHistoryOffset(session: Session): SessionLogOffset | undefined {
  const events = session.snapshotEvents(session.inheritedEventCount)
  const descriptor = events.findIndex(event => String(event.type) === 'subagent/descriptor')
  if (descriptor < 0 || !z.object({ provider: z.literal(TEAM_PROVIDER) }).safeParse(events[descriptor]?.data).success) return undefined
  return SessionLogOffset(session.inheritedEventCount + descriptor + 1)
}

function isLaunchMessageSource(kind: string | undefined): boolean {
  return kind === 'user' || kind === 'agent-message' || kind === 'team-message'
}

/**
 * Extract the role snapshot and stripped task text from an official launch message.
 * DSH 0.2.2 records the launch prompt in `content[0]` with `source.kind = 'user'`;
 * DSH 0.2.3+ / 0.3.0+ relays it via `createAgentMessage` (`source.kind = 'agent-message'`)
 * with a leading sender-label text block in `content[0]` and the task in `content[1]`.
 */
export function memberLaunchFromMessage(message: Pick<UserMessage, 'source' | 'content'>): { readonly snapshot: TeamMemberSnapshot; readonly task: string } | undefined {
  const kind: string = message.source.kind
  const isRelay = kind === 'agent-message' || kind === 'team-message'
  const candidates = isRelay ? [message.content[1], message.content[0]] : [message.content[0]]
  for (const block of candidates) {
    if (block?.type !== 'text') continue
    const snapshot = memberSnapshotFromTask(block.text)
    if (snapshot !== undefined) return { snapshot, task: stripMemberSnapshot(block.text) }
  }
  return undefined
}

/** @param event Event from the child's first turn or its initial queue. @param beforeTurn Whether the first turn has yet to start. @returns A candidate launch input. */
export function memberLaunchInput(event: SessionEvent, beforeTurn: boolean) {
  const message = event.type === 'user/message' && event.surfaceOp === 'append' ? event.data
    : beforeTurn && event.type === 'agent/inbox/spliced' && event.data.target === 'next-turn'
      && event.data.start === 0 && event.data.removedCount === undefined ? event.data.inserted[0]
      : undefined
  return isLaunchMessageSource(message?.source.kind) ? message : undefined
}

/** @param session Child log. @returns The initial role and task, even if consumed before a model request was logged. */
export function loggedMemberLaunch(session: Session) {
  const offset = memberHistoryOffset(session)
  if (offset === undefined) return undefined
  let started = false
  for (const [index, event] of session.snapshotEvents(offset).entries()) {
    if (event.type === 'turn/end') throw new Error('federated-harness: member launch snapshot is missing')
    if (event.type === 'turn/start') started = true
    const message = memberLaunchInput(event, !started)
    if (message === undefined) continue
    const parsed = memberLaunchFromMessage(message)
    if (parsed === undefined) throw new Error('federated-harness: member launch snapshot is missing')
    return { ...parsed, messageId: message.id, nextOffset: SessionLogOffset(offset + index + 1) }
  }
  return undefined
}

/** @param session Child log. @returns The role captured at launch. */
export function loggedMemberSnapshot(session: Session): TeamMemberSnapshot | undefined {
  return loggedMemberLaunch(session)?.snapshot
}
