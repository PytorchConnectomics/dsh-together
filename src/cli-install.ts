/** Stage official releases and select only a verified executable for future turns. */
import { execFile } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { createReadStream, createWriteStream } from 'node:fs'
import { chmod, mkdir, mkdtemp, readFile, realpath, rename, rm, stat, writeFile } from 'node:fs/promises'
import { basename, isAbsolute, join, sep } from 'node:path'
import { Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { promisify } from 'node:util'
import { createBrotliDecompress } from 'node:zlib'
import { z } from 'zod'
import { cliChannels, Unavailable, resolveCliAsset, localPlatform, type CliAsset } from './cli-assets.ts'
import { downloadCli, InvalidArtifact, MAX_DOWNLOAD_BYTES } from './cli-download.ts'
import type { CliHarnessId, CliInstallPlan, CliInstallResult, CliProgress } from './cli-install-contract.ts'
import { runtimePathExists } from './runtime-paths.ts'
import { resolveCursorLaunch } from './providers/cursor-launch.ts'
import { publicDownload } from './public-download.ts'

const exec = promisify(execFile)
const TICKET_LIFETIME_MS = 5 * 60_000
const METADATA_TIMEOUT_MS = 15_000

async function systemTar(): Promise<string | undefined> {
  const system = process.env.SystemRoot ?? process.env.WINDIR
  const executables = process.platform !== 'win32' ? ['/usr/bin/tar', '/bin/tar']
    : system !== undefined && /^[a-z]:[\\/]/iu.test(system)
      ? ['Sysnative', 'System32'].map(dir => join(system, dir, 'tar.exe')) : []
  for (const path of executables) {
    if (await stat(path).then(file => file.isFile(), () => false)) return path
  }
}

function boundedArtifact(maxBytes: number): Transform {
  let size = 0
  return new Transform({
    transform(chunk: Buffer, _encoding, done) {
      size += chunk.length
      if (size > maxBytes) done(new Error('CLI artifact exceeds the size limit'))
      else done(null, chunk)
    },
  })
}

function safeMember(path: string): boolean {
  return path !== '' && !/[\\:\u0000-\u001f\u007f]/u.test(path)
    && path.split('/').every(part => part !== '' && part !== '..' && part !== '.'
      && (process.platform !== 'win32' || (!/[<>*?"|]|[. ]$/u.test(part)
        && !/^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/iu.test(part))))
}

/** Refuse links, special entries and paths that could extract outside staging. */
export function validateCliArchive(list: string, verbose: string): string[] {
  const split = (text: string) => text.replace(/\r?\n$/u, '').split(/\r?\n/u)
  const files = split(list).map(path => path.replace(/^\.\//u, '').replace(/\/$/u, ''))
  const details = split(verbose)
  if (files.length !== details.length || details.some(line => !/^[-d]/u.test(line))
    || files.some((name, index) => name === '' ? !details[index]?.startsWith('d') : !safeMember(name))) {
    throw new Error('Unsupported CLI archive entries')
  }
  return files
}

async function stage(id: CliHarnessId, asset: CliAsset, dir: string, tar: string | undefined, transfer: Parameters<typeof downloadCli>[2]): Promise<string | undefined> {
  const { signal } = transfer
  if (asset.format === 'executable') {
    const [name] = asset.entries
    if (!name || !safeMember(name) || basename(name) !== name) throw new Error('Invalid CLI executable name')
    const executable = join(dir, 'payload', name)
    await mkdir(join(dir, 'payload'), { mode: 0o700 })
    await downloadCli(asset, executable, transfer)
    if (process.platform !== 'win32') await chmod(executable, 0o700)
    return executable
  }
  if (tar === undefined) return
  const archive = join(dir, 'download')
  await downloadCli(asset, archive, transfer)
  const target = join(dir, 'payload')
  await mkdir(target, { mode: 0o700 })
  // Do not allow TAR_OPTIONS, user tool configuration or secrets into the extractor.
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
    /^(?:systemroot|windir|tmp|temp|tmpdir)$/iu.test(key)))
  const run = (args: string[]) => exec(tar, args, { cwd: dir, env: { ...env, LC_ALL: 'C' }, signal, windowsHide: true, maxBuffer: 8 * 1024 * 1024 })
  const listing = await run(['-tf', archive])
  const verbose = await run(['-tvf', archive])
  const files = validateCliArchive(listing.stdout, verbose.stdout)
  // Search Cursor's package root, never arbitrary runtime files from deeper bundled dependencies.
  const entries = asset.cursorPackage ? asset.entries.flatMap(entry => files.filter(file =>
    basename(file) === entry && file.split('/').length <= 2)) : asset.entries
  if (!entries.some(entry => files.includes(entry))) return
  await run(['-xf', archive, '--no-same-owner', '--no-same-permissions', '-C', target])
  await rm(archive)
  for (const entry of entries) {
    let executable = join(target, entry)
    if (id === 'grok' && entry.endsWith('.br') && files.includes(entry)) {
      const compressed = executable
      executable = executable.slice(0, -3)
      await pipeline(createReadStream(compressed), createBrotliDecompress(), boundedArtifact(MAX_DOWNLOAD_BYTES),
        createWriteStream(executable, { flags: 'wx', mode: 0o700 }), { signal })
      await rm(compressed)
    }
    if (runtimePathExists(id, executable)) return executable
    // Some vendor archives do not preserve an executable mode.
    if (process.platform !== 'win32' && await stat(executable).then(file => file.isFile(), () => false)) {
      await chmod(executable, 0o700)
      return executable
    }
  }
}

type Verification = Extract<CliInstallResult['status'], 'ready' | 'version-failed' | 'protocol-failed' | 'authentication-required'>

interface InstallOptions {
  readonly pinnedCodex?: string | undefined
  readonly root: string
  readonly timeoutMs: number | false
  readonly idleMs?: number
  readonly parallelism?: number
  readonly installedVersion?: (id: CliHarnessId, path: string, signal: AbortSignal) => Promise<string | undefined>
  readonly allowed: (id: CliHarnessId) => boolean
  readonly verify: (id: CliHarnessId, executable: string, version: string, signal: AbortSignal) => Promise<Verification>
  readonly fetcher?: typeof fetch
  readonly forTransfer?: (signal: AbortSignal) => Promise<typeof fetch>
  readonly onActivated?: (id: CliHarnessId) => Promise<void>
  readonly logger?: (id: CliHarnessId, error: unknown) => void
}

interface Ticket {
  readonly build: { asset: CliAsset } | { pending: Pending }
  readonly tar?: string
  readonly expires: number
  readonly token: string
}

const pendingSchema = z.object({ relative: z.string(), version: z.string().regex(/^[\da-f.-]{1,96}$/u), digest: z.string().regex(/^[a-f0-9]{64}$/u) })
type Pending = z.infer<typeof pendingSchema>

function older(version: string, current: string): boolean {
  const components = (value: string) => {
    if (!/^\d+\.\d+\.\d+$/u.test(value)) throw new Error('Cannot compare CLI versions')
    return value.split('.').map(BigInt)
  }
  const active = components(current)
  for (const [index, part] of components(version).entries()) {
    if (part !== active[index]) return part < active[index]!
  }
  return false
}

async function fingerprint(id: CliHarnessId, path: string, signal: AbortSignal): Promise<string> {
  const hash = createHash('sha256')
  // A Windows Cursor shim identifies a bundled Node runtime and a JS entry point.
  const files = id === 'cursor' ? new Set([path, ...(await resolveCursorLaunch(path, {})).argv]) : [path]
  for (const file of files) {
    const digest = createHash('sha256')
    for await (const chunk of createReadStream(file, { signal })) digest.update(chunk)
    hash.update(digest.digest())
  }
  return hash.digest('hex')
}

/** Keep failed candidates unselected and never replace an executable in use by a running turn. */
export class CliInstaller {
  private readonly tickets = new Map<CliHarnessId, Ticket>()
  private readonly resumeTickets = new Map<CliHarnessId, Ticket>()
  private readonly lifetime = new AbortController()
  private busy = false
  private transfer?: { id: CliHarnessId; token: string; value: CliProgress } | undefined

  /** A progress query never consumes or renews the installation ticket. */
  progress(id: CliHarnessId, token: string): CliProgress | null {
    const item = this.transfer
    return item?.id === id && item.token === token ? item.value : null
  }

  constructor(private readonly options: InstallOptions) {
    if (!isAbsolute(options.root)) throw new Error('CLI runtime storage must be absolute')
  }

  /** Abort pending downloads and subprocesses when the plugin is removed. */
  dispose(): void { this.lifetime.abort() }

  private directory(id: CliHarnessId): string {
    return join(this.options.root, id === 'codex' && this.options.pinnedCodex ? `codex-${this.options.pinnedCodex}` : id)
  }

  /** Read the managed CLI path without bypassing the user's configured override. */
  async selected(id: CliHarnessId): Promise<string | undefined> {
    const parent = this.directory(id)
    const relative = await readFile(join(parent, 'active.json'), 'utf8').then(text => {
      const parsed = z.string().safeParse(JSON.parse(text))
      return parsed.success ? parsed.data : undefined
    }).catch(() => undefined)
    return relative === undefined ? undefined : this.resolvePath(id, relative)
  }

  private async resolvePath(id: CliHarnessId, relative: string): Promise<string | undefined> {
    const parent = this.directory(id)
    if (!/^candidate-[A-Za-z0-9]+\/payload\//u.test(relative) || !safeMember(relative)) return
    const path = join(parent, relative)
    const resolved = await realpath(path).catch(() => undefined)
    const root = await realpath(parent).catch(() => undefined)
    return root !== undefined && resolved?.startsWith(`${root}${sep}`) && runtimePathExists(id, path) ? path : undefined
  }

  private async readPending(id: CliHarnessId): Promise<Pending | undefined> {
    return readFile(join(this.directory(id), 'pending.json'), 'utf8')
      .then(text => pendingSchema.parse(JSON.parse(text))).catch(() => undefined)
  }

  private async newerSelection(id: CliHarnessId, version: string, signal: AbortSignal) {
    if (id === 'cursor') return // Cursor publishes opaque build identifiers, not npm versions.
    const path = await this.selected(id)
    if (!path) return
    const receipt = join(this.directory(id), path.slice(this.directory(id).length + 1).split(sep)[0]!, 'version')
    const current = await readFile(receipt, 'utf8').catch(error => {
      if (error.code !== 'ENOENT') throw error
      return this.options.installedVersion?.(id, path, signal)
    })
    if (!current) throw new Error('Unable to verify active CLI version')
    if (older(version, current)) return current
  }

  /** Return a local confirmation only; opening settings never starts a download or process. */
  async pending(id: CliHarnessId): Promise<Extract<CliInstallPlan, { kind: 'resume' }> | null> {
    if (this.options.timeoutMs === false || !this.options.allowed(id) || this.lifetime.signal.aborted) return null
    const pending = await this.readPending(id)
    if (pending === undefined || !await this.resolvePath(id, pending.relative)) return null
    const token = randomUUID()
    this.resumeTickets.set(id, { build: { pending }, token, expires: Date.now() + TICKET_LIFETIME_MS })
    return { kind: 'resume', version: pending.version, ticket: token }
  }

  /** Resolve an official candidate and issue a short-lived single-use confirmation. */
  async plan(id: CliHarnessId): Promise<CliInstallPlan> {
    if (this.options.timeoutMs === false || !this.options.allowed(id)) throw new Error('CLI installation blocked by local runtime policy')
    const { url, name } = cliChannels[id]
    const host = localPlatform()
    if (host === undefined || (process.platform !== 'win32' && process.getuid?.() === 0)) {
      return { kind: 'manual', url, reason: 'platform' }
    }
    const signal = AbortSignal.any([this.lifetime.signal, AbortSignal.timeout(METADATA_TIMEOUT_MS)])
    const asset = await resolveCliAsset(id, host, signal, this.options.fetcher ?? publicDownload, this.options.pinnedCodex)
    if (asset === undefined) return { kind: 'manual', url, reason: 'platform' }
    const channel = asset.npmMirror?.url === asset.url ? `${name} · npmmirror` : name
    const current = await this.newerSelection(id, asset.version, signal)
    if (current) return { kind: 'older', current, version: asset.version, channel }
    const tar = asset.format === 'archive' ? await systemTar() : undefined
    if (asset.format === 'archive' && tar === undefined) return { kind: 'manual', url, reason: 'extractor' }
    const token = randomUUID()
    this.tickets.set(id, { build: { asset }, ...(tar === undefined ? {} : { tar }), token, expires: Date.now() + TICKET_LIFETIME_MS })
    return { kind: 'install', url, channel, version: asset.version, ticket: token }
  }

  /** Switch the managed path only if the exact confirmed build passes verification. */
  async install(id: CliHarnessId, token: string): Promise<CliInstallResult> {
    if (this.busy) return { status: 'busy' }
    const plan = this.tickets.get(id)
    const ticket = plan?.token === token ? plan : this.resumeTickets.get(id)
    if (this.options.timeoutMs === false || !this.options.allowed(id) || ticket?.token !== token || ticket.expires <= Date.now()) return { status: 'expired' }
    this.tickets.delete(id)
    this.resumeTickets.delete(id)
    this.busy = true
    const signal = AbortSignal.any([this.lifetime.signal, AbortSignal.timeout(this.options.timeoutMs)])
    let candidate: string | undefined
    let marker: string | undefined
    let selected = false
    const { build } = ticket
    const { version } = 'asset' in build ? build.asset : build.pending
    try {
      if (await this.newerSelection(id, version, signal)) return { status: 'older', version }
      const parent = this.directory(id)
      await mkdir(parent, { recursive: true, mode: 0o700 })
      let executable: string | undefined
      if ('pending' in build) {
        const latest = await this.readPending(id)
        if (!latest || latest.relative !== build.pending.relative || latest.digest !== build.pending.digest || latest.version !== version) return { status: 'expired' }
        executable = await this.resolvePath(id, build.pending.relative)
        if (executable === undefined || await fingerprint(id, executable, signal) !== build.pending.digest) return { status: 'version-failed', version }
      } else {
        candidate = await mkdtemp(join(parent, 'candidate-'))
        executable = await stage(id, build.asset, candidate, ticket.tar, {
          signal, fetcher: await this.options.forTransfer?.(signal) ?? this.options.fetcher ?? publicDownload,
          idleMs: this.options.idleMs ?? 20_000, parallelism: this.options.parallelism ?? 6,
          progress: value => { this.transfer = { id, token, value } },
        })
        if (executable === undefined || !(await realpath(executable)).startsWith(`${await realpath(candidate)}${sep}`)) {
          return { status: 'version-failed', version }
        }
      }
      signal.throwIfAborted()
      if (!this.options.allowed(id)) return { status: 'expired' }
      const status = await this.options.verify(id, executable, version, signal)
      signal.throwIfAborted()
      if (status !== 'ready' && status !== 'authentication-required') return { status, version }
      const relative = executable.slice(parent.length + 1).split(sep).join('/')
      if (candidate && id !== 'cursor') await writeFile(join(candidate, 'version'), version, { flag: 'wx', mode: 0o600 })
      const value = status === 'ready' ? relative : { relative, version, digest: await fingerprint(id, executable, signal) }
      marker = join(parent, `marker-${randomUUID()}.json`)
      await writeFile(marker, JSON.stringify(value), { flag: 'wx', mode: 0o600 })
      if (await this.newerSelection(id, version, signal)) return { status: 'older', version }
      signal.throwIfAborted()
      if (!this.options.allowed(id)) return { status: 'expired' }
      await rename(marker, join(parent, status === 'ready' ? 'active.json' : 'pending.json'))
      selected = true
      if (status === 'authentication-required') return { status, version }
      await rm(join(parent, 'pending.json'), { force: true }).catch(error => this.options.logger?.(id, error))
      await this.options.onActivated?.(id).catch(error => this.options.logger?.(id, error))
      return { status: 'ready', version }
    } catch (error) {
      this.options.logger?.(id, error)
      return { status: signal.aborted ? 'timeout' : error instanceof InvalidArtifact ? 'integrity'
        : error instanceof Unavailable ? 'download-failed' : 'install-failed', version }
    } finally {
      this.transfer = undefined
      try {
        if (marker !== undefined) await rm(marker, { force: true })
        if (!selected && candidate !== undefined) await rm(candidate, { recursive: true, force: true })
      } catch (error) {
        this.options.logger?.(id, error)
      } finally { this.busy = false }
    }
  }
}
