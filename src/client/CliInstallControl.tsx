/** Inline confirmation for the local Host's official CLI install plan. */
import { useEffect, useRef, useState } from 'react'
import { Button, StateDot, type StateDotState } from '@deepseek-ai/dsh-client-ui-primitives'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots'
import { z } from 'zod'
import { CLI_INSTALL_ROUTE, type CliHarnessId, type CliInstallPlan, type CliInstallResult } from '../cli-install-contract.ts'
import { DESKTOP_RUNTIME_PATH_HEADER, isDesktopRuntimeEditor } from '../invocations.ts'
import css from './RuntimeComponent.module.css'
import rows from './SettingsRows.module.css'

const officialUrl = z.url({ protocol: /^https$/u })
const resumeSchema = z.object({ kind: z.literal('resume'), version: z.string(), ticket: z.uuid() })
const planSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('older'), current: z.string(), version: z.string(), channel: z.string() }),
  z.object({ kind: z.literal('manual'), reason: z.enum(['platform', 'extractor']), url: officialUrl }),
  z.object({ kind: z.literal('install'), version: z.string(), channel: z.string(), ticket: z.uuid(), url: officialUrl }),
])
const resultSchema = z.object({ status: z.enum(['ready', 'install-failed', 'timeout', 'older', 'integrity', 'download-failed', 'version-failed', 'protocol-failed', 'authentication-required', 'expired', 'busy']), version: z.string().optional() })
const installResponse = z.union([resultSchema, z.object({ status: z.literal('installing') })])
const progressSchema = z.object({ phase: z.enum(['downloading', 'retrying', 'verifying']), received: z.int().nonnegative(), total: z.int().positive().optional(), mirror: z.boolean() })

/** Dot tone of each outcome: only a verified install is done; a busy or expired confirmation and a sign-in prompt are retryable warnings. */
type PlanFailure = 'plan-failed' | 'unsupported-proxy'
class UnsupportedProxy extends Error {}
const RESULT_TONE: Record<CliInstallResult['status'] | PlanFailure, Extract<StateDotState, 'done' | 'warning' | 'error'>> = {
  ready: 'done',
  older: 'warning',
  timeout: 'error',
  integrity: 'error',
  'download-failed': 'error',
  busy: 'warning',
  expired: 'warning',
  'authentication-required': 'warning',
  'plan-failed': 'error',
  'unsupported-proxy': 'warning',
  'install-failed': 'error',
  'version-failed': 'error',
  'protocol-failed': 'error',
}

async function post(harness: CliHarnessId, request: { action: 'plan' | 'pending' } | { action: 'install' | 'progress' | 'result'; ticket: string }, signal?: AbortSignal): Promise<unknown> {
  const response = await fetch(CLI_INSTALL_ROUTE, {
    method: 'POST', credentials: 'same-origin', ...(signal && { signal }), headers: {
      'content-type': 'application/json',
      ...(isDesktopRuntimeEditor(window.location) ? { [DESKTOP_RUNTIME_PATH_HEADER]: '1' } : {}),
    }, body: JSON.stringify({ harness, ...request }),
  })
  if (!response.ok) {
    if (response.status === 503 && (await response.json()).error === 'unsupported-proxy') throw new UnsupportedProxy()
    throw new Error('CLI installation request failed')
  }
  return response.json()
}

