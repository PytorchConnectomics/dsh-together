import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { fetchCliArtifact, localPlatform, resolveCliAsset, type CliPlatform } from '../src/cli-assets.ts'
import { CliInstaller, validateCliArchive } from '../src/cli-install.ts'
import { UnsupportedSystemProxy } from '../src/public-download.ts'

const signal = new AbortController().signal
const digest = Buffer.alloc(64, 0xdc)
const integrity = `sha512-${digest.toString('base64')}`
const win = { platform: 'win32', arch: 'x64', musl: false } as const
const mac = { platform: 'darwin', arch: 'arm64', musl: false } as const

const kimiBase = 'https://cdn.kimi.com/kimi-code'
const kimiVersion = '2.10.1'
const kimiPayload = 'native Kimi fixture'
const kimiChecksum = createHash('sha256').update(kimiPayload).digest('hex')

function kimiFixture(target: string, overrides: { version?: string; filename?: string; checksum?: string; payload?: string } = {}): typeof fetch {
  const filename = `kimi-code-${target}${target.startsWith('win32-') ? '.exe' : ''}`
  const release = `${kimiBase}/binaries/${kimiVersion}`
  return async (request, init) => {
    expect(init?.redirect).toBe('error')
    if (String(request) === `${kimiBase}/latest`) return new Response(`${kimiVersion}\n`)
    if (String(request) === `${release}/manifest.json`) return Response.json({
      version: overrides.version ?? kimiVersion, platforms: { [target]: {
        filename: overrides.filename ?? filename, checksum: overrides.checksum ?? kimiChecksum,
      } },
    })
    expect(String(request)).toBe(`${release}/${filename}`)
    return new Response(overrides.payload ?? kimiPayload)
  }
}

function npmFixture(root: string, name: string, version: string, variant: string, payload?: Buffer): typeof fetch {
  const base = 'https://registry.npmjs.org'
  const url = `${base}/${name}/-/${name.split('/').at(-1)}-${variant}.tgz`
  return async request => {
    const input = String(request)
    if (input === `${base}/${encodeURIComponent(root)}/latest`) return Response.json({ name: root, version })
    if (input === `${base}/${encodeURIComponent(name)}/${variant}`) {
      return Response.json({ name, version: variant, dist: { tarball: url,
        integrity: payload === undefined ? integrity : `sha512-${createHash('sha512').update(payload).digest('base64')}` } })
    }
    if (input === url && payload !== undefined) return new Response(Uint8Array.from(payload))
    return new Response(null, { status: 404 })
  }
}

