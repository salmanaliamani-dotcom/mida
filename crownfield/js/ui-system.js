// Menus and meta screens: mode select, collection, deck builder, profile,
// settings, rules, card inspector, dialogs and toasts.
import { CARDS, CARD, RARITY, LAND_INFO, KEYWORDS, cardImg, cardThumb, cardArt } from './card-system.js';
import { decks, DECK_SIZE, copyLimit, deckCount, validateDeck, autoFill } from './deck-system.js';
import { settings, saveSettings, profile, saveProfile, resetProgress, store } from './storage.js';
import { DIFFICULTY } from './ai-system.js';
import { audio } from './audio-system.js';
import { setTimeScale } from './anim.js';

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export function h(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'html') e.innerHTML = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'style') e.style.cssText = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) e.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  return e;
}
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const BACK_ICON = '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';

export function toast(msg, kind = '') {
  const t = h('div', { class: `toast ${kind}` }, msg);
  const box = $('#toasts');
  while (box.children.length > 2) box.firstChild.remove();
  box.append(t);
  setTimeout(() => t.remove(), 2700);
}

// ---------------------------------------------------------------- modals
export function openModal(content, { wide = false, dismiss = true, onClose } = {}) {
  const modal = h('div', { class: `modal${wide ? ' wide' : ''}` }, content);
  const back = h('div', { class: 'modal-backdrop' }, modal);
  const close = () => { if (!back.isConnected) return; back.remove(); onClose?.(); };
  // a touch tap that opened this dialog is followed by a synthetic click: swallow it
  const openedAt = performance.now();
  back.addEventListener('click', (e) => { if (performance.now() - openedAt < 420) { e.stopPropagation(); e.preventDefault(); } }, true);
  if (dismiss) {
    // only a press that STARTED on the backdrop closes it (the tap that opened the modal must not)
    let armed = false;
    back.addEventListener('pointerdown', (e) => { armed = e.target === back; });
    back.addEventListener('click', (e) => { if (armed && e.target === back) { audio.sfx('back'); close(); } armed = false; });
  }
  $('#modals').append(back);
  return { close, modal, back };
}
export function confirmBox(title, text, ok = 'Confirm', cancel = 'Cancel') {
  return new Promise((resolve) => {
    let m;
    const done = (v) => { m.close(); resolve(v); };
    m = openModal([
      h('h3', {}, title), h('p', {}, text),
      h('div', { class: 'btn-line' },
        h('button', { class: 'btn btn-ghost', onclick: () => { audio.sfx('back'); done(false); } }, cancel),
        h('button', { class: 'btn btn-gold', onclick: () => { audio.sfx('click'); done(true); } }, ok)),
    ], { dismiss: false });
  });
}

// ---------------------------------------------------------------- cards
export function cardEl(id, { badge = null, dim = false, info = false, onclick = null, oninfo = null } = {}) {
  const e = h('div', { class: `card${dim ? ' dim' : ''}`, 'data-id': id, title: CARD[id].name },
    h('img', { class: 'face', src: cardThumb(id), alt: CARD[id].name, loading: 'lazy', draggable: 'false' }));
  if (badge != null) e.append(h('span', { class: `badge${badge.zero ? ' zero' : ''}` }, badge.text));
  if (info) e.append(h('button', { class: 'info-btn', 'aria-label': 'Card details', onclick: (ev) => { ev.stopPropagation(); audio.sfx('click'); (oninfo || (() => openInspect(id)))(); } }, 'i'));
  if (onclick) e.addEventListener('click', onclick);
  return e;
}

