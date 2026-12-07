// Shared chess types — the contract between the database and the UI.
// Mirrors supabase/migrations/002_chess.sql. Do not change without updating SQL.

export type Color = 'w' | 'b'
export type Speed = 'bullet' | 'blitz' | 'rapid' | 'classical'
export type GameStatus = 'active' | 'finished' | 'aborted'
export type GameResult = '1-0' | '0-1' | '1/2-1/2'
export type Termination =
  | 'checkmate' | 'resign' | 'timeout' | 'abandon' | 'stalemate'
  | 'repetition' | 'insufficient' | 'fifty' | 'agreement' | 'aborted'

export interface ChessGame {
  id: string
  white_id: string
  black_id: string
  status: GameStatus
  result: GameResult | null
  termination: Termination | null
  rated: boolean
  speed: Speed
  initial_ms: number
  increment_ms: number
  initial_fen: string
  fen: string
  moves: string[]       // UCI per ply
  sans: string[]        // SAN per ply
  fens: string[]        // FEN after each ply
  move_times: number[]  // ms charged per ply
  ply: number
  white_ms: number      // remaining at turn_started_at
  black_ms: number
  turn_started_at: string // server ISO timestamp; side to move's clock runs from here (once ply >= 2)
  white_seen_at: string
  black_seen_at: string
  draw_offer: string | null      // user id of offerer
  takeback_offer: string | null
  rematch_offer: string | null
  rematch_game_id: string | null
  white_rating: number | null
  black_rating: number | null
  white_rating_diff: number | null
  black_rating_diff: number | null
  version: number
  created_at: string
  ended_at: string | null
}

export interface ChessPlayer {
  id: string
  rating_bullet: number
  rating_blitz: number
  rating_rapid: number
  rating_classical: number
  games_bullet: number
  games_blitz: number
  games_rapid: number
  games_classical: number
  wins: number
  losses: number
  draws: number
  puzzle_rating: number
  puzzles_solved: number
  puzzles_failed: number
  created_at: string
}

export interface Profile {
  id: string
  display_name: string | null
}

export interface Friendship {
  id: string
  requester: string
  addressee: string
  status: 'pending' | 'accepted'
  created_at: string
  responded_at: string | null
}

export interface Challenge {
  id: string
  from_id: string
  to_id: string | null   // null = open link challenge
  initial_ms: number
  increment_ms: number
  rated: boolean
  color: 'white' | 'black' | 'random'
  status: 'pending' | 'accepted' | 'declined' | 'cancelled' | 'expired'
  game_id: string | null
  created_at: string
}

export interface ChessMessage {
  id: string
  game_id: string
  user_id: string
  body: string
  created_at: string
}

export interface TimeControl { initial: number /* seconds */; increment: number /* seconds */ }

export const TIME_CONTROLS: { label: string; tc: TimeControl; speed: Speed }[] = [
  { label: '1+0',  tc: { initial: 60,   increment: 0 },  speed: 'bullet' },
  { label: '2+1',  tc: { initial: 120,  increment: 1 },  speed: 'bullet' },
  { label: '3+0',  tc: { initial: 180,  increment: 0 },  speed: 'blitz' },
  { label: '3+2',  tc: { initial: 180,  increment: 2 },  speed: 'blitz' },
  { label: '5+0',  tc: { initial: 300,  increment: 0 },  speed: 'blitz' },
  { label: '5+3',  tc: { initial: 300,  increment: 3 },  speed: 'blitz' },
  { label: '10+0', tc: { initial: 600,  increment: 0 },  speed: 'rapid' },
  { label: '10+5', tc: { initial: 600,  increment: 5 },  speed: 'rapid' },
  { label: '15+10',tc: { initial: 900,  increment: 10 }, speed: 'rapid' },
  { label: '30+0', tc: { initial: 1800, increment: 0 },  speed: 'classical' },
  { label: '30+20',tc: { initial: 1800, increment: 20 }, speed: 'classical' },
]

export function speedOf(initialSec: number, incrementSec: number): Speed {
  const est = initialSec + 40 * incrementSec
  if (est < 180) return 'bullet'
  if (est < 480) return 'blitz'
  if (est < 1500) return 'rapid'
  return 'classical'
}

export function ratingFor(p: ChessPlayer | null | undefined, speed: Speed): number {
  if (!p) return 1200
  return p[`rating_${speed}` as const]
}

export function tcLabel(initialMs: number, incrementMs: number): string {
  const m = initialMs / 60000
  const mins = m < 1 ? (m === 0.25 ? '¼' : m === 0.5 ? '½' : m === 0.75 ? '¾' : String(m)) : String(m)
  return `${mins}+${incrementMs / 1000}`
}

/** Seconds of abandonment before the absent player auto-loses. Mirrors SQL. */
export const ABANDON_SECONDS = 20
/** Seconds each side gets to play their first move before the game is aborted. */
export const FIRST_MOVE_SECONDS = 30
export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
