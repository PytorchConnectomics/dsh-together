/** Resolve one Claude Code executable without changing the SDK or the user's installation. */
import { stat } from 'node:fs/promises'
import { createRequire } from 'node:module'
import type { Options } from '@anthropic-ai/claude-agent-sdk'
import type { Context } from '@deepseek-ai/cordis'
import { runtimePathExists, type ClaudeRuntime } from '../runtime-paths.ts'
import { resolveHostExecutable } from './codex-launch.ts'

/** Check the SDK's optional desktop package from its own dependency tree without launching it. */
export function hasClaudeDesktopCore(entry: string, host: Pick<NodeJS.Process, 'platform' | 'arch'> = process,
  resolve = (spec: string) => createRequire(entry).resolve(spec)): boolean {
  if (host.platform !== 'darwin' && host.platform !== 'win32') return true
  const binary = host.platform === 'win32' ? 'claude.exe' : 'claude'
  const spec = `@anthropic-ai/claude-agent-sdk-${host.platform}-${host.arch}/${binary}`
  try { return runtimePathExists('claude', resolve(spec)) }
  catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'MODULE_NOT_FOUND') return false
    throw error
  }
}

/** How to launch a connection and detect when its executable changes. */
export type ClaudeLaunch = { readonly source: 'sdk' } | {
  readonly source: 'path' | 'explicit' | 'managed'
  readonly executable: string
  readonly revision: string
}

/**
 * @param selection - Local selection, independent of the account configuration.
 * @param env - Profile PATH overrides.
 * @param managed - Verified installation selected by Together.
 * @returns Launch identity, including replacements at the same executable path.
 */
export async function resolveClaudeLaunch(selection: ClaudeRuntime, env: NodeJS.ProcessEnv, managed: () => Promise<string | undefined>): Promise<ClaudeLaunch> {
  if (selection.source === 'sdk') return { source: 'sdk' }
  const binary = selection.source === 'custom' ? selection.path : selection.source === 'managed' ? await managed() : undefined
  if (selection.source === 'managed' && binary === undefined) throw new Error('Install the managed Claude Code CLI in Together settings first')
  const { source, executable } = await resolveHostExecutable('claude', binary, env)
  const file = await stat(executable)
  return { executable, source: selection.source === 'managed' ? 'managed' : source, revision: `${file.dev}:${file.ino}:${file.size}:${file.mtimeMs}` }
}

/**
 * @param ctx - Host process owner.
 * @param executable - Resolved local CLI.
 * @param graceMs - Termination grace period.
 * @param env - Deployment overrides for the CLI.
 * @param turn - Cancel a startup probe with its owning turn.
 * @returns The CLI version, not the Agent SDK package version.
 */
export async function claudeVersion(ctx: Context, executable: string, graceMs: number, env: NodeJS.ProcessEnv, turn?: AbortSignal): Promise<string> {
  const deadline = AbortSignal.timeout(10_000)
  const signal = turn ? AbortSignal.any([deadline, turn]) : deadline
  signal.throwIfAborted()
  const child = ctx.subprocess.spawn({
    argv: [executable, '--version'], cwd: process.cwd(), env: { ...env, DISABLE_AUTOUPDATER: '1' }, graceMs, signal,
    stdio: { stdin: 'ignore', stdout: { maxBytes: 2048 }, stderr: { maxBytes: 2048 } },
  })
  try {
    const result = await child.done
    signal.throwIfAborted()
    const version = /^v?(\d+\.\d+\.\d+)\s+\(Claude Code\)/mu.exec(child.collected.stdout?.readFrom(0).text ?? '')?.[1]
    if (result.exitCode !== 0 || !version) throw new Error(`Cannot determine Claude Code version: ${executable}`)
    return version
  } finally {
    child.terminate()
    await child.waitForExit()
  }
}

/**
 * @param launch - Selected CLI, or the SDK's own platform package.
 * @param version - External version when passing MCP servers; older CLIs require argv delivery.
 * @returns SDK launch fields, leaving native executable discovery to the SDK only in SDK mode.
 */
export function claudeLaunchOptions(launch: ClaudeLaunch, version?: string): Pick<Options, 'pathToClaudeCodeExecutable' | 'settingsDelivery' | 'mcpServersDelivery'> {
  if (launch.source === 'sdk') return { settingsDelivery: 'argv' }
  const [major = 0, minor = 0, patch = 0] = version?.split('.').map(Number) ?? []
  const legacy = version !== undefined && (major < 2 || (major === 2 && (minor < 1 || (minor === 1 && patch < 326))))
  return { pathToClaudeCodeExecutable: launch.executable, settingsDelivery: 'argv', mcpServersDelivery: legacy ? 'argv' : 'initialize' }
}
