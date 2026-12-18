/**
 * The runtime group of one expanded Harness card. Level one is the detection
 * result with its refresh action; level two is the optional CLI install row;
 * level three is the manual path entry, a quiet disclosure that opens by itself
 * when a path is saved or automatic installation is unavailable and detection failed.
 * @module dsh-federated-harness/client/RuntimeComponentSection
 */
import { useId, useRef, useState, type ReactNode } from 'react'
import { IconRefreshOutlineRegular, StateDot, type StateDotState } from '@deepseek-ai/dsh-client-ui-primitives'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots'
import { isAntigravityDesktop } from '../antigravity-path.ts'
import type { ClaudeRuntime } from '../runtime-paths.ts'
import type { ExternalHarnessId, HarnessRuntimeDetails } from '../contracts.ts'
import type { FederatedModelsResult, FederatedRuntimeStatus } from '../invocations.ts'
import { GLYPH_CHEVRON } from './glyphs.ts'
import { Mark } from './Mark.tsx'
import css from './RuntimeComponent.module.css'
import rows from './SettingsRows.module.css'

type T = PropsLocale<'federatedHarness'>['t']

/** Keep native diagnostics out of both settings views. */
export function modelCheckMessage(code: FederatedModelsResult['errorCode']) {
  switch (code) {
    case 'authentication-required': return 'manage.modelsAuthRequired'
    case 'acp-launch': return 'manage.acpLaunchFailed'
    case 'acp-initialize': return 'manage.acpInitializeFailed'
    case 'acp-session': return 'manage.acpSessionFailed'
    case 'acp-models': return 'manage.acpModelsFailed'
    default: return 'manage.modelsError'
  }
}

/** @param id Detected external engine. @returns Its account setup instructions for both settings views. */
export function runtimeAccountHint(id: ExternalHarnessId) {
  if (id === 'kimi') return 'manage.accountKimi'
  return id === 'codex' || id === 'claude' ? 'manage.accountConfig' : 'manage.accountOfficial'
}

/** Keep account setup external; a version check is not evidence of sign-in. */
export function RuntimeSetupHint({ t, id, needsAuth }: { t: T; id: ExternalHarnessId; needsAuth: boolean }) {
  return <div className={css.subrow}>
    {needsAuth ? <p className={css.result} role="alert"><span className={css.resultMark}><StateDot state="warning" /></span>
      {t('manage.modelsAuthRequired')}</p> : null}
    <p className={css.note}>{t(runtimeAccountHint(id))}</p>
  </div>
}

const RUNTIME_TONE: Record<HarnessRuntimeDetails['status'], StateDotState> = {
  resolved: 'done',
  verified: 'done',
  'probe-failed': 'warning',
  unavailable: 'error',
}

/**
 * Whether the manual path entry should be shown open without a click.
 * @param saved - The path saved in settings, empty when detection is automatic.
 * @param status - The last detection result of the local runtime.
 * @returns True when a saved path exists or detection found no usable runtime.
 */
export function runtimePathNeedsAttention(saved: string, status: HarnessRuntimeDetails['status'] | undefined): boolean {
  return saved !== '' || status === 'unavailable' || status === 'probe-failed'
}

interface SectionProps {
  readonly t: T
  /** Localized Harness name, the prefix of the refresh button's accessible name. */
  readonly harness: string
  readonly status: FederatedRuntimeStatus | undefined
  readonly loading: boolean
  readonly failed: boolean
  /** Whether the Harness runs under native permissions, which the result must disclose. */
  readonly nativePermissions: boolean
  readonly checkDisabled: boolean
  readonly onCheck: () => void
  /** Level-two and level-three rows. */
  readonly children?: ReactNode
}

/**
 * @param props - Localized copy, the detection state, the refresh handler and the rows below the result.
 * @returns The runtime group: title, detection result, refresh and the supplied rows.
 */