describe('official CLI distributions', () => {
  it.each(['darwin', 'win32', 'linux'] as const)('pins native Kimi Code binaries and SHA-256 on %s', async platform => {
    for (const arch of ['arm64', 'x64'] as const) {
      const target = `${platform}-${arch}`
      const suffix = platform === 'win32' ? '.exe' : ''
      await expect(resolveCliAsset('kimi', { platform, arch, musl: false }, signal, kimiFixture(target))).resolves.toEqual({
        version: kimiVersion, sha256: kimiChecksum, format: 'executable', entries: [`kimi${suffix}`],
        url: `${kimiBase}/binaries/${kimiVersion}/kimi-code-${target}${suffix}`,
      })
    }
  })

  it('refuses a mismatched Kimi manifest, untrusted filenames, missing digests and unsupported platforms', async () => {
    for (const overrides of [{ version: '1.0.0' }, { filename: '../kimi' }, { filename: 'kimi-code-linux-arm64' }, { checksum: '' }]) {
      await expect(resolveCliAsset('kimi', mac, signal, kimiFixture('darwin-arm64', overrides))).rejects.toThrow()
    }
    await expect(resolveCliAsset('kimi', mac, signal, kimiFixture('linux-x64'))).resolves.toBeUndefined()
    await expect(resolveCliAsset('kimi', { platform: 'linux', arch: 'x64', musl: true }, signal, kimiFixture('linux-x64'))).resolves.toBeUndefined()
  })

  it('does not try a different registry for an unsupported system proxy', async () => {
    let calls = 0
    await expect(resolveCliAsset('codex', win, signal, async () => {
      calls++
      throw new UnsupportedSystemProxy()
    })).rejects.toBeInstanceOf(UnsupportedSystemProxy)
    expect(calls).toBe(1)
  })

  it('requests only the pinned native build for compatibility profiles', async () => {
    const fixture = npmFixture('@openai/codex', '@openai/codex', '9.9.9', '0.153.4-win32-x64')
    const requests: string[] = []
    const build = await resolveCliAsset('codex', win, signal, async (url, init) => {
      requests.push(String(url))
      return fixture(url, init)
    }, '0.153.4')
    expect(requests).toEqual(['https://registry.npmjs.org/%40openai%2Fcodex/0.153.4-win32-x64'])
    expect(build?.version).toBe('0.153.4')
  })

  it('looks up the Grok native tag on the mirror and rejects unsigned releases', async () => {
    const name = '@xai-official/grok-win32-x64'
    const base = 'https://registry.npmmirror.com'
    const version = '0.1.220'
    await expect(resolveCliAsset('grok', win, signal, async url => {
      if (!String(url).startsWith(base)) return new Response(null, { status: 503 })
      if (String(url).endsWith('/latest')) {
        expect(String(url)).toBe(`${base}/${encodeURIComponent(name)}/latest`)
        return Response.json({ name, version })
      }
      return Response.json({ name, version, dist: { integrity, tarball: `${base}/${name}/-/grok-win32-x64-${version}.tgz` } })
    })).rejects.toThrow('signature')
  })

  it('accepts only npm-signed mirror builds and the exact CDN object after an official registry failure', async () => {
    const name = '@openai/codex'
    const version = '0.153.4-win32-x64'
    const tarball = `https://registry.npmmirror.com/${name}/-/codex-${version}.tgz`
    const cdn = `https://cdn.npmmirror.com/packages/%40openai/codex/${version}/codex-${version}.tgz`
    const dist = { tarball, integrity: 'sha512-lMkB43kJZH0VFr+hoXc11qqR7QtQIbkr07ALgj4urKL1osNyUyuy1iXd3Vzz2iCYvBUCSw7I0l/W1cEPGx9euQ==',
      signatures: [{ sig: 'MEYCIQCPTCviquip3joBtWePUcAQ7uXTwP5XCPcQWAlyBZGuFgIhAOB39jiK443Fcf7ingBjtSMrR6Fz2c0kY3MmKv+UsIZG' },
        { sig: 'MEYCIQD1Xzk9yLOJw6hEw5I1gp2yy1Fi8L1r3Q+OUxXFRzYfcAIhALr8b6eU499mvAWwC75ReRZI7NT6q31BMt8OJGXTufU4' }] }
    let target = cdn
    const transport: typeof fetch = async (request, init) => {
      const url = String(request)
      if (url.startsWith('https://registry.npmjs.org/')) throw new TypeError('offline')
      if (url === tarball) {
        expect(init?.redirect).toBe('manual')
        return Response.redirect(target, 302)
      }
      if (url === cdn) return new Response('artifact')
      return Response.json(url.endsWith('/latest') ? { name, version: '0.153.4' } : { name, version, dist })
    }
    const asset = await resolveCliAsset('codex', win, signal, transport)
    if (!asset) throw new Error('expected a signed build')
    expect(await (await fetchCliArtifact(asset, signal, transport)).text()).toBe('artifact')
    target = `${cdn}?other=1`
    await expect(fetchCliArtifact(asset, signal, transport)).rejects.toThrow('redirect')
    dist.integrity = integrity
    await expect(resolveCliAsset('codex', win, signal, transport)).rejects.toThrow('signature')
  })

  it.each([
    ['claude', '@anthropic-ai/claude-code', '@anthropic-ai/claude-code-win32-x64', '1.2.3', 'package/claude.exe'],
    ['codex', '@openai/codex', '@openai/codex', '1.2.3-win32-x64', 'package/vendor/x86_64-pc-windows-msvc/bin/codex.exe'],
    ['copilot', '@github/copilot', '@github/copilot-win32-x64', '1.2.3', 'package/copilot.exe'],
    ['opencode', '@opencode/cli', '@opencode/cli-windows-x64-baseline', '1.2.3', 'package/bin/opencode.exe'],
    ['grok', '@xai-official/grok', '@xai-official/grok-win32-x64', '1.2.3', 'package/bin/grok.exe.br'],
  ] as const)('pins the published Windows %s native package and SHA-512', async (id, root, name, variant, executable) => {
    expect(await resolveCliAsset(id, win, signal, npmFixture(root, name, '1.2.3', variant))).toMatchObject({
      version: '1.2.3', sha512: digest.toString('hex'), entries: expect.arrayContaining([executable]),
    })
  })

  it.each([
    [mac, 'darwin-arm64'],
    [{ platform: 'linux', arch: 'x64', musl: true }, 'linux-x64-musl'],
  ] as const)('selects the Claude Code binary for %s', async (platform, tag) => {
    const root = '@anthropic-ai/claude-code'
    expect(await resolveCliAsset('claude', platform, signal, npmFixture(root, `${root}-${tag}`, '2.1.346', '2.1.346')))
      .toMatchObject({ entries: ['package/claude'], sha512: digest.toString('hex') })
  })

  it('takes only the Cursor build identifier, not executable script content', async () => {
    const macScript = 'DOWNLOAD_URL="https://downloads.cursor.com/lab/2026.11.22-e9042b2/${OS}/${ARCH}/agent-cli-package.tar.gz"'
    const winScript = "$downloadUrl = 'https://downloads.cursor.com/lab/2026.11.22-e9042b2/'"
    expect(await resolveCliAsset('cursor', mac, signal, async () => new Response(macScript)))
      .toMatchObject({ version: '2026.11.22-e9042b2', url: 'https://downloads.cursor.com/lab/2026.11.22-e9042b2/darwin/arm64/agent-cli-package.tar.gz' })
    expect(await resolveCliAsset('cursor', win, signal, async request => {
      expect(String(request)).toBe('https://cursor.com/install?win32=true')
      return new Response(winScript)
    })).toMatchObject({ url: 'https://downloads.cursor.com/lab/2026.11.22-e9042b2/windows/x64/agent-cli-package.zip', entries: ['cursor-agent.cmd', 'agent.cmd'] })
    await expect(resolveCliAsset('cursor', win, signal, async () =>
      new Response(winScript.replace('downloads.cursor.com', 'example.invalid')))).rejects.toThrow('build not found')
  })

  it.each([
    [win, 'windows_amd64', 'windows-x64/cli_windows_x64.exe', 'executable'],
    [mac, 'darwin_arm64', 'darwin-arm/cli_mac_arm64.tar.gz', 'archive'],
    [{ ...win, arch: 'arm64' }, 'windows_arm64', 'windows-arm/cli_windows_arm64.exe', 'executable'],
    [{ platform: 'linux', arch: 'arm64', musl: true }, 'linux_arm64_musl', 'linux-arm-musl/cli_linux_arm64_musl.tar.gz', 'archive'],
  ] as const)('validates the Antigravity platform, version and digest', async (platform, label, path, format) => {
    const manifest = { version: '1.5.20', sha512: digest.toString('hex'),
      url: `https://storage.googleapis.com/antigravity-public/antigravity-cli/1.5.20-12345678/${path}` }
    const asset = await resolveCliAsset('antigravity', platform, signal, async request => {
      expect(String(request)).toMatch(new RegExp(`/manifests/${label}\\.json$`, 'u'))
      return Response.json(manifest)
    })
    expect(asset).toMatchObject({ ...manifest, format })
    await expect(resolveCliAsset('antigravity', platform, signal, async () => Response.json({
      ...manifest, url: manifest.url.replace('antigravity-public', 'untrusted-bucket'),
    }))).rejects.toThrow('Unexpected Antigravity artifact')
  })

  it('rejects archive traversal, links, special files and hidden multiline entries', () => {
    expect(validateCliArchive('./\n./package/\n./package/file\n', 'drwx\ndrwx\n-rwx\n')).toEqual(['', 'package', 'package/file'])
    for (const name of ['/absolute', 'package/../../escape', 'package\\..\\escape', 'C:/escape', 'file\nother']) {
      expect(() => validateCliArchive(`${name}\n`, '-rwx\n')).toThrow('Unsupported CLI archive')
    }
    for (const type of ['l', 'h', 'p', 'c']) {
      expect(() => validateCliArchive('package/file\n', `${type}rwx\n`)).toThrow('Unsupported CLI archive')
    }
  })
})