/** Big card view. `live` = a creature snapshot from the battlefield. */
export function openInspect(id, { live = null, hint = null, actions = [] } = {}) {
  const c = CARD[id], R = RARITY[c.rarity];
  audio.sfx('select');
  const stats = h('div', { class: 'stat-chips' },
    h('span', { class: 'stat-chip' }, h('img', { src: 'assets/ui/gem.webp', alt: '' }), `Cost ${c.cost}`),
    c.type === 'creature' && h('span', { class: 'stat-chip' }, h('span', { class: 'sw' }), `Attack ${c.atk}`),
    c.type === 'creature' && h('span', { class: 'stat-chip' }, h('img', { src: 'assets/ui/heart.webp', alt: '' }), `Health ${c.hp}`));
  const kw = c.keywords.map((k) => `<b>${KEYWORDS[k].name}:</b> ${esc(KEYWORDS[k].text)}`).join('<br>');
  const info = h('div', {},
    h('h3', {}, c.name),
    h('div', { class: 'type-line', html: `<b style="color:${R.color}">${R.label}</b> · ${c.type === 'creature' ? 'Creature' : 'Spell'}${c.land ? ` · Home: <b style="color:${LAND_INFO[c.land].color}">${LAND_INFO[c.land].name}</b>` : ''} · up to ${R.copies} per deck` }),
    stats,
    h('div', { class: 'quote' }, `“${c.text}”`),
    h('div', { class: 'rule-box', html: `<b>How it works:</b> ${esc(c.rules)}${kw && !c.rules.includes(':') ? `<br>${kw}` : ''}${c.land && settings.landAffinity ? `<br><b>Home land:</b> +1 Health when summoned on ${LAND_INFO[c.land].name}.` : ''}` }),
    live && h('div', { class: 'live-box', html: liveText(live, c) }),
    hint && h('div', { class: 'note-box' }, hint),
    c.note && h('div', { class: 'note-box' }, `Card art note: ${c.note}`));
  let m;
  const btns = h('div', { class: 'btn-line' },
    ...actions.map((a) => h('button', { class: `btn ${a.gold ? 'btn-gold' : ''}`, onclick: () => { audio.sfx('click'); if (a.fn() !== false) m.close(); } }, a.label)),
    h('button', { class: 'btn btn-ghost', onclick: () => { audio.sfx('back'); m.close(); } }, 'Close'));
  m = openModal([h('div', { class: 'inspect' },
    h('div', { class: 'flip' }, h('div', { class: 'flip-inner' },
      h('img', { src: cardImg(id), alt: c.name }), h('img', { class: 'back', src: 'assets/ui/cardback.webp', alt: '' }))),
    info), btns], { wide: true });
  return m;
}
function liveText(s, c) {
  const bits = [`<b>On the field now:</b> Attack ${Math.max(0, s.atk + (s.tempAtk || 0))} · Health ${s.hp}/${s.maxHp}`];
  if (s.shield) bits.push(`Shield ${s.shield}`);
  if (s.frozen) bits.push('Frozen (cannot attack or strike back)');
  if (s.burrow) bits.push('Burrowed (avoids the next attack)');
  if (s.taunt) bits.push('Taunt');
  if (s.home) bits.push('Home land +1 Health');
  if (s.land) bits.push(`Standing on ${LAND_INFO[s.land].name} (${LAND_INFO[s.land].power}: ${LAND_INFO[s.land].text})`);
  if (s.sick && !s.frozen) bits.push('Summoned this turn — can attack next turn');
  if (s.token) bits.push('Token (leaves no card in the graveyard)');
  if (c.hp === 0) bits.push('Printed Health is 0');
  return bits.join(' · ');
}

// ---------------------------------------------------------------- screens
let app = null, current = 'loading', backTarget = 'menu';
const builders = {};

export function go(name, opts = {}) {
  if (name !== current) audio.sfx(name === 'menu' ? 'back' : 'click');
  if (opts.back) backTarget = opts.back; else if (name !== 'battle' && current === 'menu') backTarget = 'menu';
  builders[name]?.(opts);
  for (const s of $$('.screen')) s.classList.toggle('active', s.id === `screen-${name}`);
  current = name;
  const s3 = app?.scene;
  if (s3) {
    s3.paused = ['collection', 'decks', 'rules', 'profile'].includes(name);
    if (name === 'menu') { s3.setMode('menu'); audio.music('menu'); app.board.root.visible = false; }
    if (name === 'battle') app.board.root.visible = true;
  }
  $('#toasts').style.display = '';
}
export const currentScreen = () => current;

