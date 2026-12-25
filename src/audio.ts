// Sound: recorded CC0 samples (Kenney wood impacts for the dominoes, OpenGameArt bells) and two looping tunes
// (MintoDog's Cozy Puzzle, menu and play) with win and fail jingles. The samples load after the first touch; until
// they arrive a short synthesised stand-in plays. Everything runs through one master gain (muted for ads and when
// sound is off) with a separate music bus, and the whole context stops while the page is hidden.
let ctx: AudioContext | null = null
let master: GainNode | null = null
let sfx: GainNode | null = null
let musicBus: GainNode | null = null
let enabled = true
let musicOn = true
let hidden = false

type Name = 'clack0' | 'clack1' | 'clack2' | 'clack3' | 'clack4' | 'thud' | 'bell' | 'star' | 'win' | 'fail' | 'menu' | 'play'
const NAMES: Name[] = ['clack0', 'clack1', 'clack2', 'clack3', 'clack4', 'thud', 'bell', 'star', 'win', 'fail', 'menu', 'play']
const buffers = new Map<Name, AudioBuffer>()
let loading = false

export type MusicMode = 'menu' | 'play' | 'off'
let wanted: MusicMode = 'off'
let playing: { mode: MusicMode; src: AudioBufferSourceNode; gain: GainNode } | null = null

function applyGains(): void {
  if (!ctx || !master || !musicBus) return
  const t = ctx.currentTime
  master.gain.setTargetAtTime(enabled ? 0.8 : 0, t, 0.03)
  musicBus.gain.setTargetAtTime(musicOn ? 0.42 : 0, t, 0.08)
}

/** All sound on or off (the setting, a portal's forced mute, or an ad playing). */
export function setSound(on: boolean): void {
  enabled = on
  applyGains()
}

/** Music on or off (its own setting; effects keep playing). */
export function setMusic(on: boolean): void {
  musicOn = on
  applyGains()
}

/** The page went to the background or came back: the whole context stops, music included, on every screen. */
export function setHidden(h: boolean): void {
  hidden = h
  if (!ctx) return
  if (h) void ctx.suspend()
  else void ctx.resume()
}

async function load(): Promise<void> {
  if (loading || !ctx) return
  loading = true
  const base = import.meta.env.BASE_URL
  await Promise.all(
    NAMES.map(async (n) => {
      try {
        const res = await fetch(`${base}audio/${n}.mp3`)
        const data = await res.arrayBuffer()
        buffers.set(n, await ctx!.decodeAudioData(data))
        if ((n === 'menu' || n === 'play') && wanted === n) music(n)
      } catch {
        // a missing sample falls back to the synthesised stand-in
      }
    }),
  )
}

/** Must be called from a user gesture (browsers start audio only then). */
export function unlockAudio(): void {
  if (ctx) {
    if (!hidden) void ctx.resume()
    return
  }
  try {
    ctx = new AudioContext()
    master = ctx.createGain()
    sfx = ctx.createGain()
    musicBus = ctx.createGain()
    sfx.connect(master)
    musicBus.connect(master)
    master.connect(ctx.destination)
    master.gain.value = 0
    musicBus.gain.value = 0
    applyGains()
    void load()
  } catch {
    ctx = null
  }
}

function sample(name: Name, at: number, gain: number, rate = 1): boolean {
  const buf = buffers.get(name)
  if (!ctx || !sfx || !buf) return false
  const src = ctx.createBufferSource()
  src.buffer = buf
  src.playbackRate.value = rate
  const g = ctx.createGain()
  g.gain.value = gain
  src.connect(g).connect(sfx)
  src.start(at)
  return true
}

function noiseBurst(at: number, dur: number, freq: number, q: number, gain: number): void {
  if (!ctx || !sfx) return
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
  src.connect(f).connect(g).connect(sfx)
  src.start(at)
}

const clackName = (): Name => `clack${Math.floor(Math.random() * 5)}` as Name

