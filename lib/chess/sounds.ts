// Chess sound design — every sound is synthesized here with plain-JS DSP into
// Float32Arrays (deterministic: same input → same samples), wrapped into
// AudioBuffers on first use and played through one shared AudioContext.
//
// The wooden sounds are small modal "knocks": a pitch-dropping resonant body
// plus a few inharmonic modes and a band-passed noise transient. The musical
// cues are soft mallet tones (sine + a couple of quickly-decaying partials).
// Everything gets a raised-cosine attack (no clicks), exponential decays, a
// gentle low-pass, a DC blocker, a tail fade and peak normalization to -3 dBFS.
import type { Move } from 'chess.js'
import { getChessSettings } from './settings'

export type SoundName =
  | 'move' | 'capture' | 'castle' | 'check' | 'promote' | 'premove' | 'illegal'
  | 'start' | 'win' | 'lose' | 'draw' | 'lowtime' | 'notify'

export const SOUND_NAMES: readonly SoundName[] = [
  'move', 'capture', 'castle', 'check', 'promote', 'premove', 'illegal',
  'start', 'win', 'lose', 'draw', 'lowtime', 'notify',
]

// ── DSP primitives ──────────────────────────────────────────────────────────

/** Deterministic PRNG (mulberry32) so noise is identical on every render. */
function prng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

type FilterKind = 'lowpass' | 'highpass' | 'bandpass'

/** RBJ biquad, direct form I, processed in place. */
function biquad(buf: Float32Array, sr: number, kind: FilterKind, freq: number, q: number) {
  const w0 = (2 * Math.PI * Math.min(freq, sr * 0.45)) / sr
  const cos = Math.cos(w0)
  const alpha = Math.sin(w0) / (2 * q)
  let b0: number, b1: number, b2: number
  if (kind === 'lowpass') {
    b0 = (1 - cos) / 2; b1 = 1 - cos; b2 = (1 - cos) / 2
  } else if (kind === 'highpass') {
    b0 = (1 + cos) / 2; b1 = -(1 + cos); b2 = (1 + cos) / 2
  } else {
    b0 = alpha; b1 = 0; b2 = -alpha
  }
  const a0 = 1 + alpha
  const a1 = -2 * cos
  const a2 = 1 - alpha
  b0 /= a0; b1 /= a0; b2 /= a0
  const na1 = a1 / a0
  const na2 = a2 / a0
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0
  for (let i = 0; i < buf.length; i++) {
    const x = buf[i]
    const y = b0 * x + b1 * x1 + b2 * x2 - na1 * y1 - na2 * y2
    x2 = x1; x1 = x; y2 = y1; y1 = y
    buf[i] = y
  }
}

/** One-pole DC blocker (≈20 Hz). */
function dcBlock(buf: Float32Array, sr: number) {
  const r = Math.exp((-2 * Math.PI * 20) / sr)
  let x1 = 0, y1 = 0
  for (let i = 0; i < buf.length; i++) {
    const x = buf[i]
    const y = x - x1 + r * y1
    x1 = x; y1 = y
    buf[i] = y
  }
}

/** Raised-cosine attack: 0 → 1 over `ms`. */
function attack(t: number, ms: number) {
  const a = ms / 1000
  if (t >= a) return 1
  return 0.5 - 0.5 * Math.cos((Math.PI * t) / a)
}

interface KnockOpts {
  /** start / settle frequency of the body (Hz) */
  f0: number
  f1: number
  /** pitch-drop time constant (ms) */
  dropMs: number
  /** body decay time constant (ms) */
  decayMs: number
  /** extra modes: [ratio to body, amplitude, decay multiplier] */
  modes: [number, number, number][]
  noise: { gain: number; center: number; q: number; decayMs: number }
  gain?: number
  attackMs?: number
  seed?: number
}

/** Adds a wooden knock starting at t0 (seconds). */
function addKnock(buf: Float32Array, sr: number, t0: number, o: KnockOpts) {
  const start = Math.round(t0 * sr)
  const gain = o.gain ?? 1
  const atk = o.attackMs ?? 1.2
  const len = Math.min(buf.length - start, Math.round(sr * (o.decayMs / 1000) * 9))
  if (len <= 0) return
  const body = new Float32Array(len)
  const modes: [number, number, number][] = [[1, 1, 1], ...o.modes]
  const phases = new Float64Array(modes.length)
  const drop = o.dropMs / 1000
  const dec = o.decayMs / 1000
  for (let i = 0; i < len; i++) {
    const t = i / sr
    const f = o.f1 + (o.f0 - o.f1) * Math.exp(-t / drop)
    const env = attack(t, atk)
    let s = 0
    for (let m = 0; m < modes.length; m++) {
      const [ratio, amp, dm] = modes[m]
      phases[m] += (2 * Math.PI * f * ratio) / sr
      s += amp * Math.sin(phases[m]) * Math.exp(-t / (dec * dm))
    }
    body[i] = s * env
  }
  // band-passed noise transient: the "tap" of felt/wood contact
  const nlen = Math.min(len, Math.round(sr * (o.noise.decayMs / 1000) * 8))
  const noise = new Float32Array(nlen)
  const rand = prng(o.seed ?? 7)
  for (let i = 0; i < nlen; i++) {
    const t = i / sr
    noise[i] = (rand() * 2 - 1) * attack(t, 0.6) * Math.exp(-t / (o.noise.decayMs / 1000))
  }
  biquad(noise, sr, 'bandpass', o.noise.center, o.noise.q)
  for (let i = 0; i < len; i++) {
    buf[start + i] += gain * (body[i] + (i < nlen ? o.noise.gain * 6 * noise[i] : 0))
  }
}

