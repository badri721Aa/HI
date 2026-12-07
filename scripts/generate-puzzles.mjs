#!/usr/bin/env node
/**
 * generate-puzzles.mjs — mine verified chess tactics puzzles with Stockfish 19 (WASM, npm `stockfish`).
 *
 * Usage (from the repo root):
 *   node scripts/generate-puzzles.mjs [--minutes 45] [--target 700] [--lanes 4] [--work <dir>] [--seed 1]
 *       Plays engine-vs-engine games with randomized imperfection, mines puzzle candidates
 *       (lite net, MultiPV 2, depth 15), verifies each line again (full net, MultiPV 2, depth 18),
 *       appends verified puzzles to <work>/verified.jsonl, then assembles public/chess/puzzles.json.
 *       Re-running resumes: puzzles already in <work>/verified.jsonl are kept.
 *   node scripts/generate-puzzles.mjs --assemble [--work <dir>]
 *       Only rebuild public/chess/puzzles.json from <work>/verified.jsonl (themes, ratings, shuffle, ids).
 *   node scripts/generate-puzzles.mjs --validate [--file public/chess/puzzles.json]
 *       Check every puzzle (FEN valid, moves legal in sequence, ends on a solver move, unique ids/FENs)
 *       and print count, rating histogram and theme counts.
 *
 * Output format: [{ id, fen (solver to move), moves (UCI; [0] solver, odd = opponent), rating, themes }]
 *
 * Method (similar to lichess-puzzler):
 *  1. Noisy engine games (lite net; softmax over MultiPV 5 at depth 6–10 with a per-side temperature and
 *     blunder rate), starting from random 2–6 ply prefixes of common openings. Games that become lopsided
 *     are rewound to the last balanced position and continued with a different move, so each game yields
 *     many realistic middlegame/endgame positions.
 *  2. At every ply, each of the mover's plausible moves (its MultiPV 5) that is a mistake by the shallow
 *     eval (or walks into a mate) gives a candidate position for the other side. A depth-10 pre-filter,
 *     then MultiPV 2 at depth 15: the best move must be winning (>= +250cp or mate) and unique — the
 *     second-best is >= 200cp worse AND >= 0.3 worse in win-chance terms; when the best move mates, the
 *     second must not mate. The move must really have been a mistake (deep eval of the position before
 *     it: solver was not already winning, or it turned "winning" into "mate in <= 4"). Trivial equal
 *     recaptures and positions with < 3 legal moves are discarded.
 *  3. The line is extended with the opponent's best replies while the solver's moves stay unique
 *     (max 4 solver moves). Mate-in-<=4 lines must be unique all the way to checkmate, otherwise dropped.
 *  4. Every solver step is re-checked at depth 18 with the full net; any mismatch drops the puzzle.
 *  5. Assembly: themes are tagged heuristically with chess.js; the set is balanced (all multi-move lines,
 *     one-movers capped at 60%, mate-in-1 at 10%, forced check-escapes dropped); ratings come from a
 *     difficulty score (length, quiet/sacrifice/check/capture, uniqueness gap, engine discovery depth...)
 *     mapped by rank onto 600–2400 so the 200-point buckets are even.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { Chess } from 'chess.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);

// ---------------------------------------------------------------- args
const argv = process.argv.slice(2);
const arg = (name, def) => {
  const i = argv.indexOf(`--${name}`);
  if (i === -1) return def;
  const v = argv[i + 1];
  return v === undefined || v.startsWith('--') ? true : v;
};
const MINUTES = Number(arg('minutes', 45));
const TARGET = Number(arg('target', 700));
const LANES = Number(arg('lanes', Math.max(1, os.cpus().length)));
const WORK = path.resolve(arg('work', path.join(os.tmpdir(), 'chess-puzzle-work')));
const OUT = path.resolve(ROOT, arg('file', 'public/chess/puzzles.json'));
const SEED = Number(arg('seed', Date.now() % 1e9));
const MINE_DEPTH = Number(arg('mine-depth', 15));
const VERIFY_DEPTH = Number(arg('verify-depth', 18));

// ---------------------------------------------------------------- rng
function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
let rand = mulberry32(SEED);
const rint = (a, b) => a + Math.floor(rand() * (b - a + 1));
const pick = (arr) => arr[Math.floor(rand() * arr.length)];

// ---------------------------------------------------------------- engine
class Engine {
  constructor(flavor, hash = 64) {
    this.flavor = flavor;
    this.hash = hash;
    this.path = require('stockfish').findEngine
      ? require('stockfish').findEngine(flavor)
      : path.join(ROOT, `node_modules/stockfish/bin/stockfish-19-${flavor}.js`);
    this.proc = spawn(process.execPath, [this.path], { stdio: ['pipe', 'pipe', 'ignore'] });
    this.waiter = null;
    readline.createInterface({ input: this.proc.stdout }).on('line', (l) => this.waiter && this.waiter(l));
    this.proc.on('exit', () => { this.dead = true; if (this.waiter) this.waiter('bestmove (none) uciok readyok'); });
    this.multipv = 1;
  }
  send(cmd) { this.proc.stdin.write(cmd + '\n'); }
  waitFor(pred, onLine) {
    return new Promise((resolve) => {
      this.waiter = (line) => {
        if (onLine) onLine(line);
        if (pred(line)) { this.waiter = null; resolve(line); }
      };
    });
  }
  async init() {
    const p = this.waitFor((l) => l === 'uciok');
    this.send('uci');
    await p;
    this.send(`setoption name Hash value ${this.hash}`);
    await this.ready();
  }
  async ready() {
    const p = this.waitFor((l) => l === 'readyok');
    this.send('isready');
    await p;
  }
  async newGame() { this.send('ucinewgame'); await this.ready(); }
  /** Returns { lines: [{move, cp, mate, pv, depth}], depth, stableDepth } sorted by multipv. Scores are side-to-move POV. */
  async analyse(fen, { depth, multipv = 1, movetime }) {
    if (multipv !== this.multipv) {
      this.send(`setoption name MultiPV value ${multipv}`);
      this.multipv = multipv;
    }
    const byPv = new Map();
    let stableDepth = 0, lastBest = null, maxDepth = 0;
    const onLine = (line) => {
      if (!line.startsWith('info ') || !line.includes(' pv ') || line.includes('bound')) return;
      const t = line.split(' ');
      const get = (k) => { const i = t.indexOf(k); return i === -1 ? null : t[i + 1]; };
      const d = Number(get('depth'));
      const mpv = Number(get('multipv') || 1);
      const si = t.indexOf('score');
      const kind = t[si + 1], val = Number(t[si + 2]);
      const pv = t.slice(t.indexOf('pv') + 1);
      byPv.set(mpv, { move: pv[0], cp: kind === 'cp' ? val : null, mate: kind === 'mate' ? val : null, pv, depth: d });
      if (mpv === 1) {
        if (pv[0] !== lastBest) { lastBest = pv[0]; stableDepth = d; }
        maxDepth = Math.max(maxDepth, d);
      }
    };
    const done = this.waitFor((l) => l.startsWith('bestmove'), onLine);
    this.send(`position fen ${fen}`);
    this.send(`go depth ${depth}${movetime ? ` movetime ${movetime}` : ''}`);
    const bm = await done;
    const lines = [...byPv.entries()].sort((a, b) => a[0] - b[0]).map((e) => e[1]);
    const best = bm.split(' ')[1];
    if (lines.length && lines[0].move !== best) {
      // should not happen with depth-limited search; keep engine's final choice first
      const i = lines.findIndex((l) => l.move === best);
      if (i > 0) lines.unshift(...lines.splice(i, 1));
    }
    return { lines, depth: maxDepth, stableDepth, bestmove: best };
  }
  quit() { try { this.send('quit'); this.proc.kill(); } catch {} }
}

