/** Resolve immutable CLI artifacts from the publishers' official channels. */
import { verify } from 'node:crypto'
import { z } from 'zod'
import { UnsupportedSystemProxy } from './proxy-error.ts'
import type { CliHarnessId } from './cli-install-contract.ts'

export const cliChannels = {
  claude: { url: 'https://code.claude.com/docs/en/setup', name: 'npm · @anthropic-ai/claude-code', npm: '@anthropic-ai/claude-code' },
  codex: { url: 'https://developers.openai.com/codex/cli/', name: 'npm · @openai/codex', npm: '@openai/codex' },
  copilot: { url: 'https://docs.github.com/en/copilot/how-tos/copilot-cli/install-copilot-cli', name: 'npm · @github/copilot', npm: '@github/copilot' },
  opencode: { url: 'https://opencode.ai/docs/cli/', name: 'npm · @opencode/cli', npm: '@opencode/cli' },
  grok: { url: 'https://docs.x.ai/developers/build/agent-tools/grok-cli', name: 'npm · @xai-official/grok', npm: '@xai-official/grok' },
  kimi: { url: 'https://github.com/MoonshotAI/kimi-code#install', name: 'Moonshot AI · Kimi Code' },
  antigravity: { url: 'https://antigravity.google/docs/cli', name: 'Google · Antigravity' },
  cursor: { url: 'https://cursor.com/docs/cli/installation', name: 'Cursor · Official CLI' },
} as const satisfies Record<CliHarnessId, { url: string; name: string; npm?: string }>

const registry = 'https://registry.npmjs.org'
const mirror = 'https://registry.npmmirror.com'
// npm registry signing key SHA256:DhQ8wR5APBvFHLF/+Tc+AYvPOdTpcIDqOhxsBHRwC7U, from /-/npm/v1/keys.
const npmKey = Buffer.from('MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEY6Ya7W++7aUPzvMTrezH6Ycx3c+HOKYCcNGybJZSCJq/fd7Qa8uuAKtdIkUQtQiEKERhAmE5lMMJhP8OkDOa2g==', 'base64')
const google = 'https://antigravity-cli-auto-updater-974169037036.us-central1.run.app'
const semver = z.string().regex(/^\d+\.\d+\.\d+$/u)
const cursorBuild = '([0-9]{4}\\.[0-9]{1,2}\\.[0-9]{1,2}(?:-[0-9]{2}-[0-9]{2}-[0-9]{2})?-[0-9a-f]{7,40})'

export interface CliPlatform {
  readonly platform: 'win32' | 'darwin' | 'linux'
  readonly arch: 'arm64' | 'x64'
  readonly musl: boolean
}

/** Determine the local artifact target for installation and on-demand diagnostics. */
export function localPlatform(): CliPlatform | undefined {
  const { platform, arch } = process
  if ((platform !== 'win32' && platform !== 'darwin' && platform !== 'linux') || (arch !== 'arm64' && arch !== 'x64')) return
  const report = platform === 'linux' ? process.report.getReport() : undefined
  const header = z.object({ header: z.object({ glibcVersionRuntime: z.string().optional() }) }).safeParse(report)
  return { platform, arch, musl: header.success && header.data.header.glibcVersionRuntime === undefined }
}

export interface CliAsset {
  readonly url: string
  readonly version: string
  readonly sha256?: string
  readonly sha512?: string
  readonly format: 'archive' | 'executable'
  /** Exact archive paths, or a filename one level under the Cursor package directory. */
  readonly entries: readonly string[]
  readonly cursorPackage?: true
  readonly npmMirror?: { readonly url: string; readonly cdn: string }
}

export class Unavailable extends Error {}
export class RangeRejected extends Unavailable {}

/** Only a transport failure can change registries. A bad manifest or digest is terminal. */
async function available(url: string, signal: AbortSignal, fetcher: typeof fetch, redirect: RequestRedirect, headers?: Headers) {
  let response: Response
  try { response = await fetcher(url, { signal, redirect, credentials: 'omit', ...(headers && { headers }) }) }
  catch (error) {
    if (error instanceof UnsupportedSystemProxy) throw error
    throw new Unavailable('CLI release unavailable', { cause: error })
  }
  if (response.status >= 400) {
    await response.body?.cancel()
    if (headers?.has('range') && [400, 416, 501].includes(response.status)) throw new RangeRejected('Range request rejected')
    throw new Unavailable(`CLI release unavailable: HTTP ${response.status}`)
  }
  return response
}

