/** Breadcrumb shared by inline settings subpages. */
import css from './ExtensionsPanel.module.css'

/**
 * @param props Localized parent, back action and current page title.
 * @returns A back button followed by the current page title.
 */
export function SettingsSubviewLead({ parent, backLabel, title, onBack }: {
  parent: string
  backLabel: string
  title: string
  onBack(): void
}) {
  return <div className={css.subviewLead}>
    <button type="button" className={css.backButton} aria-label={backLabel} title={backLabel} onClick={onBack}>
      <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M10 3.5 5.5 8 10 12.5" />
      </svg>
      <span>{parent}</span>
    </button>
    <span className={css.subviewSep} aria-hidden="true">/</span>
    <span className={css.subviewTitle}>{title}</span>
  </div>
}
