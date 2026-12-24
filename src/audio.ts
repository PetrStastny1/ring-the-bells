// Synthesised sound: a click when a domino stands, a clack per fall, a brass bell, a short win chime.
let ctx: AudioContext | null = null
let master: GainNode | null = null
let enabled = true

export function setSound(on: boolean): void {
  enabled = on
}

/** Must be called from a user gesture (browsers start audio only then). */
export function unlockAudio(): void {
  if (ctx) {
    void ctx.resume()
    return
  }
  try {
    ctx = new AudioContext()
    master = ctx.createGain()
    master.gain.value = 0.7
    master.connect(ctx.destination)
  } catch {
    ctx = null
  }
}

function noiseBurst(at: number, dur: number, freq: number, q: number, gain: number): void {
  if (!ctx || !master) return
  const len = Math.ceil(ctx.sampleRate * dur)
  const buf = ctx.createBuffer(1, len, ctx.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3)
  const src = ctx.createBufferSource()
  src.buffer = buf
  const f = ctx.createBiquadFilter()
  f.type = 'bandpass'
  f.frequency.value = freq
  f.Q.value = q
  const g = ctx.createGain()
  g.gain.value = gain
  src.connect(f).connect(g).connect(master)
  src.start(at)
}

export function place(): void {
  if (!enabled || !ctx) return
  noiseBurst(ctx.currentTime, 0.04, 3200 + Math.random() * 600, 3, 0.5)
}

export function clack(delay = 0): void {
  if (!enabled || !ctx) return
  noiseBurst(ctx.currentTime + delay, 0.06, 1800 + Math.random() * 900, 4, 0.55)
}

export function bell(delay = 0, pitch = 1): void {
  if (!enabled || !ctx || !master) return
  const t = ctx.currentTime + delay
  // Inharmonic partials of a small brass bell.
  const parts: [number, number, number][] = [
    [1, 0.35, 2.4],
    [2.0, 0.18, 1.6],
    [2.76, 0.14, 1.1],
    [5.4, 0.07, 0.6],
    [0.5, 0.08, 2.8],
  ]
  for (const [m, a, d] of parts) {
    const o = ctx.createOscillator()
    o.frequency.value = 880 * pitch * m
    const g = ctx.createGain()
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(a, t + 0.004)
    g.gain.exponentialRampToValueAtTime(0.0001, t + d)
    o.connect(g).connect(master)
    o.start(t)
    o.stop(t + d + 0.05)
  }
}

export function win(): void {
  if (!enabled || !ctx) return
  ;[1, 1.26, 1.5, 2].forEach((p, i) => bell(0.12 * i, p * 0.75))
}

export function nope(): void {
  if (!enabled || !ctx || !master) return
  const t = ctx.currentTime
  const o = ctx.createOscillator()
  o.type = 'triangle'
  o.frequency.setValueAtTime(220, t)
  o.frequency.exponentialRampToValueAtTime(140, t + 0.18)
  const g = ctx.createGain()
  g.gain.setValueAtTime(0.25, t)
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2)
  o.connect(g).connect(master)
  o.start(t)
  o.stop(t + 0.22)
}