interface ToneOpts {
  freq: number
  decayMs: number
  gain?: number
  attackMs?: number
  /** [ratio, amplitude, decay multiplier] — the fundamental is implied */
  partials?: [number, number, number][]
  /** linear glide: frequency multiplier reached after glideMs */
  glideTo?: number
  glideMs?: number
}

/** Adds a soft mallet / bell tone starting at t0 (seconds). */
function addTone(buf: Float32Array, sr: number, t0: number, o: ToneOpts) {
  const start = Math.round(t0 * sr)
  const gain = o.gain ?? 1
  const atk = o.attackMs ?? 4
  const dec = o.decayMs / 1000
  const len = Math.min(buf.length - start, Math.round(sr * dec * 8))
  if (len <= 0) return
  const parts: [number, number, number][] = [[1, 1, 1], ...(o.partials ?? [])]
  const phases = new Float64Array(parts.length)
  const glideS = (o.glideMs ?? 0) / 1000
  for (let i = 0; i < len; i++) {
    const t = i / sr
    const g = o.glideTo && glideS > 0 ? 1 + (o.glideTo - 1) * Math.min(1, t / glideS) : 1
    const env = attack(t, atk)
    let s = 0
    for (let p = 0; p < parts.length; p++) {
      const [ratio, amp, dm] = parts[p]
      phases[p] += (2 * Math.PI * o.freq * g * ratio) / sr
      s += amp * Math.sin(phases[p]) * Math.exp(-t / (dec * dm))
    }
    buf[start + i] += gain * env * s
  }
}

function finish(buf: Float32Array, sr: number, lowpass: number) {
  biquad(buf, sr, 'lowpass', lowpass, 0.707)
  biquad(buf, sr, 'lowpass', lowpass * 1.6, 0.6)
  dcBlock(buf, sr)
  // release: raised-cosine fade over the last 35% so nothing is cut off abruptly
  const fade = Math.round(buf.length * 0.35)
  for (let i = 0; i < fade; i++) {
    const k = buf.length - 1 - i
    buf[k] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / fade)
  }
  let peak = 0
  for (let i = 0; i < buf.length; i++) peak = Math.max(peak, Math.abs(buf[i]))
  if (peak > 0) {
    const g = 0.708 / peak // -3 dBFS
    for (let i = 0; i < buf.length; i++) buf[i] *= g
  }
  return buf
}

// ── recipes ──────────────────────────────────────────────────────────────────

const WOOD: KnockOpts = {
  f0: 340, f1: 196, dropMs: 14, decayMs: 34,
  modes: [[2.31, 0.34, 0.55], [3.87, 0.14, 0.32], [5.9, 0.05, 0.2]],
  noise: { gain: 0.32, center: 1700, q: 0.9, decayMs: 4 },
}

const note = (semitonesFromA4: number) => 440 * Math.pow(2, semitonesFromA4 / 12)
const C5 = note(3), E5 = note(7), G5 = note(10), C6 = note(15), D5 = note(5), A4 = 440
const G4 = note(-2), EB4 = note(-6), A5 = note(12), E6 = note(19)

const MALLET: [number, number, number][] = [[2, 0.16, 0.6], [3, 0.05, 0.4], [4.17, 0.05, 0.12]]
const BELL: [number, number, number][] = [[2.0, 0.28, 0.7], [2.76, 0.14, 0.45], [5.4, 0.04, 0.25]]

type Recipe = { seconds: number; render: (buf: Float32Array, sr: number) => void; lowpass: number }