function sheet(id, title, body, { narrow = false, right = null } = {}) {
  const root = $(`#screen-${id}`);
  root.replaceChildren(
    h('div', { class: 'sheet-head' },
      h('button', { class: 'round-btn', 'aria-label': 'Back', html: BACK_ICON, onclick: () => go(backTarget === id ? 'menu' : backTarget) }),
      h('h2', {}, title), right),
    h('div', { class: `sheet-body${narrow ? ' narrow' : ''}` }, body));
  return root;
}
const seg = (options, value, onpick) => {
  const box = h('div', { class: 'seg' });
  for (const [val, label] of options) box.append(h('button', { class: val === value ? 'on' : '', onclick: () => { audio.sfx('click'); $$('button', box).forEach((b) => b.classList.remove('on')); onpick(val); box.querySelector(`[data-v="${val}"]`).classList.add('on'); }, 'data-v': val }, label));
  return box;
};
const deckSelect = (value, onpick) => {
  const sel = h('select', { class: 'select', onchange: (e) => onpick(e.target.value) });
  for (const d of decks.decks) {
    const bad = validateDeck(d);
    sel.append(h('option', { value: d.id, selected: d.id === value }, `${d.name} — ${deckCount(d)}/${DECK_SIZE}${bad ? ' (incomplete)' : ''}`));
  }
  return sel;
};

// ---------------- mode select
const modeState = { mode: 'ai', deck2: null };
builders.modes = () => {
  const modes = [
    ['ai', 'Play vs AI', 'Battle the computer. It summons, picks lanes, attacks and casts spells.', 'alt_demon'],
    ['local', 'Local 2 Players', 'Two players, one device. Hands are hidden when you pass it over.', 'alt_treant'],
    ['practice', 'Practice', 'Sandbox: extra mana, add any card, reset whenever you like.', 'alt_slime'],
  ];
  const opts = h('div', {});
  const render = () => {
    const m = modeState.mode;
    const kids = [];
    kids.push(h('div', { class: 'field' }, h('span', { class: 'label' }, m === 'local' ? 'Player 1 deck' : 'Your deck'), deckSelect(decks.activeId, (v) => decks.setActive(v))));
    if (m === 'local') {
      modeState.deck2 = modeState.deck2 && decks.byId(modeState.deck2) ? modeState.deck2 : (decks.decks[1] || decks.decks[0]).id;
      kids.push(h('div', { class: 'field' }, h('span', { class: 'label' }, 'Player 2 deck'), deckSelect(modeState.deck2, (v) => { modeState.deck2 = v; })));
    }
    if (m !== 'local') kids.push(h('div', { class: 'field' }, h('span', { class: 'label' }, m === 'practice' ? 'Sparring partner' : 'Difficulty'),
      seg(Object.entries(DIFFICULTY).map(([k, v]) => [k, v.label]), settings.difficulty, (v) => { settings.difficulty = v; saveSettings(); })));
    kids.push(h('p', { class: 'hint' }, m === 'ai' ? 'First to bring the enemy hero from 25 HP to 0 wins.' : m === 'local' ? 'After each turn the screen asks you to pass the device, so nobody sees the other hand.' : 'Practice does not count toward your profile statistics.'));
    opts.replaceChildren(...kids);
  };
  const grid = h('div', { class: 'mode-grid' }, modes.map(([id, title, text, img]) =>
    h('button', { class: `mode-card${modeState.mode === id ? ' on' : ''}`, 'data-mode': id, onclick: (e) => { audio.sfx('select'); modeState.mode = id; $$('.mode-card', grid).forEach((b) => b.classList.toggle('on', b === e.currentTarget)); render(); } },
      h('img', { src: `assets/ui/${img}.webp`, alt: '' }), h('h3', {}, title), h('p', {}, text))));
  render();
  const start = h('button', { class: 'btn btn-gold btn-xl', id: 'btn-start', onclick: () => {
    const d1 = decks.active, d2 = decks.byId(modeState.deck2);
    const bad = validateDeck(d1) || (modeState.mode === 'local' && validateDeck(d2));
    if (bad) { audio.sfx('error'); toast(`${bad}. Finish it in the Deck Builder (Auto-fill helps).`, 'err'); return; }
    app.battle.start({ mode: modeState.mode, difficulty: settings.difficulty, deck1: d1, deck2: modeState.mode === 'local' ? d2 : null });
  } }, 'START BATTLE');
  sheet('modes', 'Choose a Mode', [grid, h('div', { class: 'panel', style: 'margin-top:14px' }, opts), h('div', { class: 'start-row' }, start, h('button', { class: 'btn btn-sm btn-ghost', onclick: () => go('decks', { back: 'modes' }) }, 'Edit decks'))], { narrow: true });
};

