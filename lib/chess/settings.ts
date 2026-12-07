// Chess preferences: a tiny localStorage-backed store shared by every chess page.
// SSR-safe (server snapshot = defaults) and synced across tabs via the storage event.
import { useSyncExternalStore } from 'react'

export const BOARD_THEME_IDS = ['slate', 'walnut', 'emerald', 'ice', 'midnight', 'sand'] as const
export type BoardThemeId = (typeof BOARD_THEME_IDS)[number]

export const ANIMATION_SPEEDS = [0, 100, 180, 280] as const
export type AnimationMs = (typeof ANIMATION_SPEEDS)[number]

export interface ChessSettings {
  boardTheme: BoardThemeId
  showCoordinates: boolean
  showLegalMoves: boolean
  animationMs: AnimationMs
  premoves: boolean
  autoQueen: boolean
  confirmResign: boolean
  soundEnabled: boolean
  /** 0..1 */
  soundVolume: number
  /** hide ratings + chat during your own games */
  zenMode: boolean
}

export const DEFAULT_CHESS_SETTINGS: Readonly<ChessSettings> = Object.freeze({
  boardTheme: 'slate',
  showCoordinates: true,
  showLegalMoves: true,
  animationMs: 180,
  premoves: true,
  autoQueen: false,
  confirmResign: true,
  soundEnabled: true,
  soundVolume: 0.7,
  zenMode: false,
})

const STORAGE_KEY = 'chess.settings.v1'

function sanitize(raw: unknown): ChessSettings {
  const d = DEFAULT_CHESS_SETTINGS
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const bool = (k: keyof ChessSettings) => (typeof r[k] === 'boolean' ? (r[k] as boolean) : (d[k] as boolean))
  const theme = BOARD_THEME_IDS.includes(r.boardTheme as BoardThemeId) ? (r.boardTheme as BoardThemeId) : d.boardTheme
  const anim = ANIMATION_SPEEDS.includes(r.animationMs as AnimationMs) ? (r.animationMs as AnimationMs) : d.animationMs
  const vol = typeof r.soundVolume === 'number' && Number.isFinite(r.soundVolume)
    ? Math.min(1, Math.max(0, r.soundVolume))
    : d.soundVolume
  return {
    boardTheme: theme,
    showCoordinates: bool('showCoordinates'),
    showLegalMoves: bool('showLegalMoves'),
    animationMs: anim,
    premoves: bool('premoves'),
    autoQueen: bool('autoQueen'),
    confirmResign: bool('confirmResign'),
    soundEnabled: bool('soundEnabled'),
    soundVolume: vol,
    zenMode: bool('zenMode'),
  }
}

let cache: ChessSettings | null = null
const listeners = new Set<() => void>()

function readStorage(): ChessSettings {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    return sanitize(raw ? JSON.parse(raw) : null)
  } catch {
    return { ...DEFAULT_CHESS_SETTINGS }
  }
}

function emit() {
  for (const l of listeners) l()
}

function onStorage(e: StorageEvent) {
  if (e.key !== null && e.key !== STORAGE_KEY) return
  cache = readStorage()
  emit()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  if (listeners.size === 1 && typeof window !== 'undefined') window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0 && typeof window !== 'undefined') window.removeEventListener('storage', onStorage)
  }
}

/** Current settings (non-hook). Returns defaults on the server. */
export function getChessSettings(): ChessSettings {
  if (typeof window === 'undefined') return DEFAULT_CHESS_SETTINGS
  if (!cache) cache = readStorage()
  return cache
}

/** Merge a patch into the stored settings and notify every subscriber (this tab + others). */
export function setChessSettings(patch: Partial<ChessSettings>): void {
  const next = sanitize({ ...getChessSettings(), ...patch })
  cache = next
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch {
    /* storage full or blocked (private mode): keep the in-memory value */
  }
  emit()
}

const getServerSnapshot = () => DEFAULT_CHESS_SETTINGS

export function useChessSettings(): [ChessSettings, (patch: Partial<ChessSettings>) => void] {
  const settings = useSyncExternalStore(subscribe, getChessSettings, getServerSnapshot)
  return [settings, setChessSettings]
}
