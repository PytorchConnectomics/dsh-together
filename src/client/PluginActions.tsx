/** Repository links, on-demand update checks, and host-delegated self-update beside the settings title. */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Button, IconLinkOutlineRegular, IconRefreshOutlineRegular, LinkIconRegular } from '@deepseek-ai/dsh-client-ui-primitives'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots'
import {
  PLUGIN_FEEDBACK_URL, PLUGIN_REPOSITORY_URL, PLUGIN_UPDATE_ROUTE, PLUGIN_VERSION,
  pluginReleaseSchema, pluginUpdateState, type PluginRelease,
} from '../plugin-update-contract.ts'
import {
  applySelfUpdate, checkSelfUpdate, type ExtensionActions, type SelfUpdateCheck, type SelfUpdatePlan,
} from './extension-manager.ts'
import css from './PluginActions.module.css'

type CheckState = { readonly kind: 'idle' | 'checking' | 'failed' }
  | { readonly kind: 'done'; readonly release: PluginRelease; readonly selfUpdate?: SelfUpdateCheck }

type UpdatePhase =
  | { readonly kind: 'idle' }
  | { readonly kind: 'updating'; readonly version: string }
  | { readonly kind: 'applied' | 'restart-required'; readonly version: string }
  | { readonly kind: 'failed'; readonly detail: string; readonly restoredFrom?: string }

