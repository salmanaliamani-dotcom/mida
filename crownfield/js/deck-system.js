// Decks: 40 cards, copy limits by rarity, three ready-made decks, saved locally.
import { CARD, CARDS, RARITY } from './card-system.js';
import { store } from './storage.js';

export const DECK_SIZE = 40;
export const copyLimit = (id) => RARITY[CARD[id].rarity].copies;

const PRESETS = [
  {
    id: 'royal', name: 'Royal Starter', preset: true,
    cards: {
      slime: 3, rock_golem: 3, fire_imp: 3, ice_spirit: 2, forest_sprite: 3, healing_flower: 2, mana_potion: 2,
      sand_worm: 2, thunder_beast: 2, tree_guardian: 2, water_elemental: 2, speed_boost: 1, shield_barrier: 1,
      shadow_fiend: 1, dark_knight: 1, crystal_golem: 1, boulder_beast: 1, plant_monster: 1, vampire: 1, mega_slime: 1, meteor: 1,
      fire_demon: 1, frost_dragon: 1, golden_knight: 1, dragon_lord: 1,
    },
  },
  {
    id: 'inferno', name: 'Inferno Legion', preset: true,
    cards: {
      fire_imp: 4, slime: 2, rock_golem: 3, forest_sprite: 2, ice_spirit: 2, mana_potion: 2, healing_flower: 1,
      thunder_beast: 3, water_elemental: 3, sand_worm: 2, tree_guardian: 1, speed_boost: 2,
      dark_knight: 2, boulder_beast: 2, shadow_fiend: 2, meteor: 2, vampire: 1,
      fire_demon: 1, dragon_lord: 1, demon_king: 1, phoenix: 1,
    },
  },
  {
    id: 'frost', name: 'Frozen Throne', preset: true,
    cards: {
      rock_golem: 4, ice_spirit: 4, slime: 2, forest_sprite: 2, healing_flower: 3, mana_potion: 3,
      tree_guardian: 3, sand_worm: 3, water_elemental: 2, shield_barrier: 2,
      crystal_golem: 2, plant_monster: 2, mega_slime: 1, summon_portal: 1,
      frost_dragon: 1, ice_titan: 1, lich_king: 1, the_lich: 1, cosmic_wizard: 1, time_warp: 1,
    },
  },
];

export const deckCount = (deck) => Object.values(deck.cards).reduce((a, b) => a + b, 0);
export const deckList = (deck) => Object.entries(deck.cards).flatMap(([id, n]) => Array(n).fill(id));

export function validateDeck(deck) {
  const n = deckCount(deck);
  if (n !== DECK_SIZE) return `Deck has ${n}/${DECK_SIZE} cards`;
  for (const [id, c] of Object.entries(deck.cards)) {
    if (!CARD[id]) return `Unknown card ${id}`;
    if (c > copyLimit(id)) return `Too many copies of ${CARD[id].name}`;
  }
  return null;
}

/** Fill a deck up to 40 with a sensible mana curve (cheap cards first). */
export function autoFill(deck) {
  const pool = [...CARDS].sort((a, b) => a.cost - b.cost || RARITY[a.rarity].order - RARITY[b.rarity].order);
  let guard = 0;
  while (deckCount(deck) < DECK_SIZE && guard++ < 400) {
    let added = false;
    for (const c of pool) {
      if (deckCount(deck) >= DECK_SIZE) break;
      const have = deck.cards[c.id] || 0;
      if (have < copyLimit(c.id) && have <= guard / 2) { deck.cards[c.id] = have + 1; added = true; }
    }
    if (!added && guard > 10) break;
  }
  return deck;
}

const clone = (x) => JSON.parse(JSON.stringify(x));

class DeckStore {
  constructor() {
    const saved = store.get('decks', null);
    this.decks = Array.isArray(saved) && saved.length ? saved : this.defaults();
    this.activeId = store.get('activeDeck', this.decks[0].id);
    if (!this.decks.some((d) => d.id === this.activeId)) this.activeId = this.decks[0].id;
  }
  defaults() {
    return [...clone(PRESETS), { id: 'custom1', name: 'My Deck', preset: false, cards: {} }];
  }
  save() { store.set('decks', this.decks); store.set('activeDeck', this.activeId); }
  get active() { return this.decks.find((d) => d.id === this.activeId) || this.decks[0]; }
  byId(id) { return this.decks.find((d) => d.id === id); }
  setActive(id) { this.activeId = id; this.save(); }
  create() {
    const d = { id: 'd' + Date.now().toString(36), name: `Deck ${this.decks.length + 1}`, preset: false, cards: {} };
    this.decks.push(d); this.save(); return d;
  }
  remove(id) {
    if (this.decks.length <= 1) return;
    this.decks = this.decks.filter((d) => d.id !== id);
    if (this.activeId === id) this.activeId = this.decks[0].id;
    this.save();
  }
  restorePreset(id) {
    const p = PRESETS.find((x) => x.id === id), d = this.byId(id);
    if (p && d) { d.cards = clone(p.cards); d.name = p.name; this.save(); }
  }
  resetAll() { this.decks = this.defaults(); this.activeId = this.decks[0].id; this.save(); }
  /** A valid deck for the AI (one of the ready-made decks). */
  aiDeck() { return deckList(PRESETS[Math.floor(Math.random() * PRESETS.length)]); }
  presets() { return PRESETS; }
}

export const decks = new DeckStore();