// ---------------------------------------------------------------- eval helpers
const MATE_CP = 100000;
const toCp = (l) => (l.mate != null ? (l.mate > 0 ? MATE_CP - l.mate * 100 : -MATE_CP - l.mate * 100) : l.cp);
const winChances = (l) => {
  if (l.mate != null) return l.mate > 0 ? 1 : -1;
  return 2 / (1 + Math.exp(-0.00368208 * l.cp)) - 1;
};
/** best move winning & unique by the puzzle criterion (scores side-to-move POV) */
function uniqueWin(lines, minCp = 250) {
  const [a, b] = lines;
  if (!a) return { ok: false };
  if (a.mate != null && a.mate > 0) {
    if (b && b.mate != null && b.mate > 0) return { ok: false };
    const gap = b ? 1 - winChances(b) : 2;
    // long mates are treated like big advantages: the alternative must not be crushing as well
    if (a.mate > 4 && gap < 0.3) return { ok: false };
    return { ok: true, mate: a.mate, gap };
  }
  if (a.mate != null || a.cp < minCp) return { ok: false };
  if (!b) return { ok: true, gap: 2 };
  const cpGap = toCp(a) - toCp(b);
  const wcGap = winChances(a) - winChances(b);
  if (cpGap >= 200 && wcGap >= 0.3) return { ok: true, gap: wcGap };
  return { ok: false };
}

