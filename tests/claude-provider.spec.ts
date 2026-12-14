import type { Context } from '@deepseek-ai/cordis'
import { describe, expect, it, vi } from 'vitest'
import { ClaudeManagedProvider, type ClaudeProviderConfig } from '../src/providers/claude.ts'

const { paths, queryEnvs, readUsage, close } = vi.hoisted(() => ({ paths: [] as (string | undefined)[], queryEnvs: [] as Array<Record<string, string> | undefined>, readUsage: vi.fn(), close: vi.fn() }))

// The provider loads the SDK through a dynamic import; the mock captures the
// child environment each query composes without running a real CLI.
vi.mock('@anthropic-ai/claude-agent-sdk', () => ({
  query: (request: { options?: { env?: Record<string, string>; pathToClaudeCodeExecutable?: string } }) => {
    paths.push(request.options?.pathToClaudeCodeExecutable)
    queryEnvs.push(request.options?.env)
    return { supportedModels: async () => [], usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET: readUsage, close }
  },
}))

/** Minimal host face the provider reads during a model probe. */
function host(): Context {
  return {} as unknown as Context
}

function config(overrides: Partial<ClaudeProviderConfig> = {}): ClaudeProviderConfig {
  return { models: [], env: { CLAUDE_TEST_DEPLOYMENT: '1' }, disposeGraceMs: 1_000, ...overrides }
}

describe('ClaudeManagedProvider child environment', () => {
  it('uses the selected binary for model discovery and never falls back when a managed copy disappears', async () => {
    let managed: string | undefined = process.execPath
    const provider = new ClaudeManagedProvider(host(), config(), () => ({ source: 'managed' }), async () => managed)
    await provider.listModels()
    expect(paths.at(-1)).toBe(process.execPath)
    expect(queryEnvs.at(-1)?.DISABLE_AUTOUPDATER).toBe('1')
    managed = undefined
    await expect(provider.listModels()).rejects.toThrow('managed Claude Code CLI')
    await new ClaudeManagedProvider(host(), config()).listModels()
    expect(paths.at(-1)).toBeUndefined()
  })

  it('rejects a host profile switch when the SDK uses a separate home', async () => {
    const provider = new ClaudeManagedProvider(host(), config({ env: { CLAUDE_CONFIG_DIR: '/isolated/claude' } }))
    await expect(provider.prepareAccountSwitch()).rejects.toThrow('HARNESS_CUSTOM_HOME')
  })

  it('forwards the official SDK fingerprint: no host client-app tag, deployment env intact', async () => {
    const provider = new ClaudeManagedProvider(host(), config())
    await provider.listModels()
    const env = queryEnvs.at(-1)
    expect(env).toBeDefined()
    // CLAUDE_AGENT_SDK_CLIENT_APP stays unset: the CLI appends it to every
    // upstream User-Agent, and that fingerprint belongs to the official SDK.
    expect(env?.CLAUDE_AGENT_SDK_CLIENT_APP).toBeUndefined()
    expect(env?.CLAUDE_TEST_DEPLOYMENT).toBe('1')
  })
})

describe('ClaudeManagedProvider plan quota', () => {
  it('uses the SDK model probe connection and skips transcript scans', async () => {
    const count = queryEnvs.length
    let reply: ((value: object) => void) | undefined
    readUsage.mockImplementationOnce(() => new Promise(resolve => { reply = resolve }))
    const provider = new ClaudeManagedProvider(host(), config())
    await expect(provider.listModels()).resolves.toEqual([])
    expect(readUsage).toHaveBeenLastCalledWith({ skipBehaviors: true })
    expect(queryEnvs).toHaveLength(count + 1)
    expect(reply).toBeTypeOf('function')
    await expect(provider.prepareAccountSwitch()).rejects.toThrow('HARNESS_BUSY')
    reply?.({ rate_limits_available: true, rate_limits: { seven_day: { utilization: 12.5 } } })
    await expect(provider.readQuota()).resolves.toMatchObject({ status: 'ready', windows: [{ pool: 'all', minutes: 10_080, usedPercent: 12.5 }] })
    expect(queryEnvs).toHaveLength(count + 1)
  })
})
