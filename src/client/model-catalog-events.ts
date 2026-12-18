/** Model probes are on demand; publish their results to all pickers in this client. */
import type { ExternalHarnessId, HarnessId } from '../contracts.ts'
import type { FederatedModelsResult } from '../invocations.ts'

type CatalogUpdate = { readonly harness: ExternalHarnessId; readonly result: FederatedModelsResult | null }

/** A null result discards all account-specific rows, including locally rendered copies. */
export type SubscribeNativeCatalog = (listener: (change: CatalogUpdate) => void) => () => void

/** @returns The publisher and subscription bound to one client runtime. */
export function createNativeCatalogEvents() {
  const listeners = new Set<(change: CatalogUpdate) => void>()
  const subscribe: SubscribeNativeCatalog = listener => {
    listeners.add(listener)
    return () => { listeners.delete(listener) }
  }
  return {
    subscribe,
    publish: (change: CatalogUpdate) => { for (const listener of listeners) listener(change) },
  }
}

/** Map an optional CC Switch app id onto a Together Harness id. */
export function ccSwitchAppToHarness(app: unknown): HarnessId | undefined {
  switch (app) {
    case 'dsh':
    case 'codex':
    case 'claude':
    case 'zcode':
    case 'copilot':
    case 'opencode':
    case 'kimi':
      return app
    case 'agy':
      return 'antigravity'
    case 'grokbuild':
      return 'grok'
    default:
      return undefined
  }
}

/** Map a Together Harness id onto a CC Switch app id for opening the quick modal. */
export function harnessToCcSwitchApp(harness: HarnessId): string {
  if (harness === 'antigravity') return 'agy'
  if (harness === 'grok') return 'grokbuild'
  if (harness === 'cursor') return 'codex'
  return harness
}

/** Read whether the optional dsh-cc-switch client modal is mounted in this window. */
export function isCcSwitchReady(target: Window | undefined): boolean {
  return Boolean(target && (target as { __dshCcSwitchReady?: boolean }).__dshCcSwitchReady)
}

/** Watch mount/unmount availability of the optional dsh-cc-switch modal. */
export function watchCcSwitchReady(target: Window, onChange: (ready: boolean) => void): () => void {
  const onReady = (event: Event) => {
    const ready = event instanceof CustomEvent ? Boolean(event.detail) : isCcSwitchReady(target)
    onChange(ready)
  }
  target.addEventListener('dsh:cc-switch:ready', onReady)
  return () => { target.removeEventListener('dsh:cc-switch:ready', onReady) }
}

/** Ask the optional dsh-cc-switch plugin to open its popup modal on the active Harness. */
export function openCcSwitchModal(target: Window | undefined, harness: HarnessId): void {
  if (!target) return
  target.dispatchEvent(new CustomEvent('dsh:cc-switch:open', { detail: { app: harnessToCcSwitchApp(harness) } }))
}

/** Subscribe to optional CC Switch notifications in this window. Only a verified switch may start a probe. */
export function watchAccountChanges(target: Window, invalidate: (id: HarnessId, refresh: boolean) => void) {
  const onSwitch = (event: Event) => {
    const raw = event instanceof CustomEvent ? event.detail : undefined
    const id = ccSwitchAppToHarness(raw)
    if (id !== undefined) invalidate(id, event.type === 'dsh:cc-switch:changed')
  }
  target.addEventListener('dsh:cc-switch:changed', onSwitch)
  target.addEventListener('dsh:cc-switch:invalidated', onSwitch)
  return () => {
    target.removeEventListener('dsh:cc-switch:changed', onSwitch)
    target.removeEventListener('dsh:cc-switch:invalidated', onSwitch)
  }
}
