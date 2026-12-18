/** The engine picker reads local discovery. Only explicit user actions probe services or change settings. */
import { useEffect, useId, useRef, useState } from 'react'
import { Button, StateDot, type StateDotState } from '@deepseek-ai/dsh-client-ui-primitives'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots'
import { DOWNLOAD_SETTINGS_ROUTE, downloadReport, proxyChoice, proxyModes, type DownloadReport, type ProxyChoice } from '../download-settings.ts'
import { DESKTOP_RUNTIME_PATH_HEADER, isDesktopRuntimeEditor, isLocalRuntimeEditorHost, type FederatedRuntimeStatus } from '../invocations.ts'
import { isCliHarness } from '../cli-install-contract.ts'
import { isAcpHarness } from '../harness-ids.ts'
import { isAntigravityDesktop } from '../antigravity-path.ts'
import type { ExternalHarnessId, HarnessId } from '../contracts.ts'
import { harnessAvailable } from '../selection-availability.ts'
import { CliInstallControl } from './CliInstallControl.tsx'
import type { ModelState, RuntimeState } from './HarnessManagePanel.tsx'
import { harnessIcon } from './icons.ts'
import { Mark } from './Mark.tsx'
import { modelCheckMessage, runtimeAccountHint } from './RuntimeComponentSection.tsx'
import type { HarnessSettingsModel } from './settingsState.ts'
import css from './SetupCenter.module.css'
import rows from './SettingsRows.module.css'

const quickOrder: readonly HarnessId[] = ['dsh', 'codex', 'claude', 'zcode', 'copilot', 'opencode', 'cursor', 'antigravity', 'grok', 'kimi']
const views = ['quick', 'diagnostics', 'advanced'] as const
type View = typeof views[number]
type T = PropsLocale<'federatedHarness'>['t']
const local = () => isLocalRuntimeEditorHost(window.location.hostname) || isDesktopRuntimeEditor(window.location)

/** The Host also checks the effective path, product and installation policy before issuing a ticket. */
export function canPrepare(id: ExternalHarnessId, applied: FederatedRuntimeStatus | undefined, settings: HarnessSettingsModel['settings']) {
  return isCliHarness(id) && applied?.cliInstallEnabled === true && local()
    && (id === 'claude' ? settings.claudeRuntime?.source === 'managed'
      : (id === 'codex' && applied.runtimePathEditable === false) || settings.runtimePaths?.[id] === undefined)
}

function Check({ title, detail, state, label }: { title: string; detail: string; state: StateDotState; label: string }) {
  return <div className={css.check} data-state={state}>
    <StateDot state={state} />
    <div className={rows.rowText}><span className={rows.rowTitle}>{title}</span><span className={css.detail}>{detail}</span></div>
    <span className={css.result}>{label}</span>
  </div>
}

function useNetwork() {
  const [report, setReport] = useState<DownloadReport>()
  const [busy, setBusy] = useState<'status' | 'check' | 'save'>()
  const [saved, setSaved] = useState(false)
  const [failed, setFailed] = useState(false)
  const current = useRef<AbortController>()
  const request = async (action: 'status' | 'check' | 'save', choice?: ProxyChoice) => {
    current.current?.abort()
    const controller = current.current = new AbortController()
    setBusy(action)
    setFailed(false)
    setSaved(false)
    try {
      const response = await fetch(DOWNLOAD_SETTINGS_ROUTE, { method: 'POST', credentials: 'same-origin', signal: controller.signal,
        headers: { 'content-type': 'application/json', ...(isDesktopRuntimeEditor(window.location) && { [DESKTOP_RUNTIME_PATH_HEADER]: '1' }) },
        body: JSON.stringify({ action, choice }) })
      if (!response.ok) throw new Error('Download settings unavailable')
      const next = downloadReport.parse(await response.json())
      if (!controller.signal.aborted) {
        setReport(next)
        setSaved(action === 'save')
      }
    } catch (error) {
      if (!controller.signal.aborted) setFailed(true)
    } finally { if (!controller.signal.aborted) setBusy(undefined) }
  }
  useEffect(() => {
    if (local()) void request('status')
    return () => current.current?.abort()
  }, [])
  return { report, busy, failed, saved, request }
}

