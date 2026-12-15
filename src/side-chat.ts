/** Optional, session-scoped Side Chat integration. No plugin package is imported. */
import type { Context } from '@deepseek-ai/cordis'
import type { HarnessId } from './contracts.ts'
import type { RemoteBridgeSettings } from './remote-bridge.ts'

export const SIDE_TOOL = 'main_session_records'
const SECTION = 'side-chat:assistant'

interface SideContext {
  readonly version: 1
  readonly autoShare: boolean
  isLinked(id: string): boolean
  briefing(id: string, available: boolean): string | undefined
}

/** Look up the current provider, including after plugin reloads. */
export function sideContext(ctx: Context): SideContext | undefined {
  const service = ctx.get('sideChatContext' as never) as Partial<SideContext> | undefined
  return service?.version === 1 && typeof service.autoShare === 'boolean' && typeof service.isLinked === 'function'
    && typeof service.briefing === 'function' ? service as SideContext : undefined
}

/** An explicit choice wins over the optional plugin's default. */
export function sideToolEnabled(ctx: Context, settings: RemoteBridgeSettings, id?: string): boolean {
  try {
    const service = sideContext(ctx)
    return service !== undefined && (settings.sharedTools?.[SIDE_TOOL] ?? service.autoShare)
      && (id === undefined || service.isLinked(id) === true)
  } catch (error) {
    ctx.logger.debug('Side Chat unavailable: %s', String(error))
    return false
  }
}

/** Preserve explicit section overrides and never forward both prompt variants. */
export function sidePrompt(ctx: Context, settings: RemoteBridgeSettings, id: string, harness: HarnessId) {
  const selections = settings.dshPromptSections
  const override = selections?.harnesses?.[harness]?.[SECTION]
  if (override === 'off') return { selections }
  try {
    const service = sideContext(ctx)
    if (!service || !service.isLinked(id)) return { selections }
    const enabled = sideToolEnabled(ctx, settings, id)
    const full = override === 'on' || selections?.shared?.[SECTION] === true
    if (enabled && full) return { selections }
    const brief = service.briefing(id, enabled)
    return {
      selections: full ? { ...selections, harnesses: { ...selections?.harnesses,
        [harness]: { ...selections?.harnesses?.[harness], [SECTION]: 'off' as const } } } : selections,
      brief: typeof brief === 'string' ? brief : undefined,
    }
  } catch (error) {
    ctx.logger.debug('Side Chat briefing unavailable: %s', String(error))
    return { selections }
  }
}