function TransferStatus({ id, ticket, t }: Pick<Props, 'id' | 't'> & { ticket: string }) {
  const [sample, setSample] = useState<(z.infer<typeof progressSchema> & { speed: number })>()
  useEffect(() => {
    const controller = new AbortController()
    let time = performance.now()
    let bytes = 0
    let timer: ReturnType<typeof setTimeout>
    const poll = async () => {
      try {
        const result = progressSchema.safeParse(await post(id, { action: 'progress', ticket }, controller.signal))
        if (result.success && !controller.signal.aborted) {
          const now = performance.now()
          const speed = Math.max(0, result.data.received - bytes) * 1000 / Math.max(1, now - time)
          setSample({ ...result.data, speed })
          time = now
          bytes = result.data.received
        }
      } catch (error) { void error /* Installation reports its own final result. */ }
      if (!controller.signal.aborted) timer = setTimeout(poll, 1000)
    }
    timer = setTimeout(poll, 500)
    return () => { clearTimeout(timer); controller.abort() }
  }, [id, ticket])
  const mb = (value: number) => (value / 1048576).toFixed(1)
  if (!sample) return <span className={css.note}>{t('manage.cliConnecting')}</span>
  return <span className={css.note}>{t(`manage.cliPhase.${sample.phase}`)}{sample.mirror && ' · npmmirror'}
    {sample.phase !== 'verifying' && <> · {mb(sample.received)}{sample.total && ` / ${mb(sample.total)}`} MiB · {mb(sample.speed)} MiB/s</>}
  </span>
}

interface Props extends PropsLocale<'federatedHarness'> {
  readonly id: CliHarnessId
  readonly disabled: boolean
  readonly missing: boolean
  readonly quick?: boolean
  readonly onReady: () => void
}

/**
 * @param props - The local CLI ID, localized copy and runtime refresh callback.
 * @returns An install action, explicit confirmation and independent probe status.
 */
