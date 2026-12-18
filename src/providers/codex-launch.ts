/** Codex executable selection for the local DSH Host. */
import { execFile } from 'node:child_process'
import { constants } from 'node:fs'
import { access, stat } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, posix, resolve, win32 } from 'node:path'
import { z } from 'zod'

/** Exact native release for profiles requesting the compatibility distribution. */
export const CODEX_COMPAT_VERSION = '0.153.4'

/** Executable source; bundled mode is an explicit compatibility choice. */
export type CodexLaunchMode = 'system' | 'bundled'

interface CodexLaunchConfig {
  readonly launchMode: CodexLaunchMode
  readonly binaryPath?: string
  readonly env: Record<string, string>
  readonly home?: string
}

/** Resolved executable prefix and environment overrides for a Codex process. */
export type CodexLaunch = {
  readonly executable: string
  readonly argv: readonly [string, ...string[]]
  readonly env: Readonly<Record<string, string>>
} & ({ readonly source: 'explicit' | 'path' | 'managed' | 'app' } | { readonly source: 'bundled'; readonly version: string })

const require = createRequire(import.meta.url)
const shimManifest = z.object({ version: z.string().min(1), bin: z.object({ codex: z.string().min(1) }) })

/** Find the configured PATH entry using the Host platform's environment key rules. */
function pathEntry(env: NodeJS.ProcessEnv, windows: boolean): string | undefined {
  return windows ? Object.entries(env).findLast(([key]) => key.toUpperCase() === 'PATH')?.[1] : env.PATH
}

const windowsPathCommand = Buffer.from(`
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
$machine = [Environment]::GetEnvironmentVariable('Path', 'Machine')
$user = [Environment]::GetEnvironmentVariable('Path', 'User')
[Console]::Write(($machine, $user -join ';'))
`, 'utf16le').toString('base64')

let pendingWindowsPath: Promise<string> | undefined

