import { describe, expect, it, vi } from 'vitest'
import { SIDE_TOOL, sidePrompt, sideToolEnabled } from '../src/side-chat.ts'
import { DEFAULT_REMOTE_BRIDGE_SETTINGS } from '../src/remote-bridge.ts'

const settings = DEFAULT_REMOTE_BRIDGE_SETTINGS
const enabled = { ...settings, sharedTools: { [SIDE_TOOL]: true } }
const disabled = { ...settings, sharedTools: { [SIDE_TOOL]: false } }
const service = { version: 1, autoShare: true, isLinked: (id: string) => id === 'side',
  briefing: (_id: string, tool: boolean) => tool ? 'linked' : 'no records' }

describe('optional Side Chat', () => {
  it('rejects stale global grants outside a linked session and after unload', () => {
    let current: object | undefined
    const ctx = { get: () => current, logger: { debug: vi.fn() } } as never
    for (current of [undefined, {}, { ...service, version: 2 }, { ...service, isLinked: () => { throw Error('disposed') } }]) {
      expect(sideToolEnabled(ctx, enabled, 'side')).toBe(false)
      expect(sidePrompt(ctx, enabled, 'side', 'claude').brief).toBeUndefined()
    }
    current = service
    expect(sideToolEnabled(ctx, enabled, 'main')).toBe(false)
    expect(sideToolEnabled(ctx, settings, 'side')).toBe(true)
    expect(sidePrompt(ctx, settings, 'side', 'codex').brief).toBe('linked')
    current = undefined
    expect(sideToolEnabled(ctx, enabled, 'side')).toBe(false)
  })
  it('respects both opt-outs, avoids duplicate prompts and never overrides per-engine off', () => {
    const ctx = { get: () => service } as never
    expect(sideToolEnabled(ctx, disabled, 'side')).toBe(false)
    expect(sideToolEnabled({ get: () => ({ ...service, autoShare: false }) } as never, settings, 'side')).toBe(false)
    const section = 'side-chat:assistant'
    const shared = { shared: { [section]: true } }
    expect(sidePrompt(ctx, { ...enabled, dshPromptSections: shared }, 'side', 'claude')).toEqual({ selections: shared })
    const off = { harnesses: { claude: { [section]: 'off' as const } } }
    expect(sidePrompt(ctx, { ...settings, dshPromptSections: off }, 'side', 'claude').brief).toBeUndefined()
    expect(sidePrompt(ctx, { ...disabled, dshPromptSections: shared }, 'side', 'claude')).toMatchObject({ selections: off, brief: 'no records' })
  })
})