export function RuntimeComponentSection({ t, harness, status, loading, failed, nativePermissions, checkDisabled, onCheck, children }: SectionProps) {
  const titleId = useId()
  const facts = status?.runtime
  const tone: StateDotState = loading ? 'ongoing' : failed ? 'error' : facts === undefined ? 'idle' : RUNTIME_TONE[facts.status]
  const headline = failed ? t('manage.runtimeError')
    : facts !== undefined ? t(`manage.runtime.${facts.status}`)
      : loading ? t('manage.runtimeChecking') : undefined
  return <div className={css.section} role="group" aria-labelledby={titleId} aria-busy={loading}>
    <div className={css.head}>
      <h4 className={css.title} id={titleId}>{t('manage.runtimeComponent')}</h4>
      {status?.transport === undefined ? null : <span className={css.transport}>{t(`manage.transport.${status.transport}`)}{facts?.sdkVersion === undefined ? null : ` ${facts.sdkVersion}`}</span>}
      <button type="button" className={`${rows.textButton} ${css.refresh}`} aria-label={`${harness} ${t('manage.check')}`}
        disabled={checkDisabled} onClick={onCheck}>
        <IconRefreshOutlineRegular size={13} />{t('manage.check')}
      </button>
    </div>
    {headline === undefined && facts?.executable === undefined ? null : <div className={css.statusBox}>
      {headline === undefined ? null : <div className={css.status} data-tone={failed ? 'error' : undefined} role={failed ? 'alert' : 'status'}>
        <span className={css.statusMark}><StateDot state={tone} /></span>
        <span className={css.statusText}>
          {headline}
          {failed || facts === undefined ? null : <span className={css.statusMeta}>
            {facts.source === undefined ? null : <> · {t(`manage.source.${facts.source}`)}</>}
            {facts.version === undefined ? null : <> · <code className={css.versionCode}>{facts.version}</code></>}
          </span>}
        </span>
      </div>}
      {facts?.executable === undefined ? null : <code className={css.path} title={facts.executable}>{facts.executable}</code>}
    </div>}
    {nativePermissions ? <p className={css.sectionNote}>{t('manage.acpPermissions')}</p> : null}
    {children}
  </div>
}

interface EditorProps {
  readonly t: T
  readonly id: string
  readonly label: string
  readonly saved: string
  readonly kind: 'zcode' | 'cursor' | 'cli' | 'claude' | 'antigravity'
  /** The external detection button and the editor submit the same draft. */
  readonly edit: { value: string; submitted: boolean; change: (value: string) => void }
  readonly disabled: boolean
  readonly failed: boolean
  readonly save: (path: string) => void
}

function RuntimePathEditor({ t, id, label, saved, kind, disabled, failed, save, edit: draft }: EditorProps) {
  const picker = useRef<HTMLInputElement>(null)
  const { change } = draft
  const macApp = kind === 'zcode' && document.documentElement.dataset.platform === 'darwin'
  const windowsCli = kind === 'antigravity' && document.documentElement.dataset.platform === 'win32'
  const localPaths = macApp || windowsCli ? (window as Window & { __DSH_HOST_PATHS__?: { pathFor(file: File): string } }).__DSH_HOST_PATHS__ : undefined
  const value = draft.value.trim()
  const desktop = kind === 'antigravity' && isAntigravityDesktop(value)
  const invalid = desktop || (failed && draft.submitted && value !== saved)
  const canSave = !disabled && !desktop && value !== saved && (kind !== 'claude' || value !== '')
  const submit = () => {
    if (!canSave) return
    save(value)
  }
  return <div className={css.pathEditor} id={id}>
    <div className={css.pathControls}>
      <input type="text" className={`${rows.plate} ${css.pathInput}`} value={draft.value}
        autoComplete="off" spellCheck={false} aria-label={label} aria-describedby={`${id}-hint`}
        placeholder={t(kind === 'claude' ? 'manage.claudePath' : 'manage.runtimePathAuto')} disabled={disabled} aria-invalid={invalid || undefined}
        onChange={event => change(event.currentTarget.value)}
        onKeyDown={event => {
          if (event.key === 'Enter' && !event.nativeEvent.isComposing) { event.preventDefault(); submit() }
        }} />
      {localPaths !== undefined && <>
        <input ref={picker} type="file" hidden accept={windowsCli ? '.exe' : '.app,.cjs'} onChange={event => {
          const file = event.currentTarget.files?.[0]
          event.currentTarget.value = ''
          if (file === undefined) return
          const chosen = localPaths.pathFor(file)
          if (chosen === '') return
          change(chosen)
        }} />
        <button type="button" className={rows.textButton} disabled={disabled}
          onClick={() => picker.current?.click()}>{t(windowsCli ? 'manage.chooseAgy' : 'manage.runtimePathChooseApp')}</button>
      </>}
      <button type="button" className={rows.textButton} disabled={!canSave} onClick={submit}>{t('manage.runtimePathSave')}</button>
    </div>
    <p id={`${id}-hint`} className={css.note}>{t(macApp ? 'manage.runtimePathAppHint' : kind === 'zcode' ? 'manage.runtimePathCoreHint' : kind === 'cursor' ? 'manage.runtimePathCursorHint' : kind === 'antigravity' ? 'manage.agyPathHint' : 'manage.runtimePathCliHint')}</p>
    {invalid ? <p className={css.note} data-tone="error" role="alert">{t(desktop ? 'manage.agyDesktop' : 'manage.runtimePathError')}</p> : null}
  </div>
}