it.skipIf(!localPlatform() || localPlatform()?.musl || process.getuid?.() === 0)(
  'checks Kimi bytes before making a native executable available for verification and activation', async () => {
    const root = await mkdtemp(join(tmpdir(), 'together-kimi-'))
    const overrides = { payload: kimiPayload }
    let verified = 0
    const installer = new CliInstaller({ root, timeoutMs: 10_000, allowed: id => id === 'kimi',
      fetcher: kimiFixture(`${process.platform}-${process.arch}`, overrides),
      async verify(id, path, version) {
        expect([id, version]).toEqual(['kimi', kimiVersion])
        expect(path.endsWith(process.platform === 'win32' ? 'kimi.exe' : 'kimi')).toBe(true)
        if (process.platform !== 'win32') expect((await stat(path)).mode & 0o777).toBe(0o700)
        expect(await readFile(path, 'utf8')).toBe(kimiPayload)
        verified++
        return 'ready'
      },
    })
    const install = async () => {
      const plan = await installer.plan('kimi')
      if (plan.kind !== 'install') throw new Error('Expected a native Kimi install plan')
      return installer.install('kimi', plan.ticket)
    }
    try {
      expect(await install()).toEqual({ status: 'ready', version: kimiVersion })
      const selected = await installer.selected('kimi')
      expect(selected).toBeDefined()
      overrides.payload = 'corrupt'
      expect(await install()).toMatchObject({ status: 'integrity' })
      expect(verified).toBe(1)
      expect(await installer.selected('kimi')).toBe(selected)
    } finally { await rm(root, { recursive: true, force: true }) }
  },
)

