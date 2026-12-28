// Core rules engine. Pure data + logic (no DOM, no three.js) so it runs the
// same in the browser, in the AI's look-ahead and in Node tests.
//
// The engine mutates `this.s` and records what happened as a list of events;
// the battle screen plays those events back as animations.
import { CARD, EFFECTS, LANDS } from './card-system.js';
import * as Combat from './combat-system.js';

export const DEFAULT_RULES = {
  startHp: 25, deckSize: 40, handSize: 5, maxHand: 8, apPerTurn: 2, maxMana: 10, startMana: 1,
  landAffinity: true, landPowers: true,
};

const deepCopy = globalThis.structuredClone ? (o) => structuredClone(o) : (o) => JSON.parse(JSON.stringify(o));
const shuffle = (arr, rand) => {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
};

export class Game {
  constructor(state) {
    this.s = state;
    this.events = [];
    this.silent = false;
    this.rand = Math.random;
  }

  /** decks: two arrays of 40 card ids. */
  static create({ decks, names = ['Player 1', 'Player 2'], first = 0, rules = {} }) {
    const r = { ...DEFAULT_RULES, ...rules };
    const s = {
      rules: r, lanes: [...LANDS], active: first, first, turn: 0, winner: null, uid: 1,
      players: [0, 1].map((i) => ({
        name: names[i], hp: r.startHp, maxHp: r.startHp, mana: 0, maxMana: r.startMana, ap: 0,
        deck: shuffle([...decks[i]], Math.random), hand: [], grave: [], board: [null, null, null, null],
        fatigue: 0, extraTurns: 0, turnsTaken: 0,
      })),
    };
    const g = new Game(s);
    for (const p of [first, 1 - first]) g.draw(p, r.handSize + (p === first ? 0 : 1), true);
    return g;
  }

  clone() {
    const g = new Game(deepCopy(this.s));
    g.silent = true;
    return g;
  }

  // ------------------------------------------------------------ events
  emit(t, data) { if (!this.silent) this.events.push({ t, ...data }); }
  takeEvents() { const e = this.events; this.events = []; return e; }
  fx(name, from, to, element, extra = {}) { this.emit('fx', { name, from, to, element, ...extra }); }

  // ------------------------------------------------------------ lookups
  ref(c) { return { kind: 'creature', uid: c.uid }; }
  heroRef(p) { return { kind: 'hero', player: p }; }
  creaturesOf(p) { return this.s.players[p].board.filter(Boolean); }
  allCreatures() { return [...this.creaturesOf(0), ...this.creaturesOf(1)]; }
  creatureByUid(uid) { return this.allCreatures().find((c) => c.uid === uid) || null; }
  emptyLanes(p) { return [0, 1, 2, 3].filter((l) => !this.s.players[p].board[l]); }
  snap(c) { return { ...c, eatk: Combat.effAtk(c), ready: Combat.canAttack(this, c) }; }

  // ------------------------------------------------------------ turn flow
  start() {
    this.emit('start', { first: this.s.active });
    this.beginTurn(this.s.active);
  }

  beginTurn(p) {
    const s = this.s, pl = s.players[p];
    s.active = p;
    s.turn++;
    pl.turnsTaken++;
    pl.maxMana = Math.min(s.rules.maxMana, pl.maxMana + 1);
    pl.mana = pl.maxMana;
    pl.ap = s.rules.apPerTurn;
    this.emit('turn', { p, turn: s.turn, mana: pl.mana, maxMana: pl.maxMana, ap: pl.ap });
    for (const c of this.creaturesOf(p)) {
      c.sick = false; c.attacks = 0; c.maxAttacks = 1;
      this.applyTurnBuff(c);
      EFFECTS[c.id]?.onTurnStart?.(this, c);
      this.emit('stat', { c: this.snap(c) });
    }
    if (!(s.turn === 1)) this.draw(p, 1);
    this.checkWin();
  }

  applyTurnBuff(c) {
    const tb = CARD[c.id].turnBuff;
    if (!tb) return;
    if (tb.atk) c.tempAtk += tb.atk;
    if (tb.hp) { c.tempHp += tb.hp; c.maxHp += tb.hp; c.hp += tb.hp; }
  }

