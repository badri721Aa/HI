// Supabase Edge Function: validates a chess move with chess.js and applies it
// atomically through public.chess_apply_move (service role only).
//
// POST { gameId: string, ply: number, uci: string, clientMs?: number }
// Auth: user JWT in Authorization header (verified by the gateway).
import { createClient } from 'npm:@supabase/supabase-js@2'
import { Chess } from 'npm:chess.js@1'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const admin = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  { auth: { persistSession: false, autoRefreshToken: false } },
)

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
}

function userIdFromJwt(req: Request): string | null {
  const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '')
  if (!token) return null
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')))
    // The gateway has already verified the signature (verify_jwt = true).
    if (payload.role !== 'authenticated' || typeof payload.sub !== 'string') return null
    return payload.sub
  } catch {
    return null
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405)

  const userId = userIdFromJwt(req)
  if (!userId) return json({ error: 'unauthorized' }, 401)

  let body: { gameId?: string; ply?: number; uci?: string; clientMs?: number }
  try { body = await req.json() } catch { return json({ error: 'bad_request' }, 400) }
  const { gameId, ply, uci } = body
  if (typeof gameId !== 'string' || typeof ply !== 'number' || typeof uci !== 'string' || !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) {
    return json({ error: 'bad_request' }, 400)
  }

  const { data: game, error } = await admin
    .from('chess_games')
    .select('id, status, ply, white_id, black_id, initial_fen, moves')
    .eq('id', gameId)
    .single()
  if (error || !game) return json({ error: 'not_found' }, 404)
  if (game.status !== 'active') return json({ error: 'game_over' }, 409)
  if (game.ply !== ply) return json({ error: 'stale' }, 409)
  const whiteToMove = game.ply % 2 === 0
  if ((whiteToMove ? game.white_id : game.black_id) !== userId) return json({ error: 'not_your_turn' }, 403)

  // Replay the full history so threefold repetition is detected correctly.
  const chess = new Chess(game.initial_fen)
  for (const m of game.moves as string[]) {
    chess.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] })
  }

  let move
  try {
    move = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] ?? 'q' })
  } catch {
    return json({ error: 'illegal' }, 422)
  }
  const normalizedUci = move.from + move.to + (move.promotion ?? '')

  let result: string | null = null
  let termination: string | null = null
  if (chess.isCheckmate()) {
    result = whiteToMove ? '1-0' : '0-1'
    termination = 'checkmate'
  } else if (chess.isStalemate()) {
    result = '1/2-1/2'; termination = 'stalemate'
  } else if (chess.isInsufficientMaterial()) {
    result = '1/2-1/2'; termination = 'insufficient'
  } else if (chess.isThreefoldRepetition()) {
    result = '1/2-1/2'; termination = 'repetition'
  } else if (chess.isDrawByFiftyMoves()) {
    result = '1/2-1/2'; termination = 'fifty'
  }

  const clientMs = typeof body.clientMs === 'number' && isFinite(body.clientMs) ? Math.max(0, Math.round(body.clientMs)) : null

  const { data, error: rpcErr } = await admin.rpc('chess_apply_move', {
    p_user: userId,
    p_game_id: gameId,
    p_ply: ply,
    p_uci: normalizedUci,
    p_san: move.san,
    p_fen: chess.fen(),
    p_client_ms: clientMs,
    p_result: result,
    p_termination: termination,
  })
  if (rpcErr) return json({ error: 'server', detail: rpcErr.message }, 500)
  if (data?.error) return json(data, 409)
  return json(data)
})
