import { createHash } from 'node:crypto'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it, vi } from 'vitest'
import { downloadCli, InvalidArtifact } from '../src/cli-download.ts'
import type { CliAsset } from '../src/cli-assets.ts'
import type { CliProgress } from '../src/cli-install-contract.ts'

const prefix = 256 * 1024
const bytes = Uint8Array.from({ length: prefix + 1234 }, (_, i) => i % 251)
const asset: CliAsset = { url: 'https://official.invalid/build', version: '1.2.3', format: 'archive', entries: [],
  sha512: createHash('sha512').update(bytes).digest('hex') }
const mirror = { url: 'https://mirror.invalid/build', cdn: 'https://cdn.invalid/build' }

async function run(fetcher: typeof fetch, source = asset, signal = new AbortController().signal, expected = bytes) {
  const root = await mkdtemp(join(tmpdir(), 'cli-transfer-'))
  const path = join(root, 'archive')
  const progress: CliProgress[] = []
  try {
    await downloadCli(source, path, { signal, fetcher, idleMs: 3000, parallelism: 2, progress: value => progress.push(value) })
    expect((await readFile(path)).equals(expected)).toBe(true)
    return progress
  } finally { await rm(root, { recursive: true, force: true }) }
}

it('writes parallel parts to their requested offsets even when the last part arrives first', async () => {
  const content = new Uint8Array(prefix + 8 * 1024 * 1024 + 10)
  content.fill(1, prefix, content.length - 10)
  content.fill(2, content.length - 10)
  const last = Promise.withResolvers<void>()
  const order: number[] = []
  const progress = await run(async (_, init) => {
    const [start, end] = new Headers(init?.headers).get('range')!.slice(6).split('-').map(Number) as [number, number]
    if (start === prefix) await last.promise
    if (start > prefix) last.resolve()
    order.push(start)
    return new Response(content.slice(start, end + 1), { status: 206,
      headers: { 'content-range': `bytes ${start}-${end}/${content.length}` } })
  }, { ...asset, sha512: createHash('sha512').update(content).digest('hex') }, undefined, content)
  expect(order).toEqual([0, content.length - 10, prefix])
  expect(progress.at(-1)?.received).toBe(content.length)
})

it('resumes a short part at its first missing byte and verifies the assembled file', async () => {
  const ranges: string[] = []
  const progress = await run(async (_, init) => {
    const range = new Headers(init?.headers).get('range')!
    ranges.push(range)
    const [start, end] = range.slice(6).split('-').map(Number) as [number, number]
    return new Response(bytes.slice(start, start === prefix ? start + 42 : end + 1), { status: 206,
      headers: { 'content-range': `bytes ${start}-${end}/${bytes.length}` } })
  })
  expect(ranges).toEqual([`bytes=0-${prefix - 1}`, `bytes=${prefix}-${bytes.length - 1}`, `bytes=${prefix + 42}-${bytes.length - 1}`])
  expect(progress).toContainEqual(expect.objectContaining({ phase: 'retrying', received: prefix + 42 }))
  expect(progress.at(-1)).toMatchObject({ phase: 'verifying', received: bytes.length, total: bytes.length })
})

it('cancels a slow official sample and accepts a complete mirror response without range support', async () => {
  let stopped = false
  const progress = await run(async (url, init) => {
    if (String(url) === mirror.url) return new Response(bytes)
    return new Response(new ReadableStream({ start(controller) {
      controller.enqueue(bytes.slice(0, 1))
      init?.signal?.addEventListener('abort', () => { stopped = true; controller.error(new Error('aborted')) })
    } }))
  }, { ...asset, npmMirror: mirror })
  expect(stopped).toBe(true)
  expect(progress.at(-1)).toMatchObject({ mirror: true, received: bytes.length })
})

it.each([true, false])('restarts as a single file if ranges are refused at the first request: %s', async initial => {
  const ranges: (string | null)[] = []
  await run(async (_, init) => {
    const range = new Headers(init?.headers).get('range')
    ranges.push(range)
    if (!range) return new Response(bytes)
    if (initial) return new Response(null, { status: 416 })
    if (ranges.length === 1) return new Response(bytes.slice(0, prefix), { status: 206,
      headers: { 'content-range': `bytes 0-${prefix - 1}/${bytes.length}` } })
    return new Response(bytes)
  })
  expect(ranges).toHaveLength(initial ? 2 : 3)
  expect(ranges.at(-1)).toBeNull()
})

it('switches to the mirror when the winning source stalls after sampling', async () => {
  const stalled = Promise.withResolvers<void>()
  let requests = 0
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  try {
    const transfer = run(async (url, init) => {
      if (String(url) === mirror.url) return requests < 2 ? new Response(null, { status: 503 }) : new Response(bytes)
      if (++requests === 1) return new Response(bytes)
      return new Promise<Response>((_, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new Error('stalled')))
        stalled.resolve()
      })
    }, { ...asset, npmMirror: mirror })
    await stalled.promise
    await vi.advanceTimersByTimeAsync(3000)
    const progress = await transfer
    expect(progress.some(value => value.phase === 'retrying')).toBe(true)
    expect(progress.at(-1)).toMatchObject({ mirror: true, received: bytes.length })
  } finally { vi.useRealTimers() }
})

it('rejects a mismatched range or digest without retrying invalid content', async () => {
  for (const response of [new Response(bytes, { status: 206, headers: { 'content-range': `bytes 1-${prefix}/${bytes.length}` } }),
    new Response('damaged')]) {
    let calls = 0
    await expect(run(async () => { calls++; return response })).rejects.toBeInstanceOf(InvalidArtifact)
    expect(calls).toBe(1)
  }
})

it('never combines ranges for an unsigned package and stops retrying on disposal', async () => {
  const { sha512, ...unsigned } = asset
  const ranges: (string | null)[] = []
  const controller = new AbortController()
  await expect(run(async (_, init) => {
    ranges.push(new Headers(init?.headers).get('range'))
    controller.abort(new Error('disposed'))
    throw new Error('offline')
  }, unsigned, controller.signal)).rejects.toThrow('disposed')
  expect(ranges).toEqual([null])
})