const RECIPES: Record<SoundName, Recipe> = {
  move: {
    seconds: 0.2, lowpass: 3800,
    render: (b, sr) => addKnock(b, sr, 0, WOOD),
  },
  capture: {
    seconds: 0.26, lowpass: 4800,
    render: (b, sr) => {
      addKnock(b, sr, 0, {
        f0: 470, f1: 290, dropMs: 10, decayMs: 26,
        modes: [[2.52, 0.4, 0.5], [4.3, 0.18, 0.3]],
        noise: { gain: 0.5, center: 2400, q: 0.8, decayMs: 3.5 }, seed: 11,
      })
      addKnock(b, sr, 0.018, { ...WOOD, f0: 300, f1: 176, decayMs: 40, gain: 0.85, seed: 23 })
    },
  },
  castle: {
    seconds: 0.3, lowpass: 3800,
    render: (b, sr) => {
      addKnock(b, sr, 0, WOOD)
      addKnock(b, sr, 0.07, { ...WOOD, f0: 310, f1: 180, gain: 0.9, seed: 31 })
    },
  },
  check: {
    seconds: 0.95, lowpass: 6500,
    render: (b, sr) => {
      addKnock(b, sr, 0, { ...WOOD, seed: 41 })
      addTone(b, sr, 0.012, { freq: C6, decayMs: 260, gain: 0.22, attackMs: 6, partials: BELL })
    },
  },
  promote: {
    seconds: 0.8, lowpass: 6500,
    render: (b, sr) => {
      addKnock(b, sr, 0, { ...WOOD, seed: 53 })
      addTone(b, sr, 0.02, { freq: E5, decayMs: 200, gain: 0.12, attackMs: 40, glideTo: 1.5, glideMs: 260, partials: [[2, 0.3, 0.7]] })
      addTone(b, sr, 0.06, { freq: G5, decayMs: 200, gain: 0.1, attackMs: 50, glideTo: 1.5, glideMs: 260, partials: [[2, 0.25, 0.7]] })
      addTone(b, sr, 0.1, { freq: C6, decayMs: 180, gain: 0.08, attackMs: 60, glideTo: 1.5, glideMs: 240 })
    },
  },
  premove: {
    seconds: 0.09, lowpass: 4200,
    render: (b, sr) => addKnock(b, sr, 0, {
      f0: 980, f1: 760, dropMs: 6, decayMs: 9,
      modes: [[2.2, 0.25, 0.5]],
      noise: { gain: 0.3, center: 2600, q: 1, decayMs: 1.6 }, seed: 61,
    }),
  },
  illegal: {
    seconds: 0.32, lowpass: 900,
    render: (b, sr) => addKnock(b, sr, 0, {
      f0: 150, f1: 92, dropMs: 22, decayMs: 55,
      modes: [[1.52, 0.35, 0.6], [2.4, 0.1, 0.4]],
      noise: { gain: 0.15, center: 520, q: 0.8, decayMs: 6 }, attackMs: 2.5, seed: 71,
    }),
  },
  start: {
    seconds: 1.3, lowpass: 6000,
    render: (b, sr) => {
      addTone(b, sr, 0, { freq: C5, decayMs: 300, gain: 0.5, partials: MALLET })
      addTone(b, sr, 0.13, { freq: G5, decayMs: 360, gain: 0.45, partials: MALLET })
    },
  },
  win: {
    seconds: 1.45, lowpass: 6000,
    render: (b, sr) => {
      addTone(b, sr, 0, { freq: C5, decayMs: 220, gain: 0.42, partials: MALLET })
      addTone(b, sr, 0.09, { freq: E5, decayMs: 220, gain: 0.4, partials: MALLET })
      addTone(b, sr, 0.18, { freq: G5, decayMs: 240, gain: 0.38, partials: MALLET })
      addTone(b, sr, 0.27, { freq: C6, decayMs: 380, gain: 0.36, partials: MALLET })
      addTone(b, sr, 0.27, { freq: C5, decayMs: 380, gain: 0.18 })
    },
  },
  lose: {
    seconds: 1.4, lowpass: 4200,
    render: (b, sr) => {
      addTone(b, sr, 0, { freq: G4, decayMs: 300, gain: 0.5, attackMs: 8, partials: MALLET })
      addTone(b, sr, 0.2, { freq: EB4, decayMs: 380, gain: 0.5, attackMs: 8, partials: MALLET })
    },
  },
  draw: {
    seconds: 1.25, lowpass: 5000,
    render: (b, sr) => {
      addTone(b, sr, 0, { freq: D5, decayMs: 260, gain: 0.5, partials: MALLET })
      addTone(b, sr, 0.16, { freq: A4, decayMs: 320, gain: 0.5, partials: MALLET })
    },
  },
  lowtime: {
    seconds: 0.1, lowpass: 4000,
    render: (b, sr) => addKnock(b, sr, 0, {
      f0: 1250, f1: 1100, dropMs: 5, decayMs: 11,
      modes: [[1.9, 0.2, 0.5]],
      noise: { gain: 0.2, center: 2300, q: 1.2, decayMs: 1.5 }, seed: 83,
    }),
  },
  notify: {
    seconds: 0.95, lowpass: 7500,
    render: (b, sr) => {
      addTone(b, sr, 0, { freq: A5, decayMs: 170, gain: 0.5, attackMs: 3, partials: [[2, 0.08, 0.5], [3.98, 0.04, 0.3]] })
      addTone(b, sr, 0.11, { freq: E6, decayMs: 230, gain: 0.45, attackMs: 3, partials: [[2, 0.06, 0.5]] })
    },
  },
}

