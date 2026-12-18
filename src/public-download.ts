/** Per-request proxy selection for public release files, never native agent traffic. */
import { execFile } from 'node:child_process'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { join, win32 } from 'node:path'
import { promisify } from 'node:util'
import { z } from 'zod'
import { localPlatform, resolveCliAsset } from './cli-assets.ts'
import { UnsupportedSystemProxy } from './proxy-error.ts'
import { proxyChoice, type DownloadReport, type ProxyChoice, type downloadSettingsRequest } from './download-settings.ts'

type SystemProxy = { server?: string; exceptions: string[]; unsupported?: true }
export { UnsupportedSystemProxy }
const windowsSettings = z.object({ ProxyEnable: z.number().nullish(), ProxyServer: z.string().nullish(),
  ProxyOverride: z.string().nullish(), AutoConfigURL: z.string().nullish() })

/** Parse fixed HTTP CONNECT settings for HTTPS targets. Do not run PAC scripts. */
export function parseSystemProxy(platform: 'darwin' | 'win32', text: string): SystemProxy {
  let value: string | undefined
  let exceptions: string[]
  if (platform === 'win32') {
    const data = windowsSettings.parse(JSON.parse(text))
    exceptions = data.ProxyOverride?.split(';') ?? []
    if (data.AutoConfigURL) return { unsupported: true, exceptions }
    if (!data.ProxyEnable) return { exceptions }
    const raw = data.ProxyServer ?? ''
    value = raw.includes('=') ? raw.split(';').find(item => /^\s*https=/iu.test(item))?.split('=')[1] : raw
    if (!value && /socks=/iu.test(raw)) return { unsupported: true, exceptions }
  } else {
    const fields = new Map(Array.from(text.matchAll(/^\s*(\w+)\s*:\s*(.+)$/gmu), match => [match[1], match[2]?.trim()]))
    exceptions = Array.from(text.match(/ExceptionsList\s*:\s*<array>\s*\{([^}]*)\}/u)?.[1]?.matchAll(/\d+\s*:\s*(\S+)/gu) ?? [], match => match[1] ?? '')
    if (fields.get('ProxyAutoConfigEnable') === '1' || fields.get('ProxyAutoDiscoveryEnable') === '1') return { unsupported: true, exceptions }
    if (fields.get('HTTPSEnable') === '1') value = `${fields.get('HTTPSProxy') ?? ''}:${fields.get('HTTPSPort') ?? ''}`
    else if (fields.get('SOCKSEnable') === '1') return { unsupported: true, exceptions }
  }
  if (value === undefined) return { exceptions }
  const address = /^(?:http:\/\/)?(\[[a-f\d:]+\]|[\w.-]+):(\d{1,5})$/iu.exec(value.trim())
  if (!address || !Number(address[2]) || Number(address[2]) > 65535) return { unsupported: true, exceptions }
  return { server: new URL(`http://${address[1]}:${address[2]}`).origin, exceptions }
}

/** Respect explicit host settings and domain exclusions before consulting the system proxy. */
export function bypassSystemProxy(host: string, env: NodeJS.ProcessEnv, exceptions: string[]): boolean {
  if (Object.entries(env).some(([key, value]) => /^(?:https?|all)_proxy$/iu.test(key) && value?.trim())) return true
  const exclusions = [env.NO_PROXY, env.no_proxy, ...exceptions].join(',').toLowerCase().split(/[,\s]+/u)
  return ['localhost', '127.0.0.1', '[::1]'].includes(host) || exclusions.some(item => {
    const suffix = item.replace(/^\*?\./u, '').replace(/:443$/u, '')
    return item === '*' || (suffix !== '' && (host === suffix || host.endsWith(`.${suffix}`)))
  })
}

async function systemProxy(signal: AbortSignal | null | undefined) {
  const platform = process.platform
  if (platform !== 'darwin' && platform !== 'win32') return
  const root = process.env.SystemRoot ?? process.env.WINDIR ?? ''
  if (platform === 'win32' && !/^[a-z]:[\\/]/iu.test(root)) return
  const file = platform === 'darwin' ? '/usr/sbin/scutil' : win32.join(root, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
  const args = platform === 'darwin' ? ['--proxy'] : ['-NoProfile', '-NonInteractive', '-Command',
    "Get-ItemProperty -LiteralPath 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings' | Select-Object ProxyEnable,ProxyServer,ProxyOverride,AutoConfigURL | ConvertTo-Json -Compress"]
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => /^(?:systemroot|windir|temp|tmp)$/iu.test(key)))
  const { stdout } = await promisify(execFile)(file, args, { encoding: 'utf8', windowsHide: true, timeout: 2500,
    maxBuffer: 65536, env, cwd: platform === 'win32' ? root : '/', ...(signal ? { signal } : {}) })
  return parseSystemProxy(platform, stdout)
}

