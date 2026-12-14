/** Native turns and model probes may overlap, but cannot span a host profile switch. */
export class AccountGate {
  private readers = 0
  private switching = false
  private observe: (() => Promise<void>) | undefined
  private checking: Promise<void> | undefined

  /** Recheck the optional external profile before reusing native state. */
  watch(read: () => Promise<string | undefined>, reset: () => Promise<void>): () => void {
    if (this.observe) throw new Error('Account observer already registered')
    let previous: string | undefined
    const observe = async () => {
      const current = await read()
      if (this.observe !== observe || previous === current) return
      if (this.readers) throw new Error('HARNESS_BUSY')
      await reset()
      previous = current
    }
    this.observe = observe
    return () => { if (this.observe === observe) this.observe = undefined }
  }

  /** Run one operation against the current native profile. */
  async use<T>(work: () => Promise<T>): Promise<T> {
    if (this.switching) throw new Error('HARNESS_BUSY')
    if (this.observe || this.checking) {
      const check = this.checking ??= this.observe!()
      try { await check } finally { if (this.checking === check) this.checking = undefined }
    }
    this.readers++
    try { return await work() } finally { this.readers-- }
  }

  /** Reject a concurrent switch or active turn without cancelling it. */
  async change<T>(work: () => Promise<T>): Promise<T> {
    if (this.readers || this.switching || this.checking) throw new Error('HARNESS_BUSY')
    this.switching = true
    try { return await work() } finally { this.switching = false }
  }
}
