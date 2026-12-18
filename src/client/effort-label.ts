/** Short labels for model controls and native model previews. */
import type { FederatedHarnessKey } from './locales.ts'

const effortKeys = new Map<string, FederatedHarnessKey>([
  ['off', 'effort.off'], ['on', 'effort.on'], ['low', 'effort.low'], ['medium', 'effort.medium'],
  ['high', 'effort.high'], ['xhigh', 'effort.xhigh'], ['max', 'effort.max'], ['ultra', 'effort.ultra'],
])

/**
 * @param id - Native value sent to the selected model.
 * @param t - Current picker locale.
 * @param fallback - Product label for an unknown value.
 * @returns A localized label without the CLI's repeated “Thinking” prefix.
 */
export function effortLabel(id: string, t: (key: FederatedHarnessKey) => string, fallback = id): string {
  const key = effortKeys.get(id)
  return key === undefined ? fallback : t(key)
}