type Network = ReturnType<typeof useNetwork>
function ProxyEditor({ t, network }: { t: T; network: Network }) {
  const choice = network.report?.choice
  const [mode, setMode] = useState<ProxyChoice['mode']>(choice?.mode ?? 'auto')
  const [address, setAddress] = useState(choice?.mode === 'manual' ? choice.address : '')
  const parsed = proxyChoice.safeParse(mode === 'manual' ? { mode, address: address.trim() } : { mode })
  const dirty = !parsed.success || JSON.stringify(parsed.data) !== JSON.stringify(choice)
  return <div className={css.editor}>
    <h4 className={css.heading}>{t('setup.proxyTitle')}</h4>
    <div className={css.choices} role="group" aria-label={t('setup.proxyTitle')}>
      {proxyModes.map(key => <button key={key} type="button" className={css.choice} aria-pressed={key === mode}
        disabled={!!network.busy} onClick={() => setMode(key)}>{t(`setup.mode.${key}`)}</button>)}
    </div>
    {mode === 'manual' && <input className={`${rows.plate} ${css.address}`} value={address} aria-label={t('setup.address')}
      aria-invalid={!parsed.success} placeholder="http://127.0.0.1:7890" autoComplete="off" spellCheck={false} disabled={!!network.busy}
      onChange={e => setAddress(e.currentTarget.value)} />}
    <div className={css.actions}><span className={css.detail}>{t(`setup.hint.${mode}`)}</span>
      <Button size="sm" variant="outline" disabled={!parsed.success || !dirty || !!network.busy}
        onClick={() => { if (parsed.success) void network.request('save', parsed.data) }}>{t(network.saved && !dirty ? 'setup.saved' : 'setup.save')}</Button></div>
    <p className={css.detail}>{t('setup.scope')}</p>
    <h4 className={css.heading}>{t('setup.sources')}</h4>
    <Check title={t('setup.reuse')} detail={t('setup.reuseHint')} label={t('setup.auto')} state="done" />
    <Check title={t('setup.fallback')} detail={t('setup.fallbackHint')} label={t('setup.auto')} state="done" />
    <Check title={t('setup.integrity')} detail={t('manage.cliConfirmHint')} label={t('setup.required')} state="done" />
  </div>
}

interface Props {
  t: T
  model: HarnessSettingsModel
  order: readonly HarnessId[]
  runtimes: Partial<Record<ExternalHarnessId, RuntimeState>>
  catalogs: Partial<Record<HarnessId, ModelState | undefined>>
  disabled: boolean
  probe(id: HarnessId): void
  manage(id: HarnessId): void
}