// ---------------------------------------------------------------- chess helpers
const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const fenKey = (fen) => fen.split(' ').slice(0, 4).join(' ');
const uciOf = (m) => m.from + m.to + (m.promotion || '');
function playUci(chess, uci) {
  return chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
}
function material(chess, color) {
  let s = 0;
  for (const row of chess.board()) for (const sq of row) if (sq && sq.color === color) s += VAL[sq.type];
  return s;
}
const matDiff = (chess, color) => material(chess, color) - material(chess, color === 'w' ? 'b' : 'w');
function nonPawnTotal(chess) {
  let s = 0;
  for (const row of chess.board()) for (const sq of row) if (sq && sq.type !== 'p') s += VAL[sq.type];
  return s;
}

// ---------------------------------------------------------------- openings
const OPENINGS = [
  'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6', 'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 c2c3 g8f6',
  'e2e4 e7e5 g1f3 b8c6 d2d4 e5d4 f3d4 g8f6', 'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6',
  'e2e4 c7c5 b1c3 b8c6 g2g3 g7g6 f1g2 f8g7', 'e2e4 c7c5 g1f3 b8c6 d2d4 c5d4 f3d4 g7g6',
  'e2e4 e7e6 d2d4 d7d5 b1c3 g8f6 c1g5 f8e7', 'e2e4 c7c6 d2d4 d7d5 e4e5 c8f5 g1f3 e7e6',
  'e2e4 d7d5 e4d5 d8d5 b1c3 d5a5 d2d4 g8f6', 'e2e4 g8f6 e4e5 f6d5 d2d4 d7d6 g1f3 c8g4',
  'e2e4 d7d6 d2d4 g8f6 b1c3 g7g6 f2f4 f8g7', 'd2d4 d7d5 c2c4 e7e6 b1c3 g8f6 c1g5 f8e7',
  'd2d4 d7d5 c2c4 d5c4 g1f3 g8f6 e2e3 e7e6', 'd2d4 d7d5 c2c4 c7c6 g1f3 g8f6 b1c3 d5c4',
  'd2d4 g8f6 c2c4 g7g6 b1c3 f8g7 e2e4 d7d6', 'd2d4 g8f6 c2c4 e7e6 b1c3 f8b4 e2e3 e8g8',
  'd2d4 g8f6 c2c4 e7e6 g1f3 b7b6 g2g3 c8b7', 'd2d4 f7f5 g2g3 g8f6 f1g2 g7g6 g1f3 f8g7',
  'd2d4 d7d5 c1f4 g8f6 e2e3 c7c5 c2c3 b8c6', 'c2c4 e7e5 b1c3 g8f6 g1f3 b8c6 g2g3 d7d5',
  'g1f3 d7d5 g2g3 g8f6 f1g2 c7c6 e1g1 c8g4', 'e2e4 e7e5 f2f4 e5f4 g1f3 g7g5 h2h4 g5g4',
  'e2e4 e7e5 g1f3 g8f6 f3e5 d7d6 e5f3 f6e4', 'e2e4 e7e5 b1c3 g8f6 f2f4 d7d5 f4e5 f6e4',
  'e2e4 c7c5 c2c3 g8f6 e4e5 f6d5 d2d4 c5d4', 'd2d4 g8f6 c2c4 c7c5 d4d5 b7b5 c4b5 a7a6',
  'e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 f3g5 d7d5', 'd2d4 g8f6 g1f3 e7e6 c1g5 c7c5 e2e3 d8b6',
  'e2e4 c7c5 g1f3 e7e6 d2d4 c5d4 f3d4 a7a6', 'b2b3 e7e5 c1b2 b8c6 e2e3 g8f6 f1b5 d7d6',
  'e2e4 e7e5 d2d4 e5d4 d1d4 b8c6 d4e3 g8f6', 'e2e4 b7b6 d2d4 c8b7 f1d3 e7e6 g1f3 c7c5',
  'd2d4 e7e6 c2c4 f8b4 c1d2 d8e7 g1f3 g8f6', 'e2e4 e7e5 g1f3 d7d6 d2d4 e5d4 f3d4 g8f6',
  'f2f4 d7d5 g1f3 g8f6 e2e3 g7g6 f1e2 f8g7', 'e2e4 c7c5 g1f3 d7d6 f1b5 c8d7 b5d7 d8d7',
];

// ---------------------------------------------------------------- game play + mining
const seen = new Set(); // fen keys of mined / attempted candidates
let verifiedCount = 0;
const stats = { games: 0, plies: 0, candidates: 0, mateCand: 0, quickReject: 0, notUnique: 0, recapture: 0, notMistake: 0, lineFail: 0, mined: 0, verified: 0, rejectedVerify: 0 };