/** Relative playback level so the set feels balanced (tones read louder than knocks). */
const PLAY_GAIN: Record<SoundName, number> = {
  move: 0.85, capture: 0.9, castle: 0.85, check: 0.85, promote: 0.85, premove: 0.38,
  illegal: 0.6, start: 0.5, win: 0.5, lose: 0.48, draw: 0.48, lowtime: 0.42, notify: 0.48,
}

/** Render a sound to raw mono samples. Pure and deterministic (usable in Node). */
export function renderSound(name: SoundName, sampleRate = 48000): Float32Array {
  const r = RECIPES[name]
  const buf = new Float32Array(Math.round(r.seconds * sampleRate))
  r.render(buf, sampleRate)
  return finish(buf, sampleRate, r.lowpass)
}

// ── playback ─────────────────────────────────────────────────────────────────

let ctx: AudioContext | null = null
let master: GainNode | null = null
const buffers = new Map<SoundName, AudioBuffer>()

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null
  if (ctx) return ctx
  const AC: typeof AudioContext | undefined =
    window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!AC) return null
  try {
    ctx = new AC({ latencyHint: 'interactive' })
  } catch {
    return null
  }
  master = ctx.createGain()
  master.connect(ctx.destination)
  return ctx
}

function getBuffer(c: AudioContext, name: SoundName): AudioBuffer {
  let b = buffers.get(name)
  if (!b) {
    const data = renderSound(name, c.sampleRate)
    b = c.createBuffer(1, data.length, c.sampleRate)
    b.copyToChannel(data as Float32Array<ArrayBuffer>, 0)
    buffers.set(name, b)
  }
  return b
}

let prewarmed = false
function prewarm(c: AudioContext) {
  if (prewarmed) return
  prewarmed = true
  const queue = [...SOUND_NAMES]
  const step = () => {
    const n = queue.shift()
    if (!n) return
    getBuffer(c, n)
    schedule(step)
  }
  const schedule = (fn: () => void) => {
    const ric = (window as unknown as { requestIdleCallback?: (cb: () => void) => number }).requestIdleCallback
    if (ric) ric(fn)
    else setTimeout(fn, 16)
  }
  schedule(step)
}

/** Create/resume the shared AudioContext. Call from a user gesture (done automatically on first pointerdown/keydown). */
export function unlockAudio(): void {
  const c = getCtx()
  if (!c) return
  if (c.state === 'suspended') {
    c.resume().then(() => prewarm(c)).catch(() => {})
  } else {
    prewarm(c)
  }
}

if (typeof window !== 'undefined') {
  const onGesture = () => {
    unlockAudio()
    if (ctx && ctx.state === 'running') {
      window.removeEventListener('pointerdown', onGesture, true)
      window.removeEventListener('keydown', onGesture, true)
    }
  }
  window.addEventListener('pointerdown', onGesture, true)
  window.addEventListener('keydown', onGesture, true)
}

function start(c: AudioContext, name: SoundName, volume: number) {
  if (!master) return
  const src = c.createBufferSource()
  src.buffer = getBuffer(c, name)
  const g = c.createGain()
  // perceptual volume curve
  g.gain.value = PLAY_GAIN[name] * Math.pow(volume, 1.6)
  src.connect(g)
  g.connect(master)
  src.start()
  src.onended = () => {
    src.disconnect()
    g.disconnect()
  }
}

/** Play a sound now, honouring the user's sound settings. Never throws. */
export function playSound(name: SoundName): void {
  try {
    const s = getChessSettings()
    if (!s.soundEnabled || s.soundVolume <= 0) return
    const c = getCtx()
    if (!c) return
    if (c.state === 'running') {
      start(c, name, s.soundVolume)
      return
    }
    // Context not yet unlocked: try to resume, but drop the sound if it would play late.
    const requested = performance.now()
    c.resume()
      .then(() => {
        if (performance.now() - requested < 250) start(c, name, s.soundVolume)
      })
      .catch(() => {})
  } catch {
    /* audio is best-effort */
  }
}

/** Pick the right sound for a move just played. `givesCheck` = the move put the opponent in check. */
export function soundForMove(move: Move, givesCheck: boolean): SoundName {
  if (givesCheck) return 'check'
  const f = move.flags
  if (f.includes('p')) return 'promote'
  if (f.includes('k') || f.includes('q')) return 'castle'
  if (f.includes('c') || f.includes('e')) return 'capture'
  return 'move'
}