// ---------------- collection
const colState = { rarity: 'all', type: 'all', sort: 'cost' };
function filterBar(state, onchange, { count = true } = {}) {
  const bar = h('div', { class: 'filters' });
  const rar = h('div', { class: 'chips' }, [['all', 'All'], ...Object.entries(RARITY).map(([k, v]) => [k, v.label])].map(([k, label]) =>
    h('button', { class: `fchip${state.rarity === k ? ' on' : ''}`, onclick: () => { audio.sfx('click'); state.rarity = k; onchange(); } }, k !== 'all' && h('i', { class: 'dot', style: `background:${RARITY[k].color}` }), label)));
  const typ = h('div', { class: 'chips' }, [['all', 'All types'], ['creature', 'Creatures'], ['spell', 'Spells']].map(([k, label]) =>
    h('button', { class: `fchip${state.type === k ? ' on' : ''}`, onclick: () => { audio.sfx('click'); state.type = k; onchange(); } }, label)));
  bar.append(rar, typ);
  if (count) bar.append(h('span', { class: 'count', id: 'col-count' }));
  return bar;
}
const filtered = (state) => CARDS.filter((c) => (state.rarity === 'all' || c.rarity === state.rarity) && (state.type === 'all' || c.type === state.type))
  .sort((a, b) => a.cost - b.cost || RARITY[a.rarity].order - RARITY[b.rarity].order || a.name.localeCompare(b.name));
builders.collection = () => {
  const list = filtered(colState);
  const grid = h('div', { class: 'card-grid' }, list.map((c) => cardEl(c.id, { onclick: () => openInspect(c.id) })));
  sheet('collection', 'Card Collection', [filterBar(colState, () => builders.collection()), grid]);
  $('#col-count').textContent = `${list.length} of ${CARDS.length} cards · tap a card to inspect`;
};