function chooseMove(lines, temp, blunder) {
  if (lines.length === 1) return lines[0].move;
  if (rand() < blunder) return pick(lines).move;
  const best = toCp(lines[0]);
  const ws = lines.map((l) => Math.exp(Math.max(-50, (toCp(l) - best) / temp)));
  let r = rand() * ws.reduce((a, b) => a + b, 0);
  for (let i = 0; i < lines.length; i++) { r -= ws[i]; if (r <= 0) return lines[i].move; }
  return lines[0].move;
}

/** recursive continuation helper: position `chess` has solver to move, `res`/`u` already computed & unique */
async function continueLine(eng, chess, moves, steps, res, u, mateMode, step) {
  const m = res.lines[0].move;
  steps.push({ gap: u.gap, stable: res.stableDepth, mate: u.mate ?? null, cp: res.lines[0].cp });
  if (!playUci(chess, m)) return null;
  moves.push(m);
  if (chess.isCheckmate()) return { moves, steps };
  if (chess.isGameOver()) return null;
  if (step >= 3) return mateMode ? null : { moves, steps };
  const opp = await eng.analyse(chess.fen(), { depth: MINE_DEPTH, multipv: 1 });
  const reply = opp.lines[0]?.move;
  if (!reply) return mateMode ? null : { moves, steps };
  const ch2 = new Chess(chess.fen());
  playUci(ch2, reply);
  const nxt = await eng.analyse(ch2.fen(), { depth: MINE_DEPTH, multipv: 2 });
  const un = uniqueWin(nxt.lines);
  if (!un.ok) return mateMode ? null : { moves, steps };
  moves.push(reply);
  return continueLine(eng, ch2, moves, steps, nxt, un, mateMode, step + 1);
}

/** Build a puzzle line from a solver-to-move fen with an initial multipv-2 analysis. */
async function buildLine(eng, fen, first) {
  if (new Chess(fen).moves().length < 3) return null; // (nearly) forced first move: not a puzzle
  const u = uniqueWin(first.lines);
  if (!u.ok) return null;
  const mateMode = u.mate != null && u.mate <= 4;
  const chess = new Chess(fen);
  const r = await continueLine(eng, chess, [], [], first, u, mateMode, 0);
  if (!r) return null;
  if (mateMode && !chess.isCheckmate()) {
    // continueLine mutates `chess` only along the first move; recheck on a replay
    const c = new Chess(fen);
    for (const m of r.moves) playUci(c, m);
    if (!c.isCheckmate()) return null;
  }
  return { fen, moves: r.moves, steps: r.steps, mateMode };
}

/** Verify with the full net at VERIFY_DEPTH: each solver move must be best and unique. */
async function verify(eng, pz) {
  const chess = new Chess(pz.fen);
  const vsteps = [];
  for (let i = 0; i < pz.moves.length; i++) {
    if (i % 2 === 0) {
      const res = await eng.analyse(chess.fen(), { depth: VERIFY_DEPTH, multipv: 2, movetime: 20000 });
      if (res.depth < VERIFY_DEPTH) return null;
      const u = uniqueWin(res.lines);
      if (!u.ok || res.lines[0].move !== pz.moves[i]) return null;
      if (pz.mateMode && u.mate == null) return null;
      vsteps.push({ gap: u.gap, stable: res.stableDepth, mate: u.mate ?? null, cp: res.lines[0].cp, pv: res.lines[0].pv.slice(0, 3) });
    }
    if (!playUci(chess, pz.moves[i])) return null;
  }
  if (pz.mateMode && !chess.isCheckmate()) return null;
  return { ...pz, vsteps };
}

function isTrivialRecapture(prevMove, fen, firstUci) {
  // prevMove: opponent's last move (chess.js move object) that led to fen
  if (!prevMove || !prevMove.captured) return false;
  if (firstUci.slice(2, 4) !== prevMove.to) return false;
  const c = new Chess(fen);
  const m = playUci(c, firstUci);
  if (!m || !m.captured) return false;
  return VAL[m.captured] <= VAL[prevMove.captured];
}