  endTurn() {
    const s = this.s;
    if (s.winner !== null) return false;
    const p = s.active, pl = s.players[p];
    for (const c of this.creaturesOf(p)) EFFECTS[c.id]?.onTurnEnd?.(this, c);
    if (s.rules.landPowers) for (const c of this.creaturesOf(p)) if (s.lanes[c.lane] === 'grass' && c.hp < c.maxHp) this.healCreature(c, 1); // Regrowth
    for (const c of this.creaturesOf(p)) {
      c.tempAtk = 0;
      if (c.tempHp) { c.maxHp -= c.tempHp; c.hp = Math.min(c.hp, c.maxHp); c.tempHp = 0; }
      if (c.frozen) { c.frozen = false; this.emit('thaw', { uid: c.uid }); }
      c.maxAttacks = 1;
      this.emit('stat', { c: this.snap(c) });
    }
    Combat.resolveDeaths(this);
    if (this.checkWin()) return true;
    this.emit('endturn', { p });
    let next = 1 - p;
    if (pl.extraTurns > 0) { pl.extraTurns--; next = p; this.emit('extraturn', { p }); }
    this.beginTurn(next);
    return true;
  }

  checkWin() {
    const s = this.s;
    if (s.winner !== null) return true;
    const dead = s.players.map((pl) => pl.hp <= 0);
    if (!dead[0] && !dead[1]) return false;
    s.winner = dead[0] && dead[1] ? (s.players[0].hp >= s.players[1].hp ? 0 : 1) : dead[0] ? 1 : 0;
    this.emit('gameover', { winner: s.winner });
    return true;
  }

  // ------------------------------------------------------------ cards
  draw(p, n = 1, opening = false) {
    const s = this.s, pl = s.players[p];
    for (let i = 0; i < n; i++) {
      if (!pl.deck.length) {
        pl.fatigue++;
        this.emit('fatigue', { p, amount: pl.fatigue });
        Combat.damageHero(this, p, pl.fatigue, null, 'fatigue');
        continue;
      }
      const id = pl.deck.pop();
      if (pl.hand.length >= s.rules.maxHand) {
        pl.grave.push(id);
        this.emit('burn', { p, id, deck: pl.deck.length, grave: pl.grave.length });
      } else {
        const card = { uid: s.uid++, id };
        pl.hand.push(card);
        this.emit('draw', { p, card, deck: pl.deck.length, opening });
      }
    }
  }

  /** Targets a card's on-play ability may pick. */
  validTargets(p, id) {
    const kind = CARD[id].target;
    const foes = this.creaturesOf(1 - p).map((c) => this.ref(c));
    const mine = this.creaturesOf(p).map((c) => this.ref(c));
    switch (kind) {
      case 'enemy_creature': return foes;
      case 'enemy_any': return [...foes, this.heroRef(1 - p)];
      case 'friendly_creature': return mine;
      case 'friendly_any': return [...mine, this.heroRef(p)];
      case 'empty_lane': return this.emptyLanes(p).map((lane) => ({ kind: 'lane', lane }));
      default: return [];
    }
  }

  /** null if the card can be played right now, otherwise the reason it cannot. */
  playBlockReason(p, id) {
    const s = this.s, pl = s.players[p], card = CARD[id];
    if (s.winner !== null) return 'The match is over';
    if (s.active !== p) return 'Not your turn';
    if (pl.ap < 1) return 'No Action Points left';
    if (pl.mana < card.cost) return 'Not enough mana';
    if (card.type === 'creature' && !this.emptyLanes(p).length) return 'All your lanes are full';
    if (card.type === 'spell' && card.target && !this.validTargets(p, id).length) return 'No valid target';
    return null;
  }

  sameRef(a, b) {
    return a && b && a.kind === b.kind && a.uid === b.uid && a.player === b.player && a.lane === b.lane;
  }

  /** opts: { lane, target }. Returns true when the card was played. */
  playCard(p, uid, opts = {}) {
    const s = this.s, pl = s.players[p];
    const idx = pl.hand.findIndex((h) => h.uid === uid);
    if (idx < 0) return false;
    const id = pl.hand[idx].id, card = CARD[id];
    if (this.playBlockReason(p, id)) return false;
    let { lane = null, target = null } = opts;
    const valid = this.validTargets(p, id);
    if (card.type === 'creature') {
      if (lane == null || pl.board[lane]) return false;
      if (card.target) {
        if (valid.length) { if (!valid.some((v) => this.sameRef(v, target))) return false; }
        else target = null;
      }
    } else if (card.target) {
      if (card.target === 'empty_lane') {
        if (lane == null && target?.kind === 'lane') lane = target.lane;
        if (lane == null || pl.board[lane]) return false;
        target = { kind: 'lane', lane };
      } else if (!valid.some((v) => this.sameRef(v, target))) return false;
    }
    pl.mana -= card.cost;
    pl.ap -= 1;
    pl.hand.splice(idx, 1);
    this.emit('play', { p, uid, id, kind: card.type, lane, target, mana: pl.mana, maxMana: pl.maxMana, ap: pl.ap, hand: pl.hand.length });
    if (card.type === 'creature') {
      const c = this.summon(p, lane, id, { src: 'hand' });
      EFFECTS[id]?.onPlay?.(this, { p, self: c, target, lane });
    } else {
      EFFECTS[id]?.onPlay?.(this, { p, self: null, target, lane });
      pl.grave.push(id);
      this.emit('spellend', { p, id, grave: pl.grave.length });
    }
    Combat.resolveDeaths(this);
    this.checkWin();
    return true;
  }