// ---------------- deck builder
const dbState = { deckId: null, rarity: 'all', type: 'all', pane: 'deck' };
builders.decks = () => {
  if (!dbState.deckId || !decks.byId(dbState.deckId)) dbState.deckId = decks.activeId;
  const deck = decks.byId(dbState.deckId);
  const rerender = () => builders.decks();
  const change = (id, delta) => {
    const have = deck.cards[id] || 0, next = have + delta;
    if (delta > 0 && deckCount(deck) >= DECK_SIZE) { audio.sfx('error'); toast('The deck is full (40 cards).', 'err'); return; }
    if (delta > 0 && next > copyLimit(id)) { audio.sfx('error'); toast(`Only ${copyLimit(id)} cop${copyLimit(id) > 1 ? 'ies' : 'y'} of a ${RARITY[CARD[id].rarity].label} card.`, 'err'); return; }
    if (next <= 0) delete deck.cards[id]; else deck.cards[id] = next;
    decks.save(); audio.sfx(delta > 0 ? 'place' : 'deselect');
    const top = $('#screen-decks .sheet-body')?.scrollTop || 0, lt = $('.deck-list')?.scrollTop || 0;
    rerender();
    $('#screen-decks .sheet-body').scrollTop = top; if ($('.deck-list')) $('.deck-list').scrollTop = lt;
  };
  const tabs = h('div', { class: 'deck-tabs' },
    decks.decks.map((d) => h('button', { class: `deck-tab${d.id === deck.id ? ' on' : ''}${d.id === decks.activeId ? ' active-deck' : ''}`, onclick: () => { audio.sfx('click'); dbState.deckId = d.id; rerender(); } }, d.name, h('small', {}, `${deckCount(d)}/${DECK_SIZE}`))),
    h('button', { class: 'deck-tab', onclick: () => { audio.sfx('click'); dbState.deckId = decks.create().id; rerender(); } }, '+ New deck', h('small', {}, 'empty')));
  const n = deckCount(deck), bad = validateDeck(deck);
  const rows = Object.entries(deck.cards).map(([id, q]) => ({ c: CARD[id], q })).sort((a, b) => a.c.cost - b.c.cost || a.c.name.localeCompare(b.c.name));
  const curve = Array(10).fill(0); rows.forEach(({ c, q }) => { curve[Math.min(10, c.cost) - 1] += q; });
  const maxC = Math.max(1, ...curve);
  const nameInput = h('input', { class: 'text-input', value: deck.name, maxlength: 22, 'aria-label': 'Deck name', onchange: (e) => { deck.name = e.target.value.trim() || 'Deck'; decks.save(); rerender(); } });
  const deckPanel = h('div', { class: 'panel deck-panel' },
    h('div', { class: 'deck-name' }, nameInput),
    h('div', { class: 'deck-meta' }, h('span', { class: bad ? 'bad' : 'ok' }, bad ? `${n} / ${DECK_SIZE} cards` : `${n} / ${DECK_SIZE} — ready to play`),
      deck.id === decks.activeId ? h('span', { style: 'color:var(--gold2)' }, '★ Active deck') : h('button', { class: 'btn btn-sm', onclick: () => { decks.setActive(deck.id); audio.sfx('select'); rerender(); } }, 'Use this deck')),
    h('div', { class: 'curve', title: 'Mana curve' }, curve.map((v) => h('div', { style: `height:${(v / maxC) * 100}%` }))),
    h('div', { class: 'curve-labels' }, curve.map((_, i) => h('span', {}, i + 1))),
    h('div', { class: 'deck-list' }, rows.length ? rows.map(({ c, q }) => h('div', { class: 'deck-row' },
      h('span', { class: 'cost' }, c.cost),
      h('button', { class: 'nm', style: `border-left:3px solid ${RARITY[c.rarity].color};padding-left:8px`, onclick: () => openInspect(c.id) }, c.name),
      h('button', { class: 'pm', 'aria-label': `Remove ${c.name}`, onclick: () => change(c.id, -1) }, '−'),
      h('span', { class: 'qty' }, `×${q}`),
      h('button', { class: 'pm', 'aria-label': `Add ${c.name}`, onclick: () => change(c.id, 1) }, '+'))) : h('p', { class: 'hint', style: 'padding:12px' }, 'This deck is empty. Tap cards to add them, or use Auto-fill.')),
    h('div', { class: 'deck-actions' },
      h('button', { class: 'btn btn-sm', onclick: () => { autoFill(deck); decks.save(); audio.sfx('summon'); rerender(); } }, 'Auto-fill'),
      h('button', { class: 'btn btn-sm', onclick: async () => { if (await confirmBox('Clear deck?', `Remove all cards from “${deck.name}”.`, 'Clear')) { deck.cards = {}; decks.save(); rerender(); } } }, 'Clear'),
      deck.preset && h('button', { class: 'btn btn-sm', onclick: () => { decks.restorePreset(deck.id); audio.sfx('click'); rerender(); } }, 'Restore'),
      decks.decks.length > 1 && h('button', { class: 'btn btn-sm btn-danger', onclick: async () => { if (await confirmBox('Delete deck?', `“${deck.name}” will be removed.`, 'Delete')) { decks.remove(deck.id); dbState.deckId = decks.activeId; rerender(); } } }, 'Delete')));
  const pool = h('div', { class: 'card-grid' }, filtered(dbState).map((c) => {
    const have = deck.cards[c.id] || 0, lim = copyLimit(c.id);
    return cardEl(c.id, { badge: { text: `${have}/${lim}`, zero: !have }, dim: have >= lim, info: true, onclick: () => change(c.id, 1) });
  }));
  const poolPane = h('div', { class: 'pool-pane' }, filterBar(dbState, rerender, { count: false }), h('p', { class: 'hint', style: 'margin:0 0 10px' }, 'Tap a card to add it · tap “i” for details · limits: Common 4, Rare 3, Epic 2, Legendary 1.'), pool);
  const layout = h('div', { class: 'deck-layout', 'data-pane': dbState.pane }, deckPanel, poolPane);
  const paneTabs = h('div', { class: 'seg pane-tabs' },
    h('button', { class: dbState.pane === 'deck' ? 'on' : '', onclick: () => { dbState.pane = 'deck'; rerender(); } }, `Deck (${n}/${DECK_SIZE})`),
    h('button', { class: dbState.pane === 'pool' ? 'on' : '', onclick: () => { dbState.pane = 'pool'; rerender(); } }, 'Add cards'));
  sheet('decks', 'Deck Builder', [tabs, paneTabs, layout]);
};

