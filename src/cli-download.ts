/** Bounded transfers for one confirmed release. Only digest-pinned files may combine ranges. */
import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { open } from 'node:fs/promises'
import { fetchCliArtifact, RangeRejected, Unavailable, type CliAsset } from './cli-assets.ts'
import type { CliProgress } from './cli-install-contract.ts'

export const MAX_DOWNLOAD_BYTES = 512 * 1024 * 1024
const SAMPLE = 256 * 1024
const PART = 8 * 1024 * 1024
export class InvalidArtifact extends Error {}

interface Transfer {
  signal: AbortSignal
  fetcher: typeof fetch
  idleMs: number
  parallelism: number
  progress: (value: CliProgress) => void
}

/** A trickle must not hold a second, faster source back indefinitely. */
async function receive(asset: CliAsset, transfer: Transfer, start: number, end: number | undefined,
  total: number | undefined, consume: (bytes: Uint8Array, size?: number) => Promise<void>, sample = false) {
  const idle = new AbortController()
  const signal = AbortSignal.any([transfer.signal, idle.signal])
  const timer = setTimeout(() => idle.abort(), transfer.idleMs)
  let response: Response | undefined
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined
  try {
    const range = end === undefined ? undefined : `bytes=${start}-${end}`
    response = await fetchCliArtifact(asset, signal, transfer.fetcher, range).catch(error => {
      if (!(error instanceof RangeRejected) || start !== 0) throw error
      return fetchCliArtifact(asset, signal, transfer.fetcher)
    })
    if (!response.body || ![200, 206].includes(response.status)) throw new Unavailable('Missing CLI payload')
    const partial = response.status === 206
    const length = response.headers.get('content-length')
    let size = length === null ? undefined : Number(length)
    if (partial) {
      const match = /^bytes (\d+)-(\d+)\/(\d+)$/u.exec(response.headers.get('content-range') ?? '')
      if (!match || end === undefined || Number(match[1]) !== start || Number(match[2]) !== Math.min(end, Number(match[3]) - 1)
        || Number(match[2]) < start || (total !== undefined && total !== Number(match[3]))) throw new InvalidArtifact('Unexpected byte range')
      size = Number(match[3])
    } else if (total !== undefined) throw new RangeRejected('Server stopped honoring ranges')
    if (size !== undefined && (!Number.isSafeInteger(size) || size <= 0 || size > MAX_DOWNLOAD_BYTES)) throw new InvalidArtifact('Invalid CLI size')
    const limit = partial ? Math.min(size!, end! + 1) : size
    let position = start
    let checkpoint = start
    reader = response.body.getReader()
    for (;;) {
      const chunk = await reader.read().catch(error => { throw new Unavailable('Interrupted CLI download', { cause: error }) })
      signal.throwIfAborted()
      if (chunk.done) break
      position += chunk.value.length
      if (position > (limit ?? MAX_DOWNLOAD_BYTES)) throw new InvalidArtifact('Oversized CLI response')
      if (sample && position >= SAMPLE) return { partial, size }
      await consume(chunk.value, size)
      if (position - checkpoint >= (asset.npmMirror ? SAMPLE : 1)) {
        checkpoint = position
        timer.refresh()
      }
    }
    if (position === start || (limit !== undefined && position !== limit)) throw new Unavailable('Incomplete CLI transfer')
    return { partial, size }
  } catch (error) {
    transfer.signal.throwIfAborted()
    if (idle.signal.aborted) throw new Unavailable('CLI download stalled', { cause: error })
    throw error
  } finally {
    clearTimeout(timer)
    await (reader ?? response?.body)?.cancel().catch(() => undefined)
  }
}

/** Race equal prefixes of the same pinned npm tarball, not two independent latest tags. */
async function sources(asset: CliAsset, transfer: Transfer) {
  if (!asset.sha512 || !asset.npmMirror || asset.url === asset.npmMirror.url) return [asset]
  const choices = [asset, { ...asset, url: asset.npmMirror.url }]
  const stop = new AbortController()
  const signal = AbortSignal.any([transfer.signal, stop.signal])
  const checks = choices.map(async source => {
    await receive(source, { ...transfer, signal }, 0, SAMPLE - 1, undefined, async () => {}, true)
    return source
  })
  try {
    const first = await Promise.any(checks)
    return [first, ...choices.filter(item => item !== first)]
  } catch (error) {
    transfer.signal.throwIfAborted()
    if (error instanceof AggregateError) throw error.errors.find(e => !(e instanceof Unavailable)) ?? error.errors[0]
    throw error
  } finally {
    stop.abort()
    await Promise.allSettled(checks)
  }
}

/**
 * @param asset - Release and digest bound to the confirmation ticket.
 * @param destination - New file in the private candidate directory.
 * @param transfer - Caller-owned deadline, transport and progress sink.
 * @returns Only after all writers close and the complete file passes its published digest.
 */
export async function downloadCli(asset: CliAsset, destination: string, transfer: Transfer): Promise<void> {
  const digest = asset.sha512 ?? asset.sha256
  const choices = await sources(asset, transfer)
  const file = await open(destination, 'wx', 0o600)
  let current = asset
  let received = 0
  let total: number | undefined
  const report = (phase: CliProgress['phase']) => transfer.progress({ phase, received, total, mirror: current.url === asset.npmMirror?.url })
  const stop = new AbortController()
  const workerSignal = AbortSignal.any([transfer.signal, stop.signal])
  const part = async (start: number, end?: number, expected?: number) => {
    const signal = expected === undefined ? transfer.signal : workerSignal
    let position = start
    for (let attempt = 0; ; attempt++) {
      signal.throwIfAborted()
      const source = choices[0]!
      try {
        const result = await receive(source, { ...transfer, signal }, position, end, expected, async (bytes, size) => {
          total = size
          let offset = 0
          while (offset < bytes.length) {
            const { bytesWritten } = await file.write(bytes, offset, bytes.length - offset, position)
            if (!bytesWritten) throw new Error('Short CLI write')
            offset += bytesWritten
            position += bytesWritten
            received += bytesWritten
          }
          current = source
          report('downloading')
        })
        return result.partial ? result.size : undefined
      } catch (error) {
        if (!(error instanceof Unavailable) || error instanceof RangeRejected || attempt >= 2 || signal.aborted) throw error
        if (choices.length > 1 && choices[0] === source) choices.reverse()
        if (expected === undefined) {
          await file.truncate(0)
          position = received = 0
          total = undefined
        } else if (position === end! + 1) return expected
        report('retrying')
      }
    }
  }
  try {
    const size = await part(0, digest === undefined ? undefined : SAMPLE - 1)
    if (size !== undefined && size > SAMPLE) {
      let next = SAMPLE
      const workers = Array.from({ length: transfer.parallelism }, async () => {
        while (next < size) {
          const start = next
          next += PART
          await part(start, Math.min(next, size) - 1, size)
        }
      })
      try { await Promise.all(workers) }
      catch (error) {
        stop.abort()
        await Promise.allSettled(workers)
        if (!(error instanceof RangeRejected)) throw error
        await file.truncate(0)
        received = 0
        total = undefined
        report('retrying')
        await part(0)
      }
    }
  } finally { await file.close() }
  transfer.signal.throwIfAborted()
  report('verifying')
  if (digest !== undefined) {
    const hash = createHash(asset.sha512 === undefined ? 'sha256' : 'sha512')
    for await (const chunk of createReadStream(destination, { signal: transfer.signal })) hash.update(chunk)
    if (hash.digest('hex') !== digest) throw new InvalidArtifact('CLI digest mismatch')
  }
}
