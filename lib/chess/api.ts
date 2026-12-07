// Typed client wrappers around the chess RPCs and the chess-move edge function.
// Every function throws an Error with a human-readable message on failure.
import { createClient } from '@/lib/supabase/client'
import type { ChessGame, ChessPlayer } from './types'

let _sb: ReturnType<typeof createClient> | null = null
/** Shared browser Supabase client (one websocket for the whole app). */
export function sb() {
  if (!_sb) _sb = createClient()
  return _sb
}

async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await sb().rpc(fn, args)
  if (error) throw new Error(error.message)
  return data as T
}

// ── moves (edge function, server-validated) ────────────────────
export type MoveResponse =
  | { ok: true; game: ChessGame }
  | { error: 'stale' | 'game_over' | 'not_your_turn' | 'flagged' | 'illegal' | 'not_found' | 'unauthorized' | 'bad_request' | 'server'; game?: ChessGame; detail?: string }

/**
 * Submit a move. `ply` is the ply count BEFORE the move (optimistic concurrency).
 * `clientMs` = think time measured locally since the opponent's move arrived (lag compensation).
 */
export async function submitMove(gameId: string, ply: number, uci: string, clientMs: number): Promise<MoveResponse> {
  const { data, error } = await sb().functions.invoke('chess-move', {
    body: { gameId, ply, uci, clientMs },
    region: 'us-east-1' as never, // pin next to the database
  })
  if (error) {
    // FunctionsHttpError carries the JSON body in error.context
    try {
      const ctx = (error as { context?: Response }).context
      if (ctx && typeof ctx.json === 'function') return (await ctx.json()) as MoveResponse
    } catch { /* fall through */ }
    return { error: 'server', detail: error.message }
  }
  return data as MoveResponse
}

// ── game lifecycle ─────────────────────────────────────────────
export const heartbeat = (gameId: string) =>
  rpc<{ server_now: number; status: string; version: number }>('chess_heartbeat', { p_game_id: gameId })
export const claim = (gameId: string) => rpc<string>('chess_claim', { p_game_id: gameId })
export const resign = (gameId: string) => rpc<void>('chess_resign', { p_game_id: gameId })
export const abort = (gameId: string) => rpc<void>('chess_abort', { p_game_id: gameId })
export type OfferKind = 'draw' | 'takeback' | 'rematch'
export const offer = (gameId: string, kind: OfferKind) => rpc<void>('chess_offer', { p_game_id: gameId, p_kind: kind })
/** Accept/decline an opponent's offer, or cancel your own. Returns new game id for an accepted rematch. */
export const respond = (gameId: string, kind: OfferKind, accept: boolean) =>
  rpc<string | null>('chess_respond', { p_game_id: gameId, p_kind: kind, p_accept: accept })
export const sendMessage = (gameId: string, body: string) => rpc<void>('chess_send_message', { p_game_id: gameId, p_body: body })

// ── pairing ────────────────────────────────────────────────────
export const seek = (initialSec: number, incrementSec: number, rated: boolean) =>
  rpc<{ status: 'matched'; game_id: string } | { status: 'waiting'; seek_id: string }>('chess_seek', {
    p_initial_ms: initialSec * 1000, p_increment_ms: incrementSec * 1000, p_rated: rated,
  })
/** Keep the seek alive (call every ~5s). Returns game id once matched. */
export const seekPing = () => rpc<string | null>('chess_seek_ping')
export const cancelSeek = () => rpc<void>('chess_cancel_seek')
export const lobbyStats = () =>
  rpc<{ seeks: Record<string, number>; playing: number; games_today: number }>('chess_lobby_stats')

// ── challenges ─────────────────────────────────────────────────
/** toUserId null = open challenge anyone with the link can accept. */
export const createChallenge = (toUserId: string | null, initialSec: number, incrementSec: number, rated: boolean, color: 'white' | 'black' | 'random') =>
  rpc<string>('chess_challenge_create', {
    p_to: toUserId, p_initial_ms: initialSec * 1000, p_increment_ms: incrementSec * 1000, p_rated: rated, p_color: color,
  })
export const acceptChallenge = (id: string) => rpc<string>('chess_challenge_accept', { p_id: id })
/** Declines if you are the recipient, cancels if you sent it. */
export const declineChallenge = (id: string) => rpc<void>('chess_challenge_decline', { p_id: id })

// ── friends ────────────────────────────────────────────────────
export const friendRequest = (userId: string) =>
  rpc<'requested' | 'pending' | 'accepted' | 'already_friends'>('friend_request', { p_target: userId })
export const friendRespond = (friendshipId: string, accept: boolean) => rpc<void>('friend_respond', { p_id: friendshipId, p_accept: accept })
export const friendRemove = (userId: string) => rpc<void>('friend_remove', { p_other: userId })

// ── players / puzzles ──────────────────────────────────────────
export const me = () => rpc<ChessPlayer | null>('chess_me')
export const puzzleResult = (puzzleRating: number, solved: boolean) =>
  rpc<number>('chess_puzzle_result', { p_puzzle_rating: puzzleRating, p_solved: solved })

// ── reads ──────────────────────────────────────────────────────
export async function getGame(id: string): Promise<ChessGame | null> {
  const { data } = await sb().from('chess_games').select('*').eq('id', id).maybeSingle()
  return data as ChessGame | null
}

export async function myActiveGame(userId: string): Promise<ChessGame | null> {
  const { data } = await sb().from('chess_games').select('*')
    .eq('status', 'active').or(`white_id.eq.${userId},black_id.eq.${userId}`)
    .order('created_at', { ascending: false }).limit(1).maybeSingle()
  return data as ChessGame | null
}

/** display names for a set of user ids (never exposes emails) */
export async function profilesById(ids: string[]): Promise<Record<string, { id: string; name: string }>> {
  const uniq = [...new Set(ids.filter(Boolean))]
  if (!uniq.length) return {}
  const { data } = await sb().from('profiles').select('id, display_name').in('id', uniq)
  const out: Record<string, { id: string; name: string }> = {}
  for (const p of data ?? []) out[p.id] = { id: p.id, name: p.display_name || 'Player' }
  return out
}