  summon(p, lane, id, { src = 'hand', token = false } = {}) {
    const s = this.s, pl = s.players[p], card = CARD[id];
    if (pl.board[lane]) return null;
    const kw = card.keywords;
    const c = {
      uid: s.uid++, id, owner: p, lane, atk: card.atk, hp: card.hp, maxHp: card.hp,
      tempAtk: 0, tempHp: 0, shield: 0, frozen: false, home: false, token, dead: false,
      burrow: kw.includes('burrow'), taunt: kw.includes('taunt'), defender: kw.includes('defender'),
      sick: !kw.includes('charge'), attacks: 0, maxAttacks: 1,
    };
    if (s.rules.landAffinity && card.land === s.lanes[lane]) { c.home = true; c.maxHp += 1; c.hp += 1; }
    if (s.rules.landPowers && s.lanes[lane] === 'corn') c.atk += 1; // Harvest (creatures never change lanes)
    pl.board[lane] = c;
    if (s.active === p) this.applyTurnBuff(c);
    this.emit('summon', { c: this.snap(c), src });
    return c;
  }

  // ------------------------------------------------------------ effect helpers
  dealDamage(ref, amount, source) {
    if (ref.kind === 'hero') return Combat.damageHero(this, ref.player, amount, source, 'ability');
    return Combat.hitCreature(this, this.creatureByUid(ref.uid), amount, source, 'ability');
  }
  hitCreature(c, amount, source, kind) { return Combat.hitCreature(this, c, amount, source, kind); }

  healHero(p, amount, source) {
    const pl = this.s.players[p];
    const healed = Math.min(amount, pl.maxHp - pl.hp);
    pl.hp += healed;
    this.emit('heroheal', { p, amount: healed, hp: pl.hp, from: source ? this.ref(source) : null });
  }
  healCreature(c, amount) {
    if (!c) return;
    const healed = Math.min(amount, c.maxHp - c.hp);
    c.hp += healed;
    this.emit('heal', { target: this.ref(c), amount: healed, hp: c.hp });
  }
  buff(c, { atk = 0, hp = 0 }) {
    if (!c || c.dead) return;
    c.atk += atk; c.maxHp += hp; c.hp += hp;
    this.emit('buff', { uid: c.uid, atk, hp, c: this.snap(c) });
  }
  freeze(c) {
    if (!c || c.dead || c.hp <= 0) return;
    c.frozen = true;
    this.emit('freeze', { uid: c.uid, c: this.snap(c) });
  }
  shield(c, amount) {
    c.shield += amount;
    this.emit('shield', { uid: c.uid, amount, c: this.snap(c) });
  }
  haste(c, attacks) {
    c.sick = false; c.attacks = 0; c.maxAttacks = attacks;
    this.emit('haste', { uid: c.uid, c: this.snap(c) });
  }
  destroy(c) {
    if (!c || c.dead) return;
    c.hp = 0; c.shield = 0;
    this.emit('destroy', { uid: c.uid });
  }
  gainMana(p, n) {
    const pl = this.s.players[p];
    pl.maxMana = Math.min(this.s.rules.maxMana, pl.maxMana + n);
    pl.mana += n;
    this.emit('mana', { p, mana: pl.mana, maxMana: pl.maxMana, gained: n });
  }
  extraTurn(p) {
    this.s.players[p].extraTurns++;
    this.emit('extraqueued', { p });
  }

  // ------------------------------------------------------------ combat
  canAttack(c) { return Combat.canAttack(this, c); }
  attackTarget(p, lane) { return Combat.attackTarget(this, p, lane); }
  attack(p, lane) {
    if (this.s.active !== p || this.s.winner !== null) return false;
    return Combat.performAttack(this, p, lane);
  }

  /** Anything left the active player could still do this turn? */
  hasMoves(p) {
    const pl = this.s.players[p];
    if (this.s.active !== p || this.s.winner !== null) return false;
    if (this.creaturesOf(p).some((c) => this.canAttack(c))) return true;
    return pl.hand.some((h) => !this.playBlockReason(p, h.id));
  }
}