interface PathEntryProps extends Omit<EditorProps, 'id'> {
  /** True when a saved path or a failed detection makes the entry worth opening. */
  readonly attention: boolean
}

/**
 * @param props - Localized copy, the saved path and draft, the Harness kind and the save handler.
 * @returns A disclosure row that reveals the manual runtime path editor.
 */
export function RuntimePathEntry({ attention, ...editor }: PathEntryProps) {
  const panelId = useId()
  const [open, setOpen] = useState(false)
  const [revealed, setRevealed] = useState(false)
  if (attention && !revealed) {
    setRevealed(true)
    setOpen(true)
  }
  return <div className={css.subrow}>
    <button type="button" className={css.pathToggle} aria-expanded={open} aria-controls={open ? panelId : undefined}
      onClick={() => { setOpen(!open) }}>
      <Mark svg={GLYPH_CHEVRON} className={css.pathChevron} />{editor.t('manage.runtimePathAdvanced')}
    </button>
    {open ? <RuntimePathEditor key={editor.saved} id={panelId} {...editor} /> : null}
  </div>
}

/** Save a custom source only when its path is submitted; choosing a preset replaces both fields. */
export function ClaudeRuntimeControl({ t, saved, canInstall, missingSdk, wrapper, disabled, failed, save, edit, editing }: {
  readonly edit: EditorProps['edit']
  readonly editing: boolean
  readonly wrapper?: boolean
  readonly canInstall: boolean
  readonly missingSdk: boolean
  readonly t: T
  readonly saved: ClaudeRuntime | undefined
  readonly disabled: boolean
  readonly failed: boolean
  readonly save: (selection: ClaudeRuntime) => void
}) {
  const id = useId()
  const source = editing ? 'custom' : saved?.source ?? 'sdk'
  const path = saved?.source === 'custom' ? saved.path : ''
  return <div className={css.subrow}>
    <div className={css.subhead}>
      <label className={css.subtitle} htmlFor={id}>{t('manage.claudeSource')}</label>
      <select id={id} className={`${rows.plate} ${rows.select}`} value={source} disabled={disabled}
        onChange={event => {
          const next = event.currentTarget.value
          if (next === 'custom') edit.change(path)
          if (next === 'sdk' || next === 'managed' || next === 'system') save({ source: next })
        }}>
        {(['sdk', 'system', 'managed', 'custom'] as const).map(option =>
          <option key={option} value={option}>{t(`manage.claudeSource.${option}`)}</option>)}
      </select>
    </div>
    {source === 'sdk' && missingSdk ? <div className={css.plan}>
      <span className={css.note}>{t('manage.claudeSdkMissing')}</span>
      {canInstall ? <button type="button" className={rows.textButton} disabled={disabled}
        onClick={() => save({ source: 'managed' })}>{t('manage.claudeUseManaged')}</button> : null}
    </div> : <p className={css.note}>{t(source === 'managed' && !canInstall ? 'manage.claudeInstallDisabled' : `manage.claudeHint.${source}`)}</p>}
    {source === 'system' && wrapper && canInstall && <button type="button" className={rows.textButton} disabled={disabled}
      onClick={() => save({ source: 'managed' })}>{t('manage.claudeUseManaged')}</button>}
    {source === 'custom' ? <RuntimePathEditor key={path} id={`${id}-editor`} label={t('manage.claudePath')} kind="claude"
      t={t} saved={path} edit={edit} failed={failed} disabled={disabled} save={value => save({ source: 'custom', path: value })} /> : null}
  </div>
}