/** Fetch the pinned tarball, admitting only its exact mirror CDN redirect. */
export async function fetchCliArtifact(asset: CliAsset, signal: AbortSignal, fetcher: typeof fetch, range?: string): Promise<Response> {
  const headers = new Headers({ 'accept-encoding': 'identity' })
  if (range) headers.set('range', range)
  const fallback = asset.npmMirror
  if (asset.url !== fallback?.url) return available(asset.url, signal, fetcher, 'error', headers)
  const response = await available(fallback.url, signal, fetcher, 'manual', headers)
  if (response.ok) return response
  await response.body?.cancel()
  if (![301, 302, 303, 307, 308].includes(response.status) || response.headers.get('location') !== fallback.cdn) {
    throw new Error('Unexpected npm mirror redirect')
  }
  return available(fallback.cdn, signal, fetcher, 'error', headers)
}

/** Read at most one small official manifest or installer text, without following redirects. */
async function officialText(url: string, signal: AbortSignal, fetcher: typeof fetch): Promise<string> {
  const response = await available(url, signal, fetcher, 'error')
  if (!response.ok || response.body === null) throw new Error('CLI release metadata unavailable')
  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let bytes = 0
  try {
    while (true) {
      const next = await reader.read().catch(error => { throw new Unavailable('Release metadata interrupted', { cause: error }) })
      if (next.done) break
      bytes += next.value.byteLength
      if (bytes > 256 * 1024) throw new Error('CLI release metadata too large')
      chunks.push(next.value)
    }
  } finally { await reader.cancel().catch(() => undefined) }
  return Buffer.concat(chunks).toString('utf8')
}

function npmNative(id: CliHarnessId, version: string, { platform, arch, musl }: CliPlatform) {
  const suffix = platform === 'win32' ? '.exe' : ''
  const tag = `${platform}-${arch}`
  switch (id) {
    case 'claude':
      return { name: `@anthropic-ai/claude-code-${tag}${musl ? '-musl' : ''}`, version, entries: [`claude${suffix}`] }
    case 'codex': {
      const cpu = arch === 'arm64' ? 'aarch64' : 'x86_64'
      const target = platform === 'darwin' ? 'apple-darwin' : platform === 'linux' ? 'unknown-linux-musl' : 'pc-windows-msvc'
      return { name: '@openai/codex', version: `${version}-${tag}`, entries: [`vendor/${cpu}-${target}/bin/codex${suffix}`] }
    }
    case 'copilot':
      return { name: `@github/copilot-${musl ? 'linuxmusl' : platform}-${arch}`, version, entries: [`copilot${suffix}`] }
    case 'opencode':
      return { name: `@opencode/cli-${platform === 'win32' ? 'windows' : platform}-${arch}${arch === 'x64' ? '-baseline' : ''}${musl ? '-musl' : ''}`, version,
        entries: platform === 'win32' ? ['bin/opencode.exe'] : ['bin/opencode', 'bin/opencode.exe'] }
    case 'grok':
      return { name: `@xai-official/grok-${tag}`, version, entries: [`bin/grok${suffix}`, `bin/grok${suffix}.br`, `grok${suffix}`] }
    default: throw new Error('No npm channel for this CLI')
  }
}

/**
 * @param id - Allowlisted CLI.
 * @param host - Operating system, CPU and libc of the DSH Host.
 * @param signal - Deadline for the release metadata lookup.
 * @param fetcher - HTTPS transport.
 * @param pinnedCodex - Exact release for a compatibility profile instead of the current tag.
 * @returns The exact offered build, or no artifact on an unsupported platform.
 */