async function playGame(play, mine, verifier, deadline, out) {
  const chess = new Chess();
  const line = pick(OPENINGS).split(' ');
  const n = rint(2, 6);
  for (let i = 0; i < n; i++) playUci(chess, line[i]);
  if (rand() < 0.35) chess.move(pick(chess.moves({ verbose: true })));
  const depth = rint(6, 10);
  const temp = { w: 15 + rand() * 100, b: 15 + rand() * 100 };
  const blunder = { w: 0.02 + rand() * 0.1, b: 0.02 + rand() * 0.1 };
  await play.newGame();
  let decisive = 0, lopsided = 0, rewinds = 0;
  const lastPlayed = new Map(); // fen -> uci last played from it
  const trail = []; // per played ply: { fen, absCp } — used to rewind lopsided games to a balanced position
  const banned = new Map(); // fen -> Set(uci) moves not to repeat after a rewind
  for (let ply = 0; ply < 400 && trail.length < 200 && !chess.isGameOver(); ply++) {
    if (Date.now() > deadline || verifiedCount >= TARGET) break;
    const fen = chess.fen();
    const res = await play.analyse(fen, { depth, multipv: 5 });
    if (!res.lines.length) break;
    const bestCp = toCp(res.lines[0]);
    // ---- candidate detection. Every plausible move of the side to move (its shallow MultiPV 5) that is a
    // mistake by the shallow eval gives a candidate position for the OTHER side (the solver).
    if (trail.length >= 3) {
      const L = res.lines;
      const solverBefore = -bestCp;
      const moverMated = L[0].mate != null && L[0].mate < 0;
      const cands = [];
      for (const l of L) {
        const lost = bestCp - toCp(l);
        const mateChance = l.mate != null && l.mate < 0 && !moverMated; // walks into a mate it wasn't already facing
        if (mateChance || (solverBefore < 400 && lost >= 150 && -toCp(l) >= 150)) cands.push({ l, mateChance, src: mateChance ? 'mate' : 'blunder' });
      }
      cands.sort((x, y) => (y.mateChance - x.mateChance) || (rand() - 0.5));
      let preSolver = null; // deep eval of `fen`, solver POV (lazy)
      let preSolverMates = false;
      for (const { l, mateChance, src } of cands.slice(0, 3)) {
        const after = new Chess(fen);
        const pmove = playUci(after, l.move);
        if (!pmove || after.isGameOver()) continue;
        const cfen = after.fen();
        const key = fenKey(cfen);
        if (seen.has(key)) continue;
        seen.add(key);
        stats.candidates++;
        if (mateChance) stats.mateCand++;
        // cheap pre-filter, then the real check at MINE_DEPTH
        const quick = await mine.analyse(cfen, { depth: 10, multipv: 2 });
        const q = quick.lines;
        const quickOk = q[0] && (q[0].mate > 0 || (toCp(q[0]) >= 150 && (!q[1] || toCp(q[0]) - toCp(q[1]) >= 120)));
        const first = quickOk ? await mine.analyse(cfen, { depth: MINE_DEPTH, multipv: 2 }) : null;
        const u = first ? uniqueWin(first.lines) : { ok: false };
        if (!quickOk) { stats.quickReject++; continue; }
        if (!u.ok) { stats.notUnique++; continue; }
        if (isTrivialRecapture(pmove, cfen, first.lines[0].move)) { stats.recapture++; continue; }
        // was the opponent's move a mistake? deep eval of the position before it (solver POV)
        if (preSolver === null) {
          const pre = await mine.analyse(fen, { depth: MINE_DEPTH - 1, multipv: 1 });
          preSolver = -toCp(pre.lines[0]);
          preSolverMates = pre.lines[0].mate != null && pre.lines[0].mate < 0;
        }
        const firstCp = toCp(first.lines[0]);
        const wasMistake =
          (firstCp - preSolver >= 200 && preSolver < 300) ||
          (u.mate != null && u.mate <= 4 && !preSolverMates); // from winning to mate
        if (!wasMistake) { stats.notMistake++; continue; }
        const pz = await buildLine(mine, cfen, first);
        if (!pz) { stats.lineFail++; continue; }
        stats.mined++;
        stats['src_' + src] = (stats['src_' + src] || 0) + 1;
        pz.ply = trail.length + n + 1;
        pz.prevUci = l.move;
        pz.preCp = preSolver;
        // verify right away with the full net
        const v = await verify(verifier, pz);
        if (v) {
          verifiedCount++;
          stats.verified++;
          out.write(JSON.stringify(v) + '\n');
        } else stats.rejectedVerify++;
      }
    }
    // ---- rewind lopsided games to the last balanced position (more middlegame/endgame material per game)
    lopsided = Math.abs(bestCp) >= 500 ? lopsided + 1 : 0;
    if (lopsided >= 4 && rewinds < 12) {
      let j = trail.length - 1;
      while (j >= 0 && trail[j].absCp >= 150) j--;
      if (j >= 0) {
        while (trail.length > j) { chess.undo(); trail.pop(); }
        const bfen = chess.fen();
        if (!banned.has(bfen)) banned.set(bfen, new Set());
        banned.get(bfen).add(lastPlayed.get(bfen));
        rewinds++; lopsided = 0;
        continue;
      }
    }
    let choices = res.lines;
    const ban = banned.get(fen);
    if (ban) { const f = choices.filter((l) => !ban.has(l.move)); if (f.length) choices = f; }
    const mv = chooseMove(choices, temp[chess.turn()], blunder[chess.turn()]);
    if (!playUci(chess, mv)) break;
    lastPlayed.set(fen, mv);
    trail.push({ fen, absCp: Math.abs(bestCp) });
    decisive = Math.abs(bestCp) >= 1000 ? decisive + 1 : 0;
    if (decisive >= 6) break;
  }
  stats.games++;
  stats.plies += chess.history().length;
}