it.skipIf(!['darwin', 'linux'].includes(process.platform) || !['x64', 'arm64'].includes(process.arch) || process.getuid?.() === 0)(
  'selects only a confirmed, verified candidate and retains the original on failures', async () => {
    const root = await mkdtemp(join(tmpdir(), 'together-cli-test-'))
    try {
      const pack = join(root, 'package')
      const filename = join(pack, 'copilot')
      const tgz = join(root, 'artifact.tgz')
      await mkdir(pack)
      await writeFile(filename, 'fixture binary', { mode: 0o700 })
      execFileSync('/usr/bin/tar', ['-czf', tgz, '-C', root, 'package'])
      const file = await readFile(tgz)
      const host: CliPlatform = { platform: process.platform === 'linux' ? 'linux' : 'darwin', arch: process.arch === 'x64' ? 'x64' : 'arm64', musl: false }
      const name = `@github/copilot-${host.platform}-${host.arch}`
      let version = '1.2.3'
      let verified = true
      let needsAccount = false
      let damaged = false
      let allow = true
      let calls = 0
      let duringVerification: (() => Promise<void>) | undefined
      const installer = new CliInstaller({ root: join(root, 'versions'), timeoutMs: 10_000, allowed: () => allow,
        installedVersion: async () => '1.2.3',
        fetcher: async (request, init) => damaged && String(request).endsWith('.tgz') ? new Response('corrupt')
          : npmFixture('@github/copilot', name, version, version, file)(request, init),
        async verify(id, path, expected) {
          calls++
          expect(id).toBe('copilot')
          expect(await readFile(path, 'utf8')).toBe('fixture binary')
          expect(expected).toBe(version)
          await duringVerification?.()
          return needsAccount ? 'authentication-required' : verified ? 'ready' : 'protocol-failed'
        },
      })
      const plan = async () => {
        const p = await installer.plan('copilot')
        if (p.kind !== 'install') throw new Error('expected an install plan')
        return p
      }
      const first = await plan()
      expect(await installer.install('grok', first.ticket)).toEqual({ status: 'expired' })
      expect(await installer.selected('copilot')).toBeUndefined()
      const pending = installer.install('copilot', first.ticket)
      expect(await installer.install('copilot', first.ticket)).toEqual({ status: 'busy' })
      expect(await pending).toEqual({ status: 'ready', version })
      const selected = await installer.selected('copilot')
      expect(selected).toMatch(/candidate-/u)
      expect(await installer.install('copilot', first.ticket)).toEqual({ status: 'expired' })
      const receipt = join(selected!, '..', '..', '..', 'version')
      const previous = await plan()
      await writeFile(receipt, '1.10.0')
      expect(await installer.install('copilot', previous.ticket)).toEqual({ status: 'older', version })
      version = '1.1.100'
      expect(await installer.plan('copilot')).toEqual({ kind: 'older', current: '1.10.0', version, channel: 'npm · @github/copilot' })
      await rm(receipt)
      expect(await installer.plan('copilot')).toMatchObject({ kind: 'older', current: '1.2.3', version })
      expect(await installer.selected('copilot')).toBe(selected)
      await writeFile(receipt, '1.2.3')
      version = '1.2.4'
      verified = false
      expect(await installer.install('copilot', (await plan()).ticket)).toEqual({ status: 'protocol-failed', version })
      expect(await installer.selected('copilot')).toBe(selected)
      damaged = true
      expect(await installer.install('copilot', (await plan()).ticket)).toEqual({ status: 'integrity', version })
      expect(calls).toBe(2)
      damaged = false
      verified = true
      const competing = await plan()
      duringVerification = async () => {
        expect(installer.progress('copilot', competing.ticket)).toMatchObject({ phase: 'verifying', received: file.length })
        expect(installer.progress('copilot', previous.ticket)).toBeNull()
        expect(installer.progress('grok', competing.ticket)).toBeNull()
        await writeFile(receipt, '3.0.0')
      }
      expect(await installer.install('copilot', competing.ticket)).toEqual({ status: 'older', version })
      expect(installer.progress('copilot', competing.ticket)).toBeNull()
      expect(await installer.selected('copilot')).toBe(selected)
      duringVerification = undefined
      await writeFile(receipt, '1.2.3')
      needsAccount = true
      expect(await installer.install('copilot', (await plan()).ticket)).toEqual({ status: 'authentication-required', version })
      expect(await installer.selected('copilot')).toBe(selected)
      const parent = join(root, 'versions', 'copilot')
      const { relative } = JSON.parse(await readFile(join(parent, 'pending.json'), 'utf8'))
      await writeFile(receipt, '2.0.0')
      expect(await installer.install('copilot', (await installer.pending('copilot'))!.ticket)).toEqual({ status: 'older', version })
      await writeFile(receipt, '1.2.3')
      const resume = await installer.pending('copilot')
      await writeFile(join(parent, relative), 'changed')
      expect(await installer.install('copilot', resume!.ticket)).toEqual({ status: 'version-failed', version })
      expect(await installer.install('copilot', resume!.ticket)).toEqual({ status: 'expired' })
      expect(await installer.selected('copilot')).toBe(selected)
      await writeFile(join(parent, relative), 'fixture binary')
      const reopened = new CliInstaller({ root: join(root, 'versions'), timeoutMs: 10_000, allowed: () => allow,
        fetcher: async () => { throw new Error('no network') }, async verify(_id, file, expected) {
          expect(await readFile(file, 'utf8')).toBe('fixture binary')
          expect(expected).toBe(version)
          return 'ready'
        } })
      const retry = await reopened.pending('copilot')
      expect(retry?.version).toBe(version)
      expect(await reopened.install('copilot', retry!.ticket)).toEqual({ status: 'ready', version })
      expect(await reopened.install('copilot', retry!.ticket)).toEqual({ status: 'expired' })
      expect(await reopened.pending('copilot')).toBeNull()
      const updated = await reopened.selected('copilot')
      expect(updated).not.toBe(selected)
      reopened.dispose()
      const last = await plan()
      allow = false
      expect(await installer.install('copilot', last.ticket)).toEqual({ status: 'expired' })
      expect(await installer.selected('copilot')).toBe(updated)
      installer.dispose()
    } finally { await rm(root, { recursive: true, force: true }) }
  },
)
