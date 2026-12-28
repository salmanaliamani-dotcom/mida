// Battle screen controller: owns the Game, turns player input into engine
// actions, and plays the engine's events back as animation, sound and HUD updates.
import { Game } from './game-engine.js';
import { CARD, CARDS, LAND_INFO, cardImg, cardThumb, cardArt } from './card-system.js';
import { chooseAction, applyAction, DIFFICULTY } from './ai-system.js';
import { deckList, decks } from './deck-system.js';
import { attackBlockReason } from './combat-system.js';
import { settings, profile, saveProfile } from './storage.js';
import { audio } from './audio-system.js';
import { wait, sleep } from './anim.js';
import { $, $$, h, toast, go, openInspect, openModal, confirmBox, cardEl, currentScreen } from './ui-system.js';
import { preloadArt } from './board-view.js';

const AI_AVATARS = ['dark_knight', 'lich_king', 'fire_demon', 'vampire', 'chaos_wizard', 'ice_titan'];
const FX_SOUND = { fire: 'fire', ice: 'ice', lightning: 'lightning', shadow: 'shadow', earth: 'hit' };

export class Battle {
  constructor(app) {
    this.app = app; this.scene = app.scene; this.board = app.board;
    this.g = null; this.busy = false; this.over = true; this.view = 0;
    this.sel = null; this.pending = null; this.attacker = null; this.drag = null; this.token = 0;
    this.el = { hand: $('#hand'), me: $('#hero-me'), foe: $('#hero-foe'), end: $('#btn-endturn'), tip: $('#tip'), targetBar: $('#target-bar'), banner: $('#banner') };
    this.el.end.addEventListener('click', () => this.endTurn());
    this.el.me.addEventListener('click', () => this.onHero(true));
    this.el.foe.addEventListener('click', () => this.onHero(false));
    $('#btn-pause').addEventListener('click', () => this.pauseMenu());
    $('#btn-cancel').addEventListener('click', () => { audio.sfx('back'); this.clearSelection(); this.updateHud(); });
    $('#my-grave-pill').addEventListener('click', () => this.showGrave(this.view));
    $('#foe-grave-chip').addEventListener('click', () => this.showGrave(1 - this.view));
    const cv = this.scene.canvas;
    cv.addEventListener('pointerdown', (e) => this.boardDown(e));
    cv.addEventListener('pointermove', (e) => this.boardMove(e));
    cv.addEventListener('pointerup', (e) => this.boardUp(e));
    cv.addEventListener('pointercancel', () => { clearTimeout(this.lpTimer); this.tap = null; });
    addEventListener('resize', () => this.onResize());
    addEventListener('keydown', (e) => {
      if (currentScreen() !== 'battle' || $('#modals').children.length) return;
      if (e.key === 'Escape') { if (this.sel || this.pending || this.attacker) { this.clearSelection(); this.updateHud(); } else this.pauseMenu(); }
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.endTurn(); }
    });
  }

  // ------------------------------------------------------------ helpers
  get P() { return this.g.s.players; }
  isHuman(p) { return this.mode === 'local' || p === 0; }
  myTurn() { return this.g && !this.over && this.g.s.winner === null && this.g.s.active === this.view && this.isHuman(this.view); }
  canAct() { return this.myTurn() && !this.busy; }
  heroEl(p) { return p === this.view ? this.el.me : this.el.foe; }
  name(p) { return this.P[p].name; }

  insets() {
    const portrait = innerWidth < innerHeight;
    const top = $('#sub-top').getBoundingClientRect().bottom + 10;
    const hand = this.el.hand.getBoundingClientRect(), hb = $('#hud-bottom').getBoundingClientRect();
    const bottom = innerHeight - (portrait ? hb.top - 8 : hand.top - 6);
    return { top, bottom: Math.max(60, bottom), left: 0, right: 0 };
  }
  onResize() {
    if (currentScreen() !== 'battle') return;
    this.scene.setMode('battle', this.insets()); this.scene.frame(true); this.layoutHand(); this.board.showLandSigns();
  }

  // ------------------------------------------------------------ match setup
  async start(cfg) {
    const token = ++this.token;
    this.cfg = cfg; this.mode = cfg.mode; this.difficulty = cfg.difficulty || 'normal'; this.aiPassive = false;
    const names = cfg.mode === 'local' ? ['Player 1', 'Player 2'] : [profile.name, 'Baron Bog'];
    this.avatars = [profile.avatar, cfg.mode === 'local' ? 'frost_dragon' : AI_AVATARS[Math.floor(Math.random() * AI_AVATARS.length)]];
    if (this.avatars[1] === this.avatars[0]) this.avatars[1] = 'tree_guardian';
    const d1 = deckList(cfg.deck1), d2 = cfg.deck2 ? deckList(cfg.deck2) : decks.aiDeck();
    const first = cfg.mode === 'practice' ? 0 : Math.random() < 0.5 ? 0 : 1;
    this.g = Game.create({ decks: [d1, d2], names, first, rules: { landAffinity: settings.landAffinity, landPowers: settings.landPowers } });
    this.g.takeEvents();
    this.view = cfg.mode === 'local' ? first : 0;
    this.over = false; this.busy = true; this.extraFlag = false;
    this.sel = this.pending = this.attacker = null;
    $('#modals').replaceChildren(); $$('.pass-screen').forEach((e) => e.remove());
    this.el.banner.replaceChildren(); $('#floaters').replaceChildren(); $('#reveal').replaceChildren();
    this.board.reset(); this.board.setView(this.view); this.board.showLandSigns(settings.landPowers);
    this.chars = this.app.chars; this.chars.reset(); this.chars.setBattle(true); this.chars.setView(this.view);
    preloadArt([...new Set([...d1, ...d2])]);
    go('battle');
    audio.music('battle');
    this.buildPracticeTools();
    this.el.hand.replaceChildren();
    this.renderAll();
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    this.scene.setMode('battle', this.insets());
    await wait(0.7);
    if (token !== this.token) return;
    if (this.mode === 'local') await this.passScreen(first, true);
    else toast(first === 0 ? 'You go first' : `${names[1]} goes first`);
    if (token !== this.token) return;
    this.g.start();
    await this.run();
  }

  restart() { this.start(this.cfg); }

  quit() {
    this.token++; this.over = true; this.busy = false; this.clearSelection();
    this.board.reset(); $$('.pass-screen').forEach((e) => e.remove());
    this.app.chars.reset(); this.app.chars.setBattle(false); this.app.chars.setView(0);
    go('menu');
  }

  // ------------------------------------------------------------ rendering from state
  renderAll() {
    this.board.setView(this.view); this.chars.setView(this.view);
    this.board.sync(this.g);
    for (const st of this.board.standees.values()) st.draw();
    this.cnt = { hand: this.P.map((p) => p.hand.length), deck: this.P.map((p) => p.deck.length), grave: this.P.map((p) => p.grave.length) };
    for (const p of [0, 1]) {
      const el = this.heroEl(p);
      $('.avatar img', el).src = cardArt(this.avatars[p]);
      $('.hero-name', el).textContent = this.name(p);
      $('.hp-val', el).textContent = this.P[p].hp;
      $('.mana-val', el).textContent = this.P[p].mana;
    }
    this.renderHand();
    this.updateCounts();
    this.updateHud();
  }

  updateCounts() {
    const v = this.view, f = 1 - v, c = this.cnt;
    $('#my-deck').textContent = c.deck[v]; $('#my-grave').textContent = c.grave[v];
    $('#foe-hand').textContent = c.hand[f]; $('#foe-deck').textContent = c.deck[f]; $('#foe-grave').textContent = c.grave[f];
    this.board.setPiles(c.deck[v], c.grave[v], c.deck[f], c.grave[f]);
    this.chars.of(0).setCards(c.hand[0]); this.chars.of(1).setCards(c.hand[1]);
  }

  setMana(p, mana, maxMana, ap) {
    $('.mana-val', this.heroEl(p)).textContent = mana;
    if (p !== this.view) return;
    $('#my-mana').textContent = `${mana} / ${maxMana}`;
    if (ap != null) {
      const total = Math.max(this.g.s.rules.apPerTurn, ap);
      $('#my-ap').replaceChildren(...Array.from({ length: total }, (_, i) => h('i', { class: i < ap ? '' : 'spent' })));
    }
  }
  setHp(p, hp, dir) {
    const b = $('.hp-val', this.heroEl(p));
    b.textContent = Math.max(0, hp);
    b.classList.remove('up', 'down'); if (dir) { b.classList.add(dir); setTimeout(() => b.classList.remove(dir), 700); }
  }

  updateHud() {
    if (!this.g) return;
    const s = this.g.s, v = this.view, me = this.P[v];
    this.setMana(v, me.mana, me.maxMana, me.ap); this.setMana(1 - v, this.P[1 - v].mana, this.P[1 - v].maxMana);
    this.setHp(0, this.P[0].hp); this.setHp(1, this.P[1].hp);
    $('#turn-label').textContent = `TURN ${Math.max(1, Math.ceil(s.turn / 2))}`;
    this.el.me.classList.toggle('active-turn', s.active === v && !this.over);
    this.el.foe.classList.toggle('active-turn', s.active !== v && !this.over);
    const act = this.canAct();
    this.board.interactive = act;
    this.el.end.classList.toggle('off', !act);
    this.el.end.classList.toggle('ready', act && !this.g.hasMoves(v) && !this.sel && !this.pending);
    this.el.hand.classList.toggle('locked', false);
    for (const el of $$('.hcard', this.el.hand)) {
      const ok = act && !this.g.playBlockReason(v, el.dataset.id);
      el.classList.toggle('playable', !!ok); el.classList.toggle('unplayable', this.myTurn() && !ok);
      el.classList.toggle('selected', this.sel === +el.dataset.uid);
    }
    this.el.targetBar.hidden = !this.pending;
    this.el.tip.textContent = this.tipText();
  }

  tipText() {
    if (this.over || !this.g) return '';
    const v = this.view;
    if (this.pending) return 'Choose a highlighted target';
    if (!this.myTurn()) return this.isHuman(this.g.s.active) ? '' : `${this.name(this.g.s.active)} is thinking…`;
    if (this.busy) return '';
    if (this.sel) {
      const id = this.handCard(this.sel)?.id, card = id && CARD[id];
      if (!card) return '';
      const why = this.g.playBlockReason(v, id);
      if (why) return `${card.name}: ${why}`;
      if (card.type === 'creature') return 'Tap a glowing lane to summon';
      return card.target ? 'Tap a highlighted target to cast' : 'Tap the table to cast';
    }
    if (this.attacker) return 'Tap it again (or its target) to attack';
    if (this.P[v].hand.some((c) => !this.g.playBlockReason(v, c.id))) return 'Drag a glowing card onto a lane';
    if (this.g.creaturesOf(v).some((c) => this.g.canAttack(c))) return 'Tap a glowing creature to attack';
    return 'No moves left — press END TURN';
  }

  // ------------------------------------------------------------ hand
  handCard(uid) { return this.P[this.view].hand.find((c) => c.uid === uid); }

  renderHand() {
    const hand = this.P[this.view].hand, box = this.el.hand;
    const have = new Map($$('.hcard', box).map((e) => [+e.dataset.uid, e]));
    for (const [uid, el] of have) if (!hand.some((c) => c.uid === uid)) el.remove();
    for (const c of hand) if (!have.has(c.uid)) this.addHandCard(c, false);
    hand.forEach((c) => { const el = $(`.hcard[data-uid="${c.uid}"]`, box); if (el) box.append(el); });
    this.layoutHand();
  }

  addHandCard(c, animate = true) {
    if ($(`.hcard[data-uid="${c.uid}"]`, this.el.hand)) return;
    const el = h('div', { class: `hcard${animate ? ' entering' : ''}`, 'data-uid': c.uid, 'data-id': c.id },
      h('img', { src: cardThumb(c.id), alt: CARD[c.id].name, draggable: 'false' }));
    el.addEventListener('pointerdown', (e) => this.cardDown(e, el));
    el.addEventListener('pointermove', (e) => this.cardMove(e));
    el.addEventListener('pointerup', (e) => this.cardUp(e));
    el.addEventListener('pointercancel', () => this.cardCancel());
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    if (animate) setTimeout(() => el.classList.remove('entering'), 520);
    this.el.hand.append(el);
    this.layoutHand();
  }

  layoutHand() {
    const cards = $$('.hcard:not(.dragging):not(.leaving)', this.el.hand), n = cards.length;
    if (!n) return;
    const cw = cards[0].offsetWidth || 100, portrait = innerWidth < innerHeight;
    const avail = portrait ? innerWidth - 16 : Math.max(260, innerWidth - 2 * (this.el.end.offsetWidth + 46));
    const step = n > 1 ? Math.min(cw * 0.84, (avail - cw) / (n - 1)) : 0;
    cards.forEach((el, i) => {
      const k = i - (n - 1) / 2;
      el.style.setProperty('--x', `${k * step}px`); el.style.setProperty('--r', `${k * (portrait ? 2.2 : 3)}deg`);
      el.style.setProperty('--y', `${Math.pow(Math.abs(k), 1.7) * 2}px`); el.style.zIndex = 5 + i;
    });
  }

  cardDown(e, el) {
    if (e.button > 0) return;
    audio.unlock();
    this.drag = { el, uid: +el.dataset.uid, id: el.dataset.id, x0: e.clientX, y0: e.clientY, moved: false, lastX: e.clientX };
    try { el.setPointerCapture(e.pointerId); } catch { /* ignore */ }
  }
  cardMove(e) {
    const d = this.drag; if (!d) return;
    const dist = Math.hypot(e.clientX - d.x0, e.clientY - d.y0);
    if (!d.moved) {
      if (dist < 12 || !this.canAct()) return;
      d.moved = true; d.el.classList.add('dragging'); d.el.classList.remove('selected');
      this.select(d.uid, true); this.layoutHand(); audio.sfx('select');
    }
    d.el.style.setProperty('--dx', `${e.clientX}px`); d.el.style.setProperty('--dy', `${e.clientY}px`);
    d.el.style.setProperty('--tilt', `${Math.max(-14, Math.min(14, (e.clientX - d.lastX) * 1.2))}deg`); d.lastX = e.clientX;
    const pk = this.board.pick(e.clientX, e.clientY);
    this.board.hoverSlot(pk.slot ? pk.slot.lane : null, 0);
    if (pk.slot && CARD[d.id].type === 'creature' && this.g.s.rules.landPowers) { const L = LAND_INFO[this.g.s.lanes[pk.slot.lane]]; this.el.tip.textContent = `${L.name} — ${L.power}: ${L.short.toLowerCase()}`; }
  }
  cardUp(e) {
    const d = this.drag; if (!d) return;
    this.drag = null;
    if (!d.moved) { this.cardTap(d.uid); return; }
    const hero = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('.hero');
    const heroRef = hero ? { kind: 'hero', player: hero === this.el.me ? this.view : 1 - this.view } : null;
    const pk = this.board.pick(e.clientX, e.clientY);
    const overHand = e.clientY > this.el.hand.getBoundingClientRect().top + this.el.hand.offsetHeight * 0.45 && !pk.creature;
    const played = !overHand && this.tryPlay(d.uid, pk, heroRef, true);
    d.el.classList.remove('dragging');
    if (!played) { this.clearSelection(); this.updateHud(); }
    this.layoutHand();
  }
  cardCancel() { const d = this.drag; this.drag = null; if (d?.moved) { d.el.classList.remove('dragging'); this.clearSelection(); this.updateHud(); this.layoutHand(); } }

  cardTap(uid) {
    const c = this.handCard(uid); if (!c) return;
    if (this.sel === uid || !this.canAct()) {
      const why = this.myTurn() ? this.g.playBlockReason(this.view, c.id) : null;
      openInspect(c.id, { hint: why ? `Cannot be played right now: ${why}.` : null });
      return;
    }
    audio.sfx('select'); this.select(uid);
  }

  // ------------------------------------------------------------ selection + highlights
  clearSelection() {
    this.sel = null; this.pending = null; this.attacker = null;
    this.board.clearMarks();
    for (const el of [this.el.me, this.el.foe]) el.classList.remove('targetable', 'friendly');
    for (const el of $$('.hcard.selected', this.el.hand)) el.classList.remove('selected');
  }

  markTargets(targets) {
    for (const t of targets) {
      if (t.kind === 'creature') this.board.markCreatures([t.uid], this.g.creatureByUid(t.uid)?.owner === this.view ? 'friend' : 'target');
      else if (t.kind === 'hero') { const el = this.heroEl(t.player); el.classList.add('targetable'); el.classList.toggle('friendly', t.player === this.view); }
      else if (t.kind === 'lane') this.board.markSlots([t.lane], 0);
    }
  }

  select(uid, quiet = false) {
    this.clearSelection();
    this.sel = uid;
    const c = this.handCard(uid); if (!c) return;
    const card = CARD[c.id], v = this.view, why = this.g.playBlockReason(v, c.id);
    if (!why) {
      if (card.type === 'creature') this.board.markSlots(this.g.emptyLanes(v), 0);
      else if (card.target) this.markTargets(this.g.validTargets(v, c.id));
      else { this.board.markSlots([0, 1, 2, 3], 0, 0xffd257); this.board.markSlots([0, 1, 2, 3], 1, 0xffd257); }
    } else if (!quiet) { audio.sfx('error'); }
    this.updateHud();
  }

  /** Try to play hand card `uid` at the picked spot. Returns true if it was played (or is waiting for a target). */
  tryPlay(uid, pk, heroRef = null, dropped = false) {
    const c = this.handCard(uid); if (!c) return false;
    const g = this.g, v = this.view, card = CARD[c.id];
    const fail = (msg) => { audio.sfx('error'); toast(msg, 'err'); return false; };
    const why = g.playBlockReason(v, c.id);
    if (why) return fail(why);
    if (card.type === 'creature') {
      const lane = pk.slot?.lane;
      if (lane == null) return dropped ? fail('Drop it on one of the four lanes') : false;
      if (this.P[v].board[lane]) return fail('You already have a creature in that lane');
      const targets = g.validTargets(v, c.id);
      if (card.target && targets.length) { this.beginPending(uid, lane, targets); return true; }
      this.commit(uid, { lane }); return true;
    }
    if (!card.target) { if (!pk.slot && !pk.creature && !heroRef) return false; this.commit(uid, {}); return true; }
    if (card.target === 'empty_lane') {
      const lane = pk.slot?.lane;
      if (lane == null) return dropped ? fail('Drop it on one of your free lanes') : false;
      if (this.P[v].board[lane]) return fail('That lane is taken');
      this.commit(uid, { lane }); return true;
    }
    const valid = g.validTargets(v, c.id);
    let ref = heroRef;
    if (!ref && pk.creature) ref = { kind: 'creature', uid: pk.creature.uid };
    if (!ref && pk.slot) { const cr = this.P[pk.slot.owner].board[pk.slot.lane]; if (cr) ref = { kind: 'creature', uid: cr.uid }; }
    if (!ref) return dropped ? fail('Drop it on a highlighted target') : false;
    if (!valid.some((t) => g.sameRef(t, ref))) return fail('That is not a valid target');
    this.commit(uid, { target: ref }); return true;
  }

  beginPending(uid, lane, targets) {
    this.clearSelection();
    this.pending = { uid, lane, targets };
    this.board.markSlots([lane], 0, 0xffd257); this.board.hoverSlot(lane, 0);
    this.markTargets(targets);
    $('#target-text').textContent = `${CARD[this.handCard(uid).id].name}: choose a target`;
    audio.sfx('select');
    this.updateHud();
  }

  async commit(uid, opts) {
    const id = this.handCard(uid)?.id;
    this.clearSelection();
    if (!this.g.playCard(this.view, uid, opts)) { audio.sfx('error'); toast('That play is not allowed', 'err'); this.updateHud(); return; }
    if (this.mode === 'ai' && id) { profile.stats.cardsPlayed++; saveProfile(); }
    await this.run();
  }

  // ------------------------------------------------------------ board input
  boardDown(e) {
    if (currentScreen() !== 'battle' || !this.g) return;
    audio.unlock();
    this.tap = { x: e.clientX, y: e.clientY, long: false };
    clearTimeout(this.lpTimer);
    this.lpTimer = setTimeout(() => {
      if (!this.tap) return;
      const pk = this.board.pick(this.tap.x, this.tap.y);
      if (pk.creature) { this.tap.long = true; this.inspectCreature(pk.creature.uid); }
    }, 480);
  }
  boardMove(e) { if (this.tap && Math.hypot(e.clientX - this.tap.x, e.clientY - this.tap.y) > 12) { this.tap = null; clearTimeout(this.lpTimer); } }
  boardUp(e) {
    clearTimeout(this.lpTimer);
    const t = this.tap; this.tap = null;
    if (!t || t.long || currentScreen() !== 'battle') return;
    this.boardTap(e.clientX, e.clientY);
  }

  inspectCreature(uid) {
    const c = this.g.creatureByUid(uid); if (!c) return;
    const mine = c.owner === this.view;
    const why = mine && this.myTurn() ? attackBlockReason(this.g, c) : null;
    openInspect(c.id, { live: { ...this.g.snap(c), land: this.g.s.rules.landPowers ? this.g.s.lanes[c.lane] : null }, hint: why ? `Cannot attack right now: ${why}.` : null });
  }

  boardTap(x, y) {
    if (!this.g || this.over) return;
    const g = this.g, v = this.view, pk = this.board.pick(x, y);
    if (!this.canAct()) { if (pk.creature) this.inspectCreature(pk.creature.uid); return; }
    if (this.pending) {
      const ref = pk.creature && { kind: 'creature', uid: pk.creature.uid };
      if (ref && this.pending.targets.some((t) => g.sameRef(t, ref))) { const p = this.pending; this.commit(p.uid, { lane: p.lane, target: ref }); }
      else { audio.sfx('error'); toast('Tap a highlighted target, or Cancel'); }
      return;
    }
    if (this.sel) {
      const selCard = CARD[this.handCard(this.sel)?.id];
      const switching = pk.creature && pk.creature.owner === v && selCard?.type === 'creature';
      if (!switching && this.tryPlay(this.sel, pk)) return;
      this.clearSelection(); this.updateHud();
      if (!pk.creature) return;
    }
    if (pk.creature) {
      const c = g.creatureByUid(pk.creature.uid); if (!c) return;
      if (c.owner === v) {
        if (!g.canAttack(c)) { this.clearSelection(); this.updateHud(); this.inspectCreature(c.uid); return; }
        if (this.attacker === c.uid) { this.doAttack(c); return; }
        this.selectAttacker(c); return;
      }
      if (this.attacker) {
        const a = g.creatureByUid(this.attacker), t = a && g.attackTarget(v, a.lane);
        if (t && t.kind === 'creature' && t.uid === c.uid) { this.doAttack(a); return; }
        if (t) { audio.sfx('error'); toast(t.kind === 'creature' && g.creatureByUid(t.uid)?.taunt ? 'A Taunt creature must be attacked first' : 'Creatures attack straight down their own lane'); return; }
      }
      this.inspectCreature(c.uid); return;
    }
    if (this.attacker && pk.slot) {
      const a = g.creatureByUid(this.attacker), t = a && g.attackTarget(v, a.lane);
      if (a && t.kind === 'hero' && pk.slot.lane === a.lane && !pk.slot.near) { this.doAttack(a); return; }
    }
    if (this.sel || this.attacker) { this.clearSelection(); this.updateHud(); }
  }

  selectAttacker(c) {
    this.clearSelection();
    this.attacker = c.uid;
    this.board.markCreatures([c.uid], 'selected');
    const t = this.g.attackTarget(this.view, c.lane);
    this.markTargets([t]);
    audio.sfx('select');
    this.updateHud();
  }

  async doAttack(c) {
    const lane = c.lane;
    this.clearSelection();
    if (!this.g.attack(this.view, lane)) { this.updateHud(); return; }
    await this.run();
  }

  onHero(isMe) {
    if (!this.g || !this.canAct()) return;
    const g = this.g, v = this.view, ref = { kind: 'hero', player: isMe ? v : 1 - v };
    if (this.pending) {
      if (this.pending.targets.some((t) => g.sameRef(t, ref))) { const p = this.pending; this.commit(p.uid, { lane: p.lane, target: ref }); }
      return;
    }
    if (this.sel) { this.tryPlay(this.sel, { creature: null, slot: null }, ref); return; }
    if (this.attacker && !isMe) {
      const a = g.creatureByUid(this.attacker), t = a && g.attackTarget(v, a.lane);
      if (t && t.kind === 'hero') this.doAttack(a);
      else { audio.sfx('error'); toast('A creature is blocking the way'); }
    }
  }

  async endTurn() {
    if (!this.canAct()) return;
    this.clearSelection(); audio.sfx('endturn');
    this.g.endTurn();
    await this.run();
  }

  // ------------------------------------------------------------ event playback
  async run() {
    const token = this.token;
    this.busy = true; this.updateHud();
    await this.play(this.g.takeEvents(), token);
    if (token !== this.token) return;
    this.busy = false;
    this.board.sync(this.g);
    this.cnt = { hand: this.P.map((p) => p.hand.length), deck: this.P.map((p) => p.deck.length), grave: this.P.map((p) => p.grave.length) };
    this.renderHand(); this.updateCounts(); this.updateHud();
    if (this.g.s.winner !== null) { this.finish(); return; }
    if (!this.isHuman(this.g.s.active)) this.aiTurn();
  }

  async play(events, token) {
    for (const e of events) {
      if (token !== this.token) return;
      try { await this.handle(e); } catch (err) { console.error('event failed', e, err); }
    }
  }

  banner(text, sub = '', foe = false) {
    this.el.banner.replaceChildren(h('div', { class: `b${foe ? ' foe' : ''}` }, text, sub && h('small', {}, sub)));
  }

  heroFloat(p, text, kind) {
    const r = $('.avatar', this.heroEl(p)).getBoundingClientRect();
    const el = h('div', { class: `floater ${kind}`, style: `left:${r.left + r.width / 2}px;top:${r.bottom + 14}px` }, text);
    $('#floaters').append(el); setTimeout(() => el.remove(), 1300);
  }

  async reveal(id) {
    $('#reveal').replaceChildren(h('img', { src: cardImg(id), alt: CARD[id].name }));
    await sleep(900);
  }

  async handle(e) {
    const B = this.board, v = this.view;
    switch (e.t) {
      case 'turn': {
        if (this.mode === 'local' && e.p !== v) { await this.passScreen(e.p); this.view = e.p; this.renderAll(); }
        const mine = e.p === this.view && this.isHuman(e.p);
        this.setMana(e.p, e.mana, e.maxMana, e.ap);
        this.chars.setActive(e.p); this.chars.lookAtLane(0, null); this.chars.lookAtLane(1, null);
        $('#turn-label').textContent = `TURN ${Math.max(1, Math.ceil(e.turn / 2))}`;
        this.el.me.classList.toggle('active-turn', e.p === this.view); this.el.foe.classList.toggle('active-turn', e.p !== this.view);
        const extra = this.extraFlag; this.extraFlag = false;
        this.banner(extra ? 'EXTRA TURN' : mine ? (this.mode === 'local' ? this.name(e.p).toUpperCase() : 'YOUR TURN') : 'ENEMY TURN', mine ? `${e.mana} mana · ${e.ap} actions` : this.name(e.p), !mine);
        audio.sfx(mine ? 'turn' : 'enemyturn');
        this.el.tip.textContent = mine ? '' : `${this.name(e.p)} is thinking…`;
        await sleep(850);
        break;
      }
      case 'stat': B.get(e.c.uid)?.update(e.c); break;
      case 'draw':
        this.cnt.hand[e.p]++; this.cnt.deck[e.p] = e.deck; this.updateCounts();
        if (e.p === v) { this.addHandCard(e.card); audio.sfx('draw'); await sleep(260); } else await sleep(90);
        break;
      case 'burn': this.cnt.deck[e.p] = e.deck; this.cnt.grave[e.p] = e.grave; this.updateCounts(); toast(`${this.name(e.p)}'s hand is full — ${CARD[e.id].name} is discarded`); await sleep(300); break;
      case 'fatigue': toast(`${this.name(e.p)}'s deck is empty — fatigue ${e.amount}`, 'err'); await sleep(200); break;
      case 'play': {
        this.cnt.hand[e.p] = e.hand; this.updateCounts(); this.setMana(e.p, e.mana, e.maxMana, e.ap);
        const el = $(`.hcard[data-uid="${e.uid}"]`, this.el.hand);
        if (el) { el.classList.remove('dragging', 'selected'); el.classList.add('leaving'); setTimeout(() => el.remove(), 300); this.layoutHand(); }
        if (e.kind === 'spell') audio.sfx('spell');
        this.chars.of(e.p).play(); this.chars.lookAtLane(e.p, e.lane);
        if (e.p !== v || !this.isHuman(e.p)) await this.reveal(e.id); else if (e.kind === 'spell') await sleep(160);
        break;
      }
      case 'summon': audio.sfx(e.src === 'hand' ? 'place' : 'summon'); if (e.src === 'hand') audio.sfx('summon'); await B.summon(e.c, e.src); break;
      case 'fx': audio.sfx(FX_SOUND[e.element] || 'spell'); await B.fx(e); break;
      case 'damage': {
        B.get(e.target.uid)?.update({ hp: e.hp, shield: e.shield });
        B.hit(e.target.uid, e.amount, e.absorbed); audio.sfx(e.amount > 0 ? 'hit' : 'block');
        await sleep(110);
        break;
      }
      case 'herodamage': {
        this.setHp(e.p, e.hp, 'down'); this.heroFloat(e.p, `-${e.amount}`, 'dmg');
        const el = this.heroEl(e.p); el.classList.remove('hurt'); void el.offsetWidth; el.classList.add('hurt');
        this.scene.shake(0.3); audio.sfx('herohit');
        this.chars.of(e.p).hurt(); if (e.amount >= 3) this.chars.of(1 - e.p).cheer();
        if (this.mode === 'ai' && e.p === 1) { profile.stats.damageDealt += e.amount; saveProfile(); }
        await sleep(300);
        break;
      }
      case 'heroheal':
        if (e.amount > 0) { this.setHp(e.p, e.hp, 'up'); this.heroFloat(e.p, `+${e.amount}`, 'heal'); audio.sfx('heal'); if (e.from) B.statusFx(e.from.uid, 'heal'); await sleep(240); }
        break;
      case 'heal': B.get(e.target.uid)?.update({ hp: e.hp }); if (e.amount > 0) B.note(e.target.uid, `+${e.amount}`, 'heal'); B.statusFx(e.target.uid, 'heal'); audio.sfx('heal'); await sleep(240); break;
      case 'buff': {
        B.get(e.uid)?.update(e.c);
        B.note(e.uid, [e.atk ? `+${e.atk} ATK` : '', e.hp ? `+${e.hp} HP` : ''].filter(Boolean).join('  '), 'buff');
        B.statusFx(e.uid, 'buff'); audio.sfx('buff'); await sleep(260);
        break;
      }
      case 'freeze': B.get(e.uid)?.update(e.c); B.statusFx(e.uid, 'freeze'); B.note(e.uid, 'FROZEN', 'shield'); audio.sfx('ice'); await sleep(220); break;
      case 'thaw': B.statusFx(e.uid, 'thaw'); break;
      case 'shield': B.get(e.uid)?.update(e.c); B.statusFx(e.uid, 'shield'); B.note(e.uid, `SHIELD +${e.amount}`, 'shield'); audio.sfx('shield'); await sleep(280); break;
      case 'haste': B.get(e.uid)?.update(e.c); B.statusFx(e.uid, 'haste'); B.note(e.uid, 'SPEED +2', 'buff'); audio.sfx('buff'); await sleep(280); break;
      case 'dodge': B.dodge(e.uid); audio.sfx('dodge'); await sleep(420); break;
      case 'destroy': B.statusFx(e.uid, 'destroy'); B.note(e.uid, 'DESTROYED', 'dmg'); audio.sfx('shadow'); await sleep(260); break;
      case 'attack': audio.sfx('attack'); this.chars.lookAtLane(e.owner, e.lane); await B.attack(e.uid, e.target, e.lane); break;
      case 'death': {
        await sleep(150); audio.sfx('death');
        await B.die(e.uid);
        this.cnt.grave[e.owner] = e.grave;
        if (e.toHand) { this.cnt.hand[e.owner]++; toast(`${CARD[e.id].name} returns to ${this.name(e.owner)}'s hand`); if (e.owner === v && e.card) this.addHandCard(e.card); }
        this.updateCounts();
        break;
      }
      case 'mana': this.setMana(e.p, e.mana, e.maxMana); if (e.p === v) { const pill = $('.pill.mana'); pill.classList.remove('bump'); void pill.offsetWidth; pill.classList.add('bump'); } audio.sfx('mana'); await sleep(240); break;
      case 'spellend': this.cnt.grave[e.p] = e.grave; this.updateCounts(); break;
      case 'extraqueued': toast(`${this.name(e.p)} will take an extra turn!`); break;
      case 'extraturn': this.extraFlag = true; break;
      case 'gameover': this.over = true; break;
      default: break;
    }
  }

  // ------------------------------------------------------------ AI
  async aiTurn() {
    const token = this.token, g = this.g;
    this.busy = true; this.updateHud();
    await sleep(650);
    while (token === this.token && g.s.winner === null && !this.isHuman(g.s.active)) {
      const p = g.s.active;
      let guard = 0;
      while (token === this.token && g.s.winner === null && g.s.active === p && guard++ < 40) {
        const a = this.aiPassive ? null : chooseAction(g, p, this.difficulty);
        if (!a || !applyAction(g, p, a)) break;
        await this.play(g.takeEvents(), token);
        await sleep(320);
      }
      if (token !== this.token || g.s.winner !== null) break;
      g.endTurn();
      await this.play(g.takeEvents(), token);
    }
    if (token !== this.token) return;
    this.busy = false;
    this.board.sync(g);
    this.cnt = { hand: this.P.map((p) => p.hand.length), deck: this.P.map((p) => p.deck.length), grave: this.P.map((p) => p.grave.length) };
    this.renderHand(); this.updateCounts(); this.updateHud();
    if (g.s.winner !== null) this.finish();
  }

  // ------------------------------------------------------------ overlays
  passScreen(p, first = false) {
    return new Promise((resolve) => {
      this.clearSelection();
      const scr = h('div', { class: 'pass-screen' }, h('div', {},
        h('img', { class: 'av', src: cardArt(this.avatars[p]), alt: '' }),
        h('h2', {}, `${this.name(p)}, it is your turn`),
        h('p', {}, first ? 'You go first. Make sure the other player is not looking at the screen.' : 'Pass the device. The other hand stays hidden until you tap the button.'),
        h('button', { class: 'btn btn-gold btn-xl', onclick: () => { audio.unlock(); audio.sfx('click'); scr.remove(); resolve(); } }, 'I AM READY')));
      $('#screen-battle').append(scr);
    });
  }

  showGrave(p) {
    if (!this.g) return;
    const list = this.P[p].grave;
    audio.sfx('click');
    let m;
    m = openModal([
      h('h3', {}, `${this.name(p)}'s graveyard (${list.length})`),
      list.length ? h('div', { class: 'grave-grid' }, [...list].reverse().map((id) => cardEl(id, { onclick: () => openInspect(id) }))) : h('p', {}, 'Nothing here yet. Destroyed creatures and used spells end up in the graveyard.'),
      h('div', { class: 'btn-line' }, h('button', { class: 'btn btn-ghost', onclick: () => m.close() }, 'Close')),
    ], { wide: true });
  }

  pauseMenu() {
    if (!this.g) return;
    audio.sfx('click');
    let m;
    const act = (fn) => () => { m.close(); fn(); };
    m = openModal([
      h('h3', {}, 'Paused'),
      h('div', { class: 'btn-col' },
        h('button', { class: 'btn btn-gold', onclick: () => m.close() }, 'Resume'),
        h('button', { class: 'btn', onclick: act(() => go('settings', { back: 'battle' })) }, 'Settings'),
        h('button', { class: 'btn', onclick: act(() => go('rules', { back: 'battle' })) }, 'How to Play'),
        h('button', { class: 'btn', onclick: act(async () => { if (await confirmBox('Restart match?', 'The current match is thrown away and a new one starts with the same decks.', 'Restart')) this.restart(); }) }, 'Restart match'),
        h('button', { class: 'btn btn-danger', onclick: act(async () => { if (await confirmBox('Leave the match?', this.mode === 'ai' && !this.over ? 'Leaving now counts as a loss.' : 'You go back to the main menu.', 'Leave')) { if (this.mode === 'ai' && !this.over) this.record(false); this.quit(); } }) }, 'Quit to menu')),
    ]);
  }

  record(won) {
    const s = profile.stats;
    s.games++;
    if (won) { s.wins++; s.streak++; s.bestStreak = Math.max(s.bestStreak, s.streak); } else { s.losses++; s.streak = 0; }
    saveProfile();
  }

  finish() {
    if (this.finished === this.g) return;
    this.finished = this.g; this.over = true; this.busy = false;
    this.clearSelection(); this.updateHud();
    const w = this.g.s.winner, solo = this.mode !== 'local', won = w === 0;
    this.chars.of(w).setMood(1); this.chars.of(1 - w).setMood(-1);
    if (this.mode === 'ai') this.record(won);
    const good = !solo || won;
    setTimeout(() => audio.sfx(good ? 'victory' : 'defeat'), 300);
    const s = this.g.s;
    const modal = [
      h('div', { class: `result ${good ? 'win' : 'lose'}` },
        h('img', { class: 'crown', src: 'assets/ui/crown.webp', alt: '' }),
        h('div', { class: 'title' }, solo ? (won ? 'VICTORY' : 'DEFEAT') : 'VICTORY'),
        h('p', {}, solo ? (won ? `You defeated ${this.name(1)} with ${Math.max(0, this.P[0].hp)} HP left.` : `${this.name(1)} wins this time. Your crown will be back.`) : `${this.name(w)} wins the match!`),
        h('div', { class: 'stat-grid', style: 'margin:14px 0' },
          h('div', { class: 'stat-box' }, h('b', {}, Math.ceil(s.turn / 2)), h('span', {}, 'Rounds')),
          h('div', { class: 'stat-box' }, h('b', {}, Math.max(0, this.P[0].hp)), h('span', {}, `${this.name(0)} HP`)),
          h('div', { class: 'stat-box' }, h('b', {}, Math.max(0, this.P[1].hp)), h('span', {}, `${this.name(1)} HP`)))),
      h('div', { class: 'btn-col' },
        h('button', { class: 'btn btn-gold', id: 'btn-rematch', onclick: () => { audio.sfx('click'); this.restart(); } }, 'Play again'),
        h('button', { class: 'btn', onclick: () => { $('#modals').replaceChildren(); this.quit(); go('modes'); } }, 'Change mode'),
        h('button', { class: 'btn btn-ghost', onclick: () => { $('#modals').replaceChildren(); this.quit(); } }, 'Main menu')),
    ];
    setTimeout(() => {
      if (this.finished !== this.g || currentScreen() !== 'battle') return;
      const m = openModal(modal, { dismiss: false });
      if (good) {
        m.back.prepend(h('div', { class: 'rays' }));
        const cols = ['#ffd257', '#ff6a6a', '#6ad1ff', '#8dff8a', '#d98bff', '#ffffff'];
        for (let i = 0; i < 70; i++) m.back.append(h('i', { class: 'confetti', style: `left:${Math.random() * 100}%;background:${cols[i % cols.length]};animation-duration:${2.2 + Math.random() * 2.6}s;animation-delay:${Math.random() * 1.6}s` }));
      }
    }, 900);
  }

  // ------------------------------------------------------------ practice tools
  buildPracticeTools() {
    const box = $('#practice-tools');
    box.hidden = this.mode !== 'practice';
    if (box.hidden) return;
    const need = (fn) => () => { if (!this.canAct()) { audio.sfx('error'); toast('Wait for your turn'); return; } audio.sfx('click'); fn(); };
    const refresh = () => { this.board.sync(this.g); this.renderAll(); };
    const aiBtn = h('button', { class: 'btn', onclick: () => { this.aiPassive = !this.aiPassive; aiBtn.textContent = this.aiPassive ? 'AI: passive' : 'AI: active'; audio.sfx('click'); } }, 'AI: active');
    const small = innerWidth < 900 || innerHeight < 560;
    box.classList.toggle('closed', small);
    box.replaceChildren(
      h('button', { class: 'btn title', onclick: () => { audio.sfx('click'); box.classList.toggle('closed'); } }, 'PRACTICE TOOLS'),
      h('button', { class: 'btn', onclick: need(() => { const p = this.P[this.view]; p.maxMana = 10; p.mana = 10; p.ap = Math.max(p.ap, 2); audio.sfx('mana'); refresh(); }) }, 'Full mana'),
      h('button', { class: 'btn', onclick: need(() => { this.P[this.view].ap += 2; refresh(); }) }, '+2 actions'),
      h('button', { class: 'btn', onclick: need(async () => { this.g.draw(this.view, 1); await this.run(); }) }, 'Draw'),
      h('button', { class: 'btn', onclick: need(() => this.cardPicker()) }, 'Add card'),
      aiBtn,
      h('button', { class: 'btn btn-danger', onclick: () => { audio.sfx('click'); this.restart(); } }, 'Reset'));
  }

  cardPicker() {
    let m;
    m = openModal([
      h('h3', {}, 'Add a card to your hand'),
      h('div', { class: 'grave-grid' }, CARDS.map((c) => cardEl(c.id, { onclick: () => {
        const p = this.P[this.view];
        if (p.hand.length >= this.g.s.rules.maxHand) { audio.sfx('error'); toast('Your hand is full (8 cards)', 'err'); return; }
        p.hand.push({ uid: this.g.s.uid++, id: c.id }); audio.sfx('draw'); m.close(); this.renderAll();
      } }))),
      h('div', { class: 'btn-line' }, h('button', { class: 'btn btn-ghost', onclick: () => m.close() }, 'Close')),
    ], { wide: true });
  }
}
