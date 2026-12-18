/** Kimi reports the current model's thinking selector over ACP and per-alias capabilities over its CLI. */
import type { Context } from '@deepseek-ai/cordis'
import type { SubprocessHandle } from '@deepseek-ai/dsh-subprocess'
import { NATIVE_MODEL_FEATURES, type HarnessModelInfo } from '../contracts.ts'
import { acpObject } from './acp-connection.ts'

// Bound the raw CLI report, which can also contain private provider settings.
const MAX_DIRECTORY_BYTES = 1024 * 1024

function thinkingOptions(entry: Record<string, unknown>, capabilities: readonly unknown[]) {
  const efforts = entry.supportEfforts
  if (efforts !== undefined && (!Array.isArray(efforts) || !efforts.every(id =>
    typeof id === 'string' && /^[a-z][a-z0-9_-]*$/iu.test(id)))) return {}
  const always = capabilities.includes('always_thinking')
  const thinking = capabilities.includes('thinking')
  const ids = new Set<string>()
  if (thinking && !always) ids.add('off')
  if (Array.isArray(efforts) && efforts.length > 0) {
    for (const id of efforts) ids.add(id)
  } else if (thinking || always) ids.add('on')
  if (ids.size === 0) return {}
  const preferred = typeof entry.defaultEffort === 'string' && ids.has(entry.defaultEffort)
    ? entry.defaultEffort : ids.has('on') ? 'on' : undefined
  return {
    reasoningEfforts: [...ids].map(id => ({ id, name: id })),
    ...(preferred === undefined ? {} : { defaultReasoningEffort: preferred }),
  }
}

function enrich(models: readonly HarnessModelInfo[], text: string): readonly HarnessModelInfo[] {
  const directory = acpObject(acpObject(JSON.parse(text))?.models)
  if (directory === undefined) return models
  return models.map(model => {
    const entry = Object.hasOwn(directory, model.id) ? acpObject(directory[model.id]) : undefined
    if (entry === undefined) return model
    const capabilities: readonly unknown[] = Array.isArray(entry.capabilities) ? entry.capabilities : []
    const nativeFeatures = NATIVE_MODEL_FEATURES.filter(feature => capabilities.includes(feature))
    const size = entry.maxContextSize
    return {
      ...model,
      ...(typeof size === 'number' && Number.isSafeInteger(size) && size > 0 ? { contextWindow: size } : {}),
      ...(nativeFeatures.length > 0 ? { nativeFeatures } : {}),
      ...(model.reasoningEfforts?.length ? {} : thinkingOptions(entry, capabilities)),
    }
  })
}

/**
 * Read the CLI directory without switching models or sending a prompt. Never forward the raw report or errors.
 * @param ctx - Host subprocess service.
 * @param launch - Same binary and environment as the ACP probe.
 * @param cwd - Temporary directory owned by the probe.
 * @param models - ACP-visible aliases in display order.
 * @param signal - Shared catalog deadline and disposal signal.
 * @param graceMs - Host child termination grace period.
 * @returns The ACP catalog with available per-model metadata, or the original rows on unsupported CLIs.
 */
export async function kimiCatalog(
  ctx: Context, launch: { readonly argv: readonly string[]; readonly env: Readonly<Record<string, string>> },
  cwd: string, models: readonly HarnessModelInfo[], signal: AbortSignal, graceMs: number,
): Promise<readonly HarnessModelInfo[]> {
  if (models.length === 0) return models
  signal.throwIfAborted()
  let child: SubprocessHandle | undefined
  try {
    child = ctx.subprocess.spawn({
      argv: [...launch.argv, 'provider', 'list', '--json'], cwd, env: launch.env, signal, graceMs,
      stdio: { stdin: 'ignore', stdout: { maxBytes: MAX_DIRECTORY_BYTES }, stderr: 'pipe' },
    })
    child.stderr?.resume()
    const outcome = await child.done
    const report = child.collected.stdout?.readFrom(0)
    if (outcome.exitCode !== 0 || outcome.signal !== null || report === undefined || report.lossy) return models
    return enrich(models, report.text)
  } catch (error) {
    // Older CLIs may lack JSON output. Parse errors can contain fragments of private configuration.
    return models
  } finally {
    if (child !== undefined) { child.terminate(); await child.waitForExit() }
  }
}