interface PluginActionsProps extends PropsLocale<'federatedHarness'> {
  readonly saveStatus: ReactNode
  readonly loadExtensions?: ExtensionActions['loadExtensions']
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/**
 * Render the title, package version, external links, a cancellable update lookup,
 * and an optional host-delegated self-update button when installed from npm.
 * @param props - Settings locale, auto-save indicator, and optional host plugin manager loader.
 * @returns A wrapping title row and an in-place release/update status; mounting never queries GitHub or npm.
 */
export function PluginActions({ t, saveStatus, loadExtensions }: PluginActionsProps) {
  const [state, setState] = useState<CheckState>({ kind: 'idle' })
  const [updatePhase, setUpdatePhase] = useState<UpdatePhase>({ kind: 'idle' })
  const pending = useRef<AbortController | null>(null)
  const updating = useRef(false)
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      pending.current?.abort()
    }
  }, [])

  async function check() {
    if (pending.current !== null || updating.current) return
    const controller = new AbortController()
    pending.current = controller
    setState({ kind: 'checking' })
    setUpdatePhase({ kind: 'idle' })
    let release: PluginRelease | undefined
    try {
      const response = await fetch(PLUGIN_UPDATE_ROUTE, { signal: controller.signal, cache: 'no-store', credentials: 'same-origin' })
      if (!response.ok) throw new Error(`Release lookup failed: HTTP ${response.status}`)
      release = pluginReleaseSchema.parse(await response.json())
    } catch (error) {
      // Closing settings cancels only this lookup; other failures fall back to host registry lookup when available.
      void error
      if (controller.signal.aborted) {
        if (pending.current === controller) pending.current = null
        return
      }
    }

    try {
      if (release !== undefined) {
        const latest = release.tag.replace(/^v/u, '')
        const selfUpdate = loadExtensions && pluginUpdateState(PLUGIN_VERSION, latest) === 'available'
          ? await checkSelfUpdate(loadExtensions, PLUGIN_VERSION)
          : undefined
        if (!controller.signal.aborted) setState({ kind: 'done', release, ...(selfUpdate ? { selfUpdate } : {}) })
        return
      }
      if (loadExtensions) {
        const selfUpdate = await checkSelfUpdate(loadExtensions, PLUGIN_VERSION)
        if (controller.signal.aborted) return
        if (selfUpdate.kind === 'ready') {
          setState({ kind: 'done', release: { tag: `v${selfUpdate.plan.version}` }, selfUpdate })
          return
        }
        if (selfUpdate.kind === 'restart-pending' || selfUpdate.kind === 'incompatible') {
          setState({ kind: 'done', release: { tag: `v${selfUpdate.version}` }, selfUpdate })
          return
        }
        if (selfUpdate.kind === 'current') {
          setState({ kind: 'done', release: { tag: `v${selfUpdate.installed}` }, selfUpdate })
          return
        }
      }
      if (!controller.signal.aborted) setState({ kind: 'failed' })
    } finally {
      if (pending.current === controller) pending.current = null
    }
  }

  async function applyUpdate(plan: SelfUpdatePlan) {
    if (!loadExtensions || updating.current || pending.current !== null) return
    updating.current = true
    setUpdatePhase({ kind: 'updating', version: plan.version })
    try {
      const outcome = await applySelfUpdate(loadExtensions, plan)
      if (!mounted.current) return
      if (outcome.status === 'applied' || outcome.status === 'restart-required') {
        setUpdatePhase({ kind: outcome.status, version: outcome.version })
      } else {
        setUpdatePhase({
          kind: 'failed',
          detail: outcome.detail,
          ...(outcome.restoredFrom ? { restoredFrom: outcome.restoredFrom } : {}),
        })
      }
    } catch (error) {
      if (!mounted.current) return
      setUpdatePhase({ kind: 'failed', detail: errorMessage(error) })
    } finally {
      updating.current = false
    }
  }

  const release = state.kind === 'done' ? state.release : undefined
  const selfUpdate = state.kind === 'done' ? state.selfUpdate : undefined
  const latest = release?.tag.replace(/^v/u, '')
  const updateState = latest !== undefined ? pluginUpdateState(PLUGIN_VERSION, latest) : undefined
  const isBusy = state.kind === 'checking' || updatePhase.kind === 'updating'
  const isCompletedUpdate = updatePhase.kind === 'applied' || updatePhase.kind === 'restart-required'
  const isError = state.kind === 'failed' || updatePhase.kind === 'failed'

  return <div className={css.shell}>
    <header className={css.header}>
      <div className={css.titleGroup}>
        <div className={css.title}>
          <h2 className={css.heading}>{t('settings.title')}</h2>
          <span className={css.version}>v{PLUGIN_VERSION}</span>
        </div>
        <nav className={css.actions} aria-label={t('settings.plugin.links')}>
          <Button type="button" variant="outline" size="sm" className={css.action}
            icon={<LinkIconRegular kind="url" href={PLUGIN_REPOSITORY_URL} size={16} />}
            onClick={() => { window.open(PLUGIN_REPOSITORY_URL, '_blank', 'noopener,noreferrer') }}>{t('settings.plugin.github')}</Button>
          <Button type="button" variant="outline" size="sm" className={css.action}
            icon={<IconLinkOutlineRegular size={16} />}
            onClick={() => { window.open(PLUGIN_FEEDBACK_URL, '_blank', 'noopener,noreferrer') }}>{t('settings.plugin.feedback')}</Button>
          <Button type="button" variant="outline" size="sm" className={css.action}
            icon={<IconRefreshOutlineRegular size={16} />} disabled={isBusy}
            onClick={() => { void check() }}>{t(state.kind === 'checking' ? 'settings.plugin.checking' : 'settings.plugin.check')}</Button>
        </nav>
      </div>
      {saveStatus}
    </header>
    <div className={css.result} role="status" aria-live="polite" data-error={isError || undefined}>
      {state.kind === 'failed' && t('settings.plugin.failed')}
      {isCompletedUpdate && <span>{t(
        updatePhase.kind === 'restart-required' ? 'settings.plugin.restart' : 'settings.plugin.updated',
        { version: updatePhase.version },
      )}</span>}
      {!isCompletedUpdate && release !== undefined && latest !== undefined && updateState !== undefined && <>
        <span>{t(`settings.plugin.${updateState}`, { current: PLUGIN_VERSION, latest })}</span>
        <a className={css.release} href={`${PLUGIN_REPOSITORY_URL}/releases/tag/${release.tag}`}
          target="_blank" rel="noopener noreferrer">{t('settings.plugin.release')}</a>
        {selfUpdate?.kind === 'ready' && (
          <Button type="button" variant="outline" size="sm" className={css.action}
            disabled={isBusy} onClick={() => { void applyUpdate(selfUpdate.plan) }}>
            {t(updatePhase.kind === 'updating' ? 'settings.plugin.updating' : 'settings.plugin.update', { version: selfUpdate.plan.version })}
          </Button>
        )}
        {selfUpdate?.kind === 'restart-pending' && <span>{t('settings.plugin.restartPending', { version: selfUpdate.version })}</span>}
        {selfUpdate?.kind === 'incompatible' && <span>{t('settings.plugin.incompatible', { version: selfUpdate.version })}</span>}
        {selfUpdate?.kind === 'unsupported' && <span>{t('settings.plugin.unsupported')}</span>}
        {selfUpdate?.kind === 'current' && updateState === 'available' && <span>{t('settings.plugin.publishing')}</span>}
        {updatePhase.kind === 'failed' && <span>{updatePhase.restoredFrom
          ? t('settings.plugin.rolledBack', { from: updatePhase.restoredFrom, detail: updatePhase.detail })
          : t('settings.plugin.updateFailed', { detail: updatePhase.detail })}</span>}
      </>}
    </div>
  </div>
}
