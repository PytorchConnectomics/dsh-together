// @vitest-environment jsdom
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ExtensionsPanel } from '../src/client/ExtensionsPanel.tsx'
import { en, zh } from '../src/client/locales.ts'

vi.mock('@deepseek-ai/dsh-client-ui-primitives', () => ({
  Button: ({ children, onClick, disabled, type = 'button', ...rest }: Record<string, unknown>) =>
    createElement('button', { type, onClick, disabled, ...rest }, children as never),
  Switch: ({ checked, disabled, label, onChange }: { checked?: boolean; disabled?: boolean; label?: string; onChange?: (v: boolean) => void }) =>
    createElement('input', {
      type: 'checkbox',
      role: 'switch',
      'aria-label': label,
      checked: Boolean(checked),
      disabled: Boolean(disabled),
      onChange: (event: { target: { checked: boolean } }) => onChange?.(event.target.checked),
    }),
}))

type LocaleKey = keyof typeof zh
function makeT(dict: Record<string, string>) {
  return (key: LocaleKey) => dict[key] ?? key
}

let container: HTMLDivElement
let root: Root

beforeEach(() => {
  ;(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => { root.unmount() })
  container.remove()
  vi.unstubAllGlobals()
})

async function click(el: Element) {
  await act(async () => {
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
  })
}

describe('ExtensionsPanel curated list and rich-text introductions', () => {
  it('lists Side Chat, Smart Titles, and Goal Plus, probes /api/dsh-goal-plus/status, and renders rich intros with illustrations', async () => {
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url === '/api/dsh-goal-plus/status') {
        return new Response(JSON.stringify({ ok: true, apiVersion: 1, name: 'goal-plus' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
      }
      return new Response('{}', { status: 404 })
    }))

    const manager = { listBundles: async () => ({ ok: true as const, value: [] }) }
    await act(async () => {
      root.render(createElement(ExtensionsPanel, {
        t: makeT(zh) as never,
        loadExtensions: async () => ({
          manager,
          bundles: [
            { name: 'dsh-goal-plus', enabled: true, version: '0.1.1', source: 'link:/dev/dsh-goal-plus' },
          ],
        }),
      }))
    })
    await act(async () => { await Promise.resolve() })

    expect(container.textContent).toContain('侧边对话')
    expect(container.textContent).toContain('智能标题')
    expect(container.textContent).toContain('增强目标')

    const introButtons = [...container.querySelectorAll<HTMLButtonElement>('button')].filter(b => b.textContent === '介绍')
    expect(introButtons).toHaveLength(3)

    // Open Goal Plus rich-text intro
    await click(introButtons[2]!)
    const intro = container.querySelector<HTMLElement>('[data-extension-intro="dsh-goal-plus"]')
    expect(intro).not.toBeNull()
    expect(intro?.textContent).toContain('常用命令速查')
    expect(intro?.querySelectorAll('code').length).toBeGreaterThan(3)
    expect(intro?.querySelectorAll('table').length).toBe(1)
    expect(intro?.querySelector('svg[role="img"]')).not.toBeNull()

    // Switch gallery figure tab and open/close zoom lightbox
    const galleryTabs = [...(intro?.querySelectorAll<HTMLButtonElement>('[role="tab"]') ?? [])]
    expect(galleryTabs).toHaveLength(2)
    await click(galleryTabs[1]!)
    expect(galleryTabs[1]?.getAttribute('aria-selected')).toBe('true')
    const zoomBtn = [...(intro?.querySelectorAll<HTMLButtonElement>('button') ?? [])].find(b => b.textContent === '放大查看')!
    await click(zoomBtn)
    const dialog = intro?.querySelector<HTMLElement>('[role="dialog"]')
    expect(dialog).not.toBeNull()
    const closeBtn = [...(dialog?.querySelectorAll<HTMLButtonElement>('button') ?? [])].find(b => b.textContent === '关闭预览')!
    await click(closeBtn)
    expect(intro?.querySelector('[role="dialog"]')).toBeNull()

    // Back to list and open Side Chat & Smart Titles intros too
    const backBtn = intro?.querySelector<HTMLButtonElement>('button[aria-label="返回扩展列表"]')!
    await click(backBtn)
    expect(container.querySelector('[data-extension-intro]')).toBeNull()

    const refreshedIntroButtons = [...container.querySelectorAll<HTMLButtonElement>('button')].filter(b => b.textContent === '介绍')
    await click(refreshedIntroButtons[0]!)
    expect(container.querySelector('[data-extension-intro="dsh-side-chat"] svg[role="img"]')).not.toBeNull()
    expect(container.textContent).toContain('main_session_records')
  })

  it('renders English rich-text introduction and illustrations cleanly', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
    const manager = { listBundles: async () => ({ ok: true as const, value: [] }) }
    await act(async () => {
      root.render(createElement(ExtensionsPanel, {
        t: makeT(en) as never,
        loadExtensions: async () => ({ manager, bundles: [] }),
      }))
    })
    await act(async () => { await Promise.resolve() })

    const overviewButtons = [...container.querySelectorAll<HTMLButtonElement>('button')].filter(b => b.textContent === 'Overview')
    expect(overviewButtons).toHaveLength(3)
    await click(overviewButtons[1]!)
    const intro = container.querySelector<HTMLElement>('[data-extension-intro="dsh-smart-titles"]')
    expect(intro).not.toBeNull()
    expect(intro?.textContent).toContain('Key settings')
    expect(intro?.querySelector('svg[role="img"]')).not.toBeNull()
  })
})
