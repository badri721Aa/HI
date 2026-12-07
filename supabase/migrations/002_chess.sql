-- ============================================================
-- Chess platform: players, friends, games, seeks, challenges, chat
-- Authoritative clock + state lives here. Move legality is checked by the
-- `chess-move` edge function (chess.js) which calls chess_apply_move with
-- the service role. Every other action is a SECURITY DEFINER RPC.
--
-- Safe to re-run (idempotent). Verified against a local Postgres 16 +
-- pg_cron 1.6 with scripts/chess-tests/run.sh.
--
-- Clock model: the side to move's remaining time is
--   (white_ms | black_ms) - (now - turn_started_at)
-- and only runs once ply >= 2. Each side has 30 s to play its first move or
-- the game is aborted. A player whose *_seen_at is more than 20 s old loses
-- by abandonment (both gone = draw). pg_cron sweeps every 5 s.
-- ============================================================

CREATE EXTENSION IF NOT EXISTS pg_cron;

-- ── players ─────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.chess_players (
  id               uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  rating_bullet    int  NOT NULL DEFAULT 1200,
  rating_blitz     int  NOT NULL DEFAULT 1200,
  rating_rapid     int  NOT NULL DEFAULT 1200,
  rating_classical int  NOT NULL DEFAULT 1200,
  games_bullet     int  NOT NULL DEFAULT 0,
  games_blitz      int  NOT NULL DEFAULT 0,
  games_rapid      int  NOT NULL DEFAULT 0,
  games_classical  int  NOT NULL DEFAULT 0,
  wins             int  NOT NULL DEFAULT 0,
  losses           int  NOT NULL DEFAULT 0,
  draws            int  NOT NULL DEFAULT 0,
  puzzle_rating    int  NOT NULL DEFAULT 1200,
  puzzles_solved   int  NOT NULL DEFAULT 0,
  puzzles_failed   int  NOT NULL DEFAULT 0,
  created_at       timestamptz NOT NULL DEFAULT now()
);

-- ── friendships ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.friendships (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  requester    uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  addressee    uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status       text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted')),
  created_at   timestamptz NOT NULL DEFAULT now(),
  responded_at timestamptz,
  CHECK (requester <> addressee)
);
CREATE UNIQUE INDEX IF NOT EXISTS friendships_pair_uidx
  ON public.friendships (LEAST(requester, addressee), GREATEST(requester, addressee));
CREATE INDEX IF NOT EXISTS friendships_addressee_idx ON public.friendships(addressee);
CREATE INDEX IF NOT EXISTS friendships_requester_idx ON public.friendships(requester);

-- ── games ───────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.chess_games (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  white_id          uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  black_id          uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status            text NOT NULL DEFAULT 'active' CHECK (status IN ('active','finished','aborted')),
  result            text CHECK (result IN ('1-0','0-1','1/2-1/2')),
  termination       text,  -- checkmate|resign|timeout|abandon|stalemate|repetition|insufficient|fifty|agreement|aborted
  rated             boolean NOT NULL DEFAULT true,
  speed             text NOT NULL CHECK (speed IN ('bullet','blitz','rapid','classical')),
  initial_ms        int  NOT NULL,
  increment_ms      int  NOT NULL DEFAULT 0,
  initial_fen       text NOT NULL DEFAULT 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  fen               text NOT NULL DEFAULT 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  moves             text[] NOT NULL DEFAULT '{}',   -- UCI, e.g. e2e4, e7e8q
  sans              text[] NOT NULL DEFAULT '{}',   -- SAN, parallel to moves
  fens              text[] NOT NULL DEFAULT '{}',   -- FEN after each ply (for takebacks / replay)
  move_times        int[]  NOT NULL DEFAULT '{}',   -- ms charged per ply
  ply               int  NOT NULL DEFAULT 0,
  white_ms          int  NOT NULL,
  black_ms          int  NOT NULL,
  turn_started_at   timestamptz NOT NULL DEFAULT now(),
  white_seen_at     timestamptz NOT NULL DEFAULT now(),
  black_seen_at     timestamptz NOT NULL DEFAULT now(),
  draw_offer        uuid,   -- user id of offerer
  takeback_offer    uuid,
  rematch_offer     uuid,
  rematch_game_id   uuid,
  white_rating      int,
  black_rating      int,
  white_rating_diff int,
  black_rating_diff int,
  version           int  NOT NULL DEFAULT 0,
  created_at        timestamptz NOT NULL DEFAULT now(),
  ended_at          timestamptz,
  CHECK (white_id <> black_id)
);
CREATE INDEX IF NOT EXISTS chess_games_white_idx  ON public.chess_games(white_id, created_at DESC);
CREATE INDEX IF NOT EXISTS chess_games_black_idx  ON public.chess_games(black_id, created_at DESC);
CREATE INDEX IF NOT EXISTS chess_games_active_idx ON public.chess_games(status) WHERE status = 'active';

-- ── seeks (quick pairing pool) ──────────────────────────────
CREATE TABLE IF NOT EXISTS public.chess_seeks (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  initial_ms    int  NOT NULL,
  increment_ms  int  NOT NULL,
  rated         boolean NOT NULL,
  rating        int  NOT NULL,
  game_id       uuid,
  created_at    timestamptz NOT NULL DEFAULT now(),
  pinged_at     timestamptz NOT NULL DEFAULT now()
);