// ---------------- profile
builders.profile = () => {
  const s = profile.stats, rate = s.games ? Math.round((s.wins / s.games) * 100) : 0;
  const box = (v, l) => h('div', { class: 'stat-box' }, h('b', {}, v), h('span', {}, l));
  const avatars = h('div', { class: 'avatar-grid' }, CARDS.filter((c) => c.type === 'creature').map((c) =>
    h('button', { class: c.id === profile.avatar ? 'on' : '', title: c.name, onclick: () => { profile.avatar = c.id; saveProfile(); audio.sfx('select'); builders.profile(); refreshProfileChip(); } }, h('img', { src: cardArt(c.id), alt: c.name, loading: 'lazy' }))));
  sheet('profile', 'Player Profile', [
    h('div', { class: 'panel profile-top' },
      h('img', { class: 'big-avatar', src: cardArt(profile.avatar), alt: '' }),
      h('div', { style: 'flex:1;min-width:0' }, h('div', { class: 'field', style: 'margin:0' }, h('label', { for: 'pname' }, 'Name'),
        h('input', { id: 'pname', class: 'text-input', value: profile.name, maxlength: 16, onchange: (e) => { profile.name = e.target.value.trim() || 'Player'; saveProfile(); refreshProfileChip(); } })))),
    h('div', { class: 'section-title' }, 'Battle record'),
    h('div', { class: 'stat-grid' }, box(s.games, 'Matches'), box(s.wins, 'Wins'), box(s.losses, 'Losses'), box(`${rate}%`, 'Win rate'), box(s.bestStreak, 'Best streak'), box(s.cardsPlayed, 'Cards played'), box(s.damageDealt, 'Damage dealt')),
    h('div', { class: 'section-title' }, 'Avatar'), avatars,
    h('div', { style: 'margin-top:20px' }, h('button', { class: 'btn btn-sm btn-danger', onclick: async () => { if (await confirmBox('Reset profile?', 'Your name, avatar and battle record go back to the start. Decks are kept.', 'Reset')) { resetProgress(); refreshProfileChip(); builders.profile(); } } }, 'Reset profile')),
  ], { narrow: true });
};
export function refreshProfileChip() {
  const s = profile.stats;
  $('#menu-profile').replaceChildren(h('img', { src: cardArt(profile.avatar), alt: '' }), h('span', {}, profile.name, h('small', {}, `${s.wins} wins · ${s.games} matches`)));
}

// ---------------- settings
builders.settings = () => {
  const slider = (key, label, sub) => h('div', { class: 'set-row' }, h('div', { class: 'lbl' }, label, h('small', {}, sub)),
    h('input', { type: 'range', min: 0, max: 100, value: Math.round(settings[key] * 100), 'aria-label': label, oninput: (e) => { settings[key] = e.target.value / 100; saveSettings(); audio.applyVolumes(); }, onchange: () => audio.sfx('select') }));
  const toggle = (key, label, sub, after) => {
    const sw = h('button', { class: `switch${settings[key] ? ' on' : ''}`, role: 'switch', 'aria-checked': String(!!settings[key]), 'aria-label': label, onclick: () => { settings[key] = !settings[key]; saveSettings(); sw.classList.toggle('on', settings[key]); sw.setAttribute('aria-checked', String(settings[key])); audio.sfx('click'); after?.(); } });
    return h('div', { class: 'set-row' }, h('div', { class: 'lbl' }, label, h('small', {}, sub)), sw);
  };
  sheet('settings', 'Settings', [
    h('div', { class: 'section-title' }, 'Sound'),
    h('div', { class: 'panel' },
      slider('music', 'Music', 'Fantasy score, generated live'),
      slider('sfx', 'Sound effects', 'Cards, attacks, spells'),
      slider('ambient', 'Ambience', 'Wind and birds'),
      toggle('muted', 'Mute everything', 'Silences all audio', () => audio.applyVolumes())),
    h('div', { class: 'section-title' }, 'Graphics'),
    h('div', { class: 'panel' },
      h('div', { class: 'set-row' }, h('div', { class: 'lbl' }, 'Quality', h('small', {}, 'Auto picks for your device and steps down if the frame rate drops. High adds bloom and sharper shadows.')),
        h('div', { style: 'width:min(58%,300px)' }, seg([['auto', 'Auto'], ['low', 'Low'], ['medium', 'Med'], ['high', 'High']], settings.quality, (v) => { settings.quality = v; saveSettings(); app.scene.applyQuality(app.resolveQuality(v)); }))),
      toggle('cameraMotion', 'Camera motion', 'Gentle sway and parallax'),
      toggle('fastAnimations', 'Fast animations', 'Speeds up battle animations', () => setTimeScale(settings.fastAnimations ? 1.8 : 1))),
    h('div', { class: 'section-title' }, 'Rules'),
    h('div', { class: 'panel' },
      toggle('landPowers', 'Land powers', 'Each land gives its own bonus to the creature standing on it (Grass heals, Corn +1 Attack, Swamp resists spells, Sand hits the hero harder). Applies to new matches.'),
      toggle('landAffinity', 'Home-land bonus', 'A creature summoned on its home land gets +1 Health. Applies to new matches.')),
    h('div', { class: 'section-title' }, 'Data'),
    h('div', { class: 'panel' },
      h('div', { class: 'set-row' }, h('div', { class: 'lbl' }, 'Restore the three ready-made decks', h('small', {}, 'Your own decks are replaced.')),
        h('button', { class: 'btn btn-sm', onclick: async () => { if (await confirmBox('Restore decks?', 'All decks go back to the three ready-made decks.', 'Restore')) { decks.resetAll(); toast('Decks restored'); } } }, 'Restore')),
      !store.persistent && h('p', { class: 'hint warn' }, 'This browser is not letting the page save data, so settings and decks last only until you close it.')),
    h('p', { class: 'hint', style: 'text-align:center;margin-top:18px' }, 'Crownfield · browser build · rendered with three.js'),
  ], { narrow: true });
};