/** Only explicit overrides replace the Host's default dispatcher. */
function transport(choice: ProxyChoice, scope?: AbortSignal): typeof fetch {
  // A transfer may make dozens of requests. Resolve the OS proxy once, independently of any one range's cancellation.
  let discovery: ReturnType<typeof systemProxy> | undefined
  const settingsFor = (signal: AbortSignal | null | undefined) => scope
    ? discovery ??= systemProxy(scope).catch(error => { discovery = undefined; throw error })
    : systemProxy(signal)
  return async (input, init) => {
    const { hostname, protocol } = new URL(input instanceof Request ? input.url : input.toString())
    if (protocol !== 'https:' || (choice.mode === 'auto' && bypassSystemProxy(hostname, process.env, []))) return fetch(input, init)
    const settings = choice.mode === 'auto' || choice.mode === 'system' ? await settingsFor(init?.signal) : undefined
    const bypass = bypassSystemProxy(hostname, { NO_PROXY: process.env.NO_PROXY, no_proxy: process.env.no_proxy }, settings?.exceptions ?? [])
    if (!bypass && settings?.unsupported) throw new UnsupportedSystemProxy('Configure an explicit HTTP proxy in DSH')
    const server = bypass ? undefined : choice.mode === 'manual' ? choice.address : settings?.server
    if (!server && choice.mode === 'auto') return fetch(input, init)
    const { Agent, ProxyAgent } = await import('undici')
    const dispatcher = server ? new ProxyAgent(server) : new Agent()
    const options = { ...init, dispatcher }
    try { return await fetch(input, options) }
    finally { void dispatcher.close().catch(() => undefined) }
  }
}

export const publicDownload = transport({ mode: 'auto' })

async function proxyStatus(choice: ProxyChoice): Promise<DownloadReport['proxy']> {
  if (choice.mode === 'manual' || choice.mode === 'direct') return choice.mode
  if (choice.mode === 'auto' && Object.entries(process.env).some(([k, v]) => /^(?:https?|all)_proxy$/iu.test(k) && v?.trim())) return 'host'
  try {
    const settings = await systemProxy(undefined)
    return settings?.unsupported ? 'unsupported' : settings?.server ? 'system' : 'none'
  } catch (error) { void error; return 'unknown' }
}

/** Resolve vendor files from fixed manifests; probe headers without downloading the installers. */
export async function checkDownloadSources(fetcher: typeof fetch, timeoutMs: number) {
  const signal = AbortSignal.timeout(timeoutMs)
  const probe = async (url: string) => {
    try {
      const response = await fetcher(url, { method: 'HEAD', redirect: 'error', credentials: 'omit', signal })
      return response.ok
    } catch (error) { void error; return false }
  }
  const host = localPlatform()
  const vendor = async (id: 'cursor' | 'antigravity' | 'kimi') => {
    if (!host) return false
    try {
      const asset = await resolveCliAsset(id, host, signal, fetcher)
      return asset !== undefined && await probe(asset.url)
    } catch (error) { void error; return false }
  }
  const [npm, mirror, github, cursor, antigravity, kimi] = await Promise.all([probe('https://registry.npmjs.org/@openai%2Fcodex'),
    probe('https://registry.npmmirror.com/@openai%2Fcodex'), probe('https://api.github.com/'), vendor('cursor'), vendor('antigravity'), vendor('kimi')])
  return { npm, mirror, github, cursor, antigravity, kimi }
}

/** Share one profile's policy across downloads, update checks and diagnostics. */
export function createDownloadNetwork(root: string, timeoutMs: number) {
  const file = join(root, 'download-proxy.json')
  const read = async (): Promise<ProxyChoice> => {
    try { return proxyChoice.parse(JSON.parse(await readFile(file, 'utf8'))) }
    catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return { mode: 'auto' }
      throw error
    }
  }
  const fetcher: typeof fetch = async (input, init) => transport(await read())(input, init)
  let checking: Promise<DownloadReport> | undefined
  const report = async (check: boolean): Promise<DownloadReport> => {
    const choice = await read()
    const proxy = await proxyStatus(choice)
    return { choice, proxy, ...(check ? { checks: await checkDownloadSources(transport(choice), timeoutMs) } : {}) }
  }
  return { fetcher, async forTransfer(signal: AbortSignal) { return transport(await read(), signal) },
    async handle(request: z.infer<typeof downloadSettingsRequest>) {
    if (request.action === 'check') return checking ??= report(true).finally(() => { checking = undefined })
    if (request.action === 'save') {
      await mkdir(root, { recursive: true })
      const temp = `${file}.${randomUUID()}`
      try {
        await writeFile(temp, JSON.stringify(request.choice), { mode: 0o600, flag: 'wx' })
        await rename(temp, file)
      } finally { await rm(temp, { force: true }) }
    }
    return report(false)
  } }
}
