/**
 * Normalize external-harness Markdown links, images, and non-standard inline
 * directives so DSH's Markdown renderer (`parseFileLink` / `localPathMediaUrl`)
 * renders them as working clickable file links and readable prose.
 *
 * DSH accepts bare relative or absolute local paths with `#L<n>` or
 * `#L<n>-L<m>` fragments, and rejects `file://` URIs, IDE schemes, colon
 * `:line` suffixes (either rejected as a scheme for root files like `app.py:10`
 * or treated as part of the filename on DSH 0.3+), `#L10-20` missing the second
 * `L`, and `#L10C5` column suffixes.
 */
import { existsSync } from 'node:fs'
import { join } from 'node:path'

/** Options for normalizing harness-authored Markdown prose. */
export interface RewriteHarnessMarkdownOptions {
  /** Session workspace root used to remap virtual sandbox `/work/...` paths. */
  readonly workspaceCwd?: string
  /** Filesystem existence probe override for deterministic unit tests. */
  readonly exists?: (path: string) => boolean
}

const VIRTUAL_WORK_ROOT = '/work'
const IDE_FILE_SCHEME = /^(?:vscode(?:-insiders)?|cursor|windsurf|antigravity|zed):\/\/file(\/.*)$/iu
const FILE_SCHEME = /^file:\/\/([^/?#]*)(.*)$/iu
const RESERVED_SCHEME = /^(?:https?|mailto|data|javascript|tel|dsh-resource|dsh-session):/iu
const WINDOWS_DRIVE = /^[a-z]:[\\/]/iu
const WINDOWS_LEADING_SLASH = /^\/([a-z])(?::|%3a)([\\/].*)$/iu
const COLON_LINE_SUFFIX = /:([1-9]\d*)(?:(?::\d+)?(?:-([1-9]\d*)(?::\d+)?)?)?$/u
const LINE_FRAGMENT = /^l([1-9]\d*)(?:c\d+)?(?:-l?([1-9]\d*)(?:c\d+)?)?$/iu
const BARE_LINE_FRAGMENT = /^([1-9]\d*)(?:-([1-9]\d*))?$/u
const ZERO_LINE_FRAGMENT = /^l0(?:-l?\d+)?$/iu

function encodeMarkdownPath(path: string): string {
  return path
    .replaceAll(' ', '%20')
    .replaceAll('(', '%28')
    .replaceAll(')', '%29')
    .replaceAll('<', '%3C')
    .replaceAll('>', '%3E')
}

function safeDecode(value: string): string | undefined {
  try {
    return decodeURIComponent(value)
  } catch {
    return undefined
  }
}

function hasParentTraversal(relativePath: string): boolean {
  return relativePath.split('/').some(segment => segment === '..')
}

function remapVirtualWorkPath(
  pathPart: string,
  options: RewriteHarnessMarkdownOptions,
): string {
  const cwd = options.workspaceCwd
  if (cwd === undefined || cwd.length === 0) return pathPart
  const normalizedCwd = cwd.replace(/\/+$/u, '')
  if (normalizedCwd === VIRTUAL_WORK_ROOT) return pathPart
  const decoded = safeDecode(pathPart)
  if (decoded === undefined || !decoded.startsWith(`${VIRTUAL_WORK_ROOT}/`)) return pathPart
  const rel = decoded.slice(VIRTUAL_WORK_ROOT.length + 1)
  if (rel.length === 0 || rel.startsWith('/') || hasParentTraversal(rel)) return pathPart
  const exists = options.exists ?? existsSync
  const virtualRootMissing = !exists(VIRTUAL_WORK_ROOT)
  if (virtualRootMissing || (!exists(decoded) && exists(join(cwd, rel)))) {
    return encodeMarkdownPath(rel)
  }
  return pathPart
}

function normalizeWindowsLead(pathPart: string): string {
  const match = WINDOWS_LEADING_SLASH.exec(pathPart)
  if (match === null) return pathPart
  return `${match[1]}:${match[2]}`
}

function formatLineFragment(start: number, end?: number): string {
  if (!Number.isSafeInteger(start) || start < 1) return ''
  if (end === undefined || !Number.isSafeInteger(end) || end <= start) return `#L${start}`
  return `#L${start}-L${end}`
}

function normalizeLineFragment(fragment: string): string {
  if (ZERO_LINE_FRAGMENT.test(fragment)) return ''
  const lineMatch = LINE_FRAGMENT.exec(fragment)
  if (lineMatch !== null) {
    const start = Number(lineMatch[1])
    const end = lineMatch[2] === undefined ? undefined : Number(lineMatch[2])
    if (end !== undefined && end < start) return formatLineFragment(end, start)
    return formatLineFragment(start, end)
  }
  const bareMatch = BARE_LINE_FRAGMENT.exec(fragment)
  if (bareMatch !== null) {
    const start = Number(bareMatch[1])
    const end = bareMatch[2] === undefined ? undefined : Number(bareMatch[2])
    if (end !== undefined && end < start) return formatLineFragment(end, start)
    return formatLineFragment(start, end)
  }
  return `#${fragment}`
}

function looksLikeOtherScheme(pathPart: string): boolean {
  return /^[a-z][a-z\d+.-]*:/iu.test(pathPart) && !WINDOWS_DRIVE.test(pathPart)
}

function normalizeLocalDestination(
  rawDestination: string,
  isImage: boolean,
  options: RewriteHarnessMarkdownOptions,
): string | undefined {
  if (rawDestination.length === 0 || rawDestination.startsWith('#') || RESERVED_SCHEME.test(rawDestination)) {
    return undefined
  }

  let working = rawDestination
  let unwrappedScheme = false

  const fileMatch = FILE_SCHEME.exec(working)
  if (fileMatch !== null) {
    const authority = fileMatch[1] ?? ''
    const rest = fileMatch[2] ?? ''
    if (authority !== '' && authority.toLowerCase() !== 'localhost') return undefined
    if (!rest.startsWith('/')) return undefined
    working = rest
    unwrappedScheme = true
  } else {
    const ideMatch = IDE_FILE_SCHEME.exec(working)
    if (ideMatch !== null) {
      working = ideMatch[1] ?? ''
      unwrappedScheme = true
    }
  }

  const hashIndex = working.indexOf('#')
  let pathPart = hashIndex < 0 ? working : working.slice(0, hashIndex)
  let fragment = hashIndex < 0 ? undefined : working.slice(hashIndex + 1)

  // Drop query strings only when unwrapping a file:// or IDE file URI; regular
  // local links with queries stay untouched.
  const queryIndex = pathPart.indexOf('?')
  if (queryIndex >= 0) {
    if (!unwrappedScheme) return undefined
    pathPart = pathPart.slice(0, queryIndex)
  }

  if (unwrappedScheme) {
    pathPart = normalizeWindowsLead(pathPart)
    pathPart = remapVirtualWorkPath(pathPart, options)
  } else if (pathPart.startsWith(`${VIRTUAL_WORK_ROOT}/`)) {
    pathPart = remapVirtualWorkPath(pathPart, options)
  }

  // Strip `:line`, `:line:col`, or `:line-end` from local file links (not images).
  if (!isImage && fragment === undefined) {
    const colonMatch = COLON_LINE_SUFFIX.exec(pathPart)
    if (colonMatch !== null) {
      const base = pathPart.slice(0, -colonMatch[0].length)
      if (base.length > 0 && !base.includes('://') && !looksLikeOtherScheme(base)) {
        const start = Number(colonMatch[1])
        const end = colonMatch[2] === undefined ? undefined : Number(colonMatch[2])
        const normalized = formatLineFragment(start, end)
        if (normalized !== '') {
          pathPart = base
          fragment = normalized.slice(1)
        }
      }
    }
  }

  if (pathPart.length === 0 || looksLikeOtherScheme(pathPart)) return undefined

  if (isImage) {
    if (!unwrappedScheme && pathPart === rawDestination) return undefined
    return encodeMarkdownPath(pathPart)
  }

  const normalizedFragment = fragment === undefined ? '' : normalizeLineFragment(fragment)
  const rebuilt = `${encodeMarkdownPath(pathPart)}${normalizedFragment}`
  return rebuilt === rawDestination ? undefined : rebuilt
}

function skipInlineCode(text: string, start: number): number {
  let ticks = 0
  while (start + ticks < text.length && text[start + ticks] === '`') ticks += 1
  let cursor = start + ticks
  while (cursor < text.length) {
    if (text[cursor] === '`') {
      let run = 0
      while (cursor + run < text.length && text[cursor + run] === '`') run += 1
      if (run === ticks) return cursor + run
      cursor += run
    } else {
      cursor += 1
    }
  }
  return start + ticks
}

function findLabelEnd(text: string, openBracket: number): number {
  let depth = 0
  let cursor = openBracket
  while (cursor < text.length) {
    const ch = text[cursor]
    if (ch === '\\') {
      cursor += 2
      continue
    }
    if (ch === '`') {
      cursor = skipInlineCode(text, cursor)
      continue
    }
    if (ch === '[') {
      depth += 1
    } else if (ch === ']') {
      depth -= 1
      if (depth === 0) return cursor
    }
    cursor += 1
  }
  return -1
}

function parseLinkTarget(text: string, openParen: number): {
  readonly destination: string
  readonly angled: boolean
  readonly suffix: string
  readonly endIndex: number
} | undefined {
  let cursor = openParen + 1
  while (cursor < text.length && (text[cursor] === ' ' || text[cursor] === '\t')) cursor += 1
  if (cursor >= text.length || text[cursor] === '\n') return undefined

  let destination = ''
  let angled = false
  if (text[cursor] === '<') {
    angled = true
    const closeAngle = text.indexOf('>', cursor + 1)
    if (closeAngle < 0) return undefined
    destination = text.slice(cursor + 1, closeAngle)
    if (destination.includes('\n')) return undefined
    cursor = closeAngle + 1
  } else {
    const destStart = cursor
    let parenDepth = 0
    while (cursor < text.length) {
      const ch = text[cursor]!
      if (ch === '\\' && cursor + 1 < text.length) {
        cursor += 2
        continue
      }
      if (ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n') break
      if (ch === '(') {
        parenDepth += 1
      } else if (ch === ')') {
        if (parenDepth === 0) break
        parenDepth -= 1
      }
      cursor += 1
    }
    destination = text.slice(destStart, cursor)
  }

  const suffixStart = cursor
  let quote: '"' | "'" | undefined
  while (cursor < text.length) {
    const ch = text[cursor]!
    if (ch === '\n') return undefined
    if (quote !== undefined) {
      if (ch === '\\') {
        cursor += 2
        continue
      }
      if (ch === quote) quote = undefined
      cursor += 1
      continue
    }
    if (ch === '"' || ch === "'") {
      quote = ch
      cursor += 1
      continue
    }
    if (ch === ')') {
      return {
        destination,
        angled,
        suffix: text.slice(suffixStart, cursor),
        endIndex: cursor,
      }
    }
    cursor += 1
  }
  return undefined
}

const CODEX_CITATION_AT = /:codex-file-citation\{([^}\n]*)\}/yu
const BROWSER_COMPLETE_AT = /::browser-complete\{([^}\n]*)\}/yu

function rewriteProseChunk(text: string, options: RewriteHarnessMarkdownOptions): string {
  let out = ''
  let cursor = 0
  let copyFrom = 0

  while (cursor < text.length) {
    const ch = text[cursor]!

    // Skip backslash escapes outside code spans.
    if (ch === '\\' && cursor + 1 < text.length) {
      cursor += 2
      continue
    }

    // Preserve inline code spans untouched.
    if (ch === '`') {
      cursor = skipInlineCode(text, cursor)
      continue
    }

    // Check Markdown images `![...](...)` and links `[...](...)`.
    if (ch === '[' || (ch === '!' && text[cursor + 1] === '[')) {
      const isImage = ch === '!'
      const openBracket = isImage ? cursor + 1 : cursor
      const closeBracket = findLabelEnd(text, openBracket)
      if (closeBracket > openBracket && text[closeBracket + 1] === '(') {
        const parsed = parseLinkTarget(text, closeBracket + 1)
        if (parsed !== undefined) {
          const rawLabel = text.slice(openBracket + 1, closeBracket)
          const rewrittenLabel = rawLabel.includes('](') ? rewriteProseChunk(rawLabel, options) : rawLabel
          const rewrittenDest = normalizeLocalDestination(parsed.destination, isImage, options)
          if (rewrittenDest !== undefined || rewrittenLabel !== rawLabel) {
            out += text.slice(copyFrom, openBracket + 1)
            out += rewrittenLabel
            out += ']('
            const nextDest = rewrittenDest ?? parsed.destination
            out += parsed.angled && (rewrittenDest === undefined || nextDest.includes(' ')) ? `<${nextDest}>` : nextDest
            out += parsed.suffix
            out += ')'
            copyFrom = parsed.endIndex + 1
          }
          cursor = parsed.endIndex + 1
          continue
        }
      }
      cursor += 1
      continue
    }

    // Check Codex inline directives.
    if (ch === ':') {
      CODEX_CITATION_AT.lastIndex = cursor
      const cite = CODEX_CITATION_AT.exec(text)
      if (cite !== null) {
        const path = /path="([^"]+)"/u.exec(cite[1] ?? '')?.[1]
        if (path !== undefined) {
          out += text.slice(copyFrom, cursor)
          out += `\`${path}\``
          copyFrom = CODEX_CITATION_AT.lastIndex
        }
        cursor = CODEX_CITATION_AT.lastIndex
        continue
      }

      BROWSER_COMPLETE_AT.lastIndex = cursor
      const browserComplete = BROWSER_COMPLETE_AT.exec(text)
      if (browserComplete !== null) {
        const title = /title="([^"]+)"/u.exec(browserComplete[1] ?? '')?.[1]
        if (title !== undefined) {
          out += text.slice(copyFrom, cursor)
          out += title
          copyFrom = BROWSER_COMPLETE_AT.lastIndex
        }
        cursor = BROWSER_COMPLETE_AT.lastIndex
        continue
      }
    }

    cursor += 1
  }

  if (copyFrom === 0) return text
  return out + text.slice(copyFrom)
}