/** Guide one engine through setup and provide network diagnostics and proxy settings. */
export function SetupCenter({ t, model, order, runtimes, catalogs, disabled, probe, manage }: Props) {
  const [view, setView] = useState<View>('quick')
  const [id, select] = useState<HarnessId>('codex')
  const nav = useId()
  const network = useNetwork()
  const { report, busy, failed } = network
  const proxy = report?.proxy ?? 'unknown'
  const proxyText = !local() ? t('setup.localOnly') : busy === 'status' ? t('manage.runtimeChecking') : t(`setup.proxy.${proxy}`)
  const proxyTone = proxy === 'unsupported' ? 'warning' : proxy === 'none' || proxy === 'unknown' ? 'idle' : 'done'
  const { settings } = model
  const inspection = id === 'dsh' ? undefined : runtimes[id]
  const applied = inspection?.value
  const runtime = applied?.runtime
  const catalog = catalogs[id]
  const checking = !!inspection?.loading || !!catalog?.loading
  const blocked = applied?.profileEnabled === false
  const available = id === 'dsh' || (!inspection?.failed && !blocked && (runtime?.status === 'verified' || runtime?.status === 'resolved'))
  const missing = !inspection?.failed && (runtime?.status === 'unavailable' || applied?.registered === false)
  const auth = catalog?.errorCode === 'authentication-required'
  const found = available && !catalog?.failed && !catalog?.invalidated && !!catalog?.models.length
    && (id === 'dsh' || catalog.checked === true)
  const desktop = id === 'antigravity' && isAntigravityDesktop(runtime?.executable)
  const ready = (key: ExternalHarnessId) => {
    const row = runtimes[key]
    const directory = catalogs[key]
    const facts = row?.value?.runtime
    if (!row?.value?.registered || !row.value.profileEnabled || row.failed || row.loading || !directory?.checked
      || directory.failed || directory.loading || directory.invalidated || !directory.models.length) return false
    // ZCode reads an on-disk registry; that does not exercise the selected app-server.
    return key !== 'zcode' && (facts?.status === 'verified' || (facts?.status === 'resolved'
      && (isAcpHarness(key) || (key === 'claude' && facts.source === 'sdk'))))
  }
  const reusable = id === 'dsh' || ready(id)
  const summary = (key: HarnessId) => {
    if (key === 'dsh') return t('setup.builtin')
    const row = runtimes[key]
    if (row?.failed) return t('manage.runtimeError')
    if (!row?.value) return t('manage.runtimeChecking')
    if (!row.value.profileEnabled) return t('manage.current.profile-disabled')
    if (row.value.runtime?.windowsWrapper) return t('manage.wrapperFound')
    const status = row.value.runtime?.status
    if (catalogs[key]?.failed || (key === 'antigravity' && isAntigravityDesktop(row.value.runtime?.executable))) return t('setup.issue')
    if (status === 'verified' || status === 'resolved') return t(ready(key) ? 'setup.reusable' : 'setup.notVerified')
    if (status === 'probe-failed') return t('setup.issue')
    return t(key === 'zcode' ? 'setup.desktop' : row.value.cliInstallEnabled ? 'setup.onDemand' : 'setup.unchecked')
  }
  const navigate = (next: View) => {
    setView(next)
    if (next === 'diagnostics' && local() && busy !== 'save') void network.request('check')
  }
  const environment = <Check title={t('setup.environment')} detail={t('setup.environmentHint')} state="done" label={t('setup.ready')} />
  const service = <Check title={t('setup.service')} detail={t('setup.serviceHint')} state={auth ? 'warning' : 'idle'}
    label={t(auth ? 'setup.authNeeded' : 'setup.notVerified')} />
  return <>
    <div className={rows.scopeTabs} role="tablist" aria-label={t('manage.heading')}>
      {views.map((key, index) => <button type="button" role="tab" key={key} className={`${rows.scopeTab} ${css.tab}`}
        id={`${nav}-${key}`} aria-selected={view === key} aria-controls={`${nav}-body`} tabIndex={view === key ? 0 : -1}
        onClick={() => navigate(key)} onKeyDown={event => {
          const next = event.key === 'Home' ? 'quick' : event.key === 'End' ? 'advanced'
            : event.key === 'ArrowRight' ? views[(index + 1) % views.length] : event.key === 'ArrowLeft' ? views[(index + 2) % views.length] : undefined
          if (!next) return
          event.preventDefault(); event.stopPropagation(); document.getElementById(`${nav}-${next}`)?.focus(); navigate(next)
        }}>{t(`setup.${key}`)}</button>)}
    </div>
    <div role="tabpanel" id={`${nav}-body`} aria-labelledby={`${nav}-${view}`} className={css.body}>
      {failed && <p className={css.error} role="alert">{t('setup.networkError')}</p>}
      {view === 'quick' && <>
        <div className={css.actions}><span className={css.network}><StateDot state={proxyTone} />{proxyText}</span>
          <Button size="sm" variant="outline" onClick={() => navigate('diagnostics')}>{t('setup.view')}</Button></div>
        <h4 className={css.heading}>{t('setup.choose')}</h4>
        <p className={css.detail}>{t('setup.chooseHint')}</p>
        <div className={css.grid} role="group" aria-label={t('setup.choose')}>
          {(settings.appearance?.harnessOrder?.length ? order : quickOrder).map(key => <button type="button" key={key} data-engine={key} className={css.engine} aria-pressed={id === key} onClick={() => select(key)}>
            <span className={css.logo}><Mark className={rows.mark} svg={harnessIcon(key)} /></span>
            <span className={rows.rowText}><span className={rows.rowTitle}>{t(`harness.${key}`)}</span><span className={css.detail}>{summary(key)}</span></span>
          </button>)}
        </div>
        <h4 className={css.heading}>{t(`harness.${id}`)} {t('setup.checks')}</h4>
        {environment}
        <Check title={t('manage.runtimeComponent')} state={inspection?.loading ? 'ongoing' : inspection?.failed || desktop || runtime?.status === 'probe-failed' ? 'error' : reusable ? 'done' : 'warning'}
          detail={blocked || inspection?.failed ? summary(id) : desktop ? t(applied?.runtimePathEditable ? 'manage.agyDesktop' : 'manage.agyProfile')
            : available ? id === 'dsh' ? t('setup.builtin') : [t(reusable ? 'setup.detected' : runtime?.status === 'verified' ? 'manage.runtime.verified' : 'manage.runtime.resolved'), runtime?.version].filter(Boolean).join(' · ')
            : runtime?.windowsWrapper ? t('manage.wrapperHint') : id === 'zcode' ? t('setup.zcode') : missing ? t('setup.prepareHint') : summary(id)}
          label={t(reusable ? 'setup.reuseStatus' : desktop || runtime?.status === 'probe-failed' ? 'setup.issue' : missing && !blocked ? 'setup.pending' : 'setup.unchecked')} />
        {runtime?.executable && <code className={css.detail}>{runtime.executable}</code>}
        <Check title={t('setup.account')} detail={t(id === 'dsh' ? 'setup.dshAccount' : runtimeAccountHint(id))}
          state={auth ? 'warning' : 'idle'} label={t(auth ? 'setup.authNeeded' : 'setup.external')} />
        {catalog && !catalog.invalidated && <Check title={t('setup.models')} state={checking ? 'ongoing' : found ? 'done' : 'warning'}
          detail={catalog.failed ? t(modelCheckMessage(catalog.errorCode)) : !found ? t('setup.listUnverified')
            : t(id === 'zcode' ? 'setup.zcodeRegistry' : 'setup.listHint')}
          label={checking ? t('manage.runtimeChecking') : found ? String(catalog.models.length) : t(catalog.failed ? 'setup.issue' : 'setup.unchecked')} />}
        {isAcpHarness(id) && <p className={css.detail}>{t('manage.acpPermissions')}</p>}
        {missing && !blocked && isCliHarness(id) && canPrepare(id, applied, settings) && <CliInstallControl key={id} t={t} id={id} missing quick
          disabled={disabled || checking} onReady={() => probe(id)} />}
        {id === 'claude' && missing && !blocked && (runtime?.source === 'sdk' || runtime?.windowsWrapper) && applied?.cliInstallEnabled && local() && settings.claudeRuntime?.source !== 'managed' &&
          <div className={css.actions}>{!runtime.windowsWrapper && <span className={css.detail}>{t('manage.claudeSdkMissing')}</span>}
            <Button size="sm" variant="outline" disabled={disabled || checking} onClick={() => model.save({ claudeRuntime: { source: 'managed' } })}>{t('manage.claudeUseManaged')}</Button></div>}
        <div className={css.actions}>
          <button className={rows.textButton} type="button" onClick={() => manage(id)}>{t('setup.more')}</button>
          {!blocked && !desktop && (id !== 'dsh' && (settings.disabled?.[id] === true || (available && !harnessAvailable(settings, id)))
            ? <Button variant="primary" size="sm" disabled={disabled || checking} onClick={() => model.save({ disabled: { [id]: false } })}>{t('setup.enable')} {t(`harness.${id}`)}</Button>
            : <Button variant={missing ? 'outline' : 'primary'} size="sm" disabled={disabled || checking} onClick={() => probe(id)}>{t(checking ? 'manage.runtimeChecking' : 'manage.check')}</Button>)}
        </div>
      </>}
      {view === 'diagnostics' && <>
        <h4 className={css.heading}>{t('setup.inspect')}</h4>
        {environment}
        <Check title={t('setup.proxyTitle')} detail={proxyText} state={proxyTone} label={report ? t(`setup.mode.${report.choice.mode}`) : t('setup.unchecked')} />
        {(['npm', 'mirror', 'github', 'cursor', 'antigravity', 'kimi'] as const).map(key => {
          const ok = failed ? undefined : report?.checks?.[key]
          return <Check key={key} title={t(`setup.${key}`)} detail={t(`setup.${key}Hint`)} state={busy ? 'ongoing' : ok === undefined ? 'idle' : ok ? 'done' : 'warning'}
            label={t(busy ? 'manage.runtimeChecking' : ok === undefined ? 'setup.unchecked' : ok ? 'setup.reachable' : 'setup.unreachable')} />
        })}
        <Check title={t('setup.insights')} detail={t('setup.insightsHint')} state="done" label={t('setup.builtin')} />
        {service}
        <div className={css.actions}><button type="button" className={rows.textButton} onClick={() => navigate('quick')}>{t('setup.back')}</button>
          <Button variant="primary" size="sm" disabled={!local() || !!busy} onClick={() => void network.request('check')}>{t('setup.retry')}</Button></div>
      </>}
      {view === 'advanced' && <>
        {local() && <ProxyEditor key={JSON.stringify(report?.choice)} t={t} network={network} />}
        <div className={css.actions}><button type="button" className={rows.textButton} onClick={() => navigate('quick')}>{t('setup.back')}</button>
          <Button size="sm" variant="outline" onClick={() => navigate('diagnostics')}>{t('setup.view')}</Button></div>
      </>}
    </div>
  </>
}
