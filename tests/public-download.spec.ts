import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it, vi } from 'vitest'
import { createDownloadNetwork, checkDownloadSources, bypassSystemProxy, parseSystemProxy } from '../src/public-download.ts'
import { localPlatform } from '../src/cli-assets.ts'

it('reads macOS HTTPS proxies and exceptions without treating HTTP alone as HTTPS', () => {
  const text = 'ExceptionsList : <array> {\n 0 : *.example.org\n 1 : localhost\n}\n HTTPSEnable : 1\n HTTPSProxy : 127.0.0.1\n HTTPSPort : 7890'
  expect(parseSystemProxy('darwin', text)).toEqual({ server: 'http://127.0.0.1:7890', exceptions: ['*.example.org', 'localhost'] })
  expect(parseSystemProxy('darwin', 'HTTPEnable : 1\nHTTPProxy : 127.0.0.1\nHTTPPort : 7890').server).toBeUndefined()
  expect(parseSystemProxy('darwin', 'ProxyAutoConfigEnable : 1').unsupported).toBe(true)
})

it('reads Windows fixed or per-protocol proxy settings, not scripts or credentials', () => {
  const parse = (ProxyServer: string) => parseSystemProxy('win32', JSON.stringify({ ProxyEnable: 1, ProxyServer, ProxyOverride: '*.example.org;<local>' }))
  expect(parse('proxy:5000').server).toBe('http://proxy:5000')
  expect(parse('http=other:80;https=127.0.0.1:7890')).toEqual({ server: 'http://127.0.0.1:7890', exceptions: ['*.example.org', '<local>'] })
  for (const value of ['socks=localhost:8000', 'proxy:65536', 'user:password@localhost:8080']) expect(parse(value).unsupported).toBe(true)
  expect(parseSystemProxy('win32', '{"AutoConfigURL":"http://example.org/script"}').unsupported).toBe(true)
})

it('does not override host proxies, NO_PROXY or local addresses', () => {
  for (const key of ['https_proxy', 'HTTP_PROXY', 'ALL_PROXY']) expect(bypassSystemProxy('example.org', { [key]: 'http://explicit' }, [])).toBe(true)
  expect(bypassSystemProxy('registry.npmjs.org', { no_proxy: '.npmjs.org:443' }, [])).toBe(true)
  expect(bypassSystemProxy('example.org', {}, ['*.example.org'])).toBe(true)
  expect(bypassSystemProxy('notexample.org', {}, ['*.example.org'])).toBe(false)
  expect(bypassSystemProxy('127.0.0.1', {}, [])).toBe(true)
})

it('keeps each public endpoint independent and does not send cookies or follow redirects', async () => {
  const platform = localPlatform()
  const requests: string[] = []
  const result = await checkDownloadSources(async (input, init) => {
    const host = new URL(String(input)).hostname
    requests.push(`${init?.method ?? 'GET'} ${host} ${init?.credentials} ${init?.redirect}`)
    if (host === 'cursor.com') return new Response(process.platform === 'win32'
      ? "$downloadUrl = 'https://downloads.cursor.com/lab/2026.11.22-e9042b2/'"
      : 'DOWNLOAD_URL="https://downloads.cursor.com/lab/2026.11.22-e9042b2/${OS}/${ARCH}/agent-cli-package.tar.gz"')
    if (host.endsWith('.run.app')) {
      const os = platform?.platform === 'win32' ? 'windows' : platform?.platform
      const build = `${os}-${platform?.arch === 'x64' ? 'x64' : 'arm'}${platform?.musl ? '-musl' : ''}`
      return Response.json({ version: '1.6.0', sha512: 'a'.repeat(128),
        url: `https://storage.googleapis.com/antigravity-public/antigravity-cli/1.6.0-123/${build}/cli_test.${os === 'windows' ? 'exe' : 'tar.gz'}` })
    }
    if (platform && host === 'cdn.kimi.com') {
      const target = `${platform.platform}-${platform.arch}`
      const filename = `kimi-code-${target}${platform.platform === 'win32' ? '.exe' : ''}`
      const path = new URL(String(input)).pathname
      if (path === '/kimi-code/latest') return new Response('2.10.1')
      if (path === '/kimi-code/binaries/2.10.1/manifest.json') return Response.json({
        version: '2.10.1', platforms: { [target]: { filename, checksum: 'b'.repeat(64) } },
      })
      if (path === `/kimi-code/binaries/2.10.1/${filename}` && init?.method === 'HEAD') return new Response(null)
    }
    if (host === 'api.github.com') throw new Error('offline')
    return new Response(null, { status: ['registry.npmmirror.com', 'storage.googleapis.com'].includes(host) ? 200 : 503 })
  }, 1000)
  expect(result).toEqual({ github: false, npm: false, mirror: true, cursor: false, antigravity: !!platform, kimi: !!platform && !platform.musl })
  expect(requests.every(item => item.endsWith(' omit error'))).toBe(true)
  if (platform && !platform.musl) {
    expect(requests).toContain('HEAD downloads.cursor.com omit error')
    expect(requests).toContain('HEAD cdn.kimi.com omit error')
  }
  if (platform) expect(requests).toContain('HEAD storage.googleapis.com omit error')
})

it('defaults to automatic discovery without a settings file and reopens a saved choice', async () => {
  const root = await mkdtemp(join(tmpdir(), 'together-proxy-'))
  try {
    vi.stubEnv('HTTPS_PROXY', 'http://127.0.0.1:7890')
    const network = createDownloadNetwork(root, 1000)
    expect(await network.handle({ action: 'status' })).toEqual({ choice: { mode: 'auto' }, proxy: 'host' })
    await network.handle({ action: 'save', choice: { mode: 'direct' } })
    expect(await createDownloadNetwork(root, 1000).handle({ action: 'status' })).toEqual({ choice: { mode: 'direct' }, proxy: 'direct' })
  } finally {
    vi.unstubAllEnvs()
    await rm(root, { recursive: true, force: true })
  }
})
