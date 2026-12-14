import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it, vi } from 'vitest'
import { claudeLaunchOptions, resolveClaudeLaunch } from '../src/providers/claude-launch.ts'

it('resolves SDK, PATH, managed and explicit sources independently and notices upgrades at the same path', async () => {
  const root = await mkdtemp(join(tmpdir(), 'together-claude-'))
  try {
    const executable = join(root, process.platform === 'win32' ? 'claude.exe' : 'claude')
    await writeFile(executable, 'first', { mode: 0o700 })
    const managed = vi.fn(async () => process.execPath)
    const env = { PATH: root }
    expect(await resolveClaudeLaunch({ source: 'sdk' }, env, managed)).toEqual({ source: 'sdk' })
    const system = await resolveClaudeLaunch({ source: 'system' }, env, managed)
    expect(system).toMatchObject({ source: 'path', executable })
    await writeFile(executable, 'updated')
    expect(await resolveClaudeLaunch({ source: 'system' }, env, managed)).not.toEqual(system)
    await expect(resolveClaudeLaunch({ source: 'system' }, { PATH: '' }, managed)).rejects.toThrow('not found')
    await expect(resolveClaudeLaunch({ source: 'custom', path: join(root, 'missing.exe') }, env, managed)).rejects.toThrow('missing')
    expect(managed).not.toHaveBeenCalled()
    expect(await resolveClaudeLaunch({ source: 'managed' }, env, managed)).toMatchObject({ source: 'managed', executable: process.execPath })
    expect(claudeLaunchOptions(system, '2.1.325')).toMatchObject({ pathToClaudeCodeExecutable: executable, mcpServersDelivery: 'argv' })
    expect(claudeLaunchOptions(system, '2.1.326').mcpServersDelivery).toBe('initialize')
    expect(claudeLaunchOptions(system, '2.2.0').mcpServersDelivery).toBe('initialize')
  } finally { await rm(root, { recursive: true, force: true }) }
})