/**
 * Rewrite incompatible external-harness Markdown links and directives while
 * preserving fenced code blocks and inline code spans verbatim.
 * @param text - Authored assistant Markdown text.
 * @param options - Optional workspace root for remapping sandbox `/work/...` paths.
 * @returns Normalized Markdown compatible with DSH's file-link renderer.
 */
export function rewriteHarnessMarkdown(
  text: string,
  options: RewriteHarnessMarkdownOptions = {},
): string {
  if (text.length === 0) return text
  // Fast exit when none of the target constructs can appear.
  if (!text.includes('](') && !text.includes(':codex-file-citation{') && !text.includes('::browser-complete{')) {
    return text
  }

  const lines = text.split('\n')
  const out: string[] = []
  let proseBuffer: string[] = []
  let fenceChar: '`' | '~' | undefined
  let fenceLength = 0

  const flushProse = (): void => {
    if (proseBuffer.length === 0) return
    out.push(rewriteProseChunk(proseBuffer.join('\n'), options))
    proseBuffer = []
  }

  for (const line of lines) {
    if (fenceChar === undefined) {
      const open = /^[ \t]{0,3}(`{3,}|~{3,})/u.exec(line)
      if (open !== null) {
        const marker = open[1]!
        // Backtick info strings cannot contain backticks (CommonMark §4.5).
        if (marker[0] !== '`' || !line.slice(open[0].length).includes('`')) {
          flushProse()
          fenceChar = marker[0] as '`' | '~'
          fenceLength = marker.length
          out.push(line)
          continue
        }
      }
      proseBuffer.push(line)
    } else {
      out.push(line)
      const close = /^[ \t]{0,3}(`{3,}|~{3,})[ \t]*$/u.exec(line)
      if (close !== null && close[1]![0] === fenceChar && close[1]!.length >= fenceLength) {
        fenceChar = undefined
        fenceLength = 0
      }
    }
  }

  flushProse()
  return out.join('\n')
}