export async function resolveCliAsset(id: CliHarnessId, host: CliPlatform, signal: AbortSignal, fetcher = fetch, pinnedCodex?: string): Promise<CliAsset | undefined> {
  const { platform, arch, musl } = host
  const channel = cliChannels[id]
  const read = (url: string) => officialText(url, signal, fetcher)
  if ('npm' in channel) {
    if (id === 'grok' && musl) return
    const resolve = async (base: string, deadline: AbortSignal): Promise<CliAsset> => {
      const metadata = async (name: string, version: string) => JSON.parse(await officialText(`${base}/${encodeURIComponent(name)}/${version}`, deadline, fetcher))
      // Grok's mirror can carry a launcher tag with no corresponding native packages.
      const tagPackage = id === 'grok' && base === mirror ? npmNative(id, '', host).name : channel.npm
      const meta = id === 'codex' && pinnedCodex !== undefined ? { version: semver.parse(pinnedCodex) }
        : z.object({ name: z.literal(tagPackage), version: semver }).parse(await metadata(tagPackage, 'latest'))
      const native = npmNative(id, meta.version, host)
      const { dist } = z.object({ name: z.literal(native.name), version: z.literal(native.version),
        dist: z.object({ tarball: z.string(), integrity: z.string().regex(/^sha512-[A-Za-z0-9+/]{86}==$/u),
          signatures: z.array(z.object({ sig: z.string().max(256) })).optional() }),
      }).parse(await metadata(native.name, native.version))
      const file = `${native.name.split('/').at(-1)}-${native.version}.tgz`
      const path = `/${native.name}/-/${file}`
      if (dist.tarball !== base + path) throw new Error('Unexpected npm tarball URL')
      const signed = Buffer.from(`${native.name}@${native.version}:${dist.integrity}`)
      if (base === mirror && !dist.signatures?.some(({ sig }) => verify('sha256', signed,
        { key: npmKey, format: 'der', type: 'spki' }, Buffer.from(sig, 'base64')))) throw new Error('Invalid npm mirror signature')
      const cdn = `https://cdn.npmmirror.com/packages/${native.name.replace('@', '%40')}/${native.version}/${file}`
      return { url: dist.tarball, version: meta.version, sha512: Buffer.from(dist.integrity.slice(7), 'base64').toString('hex'),
        npmMirror: { url: mirror + path, cdn }, format: 'archive', entries: native.entries.map(entry => `package/${entry}`) }
    }
    const primary = AbortSignal.any([signal, AbortSignal.timeout(6_000)])
    try { return await resolve(registry, primary) }
    catch (error) {
      if (signal.aborted || (!(error instanceof Unavailable) && !primary.aborted)) throw error
      return resolve(mirror, signal)
    }
  }
  if (id === 'antigravity') {
    const windows = platform === 'win32'
    const key = `${windows ? 'windows' : platform}_${arch === 'x64' ? 'amd64' : arch}${musl ? '_musl' : ''}`
    const manifest = z.object({ version: semver, url: z.url(), sha512: z.string().regex(/^[\da-f]{128}$/iu) })
      .parse(JSON.parse(await read(`${google}/manifests/${key}.json`)))
    const url = new URL(manifest.url)
    const path = url.pathname.split('/')
    const expectedPlatform = `${windows ? 'windows' : platform}-${arch === 'x64' ? 'x64' : 'arm'}${musl ? '-musl' : ''}`
    if (url.origin !== 'https://storage.googleapis.com' || url.username || url.password || url.search || url.hash
      || path.length !== 6 || path[1] !== 'antigravity-public' || path[2] !== 'antigravity-cli'
      || path[3]?.split('-', 1)[0] !== manifest.version || !path[3]?.match(/^\d+\.\d+\.\d+-\d+$/u)
      || path[4] !== expectedPlatform
      || !/^cli_[a-z0-9_]+\.(?:exe|tar\.gz)$/u.test(path[5] ?? '')
      || windows !== url.pathname.endsWith('.exe')) throw new Error('Unexpected Antigravity artifact URL')
    return { url: url.href, version: manifest.version, sha512: manifest.sha512.toLowerCase(),
      format: windows ? 'executable' : 'archive', entries: windows ? ['agy.exe'] : ['antigravity'] }
  }
  if (musl) return
  const windows = platform === 'win32'
  if (id === 'kimi') {
    const base = 'https://cdn.kimi.com/kimi-code'
    const version = semver.parse((await read(`${base}/latest`)).trim())
    const release = `${base}/binaries/${version}`
    const target = `${platform}-${arch}`
    const suffix = windows ? '.exe' : ''
    const manifest = z.object({ version: z.literal(version), platforms: z.record(z.string(), z.unknown()) })
      .parse(JSON.parse(await read(`${release}/manifest.json`)))
    if (!Object.hasOwn(manifest.platforms, target)) return
    const { filename, checksum } = z.object({
      filename: z.literal(`kimi-code-${target}${suffix}`), checksum: z.string().regex(/^[\da-f]{64}$/iu),
    }).parse(manifest.platforms[target])
    return { version, url: `${release}/${filename}`, sha256: checksum.toLowerCase(), format: 'executable', entries: [`kimi${suffix}`] }
  }
  const script = await read(`https://cursor.com/install${windows ? '?win32=true' : ''}`)
  // Read a data value from the publisher's installer. Never execute the installer itself.
  const pattern = windows
    ? new RegExp(`^\\$downloadUrl = 'https://downloads\\.cursor\\.com/lab/${cursorBuild}/'\\r?$`, 'mu')
    : new RegExp(`^DOWNLOAD_URL="https://downloads\\.cursor\\.com/lab/${cursorBuild}/\\$\\{OS\\}/\\$\\{ARCH\\}/agent-cli-package\\.tar\\.gz"\\r?$`, 'mu')
  const version = pattern.exec(script)?.[1]
  if (version === undefined) throw new Error('Cursor release build not found')
  return { version, url: `https://downloads.cursor.com/lab/${version}/${windows ? 'windows' : platform}/${arch}/agent-cli-package.${windows ? 'zip' : 'tar.gz'}`,
    format: 'archive', entries: windows ? ['cursor-agent.cmd', 'agent.cmd'] : ['cursor-agent'], cursorPackage: true }
}
