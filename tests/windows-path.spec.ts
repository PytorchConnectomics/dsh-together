/** Resolve newly installed CLI entries without restarting a long-lived Windows Host. */
import { describe, expect, it, vi } from 'vitest'
import { resolveHostExecutable, kimiLaunchEnv } from '../src/providers/codex-launch.ts'

const host = { platform: 'win32', env: { Path: 'C:\\Windows\\System32' } } as const
const cli = 'E:\\New CLI\\opencode.exe'
const canExecute = async (file: string) => file === cli

describe('Windows PATH lookup', () => {
  it('finds agy.exe even when the Antigravity desktop directory comes first', async () => {
    const desktop = 'C:\\Programs\\Antigravity\\Antigravity.exe'
    const agy = 'D:\\CLI Tools\\agy.exe'
    const available = vi.fn(async (file: string) => file === desktop || file === agy)
    await expect(resolveHostExecutable('agy', undefined, { Path: 'C:\\Programs\\Antigravity;D:\\CLI Tools' }, host, available))
      .resolves.toEqual({ source: 'path', executable: agy })
    expect(available).not.toHaveBeenCalledWith(desktop)
  })

  it.each([
    ['darwin', '/Users/example', '/Users/example/.kimi-code/bin/kimi'],
    ['linux', '/home/example', '/home/example/.kimi-code/bin/kimi'],
    ['win32', 'C:\\Users\\Example Name', 'C:\\Users\\Example Name\\.kimi-code\\bin\\kimi.exe'],
  ] as const)('finds the official Kimi installation on %s without bypassing explicit paths', async (platform, home, executable) => {
    const machine = { platform, env: platform === 'win32' ? { USERPROFILE: home } : { HOME: home } }
    const available = async (file: string) => file === executable
    const persisted = async () => ''
    await expect(resolveHostExecutable('kimi', undefined, {}, machine, available, persisted)).resolves.toEqual({ source: 'path', executable })
    await expect(resolveHostExecutable('kimi', undefined, { PATH: '' }, machine, available, persisted)).rejects.toThrow('not found')
    await expect(resolveHostExecutable('kimi', executable, { PATH: '' }, machine, available, persisted)).resolves.toEqual({ source: 'explicit', executable })
  })

  it('rechecks persisted PATH after a miss and does not mutate the inherited environment', async () => {
    const readPath = vi.fn<() => Promise<string>>()
      .mockResolvedValueOnce('C:\\Windows\\System32;relative')
      .mockResolvedValueOnce('C:\\Windows\\System32;"E:\\New CLI"')
    await expect(resolveHostExecutable('opencode', undefined, {}, host, canExecute, readPath)).rejects.toThrow('not found')
    await expect(resolveHostExecutable('opencode', undefined, {}, host, canExecute, readPath)).resolves.toEqual({ source: 'path', executable: cli })
    expect(host.env.Path).toBe('C:\\Windows\\System32')
    expect(readPath).toHaveBeenCalledTimes(2)
  })

  it('does not consult persisted PATH when a usable inherited executable or an explicit override exists', async () => {
    const readPath = vi.fn(async () => 'E:\\New CLI')
    const installed = { ...host, env: { Path: 'E:\\New CLI' } }
    await expect(resolveHostExecutable('opencode', undefined, {}, installed, canExecute, readPath)).resolves.toMatchObject({ executable: cli })
    await expect(resolveHostExecutable('opencode', undefined, { PATH: '' }, installed, canExecute, readPath)).rejects.toThrow('not found')
    await expect(resolveHostExecutable('opencode', cli, {}, host, canExecute, readPath)).resolves.toMatchObject({ source: 'explicit' })
    await expect(resolveHostExecutable('opencode', undefined, {}, { platform: 'linux', env: {} }, canExecute, readPath)).rejects.toThrow('not found')
    expect(readPath).not.toHaveBeenCalled()
  })
})

describe('Kimi on Windows after installing Git for Windows', () => {
  const root = 'E:\\Developer Tools\\Git'
  const files = new Set([`${root}\\cmd\\git.exe`, `${root}\\bin\\git.exe`, `${root}\\bin\\bash.exe`])
  const present = async (path: string) => files.has(path)

  it.each(['cmd', 'bin'])('adds only a verified Git %s directory to the child PATH', async dir => {
    const git = `${root}\\${dir}`
    const read = vi.fn(async () => `relative;C:\\Other;"${git}";D:\\more`)
    const env = { KIMI_CODE_HOME: 'C:\\Temp' }
    expect(await kimiLaunchEnv(env, host, present, read)).toEqual({ ...env, PATH: `${host.env.Path};${git}` })
    expect(env).not.toHaveProperty('PATH')
    expect(host.env.Path).toBe('C:\\Windows\\System32')
  })

  it('does not override a profile PATH or an inherited Git installation, or probe other platforms', async () => {
    const read = vi.fn(async () => `${root}\\cmd`)
    const profile = { Path: '' }
    expect(await kimiLaunchEnv(profile, host, present, read)).toBe(profile)
    expect(await kimiLaunchEnv({}, { ...host, env: { PATH: `${root}\\cmd` } }, present, read)).toEqual({})
    expect(await kimiLaunchEnv({}, { platform: 'darwin', env: {} }, present, read)).toEqual({})
    expect(read).not.toHaveBeenCalled()
  })

  it('ignores relative, network and incomplete Git locations and rechecks after installation', async () => {
    const read = vi.fn(async () => `bin;\\\\server\\files\\cmd;${root}\\cmd`)
    const incomplete = vi.fn(async (file: string) => file.endsWith('git.exe'))
    expect(await kimiLaunchEnv({}, host, incomplete, read)).toEqual({})
    expect(incomplete.mock.calls.flat().every(path => path.startsWith('E:\\'))).toBe(true)
    expect(await kimiLaunchEnv({}, host, present, read)).toHaveProperty('PATH')
    expect(read).toHaveBeenCalledTimes(2)
  })
})