/** A domino stood on the table: a light, high tap. */
export function place(): void {
  if (!enabled || !ctx) return
  if (!sample(clackName(), ctx.currentTime, 0.35, 1.35 + Math.random() * 0.15)) noiseBurst(ctx.currentTime, 0.04, 3200 + Math.random() * 600, 3, 0.5)
}

/** A domino lands on the next: wood on wood, a little different every time so a row never sounds mechanical. */
export function clack(delay = 0): void {
  if (!enabled || !ctx) return
  const at = ctx.currentTime + delay
  if (!sample(clackName(), at, 0.7, 0.9 + Math.random() * 0.25)) noiseBurst(at, 0.06, 1800 + Math.random() * 900, 4, 0.55)
}

/** A desk bell rings; later bells in a level ring a touch higher. */
export function bell(delay = 0, pitch = 1): void {
  if (!enabled || !ctx) return
  const at = ctx.currentTime + delay
  if (sample('bell', at, 0.9, pitch)) return
  synthBell(at, pitch)
}

function synthBell(t: number, pitch: number): void {
  if (!ctx || !sfx) return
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
    o.connect(g).connect(sfx)
    o.start(t)
    o.stop(t + d + 0.05)
  }
}

/** Lowers the music for a jingle, then brings it back. */
function duck(seconds: number): void {
  if (!ctx || !playing) return
  const t = ctx.currentTime
  playing.gain.gain.cancelScheduledValues(t)
  playing.gain.gain.setTargetAtTime(0.2, t, 0.1)
  playing.gain.gain.setTargetAtTime(1, t + seconds, 0.6)
}

/** The level is won: the clear jingle (or a quick chime while it loads). */
export function win(): void {
  if (!enabled || !ctx) return
  duck(5)
  if (sample('win', ctx.currentTime, 0.85)) return
  ;[1, 1.26, 1.5, 2].forEach((p, i) => synthBell(ctx!.currentTime + 0.12 * i, p * 0.75))
}

/** A bought skin or an opened chest: one bright bell. */
export function star(): void {
  if (!enabled || !ctx) return
  if (!sample('star', ctx.currentTime, 0.8)) synthBell(ctx.currentTime, 1.5)
}

/** The chain stopped short: the failure jingle. */
export function fail(): void {
  if (!enabled || !ctx) return
  duck(5)
  if (!sample('fail', ctx.currentTime, 0.75)) nope()
}

/** Not allowed (a blocked spot, coins short): a dull wooden knock. */
export function nope(): void {
  if (!enabled || !ctx || !sfx) return
  if (sample('thud', ctx.currentTime, 0.8, 0.8)) return
  const t = ctx.currentTime
  const o = ctx.createOscillator()
  o.type = 'triangle'
  o.frequency.setValueAtTime(220, t)
  o.frequency.exponentialRampToValueAtTime(140, t + 0.18)
  const g = ctx.createGain()
  g.gain.setValueAtTime(0.25, t)
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2)
  o.connect(g).connect(sfx)
  o.start(t)
  o.stop(t + 0.22)
}

/** Which tune loops: the menu one, the calm play one, or none. Changing crossfades. */
export function music(mode: MusicMode): void {
  wanted = mode
  if (!ctx || !musicBus) return
  if (playing?.mode === mode) return
  const t = ctx.currentTime
  if (playing) {
    const old = playing
    old.gain.gain.setTargetAtTime(0, t, 0.4)
    old.src.stop(t + 2)
    playing = null
  }
  const buf = mode === 'off' ? undefined : buffers.get(mode)
  if (!buf) return
  const src = ctx.createBufferSource()
  src.buffer = buf
  src.loop = true
  const gain = ctx.createGain()
  gain.gain.value = 0
  gain.gain.setTargetAtTime(1, t, 0.6)
  src.connect(gain).connect(musicBus)
  src.start(t)
  playing = { mode, src, gain }
}
