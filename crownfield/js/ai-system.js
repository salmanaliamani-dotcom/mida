// Computer opponent. It enumerates every legal action, plays each one on a
// cloned game state with the real rules, scores the result and keeps the best.
// Hard also looks one action further ahead.
import { CARD } from './card-system.js';
import { effAtk } from './combat-system.js';

export const DIFFICULTY = {
  easy: { label: 'Easy', noise: 9, blunder: 0.3, depth: 1 },
  normal: { label: 'Normal', noise: 2.5, blunder: 0.06, depth: 1 },
  hard: { label: 'Hard', noise: 0.4, blunder: 0, depth: 2 },
};

export function legalActions(g, p) {
  const s = g.s, pl = s.players[p], out = [];
  if (s.winner !== null || s.active !== p) return out;
  const seen = new Set();
  for (const h of pl.hand) {
    if (seen.has(h.id) || g.playBlockReason(p, h.id)) continue;
    seen.add(h.id);
    const card = CARD[h.id];
    const targets = g.validTargets(p, h.id);
    if (card.type === 'creature') {
      for (const lane of g.emptyLanes(p)) {
        if (card.target && targets.length) for (const target of targets) out.push({ type: 'play', uid: h.uid, id: h.id, lane, target });
        else out.push({ type: 'play', uid: h.uid, id: h.id, lane, target: null });
      }
    } else if (card.target === 'empty_lane') {
      for (const t of targets) out.push({ type: 'play', uid: h.uid, id: h.id, lane: t.lane, target: t });
    } else if (card.target) {
      for (const target of targets) out.push({ type: 'play', uid: h.uid, id: h.id, lane: null, target });
    } else out.push({ type: 'play', uid: h.uid, id: h.id, lane: null, target: null });
  }
  for (const c of g.creaturesOf(p)) if (g.canAttack(c)) out.push({ type: 'attack', lane: c.lane, uid: c.uid });
  return out;
}

export function applyAction(g, p, a) {
  if (a.type === 'play') return g.playCard(p, a.uid, { lane: a.lane, target: a.target });
  if (a.type === 'attack') return g.attack(p, a.lane);
  return false;
}

function creatureValue(c) {
  let v = 2 + effAtk(c) * 2 + (c.hp + c.shield) * 1.4;
  if (c.taunt) v += 2.5;
  if (c.burrow) v += 1.5;
  if (c.defender) v += 1;
  if (c.frozen) v -= effAtk(c) * 1.4;
  if (c.id === 'vampire') v += 2.5;
  if (c.id === 'shadow_fiend') v += 2;
  if (c.id === 'slime') v += 0.8;
  if (c.id === 'phoenix') v += 3;
  return v;
}

/** Score a state from player `me`'s point of view. */
export function evaluate(g, me) {
  const s = g.s, a = s.players[me], b = s.players[1 - me];
  if (s.winner !== null) return s.winner === me ? 1e6 : -1e6;
  let score = 0;
  // hero health matters more the lower it gets
  score += a.hp * 2.2 - Math.max(0, 10 - a.hp) * 2.5;
  score -= b.hp * 2.6 - Math.max(0, 10 - b.hp) * 3.5;
  for (const c of a.board) if (c) score += creatureValue(c);
  for (const c of b.board) if (c) score -= creatureValue(c) * 1.08;
  const foeTaunt = b.board.some((c) => c && c.taunt), myTaunt = a.board.some((c) => c && c.taunt);
  for (let l = 0; l < 4; l++) {
    const mine = a.board[l], theirs = b.board[l];
    if (mine && !theirs && !foeTaunt && !mine.frozen) score += effAtk(mine) * 1.3; // open lane to their hero
    if (theirs && !mine && !myTaunt && !theirs.frozen) score -= effAtk(theirs) * 1.7; // open lane to mine
    if (mine && theirs) {
      if (effAtk(mine) >= theirs.hp + theirs.shield && !theirs.burrow) score += 1.2;
      if (effAtk(theirs) >= mine.hp + mine.shield && !mine.burrow) score -= 1.2;
    }
  }
  score += (a.hand.length - b.hand.length) * 1.1;
  score += (a.maxMana - b.maxMana) * 1.6;
  score += a.extraTurns * 9 - b.extraTurns * 9;
  return score;
}

function scoreAfter(g, p, action, depth) {
  const sim = g.clone();
  if (!applyAction(sim, p, action)) return -Infinity;
  let score = evaluate(sim, p);
  if (depth > 1 && sim.s.winner === null) {
    let best = score;
    for (const next of legalActions(sim, p)) best = Math.max(best, scoreAfter(sim, p, next, depth - 1));
    score = best;
  }
  return score;
}

/** Returns the next action for player p, or null to end the turn. */
export function chooseAction(g, p, level = 'normal') {
  const cfg = DIFFICULTY[level] || DIFFICULTY.normal;
  const actions = legalActions(g, p);
  if (!actions.length) return null;
  if (cfg.blunder && Math.random() < cfg.blunder) {
    // a deliberate mistake: a random action, or stopping early
    return Math.random() < 0.35 ? null : actions[Math.floor(Math.random() * actions.length)];
  }
  const base = evaluate(g, p);
  let ranked = actions.map((a) => ({ a, score: scoreAfter(g, p, a, 1) }));
  if (cfg.depth > 1) {
    ranked.sort((x, y) => y.score - x.score);
    ranked = ranked.slice(0, 10).map(({ a }) => ({ a, score: scoreAfter(g, p, a, cfg.depth) }));
  }
  let best = null;
  for (const r of ranked) {
    r.score += (Math.random() - 0.5) * cfg.noise;
    if (r.a.type === 'play') r.score -= 0.6; // a card must be worth more than keeping it
    if (!best || r.score > best.score) best = r;
  }
  return best && best.score > base + 0.05 ? best.a : null;
}