/** Read persisted PATH for the current Windows user without changing the Host environment. */
function readWindowsPath(env: NodeJS.ProcessEnv): Promise<string> {
  const systemRoot = env.SystemRoot ?? env.WINDIR
  if (process.platform !== 'win32' || systemRoot === undefined || !/^[a-z]:[\\/]/iu.test(systemRoot)) return Promise.resolve('')
  if (pendingWindowsPath !== undefined) return pendingWindowsPath
  const powerShell = win32.join(systemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
  pendingWindowsPath = new Promise<string>(resolvePath => {
    execFile(powerShell, ['-NoLogo', '-NoProfile', '-NonInteractive', '-EncodedCommand', windowsPathCommand], {
      cwd: systemRoot, windowsHide: true, encoding: 'utf8', timeout: 3000, maxBuffer: 256 * 1024,
      env: Object.fromEntries(Object.entries(env).filter(([key]) => !/key|secret|token|password/iu.test(key))),
    }, (error, stdout) => resolvePath(error === null ? stdout : ''))
  }).finally(() => { pendingWindowsPath = undefined })
  return pendingWindowsPath
}

async function executable(path: string): Promise<boolean> {
  try {
    if (!(await stat(path)).isFile()) return false
    await access(path, constants.X_OK)
    return true
  } catch (error) {
    if (error instanceof Error && 'code' in error && ['ENOENT', 'ENOTDIR', 'EACCES', 'EPERM', 'ELOOP'].includes(String(error.code))) return false
    throw error
  }
}

/**
 * Kimi needs Git Bash for ACP on Windows. A running Desktop may predate a Git installation.
 * @param env - Profile overrides; an explicit PATH disables discovery.
 * @param host - Platform and inherited environment.
 * @param canExecute - Local executable check.
 * @param persistedPath - Current machine and user PATH entries.
 * @returns Child overrides with only a verified Git directory added, never the full persisted PATH.
 */
export async function kimiLaunchEnv(
  env: Readonly<Record<string, string>>,
  host: Pick<NodeJS.Process, 'platform' | 'env'> = process,
  canExecute: (path: string) => Promise<boolean> = executable,
  persistedPath: (env: NodeJS.ProcessEnv) => Promise<string> = readWindowsPath,
): Promise<Readonly<Record<string, string>>> {
  if (host.platform !== 'win32' || pathEntry(env, true) !== undefined) return env
  const gitDirectory = async (path: string) => {
    for (const entry of path.split(';')) {
      const dir = entry.startsWith('"') && entry.endsWith('"') ? entry.slice(1, -1) : entry
      if (!/^[a-z]:[\\/]/iu.test(dir) || !/^(cmd|bin)$/iu.test(win32.basename(dir))) continue
      if (await canExecute(win32.join(dir, 'git.exe')) && await canExecute(win32.join(win32.dirname(dir), 'bin', 'bash.exe'))) return dir
    }
  }
  const inherited = pathEntry(host.env, true) ?? ''
  if (await gitDirectory(inherited)) return env
  const dir = await gitDirectory(await persistedPath(host.env))
  return dir ? { ...env, PATH: inherited ? `${inherited};${dir}` : dir } : env
}

/** Resolve a shell-free Codex invocation independently of the turn working directory.
 * @param config - Deployment settings resolved by the plugin.
 * @param host - The executing Host's platform and process environment.
 * @param canExecute - File and execution access check on the Host filesystem.
 * @returns An absolute executable prefix and environment overrides for this invocation.
 */
export async function resolveCodexLaunch(
  config: CodexLaunchConfig,
  host: Pick<NodeJS.Process, 'platform' | 'env' | 'execPath' | 'versions'> = process,
  canExecute: (path: string) => Promise<boolean> = executable,
): Promise<CodexLaunch> {
  const windows = host.platform === 'win32'
  const env = { ...config.env }
  if (config.home !== undefined) {
    if (windows) for (const key of Object.keys(env)) if (key.toUpperCase() === 'CODEX_HOME') delete env[key]
    env.CODEX_HOME = config.home
  }
  if (config.launchMode === 'bundled') {
    if (config.binaryPath !== undefined) throw new Error('codex.binaryPath is only valid with codex.launchMode: system')
    const manifestPath = require.resolve('@openai/codex/package.json')
    const manifest = shimManifest.parse(require(manifestPath))
    if (manifest.version !== CODEX_COMPAT_VERSION) throw new Error('Install the pinned Codex compatibility release in Together settings')
    const executable = resolve(dirname(manifestPath), manifest.bin.codex)
    return {
      executable,
      source: 'bundled',
      version: manifest.version,
      argv: [host.execPath, executable],
      env: host.versions.electron === undefined ? env : { ...env, ELECTRON_RUN_AS_NODE: '1' },
    }
  }
  try {
    const discovered = await resolveHostExecutable('codex', config.binaryPath, env, host, canExecute)
    return { ...discovered, argv: [discovered.executable], env }
  } catch (error) {
    if (!(error instanceof MissingHostExecutable) || pathEntry(env, windows) !== undefined) throw error
    const local = host.env.LOCALAPPDATA
    const home = host.env.HOME
    const candidates = host.platform === 'darwin' ? ['/Applications/Codex.app/Contents/Resources/codex',
      ...(home?.startsWith('/') ? [posix.join(home, 'Applications/Codex.app/Contents/Resources/codex')] : [])]
      : windows && local && /^[a-z]:[\\/]/iu.test(local) ? [win32.join(local, 'Programs', 'Codex', 'resources', 'codex.exe')] : []
    for (const executable of candidates) {
      if (await canExecute(executable)) return { source: 'app', executable, argv: [executable], env }
    }
    throw error
  }
}

class MissingHostExecutable extends Error {}

/** A shell shim is diagnostic evidence, never a launch target. */
export class WindowsCliWrapper extends MissingHostExecutable {}

/** Resolve an existing native CLI without shell wrappers or workspace-relative PATH entries.
 * @param command - Native CLI basename, without the Windows extension.
 * @param binaryPath - Optional absolute executable pin.
 * @param env - Explicit environment overrides for the CLI.
 * @param host - Executing Host platform and inherited environment.
 * @param canExecute - Check the selected path without running it.
 * @param persistedPath - Read the current Windows machine and user PATH after an inherited lookup misses.
 * @param windowsAlternates - Adapter-owned additional Windows launcher basenames.
 * @returns The launcher and how it was located.
 */
export async function resolveHostExecutable(
  command: string,
  binaryPath: string | undefined,
  env: NodeJS.ProcessEnv,
  host: Pick<NodeJS.Process, 'platform' | 'env'> = process,
  canExecute: (path: string) => Promise<boolean> = executable,
  persistedPath: (env: NodeJS.ProcessEnv) => Promise<string> = readWindowsPath,
  windowsAlternates: readonly string[] = [],
): Promise<{ readonly executable: string; readonly source: 'explicit' | 'path' }> {
  const windows = host.platform === 'win32'
  const paths = windows ? win32 : posix
  // A Windows rooted path such as `\bin\codex.exe` still depends on the current drive.
  const absolute = (value: string) => paths.isAbsolute(value) && (!windows || /^(?:[a-z]:|[\\/]{2})/iu.test(value))
  const names = windows ? [`${command}.exe`, ...windowsAlternates] : [command]
  if (binaryPath !== undefined) {
    const binary = binaryPath
    if (!absolute(binary)) throw new Error(`${command}.binaryPath must be an absolute path on the DSH Host`)
    if (windows && paths.extname(binary).toLowerCase() !== '.exe' && !windowsAlternates.includes(paths.basename(binary).toLowerCase())) {
      throw new Error(`${command}.binaryPath must point to a native .exe on Windows; .cmd and .bat wrappers are not supported`)
    }
    if (!(await canExecute(binary))) throw new Error(`${command}.binaryPath is missing or not executable on the DSH Host: ${binary}`)
    return { source: 'explicit', executable: binary }
  }
  const override = pathEntry(env, windows)
  const searched = new Set<string>()
  const find = async (directories: readonly string[]) => {
    for (const raw of directories) {
      const dir = windows && raw.startsWith('"') && raw.endsWith('"') ? raw.slice(1, -1) : raw
      if (!absolute(dir) || searched.has(dir)) continue
      searched.add(dir)
      for (const name of names) {
        const binary = paths.join(dir, name)
        if (await canExecute(binary)) return binary
      }
    }
  }
  const home = windows ? host.env.USERPROFILE : host.env.HOME
  const extra: string[] = []
  if (override === undefined && home && absolute(home)) {
    if (command === 'kimi') extra.push(paths.join(home, '.kimi-code', 'bin'))
    if (windows || host.platform === 'darwin') {
      extra.push(paths.join(home, '.local', 'bin'))
      if (command === 'opencode') extra.push(paths.join(home, '.opencode', 'bin'))
    }
  }
  const found = await find((override ?? pathEntry(host.env, windows) ?? '').split(paths.delimiter))
    ?? (windows && override === undefined ? await find((await persistedPath(host.env)).split(paths.delimiter)) : undefined)
    ?? await find(extra)
  if (found !== undefined) return { source: 'path', executable: found }
  if (windows) {
    for (const dir of searched) {
      if (await canExecute(paths.join(dir, `${command}.cmd`)) || await canExecute(paths.join(dir, `${command}.bat`))) {
        throw new WindowsCliWrapper(`${command}: only a Windows shell wrapper was found`)
      }
    }
  }
  throw new MissingHostExecutable(`${command === 'codex' ? 'Codex' : command} ${windows ? names.join(' / ') : 'CLI'} was not found on the DSH Host PATH; install it or set ${command}.binaryPath`)
}