-- ── challenges (friend or open link) ────────────────────────
CREATE TABLE IF NOT EXISTS public.chess_challenges (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  from_id       uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  to_id         uuid REFERENCES auth.users(id) ON DELETE CASCADE,  -- NULL = open link challenge
  initial_ms    int  NOT NULL,
  increment_ms  int  NOT NULL,
  rated         boolean NOT NULL DEFAULT false,
  color         text NOT NULL DEFAULT 'random' CHECK (color IN ('white','black','random')),
  status        text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','declined','cancelled','expired')),
  game_id       uuid,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS chess_challenges_to_idx   ON public.chess_challenges(to_id, status);
CREATE INDEX IF NOT EXISTS chess_challenges_from_idx ON public.chess_challenges(from_id, status);

-- ── in-game chat ────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.chess_messages (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id    uuid NOT NULL REFERENCES public.chess_games(id) ON DELETE CASCADE,
  user_id    uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  body       text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 300),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS chess_messages_game_idx ON public.chess_messages(game_id, created_at);

-- ============================================================
-- RLS — reads only; every write goes through an RPC below
-- ============================================================
ALTER TABLE public.chess_players    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.friendships      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chess_games      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chess_seeks      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chess_challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chess_messages   ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS chess_players_select ON public.chess_players;
CREATE POLICY chess_players_select ON public.chess_players FOR SELECT USING (true);

DROP POLICY IF EXISTS friendships_select ON public.friendships;
CREATE POLICY friendships_select ON public.friendships FOR SELECT
  USING (auth.uid() = requester OR auth.uid() = addressee);

DROP POLICY IF EXISTS chess_games_select ON public.chess_games;
CREATE POLICY chess_games_select ON public.chess_games FOR SELECT USING (true);  -- public spectating

DROP POLICY IF EXISTS chess_seeks_select ON public.chess_seeks;
CREATE POLICY chess_seeks_select ON public.chess_seeks FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS chess_challenges_select ON public.chess_challenges;
CREATE POLICY chess_challenges_select ON public.chess_challenges FOR SELECT
  USING (auth.uid() = from_id OR auth.uid() = to_id OR to_id IS NULL);

DROP POLICY IF EXISTS chess_messages_select ON public.chess_messages;
CREATE POLICY chess_messages_select ON public.chess_messages FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.chess_games g
                 WHERE g.id = game_id AND auth.uid() IN (g.white_id, g.black_id)));

-- Table privileges: Supabase grants ALL on new public tables to anon and
-- authenticated by default. RLS already blocks writes (no write policies),
-- but strip write privileges too so TRUNCATE (not covered by RLS) and any
-- future permissive policy cannot open a hole.
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER
  ON public.chess_players, public.friendships, public.chess_games,
     public.chess_seeks, public.chess_challenges, public.chess_messages
  FROM anon, authenticated;
GRANT SELECT
  ON public.chess_players, public.friendships, public.chess_games,
     public.chess_seeks, public.chess_challenges, public.chess_messages
  TO anon, authenticated;
GRANT ALL
  ON public.chess_players, public.friendships, public.chess_games,
     public.chess_seeks, public.chess_challenges, public.chess_messages
  TO service_role;

-- ============================================================
-- Realtime
-- ============================================================
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['chess_games','chess_seeks','chess_challenges','friendships','chess_messages'] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_publication_tables
                   WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = t) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
    END IF;
  END LOOP;
END $$;
-- DELETE events must carry the old row so subscribers can match them
ALTER TABLE public.friendships REPLICA IDENTITY FULL;

-- ============================================================
-- Helpers (internal, not callable by clients)
-- ============================================================
CREATE OR REPLACE FUNCTION public.chess_speed(p_initial_ms int, p_increment_ms int)
RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE
    WHEN p_initial_ms + 40 * p_increment_ms < 180000  THEN 'bullet'
    WHEN p_initial_ms + 40 * p_increment_ms < 480000  THEN 'blitz'
    WHEN p_initial_ms + 40 * p_increment_ms < 1500000 THEN 'rapid'
    ELSE 'classical' END
$$;

-- Milliseconds since p_since (transaction time), never negative. bigint so a
-- game left unresolved for weeks cannot overflow int and wedge the sweeper.
CREATE OR REPLACE FUNCTION public.chess_elapsed_ms(p_since timestamptz)
RETURNS bigint LANGUAGE sql STABLE AS $$
  SELECT GREATEST(0, floor(EXTRACT(EPOCH FROM (now() - p_since)) * 1000))::bigint
$$;

CREATE OR REPLACE FUNCTION public.chess_ensure_player(p_user uuid)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO public.chess_players (id) VALUES (p_user) ON CONFLICT (id) DO NOTHING
$$;

CREATE OR REPLACE FUNCTION public.chess_player_rating(p_user uuid, p_speed text)
RETURNS int LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE p_speed
    WHEN 'bullet' THEN rating_bullet WHEN 'blitz' THEN rating_blitz
    WHEN 'rapid'  THEN rating_rapid  ELSE rating_classical END
  FROM public.chess_players WHERE id = p_user
$$;

CREATE OR REPLACE FUNCTION public.chess_validate_tc(p_initial_ms int, p_increment_ms int)
RETURNS void LANGUAGE plpgsql IMMUTABLE AS $$
BEGIN
  IF p_initial_ms IS NULL OR p_initial_ms < 15000 OR p_initial_ms > 10800000
     OR p_increment_ms IS NULL OR p_increment_ms < 0 OR p_increment_ms > 180000 THEN
    RAISE EXCEPTION 'Invalid time control';
  END IF;
END $$;

-- Does the side have only a bare king / king+minor (cannot mate)?
CREATE OR REPLACE FUNCTION public.chess_cannot_mate(p_fen text, p_white boolean)
RETURNS boolean LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE
  board text := split_part(p_fen, ' ', 1);
  pieces text;
BEGIN
  IF p_white THEN pieces := regexp_replace(board, '[^PNBRQ]', '', 'g');
  ELSE            pieces := regexp_replace(board, '[^pnbrq]', '', 'g');
  END IF;
  RETURN length(pieces) = 0 OR (length(pieces) = 1 AND lower(pieces) IN ('n','b'));
END $$;

CREATE OR REPLACE FUNCTION public.chess_in_active_game(p_user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.chess_games
                 WHERE status = 'active' AND (white_id = p_user OR black_id = p_user))
$$;

