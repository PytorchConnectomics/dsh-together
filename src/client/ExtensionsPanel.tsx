/** Profile selection and live extension availability are separate signals. */
import { useEffect, useRef, useState } from 'react'
import { Button, Switch } from '@deepseek-ai/dsh-client-ui-primitives'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots'
import { isCcSwitchReady } from './model-catalog-events.ts'
import { applyExtension, checkUpdate, extensions, findExtension, inspectPublished, inspectLocal, type Extension, type ExtensionActions, type Plan } from './extension-manager.ts'
import css from './ExtensionsPanel.module.css'
import rows from './SettingsRows.module.css'

type Profile = Awaited<ReturnType<NonNullable<ExtensionActions['loadExtensions']>>>
type Notice = { name: Extension; text: string; error?: boolean }
function message(error: unknown) { return error instanceof Error ? error.message : String(error) }

function ExtensionIcon({ name }: { name: Extension }) {
  return <span className={css.icon}><svg width="22" height="22" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {name === 'dsh-side-chat' ? <>
      <path d="M12.5 1.75H3.4A1.9 1.9 0 0 0 1.5 3.65v7.7a1.9 1.9 0 0 0 1.9 1.9H5M5 2v11" />
      <path d="M8.6 5h4.3a1.6 1.6 0 0 1 1.6 1.6v4a1.6 1.6 0 0 1-1.6 1.6h-1.6L8.4 14.4v-2.2A1.6 1.6 0 0 1 7 10.6v-4A1.6 1.6 0 0 1 8.6 5Z" />
      <path d="M9.6 8.6h.05m2.2 0h.05" strokeWidth="1.6" />
    </> : <path d="M2 5h12l-3-3M14 11H2l3 3" />}
  </svg></span>
}