async function lane(i, deadline, out) {
  const play = new Engine('lite-single', 16);
  const mine = new Engine('lite-single', 64);
  const verifier = new Engine('single', 64);
  await Promise.all([play.init(), mine.init(), verifier.init()]);
  while (Date.now() < deadline && verifiedCount < TARGET) {
    try {
      await playGame(play, mine, verifier, deadline, out);
    } catch (e) {
      console.error(`lane ${i}:`, e);
    }
  }
  play.quit(); mine.quit(); verifier.quit();
}

async function generate() {
  fs.mkdirSync(WORK, { recursive: true });
  const file = path.join(WORK, 'verified.jsonl');
  if (fs.existsSync(file)) {
    for (const l of fs.readFileSync(file, 'utf8').split('\n')) {
      if (!l.trim()) continue;
      const p = JSON.parse(l);
      if (!seen.has(fenKey(p.fen))) { seen.add(fenKey(p.fen)); verifiedCount++; }
    }
  }
  console.log(`seed=${SEED} lanes=${LANES} minutes=${MINUTES} target=${TARGET} work=${WORK} existing=${verifiedCount}`);
  const out = fs.createWriteStream(file, { flags: 'a' });
  const t0 = Date.now();
  const deadline = t0 + MINUTES * 60e3;
  const timer = setInterval(() => {
    const min = ((Date.now() - t0) / 60e3).toFixed(1);
    console.log(`[${min}m] total=${verifiedCount} ${JSON.stringify(stats)}`);
  }, 60e3);
  await Promise.all(Array.from({ length: LANES }, (_, i) => lane(i, deadline, out)));
  clearInterval(timer);
  await new Promise((r) => out.end(r));
  console.log(`done: total=${verifiedCount} ${JSON.stringify(stats)}`);
}

// ---------------------------------------------------------------- themes & rating
function tagThemes(p) {
  const themes = new Set();
  const c = new Chess(p.fen);
  const solver = c.turn();
  const opp = solver === 'w' ? 'b' : 'w';
  const nSolver = Math.ceil(p.moves.length / 2);
  const mat0 = matDiff(c, solver);
  const npm = nonPawnTotal(c);
  const fullmove = Number(p.fen.split(' ')[5]);
  // phase
  if (npm <= 26) themes.add('endgame');
  else if (fullmove <= 12) themes.add('opening');
  else themes.add('middlegame');

  const feats = { nSolver, quiet: false, check: false, capture: false, hanging: false, sacrifice: false, fork: false, promotion: false };
  let minMat = mat0;
  for (let i = 0; i < p.moves.length; i++) {
    const solverMove = i % 2 === 0;
    const before = new Chess(c.fen());
    const m = playUci(c, p.moves[i]);
    if (solverMove) {
      if (m.promotion) feats.promotion = true;
      if (i === 0) {
        feats.check = c.inCheck();
        feats.capture = !!m.captured;
        feats.quiet = !m.captured && !c.inCheck() && !m.promotion;
        if (m.captured && VAL[m.captured] >= 3 && before.attackers(m.to, opp).length === 0) feats.hanging = true;
      }
      // fork: moved piece attacks >= 2 valuable enemy pieces (checked on all solver moves but the last, or the only one)
      const lastSolver = i >= p.moves.length - 1;
      if ((!lastSolver || nSolver === 1) && m.piece !== 'k' && !c.isCheckmate()) {
        let n = 0;
        const myVal = VAL[m.piece];
        for (const row of c.board()) for (const sq of row) {
          if (!sq || sq.color !== opp || sq.type === 'p') continue;
          if (!c.attackers(sq.square, solver).includes(m.to)) continue;
          const defended = c.attackers(sq.square, opp).length > 0;
          if (sq.type === 'k' || VAL[sq.type] > myVal || !defended) n++;
        }
        // the forking piece should not simply be lost for free
        const attackedBy = c.attackers(m.to, opp);
        const safe = attackedBy.length === 0 || c.attackers(m.to, solver).length > 0 || c.inCheck();
        if (n >= 2 && (safe || c.inCheck())) feats.fork = true;
      }
    } else {
      minMat = Math.min(minMat, matDiff(c, solver));
    }
  }
  // for one-move lines consider the engine's expected reply too
  const v1 = p.vsteps?.[p.vsteps.length - 1];
  if (v1?.pv?.[1] && !c.isGameOver()) {
    const c2 = new Chess(c.fen());
    if (playUci(c2, v1.pv[1])) minMat = Math.min(minMat, matDiff(c2, solver));
  }
  if (minMat <= mat0 - 2) feats.sacrifice = true;
  const mate = c.isCheckmate();
  if (mate) {
    themes.add('mate');
    if (nSolver <= 3) themes.add(`mateIn${nSolver}`);
  } else {
    const lastCp = p.vsteps?.[p.vsteps.length - 1]?.cp;
    if (lastCp != null) themes.add(lastCp >= 600 ? 'crushing' : 'advantage');
  }
  if (feats.fork) themes.add('fork');
  if (feats.hanging && !feats.sacrifice && nSolver <= 2) themes.add('hangingPiece');
  if (feats.promotion) themes.add('promotion');
  if (feats.sacrifice) themes.add('sacrifice');
  if (feats.check) themes.add('check');
  if (feats.capture) themes.add('capture');
  if (feats.quiet) themes.add('quiet');
  if (nSolver === 1) themes.add('short');
  if (nSolver >= 3) themes.add('long');
  return { themes: [...themes], feats, mate };
}