export function CliInstallControl({ id, t, disabled, missing, quick, onReady }: Props) {
  const [plan, setPlan] = useState<CliInstallPlan>()
  const [result, setResult] = useState<CliInstallResult | { status: PlanFailure }>()
  const [busy, setBusy] = useState<'planning' | 'installing' | 'checking'>()
  const pending = useRef(false)
  const interacted = useRef(false)
  const waiter = useRef<AbortController | undefined>(undefined)
  const [resume, setResume] = useState<string>()
  useEffect(() => {
    let current = true
    void post(id, { action: 'pending' }).then(value => {
      const found = resumeSchema.safeParse(value)
      if (current && found.success && !interacted.current) setResume(found.data.version)
    }).catch(() => { /* A local lookup failure must not disable a fresh install. */ })
    return () => { current = false; waiter.current?.abort() }
  }, [id])
  const fetchPlan = async () => {
    if (pending.current || disabled) return
    interacted.current = true
    pending.current = true
    setResult(undefined)
    setPlan(undefined)
    setBusy('planning')
    try { setPlan(planSchema.parse(await post(id, { action: 'plan' }))) }
    catch (error) { setResult({ status: error instanceof UnsupportedProxy ? 'unsupported-proxy' : 'plan-failed' }) }
    finally { pending.current = false; setBusy(undefined) }
  }
  const install = async (confirmed?: Extract<CliInstallPlan, { kind: 'install' }>) => {
    if (pending.current || disabled) return
    pending.current = true
    const controller = new AbortController()
    waiter.current = controller
    setBusy(confirmed ? 'installing' : 'checking')
    setResult(undefined)
    try {
      const build = confirmed ?? resumeSchema.nullable().parse(await post(id, { action: 'pending' }, controller.signal))
      if (!build || (build.kind === 'resume' && build.version !== resume)) {
        setResume(build?.version)
        setResult({ status: 'expired' })
        return
      }
      let received = installResponse.parse(await post(id, { action: 'install', ticket: build.ticket }, controller.signal))
      while (received.status === 'installing') {
        controller.signal.throwIfAborted()
        received = installResponse.parse(await post(id, { action: 'result', ticket: build.ticket }, controller.signal))
      }
      if (controller.signal.aborted) return
      setResult(received)
      if (received.status === 'authentication-required') setResume(build.version)
      if (received.status === 'ready' || received.status === 'version-failed') setResume(undefined)
      if (received.status !== 'busy') setPlan(undefined)
      if (received.status === 'ready') onReady()
    } catch (error) {
      void error
      if (controller.signal.aborted) return
      setResult({ status: 'install-failed' })
      setPlan(undefined)
    } finally {
      waiter.current = undefined
      pending.current = false
      if (!controller.signal.aborted) setBusy(undefined)
    }
  }
  const outcome = result === undefined ? undefined : RESULT_TONE[result.status]
  return <div className={css.subrow} aria-busy={busy !== undefined}>
    <div className={css.subhead}>
      <span className={css.subtitle}>{t(resume ? 'manage.cliPending' : quick ? 'setup.next' : missing ? 'manage.cliSetup' : 'manage.cliTitle')}</span>
      {resume ? <Button variant="outline" size="sm" disabled={disabled || busy !== undefined}
        onClick={() => { void install() }}>{t(busy === 'checking' ? 'manage.runtimeChecking' : 'manage.cliRecheck')}</Button> : plan === undefined || plan.kind === 'older'
        ? quick ? <Button variant="primary" size="sm" disabled={disabled || busy !== undefined}
          onClick={() => { void fetchPlan() }}>{t(busy === 'planning' ? 'manage.cliPlanning' : 'manage.cliPrepare')}</Button>
        : <button type="button" className={rows.textButton} disabled={disabled || busy !== undefined}
          onClick={() => { void fetchPlan() }}>{t(busy === 'planning' ? 'manage.cliPlanning' : missing ? 'manage.cliPrepare' : 'manage.cliCheck')}</button>
        : plan.kind === 'manual'
          ? <a className={rows.textButton} href={plan.url} target="_blank" rel="noreferrer">{t('manage.cliOfficial')}</a> : null}
    </div>
    {resume ? <div className={css.plan}>
      <span className={css.note}><code className={rows.mono}>{resume}</code> · {t('manage.cliPendingHint')}</span>
      <button type="button" className={rows.textButton} disabled={disabled || busy !== undefined}
        onClick={() => { setResume(undefined); setResult(undefined) }}>{t('manage.cliOtherVersion')}</button>
    </div> : missing && !plan && !result ? <p className={css.note}>{t('manage.cliSetupHint')}</p> : null}
    {plan?.kind === 'older' && <p className={css.note} role="status">{plan.channel} · {plan.version} &lt; {plan.current} · {t('manage.cliResult.older')}</p>}
    {plan?.kind === 'install' ? <div className={css.plan}>
      <div className={css.planInfo} role="status">
        <span className={css.planRelease}>
          {busy === 'installing' ? <StateDot state="ongoing" /> : null}
          <code className={rows.mono}>{plan.version}</code> · <a className={css.link} href={plan.url} target="_blank" rel="noreferrer">{plan.channel}</a>
        </span>
        {busy === 'installing' ? <TransferStatus id={id} ticket={plan.ticket} t={t} /> : <span className={css.note}>{t('manage.cliConfirmHint')}</span>}
      </div>
      <div className={css.planActions}>
        <button type="button" className={rows.textButton} disabled={busy !== undefined}
          onClick={() => setPlan(undefined)}>{t('manage.cliCancel')}</button>
        <Button variant="primary" size="sm" disabled={disabled || busy !== undefined}
          onClick={() => { void install(plan) }}>{t(busy === 'installing' ? 'manage.cliInstalling' : 'manage.cliConfirm')}</Button>
      </div>
    </div> : plan?.kind === 'manual' ? <p className={css.note} role="status">{t(`manage.cliManual.${plan.reason}`)}</p> : null}
    {result === undefined || outcome === undefined ? null : <p className={css.result} data-tone={outcome === 'error' ? 'error' : undefined}
      role={outcome === 'done' ? 'status' : 'alert'}>
      <span className={css.resultMark}><StateDot state={outcome} /></span>
      <span>
        {'version' in result && result.version !== undefined ? <><code className={rows.mono}>{result.version}</code> · </> : null}
        {t(`manage.cliResult.${result.status}`)}
        {id === 'kimi' && result.status === 'protocol-failed' && document.documentElement.dataset.platform === 'win32' && <> {t('manage.kimiGitHint')}</>}
      </span>
    </p>}
  </div>
}
