import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import { describe, expect, it, vi } from 'vitest'
import { currentStudyRequest, isStudyLead, studyContext, studyToolArguments } from '../src/study-context.ts'
import { systemPromptFor } from '../src/system-prompts.ts'
import { STUDY_OUTPUT } from '../src/response-language.ts'
import { NOTES_SKILL_MARKDOWN, TEAM_SKILL_MARKDOWN } from '../src/federated-mcp.ts'

const session = {}
const agent = { session } as Agent
const tools = new Set(['list_agents', 'team_task_list', 'list_team_members', 'spawn_team_member', 'send_message'])
const members = [{ id: 'r0', harness: 'codex' as const, model: 'gpt-6.3-astra', effort: 'ultra' }]

function services(getProjections: () => unknown) {
  return {
    get(key: string) {
      if (key === 'sessionProjections') return { getProjections }
      if (key === 'agents') return { get: (id: string) => id === 'child0' ? { status: 'running' } : undefined }
      return undefined
    },
  } as unknown as Context
}

describe('Study turn context', () => {
  it('keeps dispatch instructions out of a worker on the same provider', () => {
    const dshSections = ['<!-- dsh:lead-only -->\nDelegate first.', 'Preserve frozen evidence.']
    const worker = systemPromptFor({}, 'antigravity', { teamMember: true, dshSections })
    expect(worker).not.toContain('Delegate first.')
    expect(worker).not.toContain('load dsh-')
    expect(worker).toContain('Preserve frozen evidence.')
    expect(systemPromptFor({}, 'antigravity', { studyLead: true, dshSections })).toContain('Delegate first.')
  })

  it('keeps normal skill guidance outside the study lead', () => {
    const header = { agentPreset: 'rswarm-study' }
    expect(isStudyLead(header, 'antigravity')).toBe(true)
    expect(isStudyLead(header, 'claude')).toBe(false)
    expect(isStudyLead({ agentPreset: 'cordis' }, 'antigravity')).toBe(false)
    expect(isStudyLead({ ...header, parentSession: 'lead' }, 'antigravity')).toBe(false)
    for (const origin of ['side', 'subagent']) expect(isStudyLead({ ...header, origin }, 'antigravity')).toBe(false)
    expect(systemPromptFor({}, 'antigravity')).toContain('load dsh-team-members')
    const lead = systemPromptFor({}, 'antigravity', { studyLead: true, dshSections: ['Keep my persona.'] })
    expect(lead).toContain('Keep my persona.')
    expect(lead).not.toContain('load dsh-')
    expect(STUDY_OUTPUT).toContain('Skip routine tool narration')
    expect(STUDY_OUTPUT).toContain('Skip skill files, schema JSON')
    for (const skill of [NOTES_SKILL_MARKDOWN, TEAM_SKILL_MARKDOWN]) {
      expect(skill).toContain('description: Skip routine rswarm-study turns with a DSH turn summary.')
    }
  })

  it('refreshes chat-local state, excludes arbitrary text, and caps the roster while retaining running agents', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'rswarm-'))
    try {
      const catalog = Array.from({ length: 7 }, (_, n) => ({ mode: 'continuable', name: 'worker' + n, id: 'child' + n }))
      const tasks = [{ status: 'completed', subject: 'private' }, { status: 'pending' }, { status: 'deleted' }]
      const get = vi.fn(() => ({ values: { subagentCatalog: catalog, agentTeam: { tasks } } }))
      const sessionFile = join(dir, 'session')
      const projectFile = join(dir, 'project')
      await writeFile(projectFile, 'private note')
      catalog.push({ mode: 'continuable', name: 'private\nmessage', id: 'invalid' })
      catalog.push({ mode: 'external', name: 'unrelated', id: 'private' })
      const read = () => studyContext(services(get), agent, tools, members, sessionFile, projectFile)
      const first = await read()
      expect(get).toHaveBeenCalledWith(session, ['subagentCatalog', 'agentTeam'])
      expect(first).toContain('r0 codex gpt-6.3-astra ultra')
      expect(first).toContain('worker0 child0 running')
      expect(first).toContain('worker6 child6 inactive')
      expect(first).toContain('+4 unlisted')
      expect(first).toContain('2 total, 1 open')
      expect(first).toContain('session empty, project available')
      expect(first).toContain('dsh_tool_send_message(agent,message)')
      expect(first).not.toMatch(/private|unrelated|get_team_member_output/)
      expect(first.length).toBeLessThan(1000)
      tasks.length = catalog.length = 0
      await writeFile(sessionFile, 'private')
      expect(await read()).toMatch(/state\) none\nTasks none\nNotes session available/)
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })

  it('distinguishes an unavailable projection from an empty board and respects unpublished tools', async () => {
    const get = vi.fn(() => { throw new Error('not installed') })
    const empty = await studyContext(services(get), agent, new Set(), members, '')
    expect(get).not.toHaveBeenCalled()
    expect(empty).not.toMatch(/dsh_tool|codex|Tasks|teammates/)
    const unknown = await studyContext(services(get), agent, tools, members, '')
    expect(unknown).toContain('Tasks unknown')
    expect(unknown).toContain('state) unknown')
  })
})

describe('single-request dispatch', () => {
  const message = (kind: string, text = 'check the patch, fix it and run tests') =>
    ({ source: { kind }, content: [{ type: 'text', text }] })
  const args = { member: 'r0', task: '@request' }

  it('passes the operator text without the workspace reminder or a diagnostic rewrite', () => {
    const input = message('user')
    const text = currentStudyRequest([input, message('runtime-context', 'excluded')])
    expect(studyToolArguments('spawn_team_member', args, text)).toEqual({ member: 'r0', task: input.content[0]?.text })
    expect(args.task).toBe('@request')
  })

  it('excludes mixed turns, attachments, replies, internal instructions and large messages', () => {
    const user = message('user')
    for (const batch of [
      [], [user, user], [user, message('agent-message')], [message('runtime-context')],
      [message('agent-message')], [message('rswarm-feedback')], [message('user', '/help')],
      [message('user', 'Process only my saved reply to H1/v1 in English.')],
      [message('user', 'a'.repeat(8193))], [{...user, content: [{type: 'image'}]}],
      [{...user, content: [...user.content, {type: 'file'}]}],
    ]) expect(currentStudyRequest(batch)).toBeUndefined()
  })

  it('never substitutes on an isolated launch, a different tool, or an unconfigured session', () => {
    expect(() => studyToolArguments('spawn_team_member', args, '')).toThrow(/self-contained/)
    expect(() => studyToolArguments('spawn_team_member', {...args, contextMode:'task-only'}, 'secret')).toThrow(/self-contained/)
    expect(studyToolArguments('spawn_team_member', args)).toBe(args)
    expect(studyToolArguments('send_message', args, 'secret')).toBe(args)
    const custom = {...args, task:'check this file'}
    expect(studyToolArguments('spawn_team_member', custom, 'secret')).toBe(custom)
  })
})
