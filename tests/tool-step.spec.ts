import { describe, expect, it, vi } from 'vitest'
import { ToolsService } from '@deepseek-ai/dsh-tools'
import { ToolStep } from '@deepseek-ai/dsh-tools/pipeline'
import { dshToolCatalog, executeDshTool, resolveDshToolAdmission } from '../src/shared-tool-catalog.ts'

describe('DSH 0.3 registry sharing', () => {
  it('pins the owner and exact declarations through native execution and disposal', async () => {
    const agent = {}
    const entry = { name: 'list_team_members', parameters: { type: 'object' }, description: 'Team' }
    const execute = vi.fn(async (_input: { toolStep: ToolStep }) => ({ results: [{ callId: 'one', result: { value: 'ok' } }] }))
    const tools = Object.assign(Object.create(ToolsService.prototype), { getAll: () => [entry], execute })
    const lookup = { get: () => tools }
    const signal = new AbortController().signal
    const toolSet = await resolveDshToolAdmission(lookup, agent, undefined, signal)
    expect(toolSet).toBeDefined()
    expect(dshToolCatalog(lookup, agent, toolSet)).toEqual([entry])
    const call = { toolSet, agent, name: entry.name, arguments: {}, callId: 'one', signal }
    await expect(executeDshTool(lookup, { ...call, agent: {} })).rejects.toThrow(/agent/u)
    await expect(executeDshTool({ get: () => ({ ...tools }) }, call)).rejects.toThrow(/changed/u)
    expect(execute).not.toHaveBeenCalled()
    await executeDshTool(lookup, call)
    const step = execute.mock.calls[0]![0].toolStep
    expect(step).toBeInstanceOf(ToolStep)
    expect(step.declares(entry as never)).toBe(true)
    expect(step.declares({ ...entry } as never)).toBe(false)
    toolSet!.dispose()
    await expect(executeDshTool(lookup, call)).rejects.toThrow()
    expect(execute).toHaveBeenCalledTimes(1)
  })

  it('keeps unrecognized registries without native admission disabled', async () => {
    const legacy = { getAll: () => [], execute: vi.fn() }
    expect(await resolveDshToolAdmission({ get: () => legacy }, {}, undefined, new AbortController().signal)).toBeUndefined()
    expect(legacy.execute).not.toHaveBeenCalled()
  })
})