-- Create a game between two users (colors fixed), with rating snapshot.
CREATE OR REPLACE FUNCTION public.chess_create_game(
  p_white uuid, p_black uuid, p_initial_ms int, p_increment_ms int, p_rated boolean
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_speed text := public.chess_speed(p_initial_ms, p_increment_ms);
  v_id uuid;
BEGIN
  PERFORM public.chess_ensure_player(p_white);
  PERFORM public.chess_ensure_player(p_black);
  INSERT INTO public.chess_games
    (white_id, black_id, rated, speed, initial_ms, increment_ms, white_ms, black_ms,
     white_rating, black_rating, turn_started_at, white_seen_at, black_seen_at)
  VALUES
    (p_white, p_black, COALESCE(p_rated, false), v_speed, p_initial_ms, p_increment_ms, p_initial_ms, p_initial_ms,
     public.chess_player_rating(p_white, v_speed), public.chess_player_rating(p_black, v_speed),
     now(), now(), now())
  RETURNING id INTO v_id;
  RETURN v_id;
END $$;

-- Finish a game. p_result NULL = abort (no rating / stats change).
-- Charges the running clock to the side to move, updates ratings + W/L/D.
CREATE OR REPLACE FUNCTION public.chess_finish(p_game_id uuid, p_result text, p_termination text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  g public.chess_games%ROWTYPE;
  v_score numeric;      -- white's score
  v_exp numeric;        -- white's expected score
  v_rw int; v_rb int;   -- current ratings
  v_gw int; v_gb int;   -- rated games played in this speed
  v_kw int; v_kb int;
  v_dw int; v_db int;
  v_elapsed bigint;
BEGIN
  SELECT * INTO g FROM public.chess_games WHERE id = p_game_id FOR UPDATE;
  IF NOT FOUND OR g.status <> 'active' THEN RETURN; END IF;

  IF p_result IS NULL THEN
    UPDATE public.chess_games SET status = 'aborted', termination = 'aborted', ended_at = now(),
      draw_offer = NULL, takeback_offer = NULL, version = version + 1
    WHERE id = p_game_id;
    RETURN;
  END IF;
  IF p_result NOT IN ('1-0','0-1','1/2-1/2') THEN RAISE EXCEPTION 'Invalid result'; END IF;

  -- Stop the clock: charge the side to move for the time it has used.
  IF g.ply >= 2 THEN
    v_elapsed := public.chess_elapsed_ms(g.turn_started_at);
    IF g.ply % 2 = 0 THEN g.white_ms := GREATEST(0, g.white_ms - v_elapsed);
    ELSE                  g.black_ms := GREATEST(0, g.black_ms - v_elapsed);
    END IF;
  END IF;

  IF g.rated THEN
    EXECUTE format('SELECT %I, %I FROM public.chess_players WHERE id = $1 FOR UPDATE',
                   'rating_' || g.speed, 'games_' || g.speed)
      INTO v_rw, v_gw USING g.white_id;
    EXECUTE format('SELECT %I, %I FROM public.chess_players WHERE id = $1 FOR UPDATE',
                   'rating_' || g.speed, 'games_' || g.speed)
      INTO v_rb, v_gb USING g.black_id;
    v_score := CASE p_result WHEN '1-0' THEN 1 WHEN '0-1' THEN 0 ELSE 0.5 END;
    -- Expectation from the ratings both players had when the game started.
    v_exp := 1 / (1 + power(10::numeric,
               (COALESCE(g.black_rating, v_rb) - COALESCE(g.white_rating, v_rw)) / 400.0));
    v_kw := CASE WHEN v_gw < 20 THEN 40 ELSE 20 END;   -- provisional players move faster
    v_kb := CASE WHEN v_gb < 20 THEN 40 ELSE 20 END;
    -- Diffs are what is actually applied (rating floor 100).
    v_dw := GREATEST(100, v_rw + round(v_kw * (v_score - v_exp))::int) - v_rw;
    v_db := GREATEST(100, v_rb + round(v_kb * ((1 - v_score) - (1 - v_exp)))::int) - v_rb;
    EXECUTE format('UPDATE public.chess_players SET %1$I = %1$I + $2, %2$I = %2$I + 1 WHERE id = $1',
                   'rating_' || g.speed, 'games_' || g.speed)
      USING g.white_id, v_dw;
    EXECUTE format('UPDATE public.chess_players SET %1$I = %1$I + $2, %2$I = %2$I + 1 WHERE id = $1',
                   'rating_' || g.speed, 'games_' || g.speed)
      USING g.black_id, v_db;
  END IF;

  UPDATE public.chess_players SET
    wins   = wins   + CASE WHEN p_result = '1-0' THEN 1 ELSE 0 END,
    losses = losses + CASE WHEN p_result = '0-1' THEN 1 ELSE 0 END,
    draws  = draws  + CASE WHEN p_result = '1/2-1/2' THEN 1 ELSE 0 END
  WHERE id = g.white_id;
  UPDATE public.chess_players SET
    wins   = wins   + CASE WHEN p_result = '0-1' THEN 1 ELSE 0 END,
    losses = losses + CASE WHEN p_result = '1-0' THEN 1 ELSE 0 END,
    draws  = draws  + CASE WHEN p_result = '1/2-1/2' THEN 1 ELSE 0 END
  WHERE id = g.black_id;

  UPDATE public.chess_games SET
    status = 'finished', result = p_result, termination = p_termination, ended_at = now(),
    white_ms = g.white_ms, black_ms = g.black_ms,
    white_rating_diff = CASE WHEN g.rated THEN v_dw END,
    black_rating_diff = CASE WHEN g.rated THEN v_db END,
    draw_offer = NULL, takeback_offer = NULL, version = version + 1
  WHERE id = p_game_id;
END $$;

-- Resolve clock flag / abandonment / first-move abort. Returns true if the game ended.
CREATE OR REPLACE FUNCTION public.chess_check_game(p_game_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  g public.chess_games%ROWTYPE;
  v_white_turn boolean;
  v_elapsed bigint;
  v_stale timestamptz := now() - interval '20 seconds';
BEGIN
  SELECT * INTO g FROM public.chess_games WHERE id = p_game_id FOR UPDATE;
  IF NOT FOUND OR g.status <> 'active' THEN RETURN false; END IF;
  v_white_turn := g.ply % 2 = 0;
  v_elapsed := public.chess_elapsed_ms(g.turn_started_at);

  -- First moves: 30s to make your first move, otherwise the game is aborted.
  IF g.ply < 2 THEN
    IF v_elapsed > 30000 THEN
      PERFORM public.chess_finish(p_game_id, NULL, 'aborted');
      RETURN true;
    END IF;
    RETURN false;
  END IF;

  -- Flag (a side that cannot mate cannot win on time → draw)
  IF (CASE WHEN v_white_turn THEN g.white_ms ELSE g.black_ms END) - v_elapsed <= 0 THEN
    PERFORM public.chess_finish(p_game_id,
      CASE WHEN public.chess_cannot_mate(g.fen, NOT v_white_turn) THEN '1/2-1/2'
           WHEN v_white_turn THEN '0-1' ELSE '1-0' END,
      'timeout');
    RETURN true;
  END IF;

  -- Abandonment: a player silent for 20s+ loses (both gone → draw).
  IF g.white_seen_at < v_stale AND g.black_seen_at < v_stale THEN
    PERFORM public.chess_finish(p_game_id, '1/2-1/2', 'abandon');
    RETURN true;
  ELSIF g.white_seen_at < v_stale THEN
    PERFORM public.chess_finish(p_game_id, '0-1', 'abandon');
    RETURN true;
  ELSIF g.black_seen_at < v_stale THEN
    PERFORM public.chess_finish(p_game_id, '1-0', 'abandon');
    RETURN true;
  END IF;
  RETURN false;
END $$;

-- Lock a game the caller plays in; returns the row. Raises if not a player.
CREATE OR REPLACE FUNCTION public.chess_lock_my_game(p_game_id uuid)
RETURNS public.chess_games LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE g public.chess_games%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in first'; END IF;
  SELECT * INTO g FROM public.chess_games WHERE id = p_game_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Game not found'; END IF;
  IF auth.uid() NOT IN (g.white_id, g.black_id) THEN
    RAISE EXCEPTION 'Not a player in this game';
  END IF;
  RETURN g;
END $$;

-- ============================================================
-- Move application (service role only — called by edge function)
-- ============================================================
CREATE OR REPLACE FUNCTION public.chess_apply_move(
  p_user uuid, p_game_id uuid, p_ply int, p_uci text, p_san text, p_fen text,
  p_client_ms int, p_result text DEFAULT NULL, p_termination text DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  g public.chess_games%ROWTYPE;
  v_white_turn boolean;
  v_server_ms bigint;
  v_charged bigint;
  v_inc int;
BEGIN
  IF p_user IS NULL OR p_uci IS NULL OR p_san IS NULL OR p_fen IS NULL THEN
    RETURN jsonb_build_object('error', 'bad_request');
  END IF;
  IF p_result IS NOT NULL AND p_result NOT IN ('1-0','0-1','1/2-1/2') THEN
    RETURN jsonb_build_object('error', 'bad_request');
  END IF;

  SELECT * INTO g FROM public.chess_games WHERE id = p_game_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('error', 'not_found'); END IF;
  IF g.status <> 'active' THEN RETURN jsonb_build_object('error', 'game_over', 'game', to_jsonb(g)); END IF;
  IF g.ply IS DISTINCT FROM p_ply THEN RETURN jsonb_build_object('error', 'stale', 'game', to_jsonb(g)); END IF;

  v_white_turn := g.ply % 2 = 0;
  IF p_user IS DISTINCT FROM (CASE WHEN v_white_turn THEN g.white_id ELSE g.black_id END) THEN
    RETURN jsonb_build_object('error', 'not_your_turn', 'game', to_jsonb(g));
  END IF;

  v_server_ms := public.chess_elapsed_ms(g.turn_started_at);
  IF g.ply < 2 THEN
    -- First two plies are free, but each side only has 30s to make them.
    IF v_server_ms > 30000 THEN
      PERFORM public.chess_finish(p_game_id, NULL, 'aborted');
      SELECT * INTO g FROM public.chess_games WHERE id = p_game_id;
      RETURN jsonb_build_object('error', 'game_over', 'game', to_jsonb(g));
    END IF;
    v_charged := 0;
    v_inc := 0;
  ELSE
    -- Charge the client's measured think time, but never credit more than
    -- 500 ms of network lag per move: greatest(least(server, client), server - 500, 0).
    v_charged := GREATEST(LEAST(v_server_ms, COALESCE(p_client_ms, v_server_ms)), v_server_ms - 500, 0);
    IF (CASE WHEN v_white_turn THEN g.white_ms ELSE g.black_ms END) - v_charged <= 0 THEN
      PERFORM public.chess_finish(p_game_id,
        CASE WHEN public.chess_cannot_mate(g.fen, NOT v_white_turn) THEN '1/2-1/2'
             WHEN v_white_turn THEN '0-1' ELSE '1-0' END,
        'timeout');
      SELECT * INTO g FROM public.chess_games WHERE id = p_game_id;
      RETURN jsonb_build_object('error', 'flagged', 'game', to_jsonb(g));
    END IF;
    v_inc := g.increment_ms;
  END IF;

  UPDATE public.chess_games SET
    moves      = array_append(moves, p_uci),
    sans       = array_append(sans, p_san),
    fens       = array_append(fens, p_fen),
    move_times = array_append(move_times, v_charged::int),
    fen        = p_fen,
    ply        = ply + 1,
    white_ms   = CASE WHEN v_white_turn THEN white_ms - v_charged::int + v_inc ELSE white_ms END,
    black_ms   = CASE WHEN v_white_turn THEN black_ms ELSE black_ms - v_charged::int + v_inc END,
    turn_started_at = now(),
    white_seen_at = CASE WHEN v_white_turn THEN now() ELSE white_seen_at END,
    black_seen_at = CASE WHEN v_white_turn THEN black_seen_at ELSE now() END,
    draw_offer = CASE WHEN draw_offer = p_user THEN draw_offer END,  -- moving declines the opponent's offer
    takeback_offer = NULL,
    version = version + 1
  WHERE id = p_game_id;

  IF p_result IS NOT NULL THEN
    PERFORM public.chess_finish(p_game_id, p_result, p_termination);
  END IF;

  SELECT * INTO g FROM public.chess_games WHERE id = p_game_id;
  RETURN jsonb_build_object('ok', true, 'game', to_jsonb(g));
END $$;

-- ============================================================
-- Client RPCs
-- ============================================================

-- Heartbeat: marks me present, resolves flags/abandonment, returns server time.
CREATE OR REPLACE FUNCTION public.chess_heartbeat(p_game_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE g public.chess_games%ROWTYPE;
BEGIN
  g := public.chess_lock_my_game(p_game_id);
  IF g.status = 'active' THEN
    UPDATE public.chess_games SET
      white_seen_at = CASE WHEN auth.uid() = white_id THEN now() ELSE white_seen_at END,
      black_seen_at = CASE WHEN auth.uid() = black_id THEN now() ELSE black_seen_at END
    WHERE id = p_game_id;
    PERFORM public.chess_check_game(p_game_id);
  END IF;
  SELECT * INTO g FROM public.chess_games WHERE id = p_game_id;
  RETURN jsonb_build_object('server_now', (EXTRACT(EPOCH FROM clock_timestamp()) * 1000)::bigint,
                            'status', g.status, 'version', g.version);
END $$;

-- Ask the server to resolve timeouts / abandonment now (e.g. opponent's clock hit 0).
CREATE OR REPLACE FUNCTION public.chess_claim(p_game_id uuid)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE g public.chess_games%ROWTYPE; v_status text;
BEGIN
  g := public.chess_lock_my_game(p_game_id);
  PERFORM public.chess_check_game(p_game_id);
  SELECT status INTO v_status FROM public.chess_games WHERE id = p_game_id;
  RETURN v_status;
END $$;

CREATE OR REPLACE FUNCTION public.chess_resign(p_game_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE g public.chess_games%ROWTYPE;
BEGIN
  g := public.chess_lock_my_game(p_game_id);
  IF g.status <> 'active' THEN RETURN; END IF;
  IF public.chess_check_game(p_game_id) THEN RETURN; END IF;  -- flag / abandonment already decided it
  IF g.ply < 2 THEN
    PERFORM public.chess_finish(p_game_id, NULL, 'aborted');
  ELSE
    PERFORM public.chess_finish(p_game_id, CASE WHEN auth.uid() = g.white_id THEN '0-1' ELSE '1-0' END, 'resign');
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.chess_abort(p_game_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE g public.chess_games%ROWTYPE;
BEGIN
  g := public.chess_lock_my_game(p_game_id);
  IF g.status <> 'active' THEN RETURN; END IF;
  IF g.ply >= 2 THEN RAISE EXCEPTION 'Too late to abort'; END IF;
  PERFORM public.chess_finish(p_game_id, NULL, 'aborted');
END $$;

-- Offers: p_kind in ('draw','takeback','rematch')
CREATE OR REPLACE FUNCTION public.chess_offer(p_game_id uuid, p_kind text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE g public.chess_games%ROWTYPE;
BEGIN
  g := public.chess_lock_my_game(p_game_id);
  IF p_kind IN ('draw','takeback') AND g.status = 'active' THEN
    IF public.chess_check_game(p_game_id) THEN RETURN; END IF;  -- game just ended on time / abandonment
  END IF;

  IF p_kind = 'draw' THEN
    IF g.status <> 'active' OR g.ply < 2 THEN RAISE EXCEPTION 'Cannot offer a draw now'; END IF;
    IF g.draw_offer IS NOT NULL AND g.draw_offer <> auth.uid() THEN
      PERFORM public.chess_finish(p_game_id, '1/2-1/2', 'agreement');  -- mutual offer = accept
      RETURN;
    END IF;
    UPDATE public.chess_games SET draw_offer = auth.uid(), version = version + 1 WHERE id = p_game_id;
  ELSIF p_kind = 'takeback' THEN
    IF g.status <> 'active' THEN RAISE EXCEPTION 'Nothing to take back'; END IF;
    -- white needs at least one own move on the board (ply >= 1), black too (ply >= 2)
    IF (auth.uid() = g.white_id AND g.ply < 1) OR (auth.uid() = g.black_id AND g.ply < 2) THEN
      RAISE EXCEPTION 'Nothing to take back';
    END IF;
    UPDATE public.chess_games SET takeback_offer = auth.uid(), version = version + 1 WHERE id = p_game_id;
  ELSIF p_kind = 'rematch' THEN
    IF g.status = 'active' OR g.rematch_game_id IS NOT NULL THEN RAISE EXCEPTION 'Cannot offer a rematch now'; END IF;
    IF g.rematch_offer IS NOT NULL AND g.rematch_offer <> auth.uid() THEN
      PERFORM public.chess_respond(p_game_id, 'rematch', true);  -- mutual offer = accept
      RETURN;
    END IF;
    UPDATE public.chess_games SET rematch_offer = auth.uid(), version = version + 1 WHERE id = p_game_id;
  ELSE
    RAISE EXCEPTION 'Unknown offer kind';
  END IF;
END $$;

-- Respond to (or, if you made it, cancel) an offer. Returns new game id for an accepted rematch.
CREATE OR REPLACE FUNCTION public.chess_respond(p_game_id uuid, p_kind text, p_accept boolean)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  g public.chess_games%ROWTYPE;
  v_offer uuid;
  v_undo int;
  v_new uuid;
  v_new_ply int;
  v_elapsed bigint;
BEGIN
  g := public.chess_lock_my_game(p_game_id);
  IF p_kind NOT IN ('draw','takeback','rematch') THEN RAISE EXCEPTION 'Unknown offer kind'; END IF;
  v_offer := CASE p_kind WHEN 'draw' THEN g.draw_offer WHEN 'takeback' THEN g.takeback_offer
                         ELSE g.rematch_offer END;
  IF v_offer IS NULL THEN RETURN NULL; END IF;

  -- Offerer withdrawing, or recipient declining
  IF v_offer = auth.uid() OR NOT COALESCE(p_accept, false) THEN
    UPDATE public.chess_games SET
      draw_offer     = CASE WHEN p_kind = 'draw' THEN NULL ELSE draw_offer END,
      takeback_offer = CASE WHEN p_kind = 'takeback' THEN NULL ELSE takeback_offer END,
      rematch_offer  = CASE WHEN p_kind = 'rematch' THEN NULL ELSE rematch_offer END,
      version = version + 1
    WHERE id = p_game_id;
    RETURN NULL;
  END IF;

  IF p_kind IN ('draw','takeback') THEN
    IF g.status <> 'active' THEN RETURN NULL; END IF;
    IF public.chess_check_game(p_game_id) THEN RETURN NULL; END IF;  -- flag first
  END IF;

  IF p_kind = 'draw' THEN
    PERFORM public.chess_finish(p_game_id, '1/2-1/2', 'agreement');
  ELSIF p_kind = 'takeback' THEN
    -- Undo the offerer's last move: 1 ply if it's now the accepter's turn, else 2.
    v_undo := CASE WHEN (g.ply % 2 = 0) = (v_offer = g.black_id) THEN 1 ELSE 2 END;
    v_undo := LEAST(v_undo, g.ply);
    v_new_ply := g.ply - v_undo;
    -- The side to move pays for the time it already spent before the takeback.
    IF g.ply >= 2 THEN
      v_elapsed := public.chess_elapsed_ms(g.turn_started_at);
      IF g.ply % 2 = 0 THEN g.white_ms := GREATEST(1, g.white_ms - v_elapsed);
      ELSE                  g.black_ms := GREATEST(1, g.black_ms - v_elapsed);
      END IF;
    END IF;
    UPDATE public.chess_games SET
      moves      = moves[1:v_new_ply],
      sans       = sans[1:v_new_ply],
      fens       = fens[1:v_new_ply],
      move_times = move_times[1:v_new_ply],
      fen        = CASE WHEN v_new_ply = 0 THEN initial_fen ELSE fens[v_new_ply] END,
      ply        = v_new_ply,
      white_ms   = g.white_ms,
      black_ms   = g.black_ms,
      turn_started_at = now(),
      takeback_offer = NULL, draw_offer = NULL,
      version = version + 1
    WHERE id = p_game_id;
  ELSE  -- rematch
    IF g.status = 'active' OR g.rematch_game_id IS NOT NULL THEN RETURN g.rematch_game_id; END IF;
    IF public.chess_in_active_game(g.white_id) OR public.chess_in_active_game(g.black_id) THEN
      RAISE EXCEPTION 'A player is already in another game';
    END IF;
    v_new := public.chess_create_game(g.black_id, g.white_id, g.initial_ms, g.increment_ms, g.rated);
    DELETE FROM public.chess_seeks WHERE user_id IN (g.white_id, g.black_id);
    UPDATE public.chess_games SET rematch_game_id = v_new, rematch_offer = NULL, version = version + 1
    WHERE id = p_game_id;
    RETURN v_new;
  END IF;
  RETURN NULL;
END $$;

-- Quick pairing
CREATE OR REPLACE FUNCTION public.chess_seek(p_initial_ms int, p_increment_ms int, p_rated boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_me uuid := auth.uid();
  v_rated boolean := COALESCE(p_rated, false);
  v_speed text;
  v_rating int;
  s public.chess_seeks%ROWTYPE;
  v_game uuid;
  v_seek uuid;
BEGIN
  IF v_me IS NULL THEN RAISE EXCEPTION 'Sign in to play'; END IF;
  PERFORM public.chess_validate_tc(p_initial_ms, p_increment_ms);
  -- Serialise pairing so two players seeking at the same instant always meet
  -- (without this each transaction would miss the other's uncommitted seek).
  PERFORM pg_advisory_xact_lock(hashtext('public.chess_seek'));
  IF public.chess_in_active_game(v_me) THEN
    RAISE EXCEPTION 'You already have a game in progress';
  END IF;
  PERFORM public.chess_ensure_player(v_me);
  v_speed := public.chess_speed(p_initial_ms, p_increment_ms);
  v_rating := public.chess_player_rating(v_me, v_speed);

  DELETE FROM public.chess_seeks WHERE user_id = v_me OR (game_id IS NULL AND pinged_at < now() - interval '15 seconds');

  SELECT * INTO s FROM public.chess_seeks
  WHERE game_id IS NULL AND user_id <> v_me
    AND initial_ms = p_initial_ms AND increment_ms = p_increment_ms AND rated = v_rated
    AND NOT public.chess_in_active_game(user_id)
  ORDER BY abs(rating - v_rating), created_at
  LIMIT 1 FOR UPDATE SKIP LOCKED;

  IF FOUND THEN
    IF random() < 0.5 THEN
      v_game := public.chess_create_game(v_me, s.user_id, p_initial_ms, p_increment_ms, v_rated);
    ELSE
      v_game := public.chess_create_game(s.user_id, v_me, p_initial_ms, p_increment_ms, v_rated);
    END IF;
    UPDATE public.chess_seeks SET game_id = v_game WHERE id = s.id;
    RETURN jsonb_build_object('status', 'matched', 'game_id', v_game);
  END IF;

  INSERT INTO public.chess_seeks (user_id, initial_ms, increment_ms, rated, rating)
  VALUES (v_me, p_initial_ms, p_increment_ms, v_rated, v_rating)
  RETURNING id INTO v_seek;
  RETURN jsonb_build_object('status', 'waiting', 'seek_id', v_seek);
END $$;

-- Keep my seek alive; returns game_id once matched (polling fallback for realtime).
CREATE OR REPLACE FUNCTION public.chess_seek_ping()
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_game uuid;
BEGIN
  UPDATE public.chess_seeks SET pinged_at = now() WHERE user_id = auth.uid() RETURNING game_id INTO v_game;
  RETURN v_game;
END $$;

CREATE OR REPLACE FUNCTION public.chess_cancel_seek()
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  DELETE FROM public.chess_seeks WHERE user_id = auth.uid() AND game_id IS NULL
$$;

-- Number of players currently seeking, per time control (lobby counters)
CREATE OR REPLACE FUNCTION public.chess_lobby_stats()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object(
    'seeks', COALESCE((SELECT jsonb_object_agg(k, n) FROM (
        SELECT (initial_ms / 1000)::text || '+' || (increment_ms / 1000)::text AS k, count(*) AS n
        FROM public.chess_seeks WHERE game_id IS NULL AND pinged_at > now() - interval '15 seconds'
        GROUP BY 1) x), '{}'::jsonb),
    'playing', (SELECT count(*) * 2 FROM public.chess_games WHERE status = 'active'),
    'games_today', (SELECT count(*) FROM public.chess_games WHERE created_at > now() - interval '1 day')
  )
$$;

-- Challenges
CREATE OR REPLACE FUNCTION public.chess_challenge_create(
  p_to uuid, p_initial_ms int, p_increment_ms int, p_rated boolean, p_color text
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_id uuid;
  v_color text := COALESCE(p_color, 'random');
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in to play'; END IF;
  IF p_to = auth.uid() THEN RAISE EXCEPTION 'You cannot challenge yourself'; END IF;
  IF p_to IS NOT NULL AND NOT EXISTS (SELECT 1 FROM auth.users WHERE id = p_to) THEN
    RAISE EXCEPTION 'User not found';
  END IF;
  PERFORM public.chess_validate_tc(p_initial_ms, p_increment_ms);
  IF v_color NOT IN ('white','black','random') THEN RAISE EXCEPTION 'Invalid color'; END IF;
  -- one pending challenge per (from, to)
  UPDATE public.chess_challenges SET status = 'cancelled'
  WHERE from_id = auth.uid() AND status = 'pending' AND to_id IS NOT DISTINCT FROM p_to;
  INSERT INTO public.chess_challenges (from_id, to_id, initial_ms, increment_ms, rated, color)
  VALUES (auth.uid(), p_to, p_initial_ms, p_increment_ms, COALESCE(p_rated, false), v_color)
  RETURNING id INTO v_id;
  RETURN v_id;
END $$;

CREATE OR REPLACE FUNCTION public.chess_challenge_accept(p_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  c public.chess_challenges%ROWTYPE;
  v_me uuid := auth.uid();
  v_game uuid;
  v_white_is_from boolean;
BEGIN
  IF v_me IS NULL THEN RAISE EXCEPTION 'Sign in to play'; END IF;
  SELECT * INTO c FROM public.chess_challenges WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Challenge not found'; END IF;
  IF c.status = 'accepted' THEN
    IF v_me IN (c.from_id, c.to_id) THEN RETURN c.game_id; END IF;  -- idempotent for the two players
    RAISE EXCEPTION 'Challenge is no longer available';
  END IF;
  IF c.status <> 'pending' THEN RAISE EXCEPTION 'Challenge is no longer available'; END IF;
  IF c.created_at < now() - interval '1 day' THEN RAISE EXCEPTION 'Challenge expired'; END IF;
  IF v_me = c.from_id THEN RAISE EXCEPTION 'You cannot accept your own challenge'; END IF;
  IF c.to_id IS NOT NULL AND c.to_id <> v_me THEN RAISE EXCEPTION 'This challenge is for someone else'; END IF;
  IF public.chess_in_active_game(v_me) THEN RAISE EXCEPTION 'You already have a game in progress'; END IF;
  IF public.chess_in_active_game(c.from_id) THEN RAISE EXCEPTION 'Your opponent is in another game right now'; END IF;

  v_white_is_from := CASE c.color WHEN 'white' THEN true WHEN 'black' THEN false ELSE random() < 0.5 END;
  IF v_white_is_from THEN
    v_game := public.chess_create_game(c.from_id, v_me, c.initial_ms, c.increment_ms, c.rated);
  ELSE
    v_game := public.chess_create_game(v_me, c.from_id, c.initial_ms, c.increment_ms, c.rated);
  END IF;
  DELETE FROM public.chess_seeks WHERE user_id IN (c.from_id, v_me);
  UPDATE public.chess_challenges SET status = 'accepted', game_id = v_game, to_id = COALESCE(to_id, v_me)
  WHERE id = p_id;
  RETURN v_game;
END $$;

CREATE OR REPLACE FUNCTION public.chess_challenge_decline(p_id uuid)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE public.chess_challenges SET status = CASE WHEN from_id = auth.uid() THEN 'cancelled' ELSE 'declined' END
  WHERE id = p_id AND status = 'pending' AND (from_id = auth.uid() OR to_id = auth.uid())
$$;

-- In-game chat (players only; max 5 messages per 10 s)
CREATE OR REPLACE FUNCTION public.chess_send_message(p_game_id uuid, p_body text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  g public.chess_games%ROWTYPE;
  v_body text := left(btrim(COALESCE(p_body, '')), 300);
BEGIN
  SELECT * INTO g FROM public.chess_games WHERE id = p_game_id;
  IF NOT FOUND OR auth.uid() IS NULL OR auth.uid() NOT IN (g.white_id, g.black_id) THEN
    RAISE EXCEPTION 'Not a player in this game';
  END IF;
  IF v_body = '' THEN RAISE EXCEPTION 'Message is empty'; END IF;
  IF (SELECT count(*) FROM public.chess_messages
      WHERE game_id = p_game_id AND user_id = auth.uid() AND created_at > now() - interval '10 seconds') >= 5 THEN
    RAISE EXCEPTION 'Slow down a little';
  END IF;
  INSERT INTO public.chess_messages (game_id, user_id, body) VALUES (p_game_id, auth.uid(), v_body);
END $$;

-- Friends
CREATE OR REPLACE FUNCTION public.friend_request(p_target uuid)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  f public.friendships%ROWTYPE;
  v_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in first'; END IF;
  IF p_target IS NULL OR p_target = auth.uid() THEN RAISE EXCEPTION 'You cannot add yourself'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = p_target) THEN RAISE EXCEPTION 'User not found'; END IF;
  -- Race-free: concurrent A→B and B→A requests both land on the pair index.
  INSERT INTO public.friendships (requester, addressee) VALUES (auth.uid(), p_target)
  ON CONFLICT ((LEAST(requester, addressee)), (GREATEST(requester, addressee))) DO NOTHING
  RETURNING id INTO v_id;
  IF v_id IS NOT NULL THEN RETURN 'requested'; END IF;

  SELECT * INTO f FROM public.friendships
  WHERE LEAST(requester, addressee) = LEAST(auth.uid(), p_target)
    AND GREATEST(requester, addressee) = GREATEST(auth.uid(), p_target)
  FOR UPDATE;
  IF f.status = 'accepted' THEN RETURN 'already_friends'; END IF;
  IF f.addressee = auth.uid() THEN  -- they asked me already: accept
    UPDATE public.friendships SET status = 'accepted', responded_at = now() WHERE id = f.id;
    RETURN 'accepted';
  END IF;
  RETURN 'pending';
END $$;

CREATE OR REPLACE FUNCTION public.friend_respond(p_id uuid, p_accept boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF COALESCE(p_accept, false) THEN
    UPDATE public.friendships SET status = 'accepted', responded_at = now()
    WHERE id = p_id AND addressee = auth.uid() AND status = 'pending';
  ELSE
    DELETE FROM public.friendships
    WHERE id = p_id AND status = 'pending' AND auth.uid() IN (requester, addressee);
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.friend_remove(p_other uuid)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  DELETE FROM public.friendships
  WHERE LEAST(requester, addressee) = LEAST(auth.uid(), p_other)
    AND GREATEST(requester, addressee) = GREATEST(auth.uid(), p_other)
$$;

-- Puzzles: Elo update against the puzzle's rating
CREATE OR REPLACE FUNCTION public.chess_puzzle_result(p_puzzle_rating int, p_solved boolean)
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_r int; v_exp numeric; v_new int; v_solved boolean := COALESCE(p_solved, false);
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in first'; END IF;
  IF p_puzzle_rating IS NULL OR p_puzzle_rating < 100 OR p_puzzle_rating > 3500 THEN RAISE EXCEPTION 'Invalid puzzle rating'; END IF;
  PERFORM public.chess_ensure_player(auth.uid());
  SELECT puzzle_rating INTO v_r FROM public.chess_players WHERE id = auth.uid() FOR UPDATE;
  v_exp := 1 / (1 + power(10::numeric, (p_puzzle_rating - v_r) / 400.0));
  v_new := GREATEST(100, v_r + round(24 * ((CASE WHEN v_solved THEN 1 ELSE 0 END) - v_exp))::int);
  UPDATE public.chess_players SET puzzle_rating = v_new,
    puzzles_solved = puzzles_solved + CASE WHEN v_solved THEN 1 ELSE 0 END,
    puzzles_failed = puzzles_failed + CASE WHEN v_solved THEN 0 ELSE 1 END
  WHERE id = auth.uid();
  RETURN v_new;
END $$;

-- Make sure I have a chess profile (call on first visit)
CREATE OR REPLACE FUNCTION public.chess_me()
RETURNS public.chess_players LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE p public.chess_players%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN RETURN NULL; END IF;
  PERFORM public.chess_ensure_player(auth.uid());
  SELECT * INTO p FROM public.chess_players WHERE id = auth.uid();
  RETURN p;
END $$;

-- ============================================================
-- Sweeper: resolves flags / abandonment even if nobody is online
-- ============================================================
CREATE OR REPLACE FUNCTION public.chess_sweep()
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r record; n int := 0;
BEGIN
  -- Only lock games that can actually be decided right now, so the sweeper
  -- never blocks moves in healthy games.
  FOR r IN
    SELECT id FROM public.chess_games
    WHERE status = 'active' AND (
      (ply < 2 AND turn_started_at < now() - interval '30 seconds')
      OR (ply >= 2 AND (
            turn_started_at + make_interval(secs => (CASE WHEN ply % 2 = 0 THEN white_ms ELSE black_ms END) / 1000.0) <= now()
         OR white_seen_at < now() - interval '20 seconds'
         OR black_seen_at < now() - interval '20 seconds')))
    FOR UPDATE SKIP LOCKED
  LOOP
    BEGIN
      IF public.chess_check_game(r.id) THEN n := n + 1; END IF;
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'chess_sweep: game % failed: %', r.id, SQLERRM;  -- one bad row must not stall the rest
    END;
  END LOOP;
  DELETE FROM public.chess_seeks WHERE pinged_at < now() - interval '1 minute';
  UPDATE public.chess_challenges SET status = 'expired'
  WHERE status = 'pending' AND created_at < now() - interval '1 day';
  RETURN n;
END $$;

DO $$
BEGIN
  PERFORM cron.unschedule('chess-sweep') WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'chess-sweep');
  PERFORM cron.schedule('chess-sweep', '5 seconds', 'SELECT public.chess_sweep()');
  -- A 5-second job writes ~17k rows/day into cron.job_run_details; keep a day of history.
  PERFORM cron.unschedule('chess-sweep-history') WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'chess-sweep-history');
  PERFORM cron.schedule('chess-sweep-history', '17 * * * *',
    $cmd$DELETE FROM cron.job_run_details WHERE jobid IN (SELECT jobid FROM cron.job WHERE jobname = 'chess-sweep') AND end_time < now() - interval '1 day'$cmd$);
END $$;

-- ============================================================
-- Privileges (Supabase grants EXECUTE on every new function to anon,
-- authenticated and service_role by default, so revoke explicitly)
-- ============================================================
REVOKE ALL ON FUNCTION public.chess_speed(int, int)                          FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.chess_elapsed_ms(timestamptz)                  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.chess_validate_tc(int, int)                    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.chess_cannot_mate(text, boolean)               FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.chess_in_active_game(uuid)                     FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.chess_ensure_player(uuid)                       FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.chess_player_rating(uuid, text)                 FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.chess_create_game(uuid, uuid, int, int, boolean) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.chess_finish(uuid, text, text)                  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.chess_check_game(uuid)                          FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.chess_lock_my_game(uuid)                        FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.chess_apply_move(uuid, uuid, int, text, text, text, int, text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.chess_sweep()                                   FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.chess_apply_move(uuid, uuid, int, text, text, text, int, text, text) TO service_role;

REVOKE ALL ON FUNCTION public.chess_heartbeat(uuid)                 FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.chess_claim(uuid)                     FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.chess_resign(uuid)                    FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.chess_abort(uuid)                     FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.chess_offer(uuid, text)               FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.chess_respond(uuid, text, boolean)    FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.chess_seek(int, int, boolean)         FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.chess_seek_ping()                     FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.chess_cancel_seek()                   FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.chess_challenge_create(uuid, int, int, boolean, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.chess_challenge_accept(uuid)          FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.chess_challenge_decline(uuid)         FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.chess_send_message(uuid, text)        FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.friend_request(uuid)                  FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.friend_respond(uuid, boolean)         FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.friend_remove(uuid)                   FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.chess_puzzle_result(int, boolean)     FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.chess_me()                            FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION
  public.chess_heartbeat(uuid), public.chess_claim(uuid), public.chess_resign(uuid), public.chess_abort(uuid),
  public.chess_offer(uuid, text), public.chess_respond(uuid, text, boolean),
  public.chess_seek(int, int, boolean), public.chess_seek_ping(), public.chess_cancel_seek(),
  public.chess_challenge_create(uuid, int, int, boolean, text), public.chess_challenge_accept(uuid),
  public.chess_challenge_decline(uuid), public.chess_send_message(uuid, text),
  public.friend_request(uuid), public.friend_respond(uuid, boolean), public.friend_remove(uuid),
  public.chess_puzzle_result(int, boolean), public.chess_me()
TO authenticated;
REVOKE ALL ON FUNCTION public.chess_lobby_stats() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.chess_lobby_stats() TO anon, authenticated;