/** Only probe active interfaces while the tab is visible. */
export function ExtensionsPanel({ t, loadExtensions, openPlugins }: PropsLocale<'federatedHarness'> & ExtensionActions) {
  const [profile, setProfile] = useState<Profile>()
  const [problem, setProblem] = useState<string>()
  const [ready, setReady] = useState<Partial<Record<Extension, boolean>>>({})
  const [revision, refresh] = useState(0)
  const [notice, setNotice] = useState<Notice>()
  const [editing, setEditing] = useState<Extension>()
  const [path, setPath] = useState('')
  const [plan, setPlan] = useState<Plan>()
  const [busy, setBusy] = useState<Extension>()
  const pending = useRef<AbortController>()
  useEffect(() => () => pending.current?.abort(), [])
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    setReady({ 'dsh-cc-switch': isCcSwitchReady(window) })
    void (async () => {
      let connected = false
      try {
        const response = await fetch('/dsh-side-chat/api/together-status', { cache: 'no-store', signal })
        const data = response.ok ? await response.json() : undefined
        connected = data?.detected === true && data?.apiVersion === 1
      } catch (error) { /* An absent Side Chat has no status endpoint. */ }
      if (!signal.aborted) setReady(old => ({ ...old, 'dsh-side-chat': connected }))
    })()
    void (async () => {
      try {
        const result = await loadExtensions?.()
        if (!signal.aborted) { setProfile(result); setProblem(result ? undefined : t('extensions.unknown')) }
      } catch (error) {
        if (!signal.aborted) { setProfile(undefined); setProblem(`${t('extensions.unknown')} · ${message(error)}`) }
      }
    })()
    return () => controller.abort()
  }, [loadExtensions, revision, t])

  function reset() { setEditing(undefined); setPath(''); setPlan(undefined) }
  async function run(name: Extension, work: (signal: AbortSignal) => Promise<void>, write = false) {
    if (pending.current) return
    const controller = new AbortController()
    pending.current = controller
    setBusy(name); setNotice(undefined)
    try { await work(controller.signal) }
    catch (error) { setNotice({ name, text: `${t('extensions.failed')} · ${message(error)}`, error: true }) }
    finally {
      pending.current = undefined; setBusy(undefined)
      if (write) { reset(); setProfile(undefined); refresh(n => n + 1) }
    }
  }
  function apply(action: Parameters<typeof applyExtension>[1]) {
    void run(action.name, async () => {
      const result = await applyExtension(loadExtensions, action)
      if (result === 'restart-required') setNotice({ name: action.name, text: t('extensions.restart') })
    }, true)
  }
  const locked = busy !== undefined
  return <div className={css.list}>
    {!profile && !problem && <div role="status">{t('settings.loading')}</div>}
    {extensions.map(name => {
      const bundle = profile && findExtension(profile.bundles, name)
      const manager = profile?.manager
      const title = name === 'dsh-side-chat' ? t('extensions.side') : 'CC Switch'
      const detail = t(`extensions.${name}`)
      const state = !profile ? ready[name] ? 'ready' : undefined : !bundle ? 'missing' : bundle.error ? 'error' : !bundle.enabled ? 'disabled' : ready[name] === false ? 'pending' : undefined
      const disabled = locked || !!plan || !!editing
      return <div key={name} className={css.item}>
        <ExtensionIcon name={name} />
        <div className={css.copy} title={[bundle?.name ?? name, bundle?.version, bundle?.source].filter(Boolean).join(' · ')}>
          <div className={css.title}>{title}</div>
          <div className={css.detail} title={detail}>{detail}</div>
        </div>
        <div className={css.controls}>
          {busy === name && <span role="status" className={css.detail}>{t('extensions.busy')}</span>}
          {bundle?.update === 'registry' && !bundle.readOnlyReason && manager?.listVersions && manager.updateBundle &&
            <Button size="sm" variant="outline" disabled={disabled} onClick={() => void run(name, async () => {
              const next = await checkUpdate(manager, name, bundle)
              if (next) setPlan(next)
              else setNotice({ name, text: t('extensions.latest') })
            })}>{t('extensions.check')}</Button>}
          {bundle ? <Switch label={title} checked={bundle.enabled} disabled={disabled || !!bundle.readOnlyReason || !manager?.setBundleEnabled}
            onChange={enabled => apply({ kind: 'toggle', name, packageName: bundle.name, enabled })} /> : manager?.inspect && manager.installBundle &&
            <>
              <Button size="sm" disabled={disabled} onClick={() => { setNotice(undefined); setEditing(name) }}>{t('extensions.local')}</Button>
              <Button size="sm" variant="outline" disabled={disabled} onClick={() => void run(name, async signal => setPlan(await inspectPublished(manager, name, signal)))}>{t('extensions.install')}</Button>
            </>}
        </div>
        {state && <div className={css.extra}><span className={bundle?.error ? css.error : undefined}>{t(`extensions.${state}`)}{bundle?.error && ` · ${bundle.error.diagnostic ?? bundle.error.code}`}</span></div>}
        {editing === name && !plan && manager && <form className={css.extra} onSubmit={event => {
          event.preventDefault(); void run(name, async signal => setPlan(await inspectLocal(manager, name, path, signal)))
        }}><label>{t('extensions.directory')}<input className={`${rows.plate} ${css.path}`} value={path} disabled={locked} onChange={event => setPath(event.target.value)} /></label>
          <div className={css.controls}><Button type="button" size="sm" disabled={locked} onClick={reset}>{t('extensions.cancel')}</Button>
            <Button type="submit" size="sm" disabled={locked || !path.trim()}>{t('extensions.inspect')}</Button></div></form>}
        {plan?.name === name && <div className={css.extra}>
          <div>{plan.packageName} · {plan.kind === 'update' && `${plan.installed} → `}{plan.version}</div>
          <div>{plan.kind === 'install' ? plan.registry ?? plan.spec : plan.registry ?? t('extensions.registry')}</div>
          {plan.kind === 'install' && <div>{plan.description}</div>}
          <div>{t('extensions.trust')}</div>
          <div className={css.controls}><Button size="sm" disabled={locked} onClick={reset}>{t('extensions.cancel')}</Button>
            <Button size="sm" disabled={locked} onClick={() => apply(plan)}>{t(plan.kind === 'install' ? 'extensions.confirm' : 'extensions.update')}</Button></div>
        </div>}
        {notice?.name === name && <div className={css.extra} role={notice.error ? 'alert' : 'status'}><span className={notice.error ? css.error : undefined}>{notice.text}</span></div>}
      </div>
    })}
    <div className={css.footer}>
      {problem && <span role="alert" className={css.error}>{problem}</span>}
      <Button size="sm" variant="outline" disabled={locked} onClick={() => { reset(); setNotice(undefined); refresh(n => n + 1) }}>{t('extensions.refresh')}</Button>
      {openPlugins && <Button size="sm" variant="outline" disabled={locked} onClick={() => {
        try { openPlugins() } catch (error) { setProblem(message(error)) }
      }}>{t('extensions.manage')}</Button>}
    </div>
  </div>
}
