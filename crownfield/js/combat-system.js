// Combat rules: who a creature attacks, how damage, shields, burrow, freeze and
// death are resolved. Every function takes the Game (`g`) so the AI can run the
// exact same rules on cloned states.
import { CARD, EFFECTS } from './card-system.js';

export const effAtk = (c) => Math.max(0, c.atk + c.tempAtk);

export function canAttack(g, c) {
  if (!c || g.s.winner !== null || g.s.active !== c.owner) return false;
  return !c.sick && !c.frozen && c.attacks < c.maxAttacks && effAtk(c) > 0;
}

/** Why a creature cannot attack right now (for UI hints), or null if it can. */
export function attackBlockReason(g, c) {
  if (g.s.active !== c.owner) return 'Not your turn';
  if (c.frozen) return 'Frozen';
  if (c.sick) return 'Just summoned — ready next turn';
  if (c.attacks >= c.maxAttacks) return 'Already attacked';
  if (effAtk(c) <= 0) return 'Has no Attack';
  return null;
}

/** Target of an attack coming down `lane` from player p: a Taunt creature, else
 *  the creature across the lane, else the enemy hero. */
export function attackTarget(g, p, lane) {
  const foe = g.s.players[1 - p];
  const taunts = foe.board.filter((c) => c && c.taunt);
  if (taunts.length) {
    taunts.sort((a, b) => Math.abs(a.lane - lane) - Math.abs(b.lane - lane));
    return { kind: 'creature', uid: taunts[0].uid };
  }
  const across = foe.board[lane];
  if (across) return { kind: 'creature', uid: across.uid };
  return { kind: 'hero', player: 1 - p };
}

export function hitCreature(g, c, amount, source, kind) {
  if (!c || c.hp <= 0 || c.dead) return 0;
  if (kind === 'combat' && c.defender) amount = Math.max(0, amount - 1);
  if (kind === 'ability' && g.s.rules.landPowers && g.s.lanes[c.lane] === 'swamp') amount = Math.max(0, amount - 1); // Mire
  const absorbed = Math.min(c.shield, amount);
  c.shield -= absorbed;
  amount -= absorbed;
  c.hp -= amount;
  g.emit('damage', { target: g.ref(c), amount, absorbed, hp: c.hp, shield: c.shield, combat: kind === 'combat' });
  if (amount > 0 && kind === 'combat' && source && EFFECTS[source.id]?.onDealDamage) EFFECTS[source.id].onDealDamage(g, source, amount);
  return amount;
}

export function damageHero(g, p, amount, source, kind) {
  const pl = g.s.players[p];
  if (amount <= 0) return 0;
  if (kind === 'combat' && source && g.s.rules.landPowers && g.s.lanes[source.lane] === 'sand') amount += 1; // Dust Storm
  pl.hp -= amount;
  g.emit('herodamage', { p, amount, hp: pl.hp, combat: kind === 'combat' });
  if (kind === 'combat' && source && EFFECTS[source.id]?.onDealDamage) EFFECTS[source.id].onDealDamage(g, source, amount);
  return amount;
}

export function resolveDeaths(g) {
  let again = true;
  while (again) {
    again = false;
    for (const pl of g.s.players) {
      for (let lane = 0; lane < 4; lane++) {
        const c = pl.board[lane];
        if (!c || c.hp > 0) continue;
        again = true;
        pl.board[lane] = null;
        c.dead = true;
        const toHand = !c.token && !!EFFECTS[c.id]?.returnsToHand && pl.hand.length < g.s.rules.maxHand;
        let card = null;
        if (toHand) { card = { uid: g.s.uid++, id: c.id }; pl.hand.push(card); }
        else if (!c.token) pl.grave.push(c.id);
        g.emit('death', { uid: c.uid, id: c.id, owner: c.owner, lane, toHand, card, grave: pl.grave.length });
      }
    }
  }
}

export function performAttack(g, p, lane) {
  const me = g.s.players[p];
  const c = me.board[lane];
  if (!canAttack(g, c)) return false;
  const target = attackTarget(g, p, lane);
  c.attacks++;
  g.emit('attack', { uid: c.uid, owner: p, lane, target });
  if (target.kind === 'hero') {
    damageHero(g, target.player, effAtk(c), c, 'combat');
  } else {
    const t = g.creatureByUid(target.uid);
    if (t.burrow) {
      t.burrow = false;
      g.emit('dodge', { uid: t.uid });
      g.emit('stat', { c: g.snap(t) });
    } else {
      const out = effAtk(c);
      const back = t.frozen ? 0 : effAtk(t);
      hitCreature(g, t, out, c, 'combat');
      if (back > 0) hitCreature(g, c, back, t, 'combat');
    }
  }
  g.emit('stat', { c: g.snap(c) });
  resolveDeaths(g);
  g.checkWin();
  return true;
}

export const cardOf = (c) => CARD[c.id];