// ---------------- rules
builders.rules = () => {
  sheet('rules', 'How to Play', h('div', { class: 'rules' },
    h('div', { class: 'panel', html: `
      <p><b>Goal.</b> Both heroes start with <b>25 HP</b>. Reduce the enemy hero to 0.</p>
      <p><b>Your turn.</b> You draw a card, your mana refills (it grows by 1 each turn, up to 10) and you get <b>2 Action Points</b>. Playing a card costs its mana <i>and</i> 1 Action Point, so you play at most two cards a turn.</p>
      <p><b>Lanes.</b> The table has four lanes, each a different land. Each player can have one creature per lane. Drag a creature card onto a free lane: the card lands on the table and the creature rises out of it.</p>
      <p><b>Attacking.</b> Tap one of your glowing creatures, then tap it again (or its target). It attacks down its lane: the creature facing it, or the enemy hero if the lane is empty. Both creatures deal their Attack to each other. A creature cannot attack on the turn it is summoned (unless it has Charge).</p>
      <p><b>Spells.</b> Drag a spell onto its target — a creature, a hero portrait, or anywhere on the table if it needs no target.</p>
      <p><b>Running out.</b> Hands hold 8 cards. With an empty deck you take growing fatigue damage each draw.</p>` }),
    h('div', { class: 'section-title' }, 'The four lands'),
    h('div', { class: 'land-row' }, Object.entries(LAND_INFO).map(([k, v]) => h('div', { style: `background-image:url(assets/textures/lane_${k}.webp)` }, h('span', {}, v.name)))),
    h('div', { class: 'panel', style: 'margin-top:10px', html: `<ul>${Object.values(LAND_INFO).map((v) => `<li><b style="color:${v.color}">${v.name} — ${v.power}.</b> ${esc(v.text)}</li>`).join('')}<li><b>Home land.</b> Every creature also has a home land (shown in the card inspector). Summon it there for +1 Health.</li></ul>` }),
    h('p', { class: 'hint' }, 'Both land rules can be switched off in Settings.'),
    h('div', { class: 'section-title' }, 'Keywords'),
    h('div', { class: 'panel', html: `<ul>${Object.values(KEYWORDS).map((k) => `<li><b>${k.name}.</b> ${esc(k.text)}</li>`).join('')}
      <li><b>Freeze.</b> A frozen creature cannot attack or strike back until the end of its owner's next turn.</li>
      <li><b>Shield.</b> Absorbs damage before Health.</li>
      <li><b>Graveyard.</b> Destroyed creatures and used spells go here. Tap the tombstone counters to look inside.</li></ul>` }),
    h('div', { class: 'section-title' }, 'Controls'),
    h('div', { class: 'panel', html: `<ul>
      <li><b>Tap</b> a card to select it, <b>tap it again</b> to inspect it.</li>
      <li><b>Drag</b> a card to a lane or target to play it — or select it and tap the highlighted lane.</li>
      <li><b>Press and hold</b> any creature on the table to inspect it.</li></ul>` })), { narrow: true });
};

export function initUI(application) {
  app = application;
  for (const b of $$('[data-go]')) b.addEventListener('click', () => go(b.dataset.go));
  refreshProfileChip();
  setTimeScale(settings.fastAnimations ? 1.8 : 1);
}