function difficulty(p, t, r) {
  const f = t.feats;
  const vs = p.vsteps || p.steps;
  const c = new Chess(p.fen);
  const legal = c.moves({ verbose: true });
  const first = legal.find((m) => uciOf(m) === p.moves[0]);
  let d = 0;
  d += 1.0 * (f.nSolver - 1);
  if (t.mate && f.nSolver === 1) d -= 1.4;
  if (t.mate && f.nSolver > 1) d -= 0.3; // forcing (checks) make mates a bit easier to calculate
  if (f.quiet) d += 1.0;
  if (f.check) d -= 0.35;
  if (f.capture && !f.sacrifice) d -= 0.35;
  if (f.hanging) d -= 0.6;
  if (f.sacrifice) d += 0.9;
  if (f.fork) d += 0.2;
  // "obvious" capture: takes the most valuable piece that can be taken at all
  const maxCap = Math.max(0, ...legal.filter((m) => m.captured).map((m) => VAL[m.captured]));
  if (first?.captured && VAL[first.captured] >= maxCap) d -= 0.35;
  // underpromotion / king moves / backward moves are less natural
  if (first?.promotion && first.promotion !== 'q') d += 0.8;
  if (first?.piece === 'k') d += 0.4;
  const gap = Math.min(1, vs[0].gap ?? 1);
  d += 1.4 * (1 - gap);
  // depth at which the engines settled on the solution (mining lite net & verification full net)
  const stable = ((p.steps?.[0]?.stable ?? 1) + (p.vsteps?.[0]?.stable ?? 1)) / 2;
  d += 0.1 * Math.min(stable, 16);
  d += 0.01 * legal.length;
  d += (r() - 0.5) * 0.7;
  return d;
}

/** pick a balanced subset: all multi-move lines; cap one-movers (esp. hanging pieces) and mate-in-1 */
function balance(list, r) {
  const shuffled = (a) => a.map((x) => [r(), x]).sort((u, v) => u[0] - v[0]).map((e) => e[1]);
  const multi = list.filter((x) => x.t.feats.nSolver > 1);
  const mateIn1 = shuffled(list.filter((x) => x.t.feats.nSolver === 1 && x.t.mate));
  const one = list.filter((x) => x.t.feats.nSolver === 1 && !x.t.mate);
  const MAX_ONE_SHARE = Number(arg('one-move-share', 0.6));
  // total N with: multi + oneMovers = N, oneMovers <= share*N  ->  N <= multi / (1 - share)
  const N = Math.min(list.length, Math.floor(multi.length / (1 - MAX_ONE_SHARE)));
  let budget = N - multi.length;
  const m1 = mateIn1.slice(0, Math.min(mateIn1.length, Math.floor(N * 0.1), budget));
  budget -= m1.length;
  // prefer variety among one-movers: interesting ones first, then plain captures of hanging pieces
  const prio = (x) => {
    const f = x.t.feats;
    let s = r() * 0.5;
    if (f.quiet) s += 2; if (f.sacrifice) s += 2; if (f.fork) s += 1.5; if (f.promotion) s += 1;
    if (f.check) s += 0.5; if (f.hanging) s -= 1;
    return s;
  };
  const oneSel = one.map((x) => [prio(x), x]).sort((u, v) => v[0] - u[0]).slice(0, Math.max(0, budget)).map((e) => e[1]);
  return [...multi, ...m1, ...oneSel];
}

