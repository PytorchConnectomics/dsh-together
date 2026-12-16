/**
 * Client slot contract for extensions that choose to host their settings inside
 * Harness Together's Extensions tab instead of adding a top-level DSH settings
 * section. Extensions may also register the same panel on DSH's official
 * `plugins.bundle.config` slot so configuration remains reachable from the
 * Plugin Manager detail page when Harness Together is absent.
 */

import type {} from '@deepseek-ai/dsh-client-ui-slots'

/** Keyed child slot declared by Harness Together's `settings.section` entry. */
export const TOGETHER_EXTENSION_SETTINGS_SLOT = 'federated-harness.extension.settings' as const

/** Official DSH Plugin Manager detail-page configuration slot. */
export const OFFICIAL_PLUGIN_BUNDLE_CONFIG_SLOT = 'plugins.bundle.config' as const

/** Owner props passed to an extension settings panel rendered inside Together. */
export interface TogetherExtensionSettingsOwnerProps {
  /** Surface hosting the settings view. */
  readonly host: 'together'
  /** Return to the Extensions overview list inside Harness Together. */
  readonly back: () => void
  /** Close the enclosing DSH settings dialog when available. */
  readonly closeSettings?: () => void
}

declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface SlotMap {
    /**
     * An extension's settings panel rendered inside Harness Together's
     * Extensions tab, keyed by extension id (e.g. `dsh-side-chat`,
     * `dsh-smart-titles`) or npm package name. Optional `label` provides the
     * display title for extensions not in Together's curated list.
     */
    'federated-harness.extension.settings': {
      kind: 'keyed'
      scope: 'root'
      owner: TogetherExtensionSettingsOwnerProps
    }
  }
}

/** One registered extension settings entry discovered from Together's child slot. */
export interface TogetherExtensionSettingsEntry {
  readonly key: string
  readonly label?: string
}

/** Snapshot of extension settings registrations across Together and official Plugin Manager slots. */
export interface ExtensionSettingsSnapshot {
  readonly togetherEntries: ReadonlyMap<string, TogetherExtensionSettingsEntry>
  readonly officialBundleConfigs: ReadonlySet<string>
}

/** Observable projection of registered extension settings slots. */
export interface ExtensionSettingsSource {
  getSnapshot(): ExtensionSettingsSnapshot
  subscribe(listener: () => void): () => void
}

/** Minimal runtime shape of `ctx.slots` needed for reading and observing registrations. */
interface ReadableSlotsLike {
  entries?(slot: string): ReadonlyArray<{
    readonly options?: {
      readonly key?: string
      readonly label?: string | (() => string)
    }
  }>
  getVersion?(slot: string): number
  subscribe?(slot: string, listener: () => void): () => void
}

/** Minimal runtime shape of `ctx.locale` needed for reacting to locale changes. */
interface ReadableLocaleLike {
  getSnapshot?(): { readonly revision?: number }
  subscribe?(listener: () => void): () => void
}

/** Shared empty snapshot used when no slot registry is wired (e.g. isolated tests). */
export const EMPTY_EXTENSION_SETTINGS_SNAPSHOT: ExtensionSettingsSnapshot = {
  togetherEntries: new Map(),
  officialBundleConfigs: new Set(),
}

function resolveLabel(label: string | (() => string) | undefined): string | undefined {
  if (typeof label === 'string') return label.trim() || undefined
  if (typeof label === 'function') {
    try {
      const value = label()
      return typeof value === 'string' ? value.trim() || undefined : undefined
    } catch {
      return undefined
    }
  }
  return undefined
}

/**
 * Create a cached observable snapshot over Together's extension settings slot
 * and DSH's official `plugins.bundle.config` slot.
 * @param slots - Client slot registry (`ctx.slots`).
 * @param locale - Optional locale service so localized labels refresh on language change.
 * @returns Observable source compatible with React `useSyncExternalStore`.
 */
export function createExtensionSettingsSource(
  slots: ReadableSlotsLike | undefined,
  locale?: ReadableLocaleLike,
): ExtensionSettingsSource {
  if (!slots || typeof slots.entries !== 'function') {
    return {
      getSnapshot: () => EMPTY_EXTENSION_SETTINGS_SNAPSHOT,
      subscribe: () => () => {},
    }
  }

  let togetherVersion = -1
  let officialVersion = -1
  let localeRevision = -1
  let snapshot: ExtensionSettingsSnapshot = EMPTY_EXTENSION_SETTINGS_SNAPSHOT

  const readSnapshot = (): ExtensionSettingsSnapshot => {
    const nextTogether = typeof slots.getVersion === 'function'
      ? slots.getVersion(TOGETHER_EXTENSION_SETTINGS_SLOT)
      : -2
    const nextOfficial = typeof slots.getVersion === 'function'
      ? slots.getVersion(OFFICIAL_PLUGIN_BUNDLE_CONFIG_SLOT)
      : -2
    const nextLocale = locale?.getSnapshot?.().revision ?? 0

    if (
      nextTogether >= 0
      && nextOfficial >= 0
      && nextTogether === togetherVersion
      && nextOfficial === officialVersion
      && nextLocale === localeRevision
    ) {
      return snapshot
    }

    const togetherEntries = new Map<string, TogetherExtensionSettingsEntry>()
    for (const entry of slots.entries?.(TOGETHER_EXTENSION_SETTINGS_SLOT) ?? []) {
      const key = entry.options?.key?.trim()
      if (!key) continue
      const label = resolveLabel(entry.options?.label)
      togetherEntries.set(key, label === undefined ? { key } : { key, label })
    }

    const officialBundleConfigs = new Set<string>()
    for (const entry of slots.entries?.(OFFICIAL_PLUGIN_BUNDLE_CONFIG_SLOT) ?? []) {
      const key = entry.options?.key?.trim()
      if (key) officialBundleConfigs.add(key)
    }

    togetherVersion = nextTogether
    officialVersion = nextOfficial
    localeRevision = nextLocale
    snapshot = { togetherEntries, officialBundleConfigs }
    return snapshot
  }

  return {
    getSnapshot: readSnapshot,
    subscribe: (listener) => {
      const offs: Array<() => void> = []
      if (typeof slots.subscribe === 'function') {
        offs.push(slots.subscribe(TOGETHER_EXTENSION_SETTINGS_SLOT, listener))
        offs.push(slots.subscribe(OFFICIAL_PLUGIN_BUNDLE_CONFIG_SLOT, listener))
      }
      if (typeof locale?.subscribe === 'function') {
        offs.push(locale.subscribe(listener))
      }
      return () => {
        for (const off of offs) off()
      }
    },
  }
}
