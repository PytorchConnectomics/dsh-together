/** A bounded, per-turn inventory for the rswarm lead. Never read note or task bodies. */
import { lstat } from 'node:fs/promises'
import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import { SessionId } from '@deepseek-ai/dsh-session/types'
import type { ProjectionKeySelection } from '@deepseek-ai/dsh-session-projection'
import type { TeamMemberConfig } from './team-settings.ts'

/** Only the Antigravity study lead owns the roster. */
export function isStudyLead(header: { agentPreset?: string; parentSession?: unknown; origin?: string }, harness: string): boolean {
  return harness === 'antigravity' && header.agentPreset === 'rswarm-study'
    && header.parentSession === undefined && header.origin !== 'subagent' && header.origin !== 'side'
}

type Member = Pick<TeamMemberConfig, 'id' | 'harness' | 'model' | 'effort'>
interface Inventory {
  subagentCatalog?: readonly { mode: string; id: string; name?: string }[]
  agentTeam?: { failure?: string; tasks?: readonly { status: string }[] }
}

const safeId = (value: unknown): value is string => typeof value === 'string' && /^[a-zA-Z0-9._-]{1,64}$/u.test(value)

async function availability(path: string | undefined): Promise<string> {
  if (!path) return 'unknown'
  try {
    const stat = await lstat(path)
    return !stat.isFile() ? 'unknown' : stat.size ? 'available' : 'empty'
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'ENOENT' ? 'empty' : 'unknown'
  }
}

// Only short call signatures of enabled tools. Full schemas remain available on demand.
const calls = {
  spawn_team_member: 'member,task', send_message: 'agent,message', get_team_member_output: 'id',
  list_team_members: '', list_agents: '', team_task_list: '',
}

/** Use the same direct children and task projection as DSH's Tasks sidebar. */
export async function studyContext(
  ctx: Context, agent: Agent, tools: ReadonlySet<string>, members: readonly Member[],
  sessionNotes: string, projectNotes?: string,
): Promise<string> {
  const lines = ['DSH turn start. Pass named string arguments. Use the teammate name for agent and child ID for id.']
  const keys: string[] = []
  if (tools.has('list_agents')) keys.push('subagentCatalog')
  if (tools.has('team_task_list')) keys.push('agentTeam')
  let facts: Inventory = {}
  if (keys.length) {
    try {
      // Optional DSH plugins contribute these keys at runtime.
      const view = ctx.get('sessionProjections')?.getProjections(agent.session, keys as ProjectionKeySelection)
      if (view && !('error' in view)) facts = view.values as Inventory
    } catch { /* An unavailable projection must not be reported as an empty roster. */ }
  }
  if (tools.has('list_team_members')) {
    const routes = members.map(m => [m.id, m.harness, m.model, m.effort])
    lines.push('Routes ' + (routes.length > 7 || !routes.every(row => row.every(safeId))
      ? 'check list_team_members' : routes.map(row => row.join(' ')).join(', ') || 'none'))
  }
  if (tools.has('list_agents')) {
    const registry = ctx.get('agents')
    const roster = registry && facts.subagentCatalog?.filter(row => row.mode === 'continuable')
    const rows = roster?.filter(row => safeId(row.name) && safeId(row.id))
      .map(row => ({ ...row, running: registry?.get(SessionId(row.id))?.status === 'running' }))
      .reverse().sort((a, b) => Number(b.running) - Number(a.running)).slice(0, 4)
    const more = (roster?.length ?? 0) - (rows?.length ?? 0)
    lines.push('Direct teammates (name id state) ' + (rows === undefined ? 'unknown'
      : [...rows.map(row => [row.name, row.id, row.running ? 'running' : 'inactive'].join(' ')),
          ...(more ? ['+' + more + ' unlisted'] : [])].join(', ') || 'none'))
  }
  if (tools.has('team_task_list')) {
    const tasks = facts.agentTeam?.failure ? undefined : facts.agentTeam?.tasks?.filter(t => t.status !== 'deleted')
    lines.push('Tasks ' + (tasks === undefined ? 'unknown' : tasks.length === 0 ? 'none'
      : tasks.length + ' total, ' + tasks.filter(t => t.status !== 'completed').length + ' open'))
  }
  const [session, project] = await Promise.all([availability(sessionNotes), availability(projectNotes)])
  lines.push('Notes session ' + session + ', project ' + project + '. Only for gaps use dsh_notes_read(scope=session|project,query) or dsh_context_read(offset?,limit?) with byte counts.')
  lines.push(Object.entries(calls).filter(([name]) => tools.has(name))
    .map(([name, args]) => 'dsh_tool_' + name + '(' + args + ')').join(' '))
  return lines.filter(Boolean).join('\n')
}

/** Only a single, direct, plain user message can be forwarded. Never scrape history. */
export function currentStudyRequest(messages: readonly {
  source: { kind: string }
  content: readonly { type: string; text?: string }[]
}[]): string | undefined {
  const direct = messages.filter(m => m.source.kind !== 'runtime-context')
  if (direct.length !== 1 || direct[0]?.source.kind !== 'user') return
  const [block] = direct[0].content
  if (direct[0].content.length !== 1 || block?.type !== 'text') return
  const text = block.text?.trim()
  if (!text || text.length > 8192 || text.startsWith('/') || text.startsWith('Process only my saved reply to ')) return
  return text
}

/** Expand before DSH validates and logs the call. The member route and rights stay unchanged. */
export function studyToolArguments(tool: string, args: unknown, current?: string): unknown {
  if (current === undefined || tool !== 'spawn_team_member' || !args || typeof args !== 'object' || !('task' in args) || args.task !== '@request') return args
  if (!current || ('contextMode' in args && args.contextMode !== 'default')) {
    throw new Error('No shareable current request. Supply a self-contained task with only authorized details.')
  }
  return { ...args, task: current }
}