function assemble() {
  const file = path.join(WORK, 'verified.jsonl');
  const raw = fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
  const byKey = new Map();
  for (const p of raw) if (!byKey.has(fenKey(p.fen))) byKey.set(fenKey(p.fen), p);
  const r = mulberry32(12345);
  let list = [...byKey.values()].map((p) => ({ p, t: tagThemes(p) }));
  console.log(`verified puzzles available: ${list.length}`);
  // drop "escape the check" starts with very few options: they're forced rather than tactical
  list = list.filter((x) => {
    const c = new Chess(x.p.fen);
    return !(c.inCheck() && c.moves().length <= 5);
  });
  list = balance(list, r);
  list.forEach((x) => (x.d = difficulty(x.p, x.t, r)));
  list.sort((a, b) => a.d - b.d);
  const N = list.length;
  list.forEach((x, i) => {
    const pct = (i + 0.5) / N;
    x.rating = Math.max(600, Math.min(2399, Math.round(600 + 1800 * pct + (r() - 0.5) * 40)));
  });
  // shuffle
  for (let i = N - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  const out = list.map((x, i) => ({
    id: 'p' + String(i + 1).padStart(5, '0'),
    fen: x.p.fen,
    moves: x.p.moves,
    rating: x.rating,
    themes: x.t.themes,
  }));
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(out));
  console.log(`wrote ${out.length} puzzles to ${path.relative(ROOT, OUT)} (${(fs.statSync(OUT).size / 1024).toFixed(1)} KB)`);
}

// ---------------------------------------------------------------- validation
function validate() {
  const data = JSON.parse(fs.readFileSync(OUT, 'utf8'));
  const errors = [];
  const ids = new Set(), fens = new Set();
  const hist = {}, themes = {}, lens = {};
  if (!Array.isArray(data)) errors.push('not an array');
  for (const p of data) {
    const where = p.id ?? JSON.stringify(p).slice(0, 60);
    if (typeof p.id !== 'string' || ids.has(p.id)) errors.push(`${where}: missing/duplicate id`);
    ids.add(p.id);
    if (fens.has(p.fen)) errors.push(`${where}: duplicate fen`);
    fens.add(p.fen);
    let c;
    try { c = new Chess(p.fen); } catch (e) { errors.push(`${where}: invalid fen (${e.message})`); continue; }
    if (!Array.isArray(p.moves) || p.moves.length === 0 || p.moves.length % 2 === 0)
      errors.push(`${where}: moves must be non-empty and end on a solver move (odd length)`);
    for (let i = 0; i < (p.moves?.length ?? 0); i++) {
      const u = p.moves[i];
      if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(u)) { errors.push(`${where}: bad uci ${u}`); break; }
      let m = null;
      try { m = playUci(c, u); } catch { m = null; }
      if (!m) { errors.push(`${where}: illegal move ${u} at ${i}`); break; }
      if (m.promotion && u.length !== 5) errors.push(`${where}: promotion without piece ${u}`);
    }
    if (p.themes?.includes('mate') && !c.isCheckmate()) errors.push(`${where}: tagged mate but final position not mate`);
    if (!Number.isInteger(p.rating) || p.rating < 400 || p.rating > 3000) errors.push(`${where}: bad rating`);
    const b = Math.floor(p.rating / 200) * 200;
    hist[b] = (hist[b] || 0) + 1;
    for (const t of p.themes || []) themes[t] = (themes[t] || 0) + 1;
    const n = Math.ceil(p.moves.length / 2);
    lens[n] = (lens[n] || 0) + 1;
  }
  console.log(`file: ${path.relative(ROOT, OUT)} (${(fs.statSync(OUT).size / 1024).toFixed(1)} KB)`);
  console.log(`count: ${data.length}`);
  console.log('rating histogram:');
  for (const k of Object.keys(hist).map(Number).sort((a, b) => a - b)) console.log(`  ${k}-${k + 199}: ${hist[k]}`);
  console.log('solver moves:', JSON.stringify(lens));
  console.log('themes:', Object.entries(themes).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}=${v}`).join(' '));
  if (errors.length) {
    console.log(`VALIDATION FAILED: ${errors.length} error(s)`);
    for (const e of errors.slice(0, 30)) console.log('  ' + e);
    process.exitCode = 1;
  } else console.log('VALIDATION OK');
}

// ---------------------------------------------------------------- main
if (argv.includes('--validate')) validate();
else if (argv.includes('--assemble')) assemble();
else {
  await generate();
  assemble();
  validate();
  process.exit(0);
}
