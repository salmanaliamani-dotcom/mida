// Card data for all 40 supplied cards + their gameplay effects.
//
// `text`  = the ability exactly as printed on the card art.
// `rules` = how the game engine resolves it (the printed text is often short, so
//           every ruling is spelled out here and shown in the card inspector).
// `note`  = a caveat about reading the stat off the supplied artwork.
// Cost / Attack / Health are the values printed on the cards.

export const RARITY = {
  common: { label: 'Common', copies: 4, color: '#c9d2dc', order: 0 },
  rare: { label: 'Rare', copies: 3, color: '#4aa8ff', order: 1 },
  epic: { label: 'Epic', copies: 2, color: '#b565ff', order: 2 },
  legendary: { label: 'Legendary', copies: 1, color: '#ffb52e', order: 3 },
};

export const LANDS = ['grass', 'corn', 'swamp', 'sand'];
// Every land gives its own power to whichever creature stands on it (rule: landPowers).
export const LAND_INFO = {
  grass: { name: 'Grass Land', color: '#63d23f', power: 'Regrowth', short: 'HEALS 1 / TURN', text: 'The creature here restores 1 Health at the end of its owner\'s turn.' },
  corn: { name: 'Corn Land', color: '#f2c230', power: 'Harvest', short: '+1 ATTACK', text: 'The creature here has +1 Attack.' },
  swamp: { name: 'Swamp Land', color: '#2f9bff', power: 'Mire', short: '-1 SPELL DAMAGE', text: 'The creature here takes 1 less damage from spells and abilities.' },
  sand: { name: 'Sand Land', color: '#e7b46a', power: 'Dust Storm', short: '+1 DAMAGE TO HERO', text: 'The creature here deals +1 damage when it strikes the enemy hero.' },
};

export const KEYWORDS = {
  defender: { name: 'Defender', text: 'Takes 1 less damage from attacks and counter-attacks.' },
  taunt: { name: 'Taunt', text: 'Enemy creatures must attack this creature, whatever lane they are in.' },
  burrow: { name: 'Burrow', text: 'The next attack against this creature is avoided completely.' },
  charge: { name: 'Charge', text: 'Can attack on the turn it is summoned.' },
};

const creature = (id, name, cost, atk, hp, rarity, land, element, text, rules, extra = {}) =>
  ({ id, name, cost, atk, hp, rarity, type: 'creature', land, element, text, rules, keywords: [], target: null, ...extra });
const spell = (id, name, cost, rarity, element, text, rules, extra = {}) =>
  ({ id, name, cost, atk: 0, hp: 0, rarity, type: 'spell', land: null, element, text, rules, keywords: [], target: null, ...extra });

export const CARDS = [
  // ---------------------------------------------------------------- row 1
  creature('slime', 'Slime', 1, 1, 1, 'common', 'grass', 'nature',
    'Heal 1 HP at the end of your turn.',
    'At the end of each of your turns, your hero restores 1 HP.'),
  creature('rock_golem', 'Rock Golem', 1, 1, 3, 'common', 'sand', 'earth',
    'Defender.',
    'Defender: takes 1 less damage from attacks and counter-attacks.', { keywords: ['defender'] }),
  creature('fire_imp', 'Fire Imp', 2, 1, 2, 'common', 'corn', 'fire',
    'Deal 1 damage to an enemy creature.',
    'When summoned: deal 1 damage to an enemy creature you choose.', { target: 'enemy_creature' }),
  creature('ice_spirit', 'Ice Spirit', 2, 1, 2, 'common', 'swamp', 'ice',
    'Freeze an enemy creature.',
    'When summoned: Freeze an enemy creature you choose. A frozen creature cannot attack or strike back until the end of its owner\'s next turn.',
    { target: 'enemy_creature', note: 'Attack is hidden behind the sword icon on the artwork; read as 1.' }),
  creature('forest_sprite', 'Forest Sprite', 2, 1, 2, 'common', 'grass', 'nature',
    'Gain +1 Health this turn.',
    'During each of your turns this creature has +1 Health (the bonus soaks damage first and wears off at end of turn).',
    { turnBuff: { hp: 1 } }),
  creature('shadow_fiend', 'Shadow Fiend', 3, 2, 4, 'epic', 'swamp', 'shadow',
    'While on the field, this creature gains +1 Attack.',
    'At the start of each of your turns, permanently gains +1 Attack.',
    { note: 'Attack digit is partly covered on the artwork; read as 2.' }),
  creature('sand_worm', 'Sand Worm', 3, 2, 5, 'rare', 'sand', 'earth',
    'Burrow: Avoid the next attack.',
    'Burrow: the first attack against this creature is avoided completely (no damage either way).', { keywords: ['burrow'] }),
  creature('thunder_beast', 'Thunder Beast', 3, 3, 3, 'rare', 'sand', 'lightning',
    'Deal 1 damage to all enemy creatures.',
    'When summoned: deal 1 damage to every enemy creature.',
    { note: 'Attack digit is partly covered on the artwork; read as 3.' }),
  // ---------------------------------------------------------------- row 2
  creature('tree_guardian', 'Tree Guardian', 4, 2, 6, 'rare', 'grass', 'nature',
    'Taunt. This creature blocks all attacks.',
    'Taunt: while it stands, every enemy creature must attack it instead of its own lane.', { keywords: ['taunt'] }),
  creature('water_elemental', 'Water Elemental', 4, 3, 4, 'rare', 'swamp', 'water',
    'Deal 2 damage to an enemy creature.',
    'When summoned: deal 2 damage to an enemy creature you choose.', { target: 'enemy_creature' }),
  creature('dark_knight', 'Dark Knight', 4, 4, 4, 'epic', 'swamp', 'shadow',
    'Gain +2 Attack this turn.',
    'During each of your turns this creature has +2 Attack (it strikes back with its normal Attack on enemy turns).',
    { turnBuff: { atk: 2 } }),
  creature('crystal_golem', 'Crystal Golem', 4, 2, 7, 'epic', 'sand', 'arcane',
    'Gain +2 Health.',
    'When summoned: permanently gains +2 Health.',
    { note: 'Attack digit is partly covered on the artwork; read as 2.' }),
  creature('fire_demon', 'Fire Demon', 5, 4, 5, 'legendary', 'corn', 'fire',
    'Deal 2 damage to all enemy creatures.',
    'When summoned: deal 2 damage to every enemy creature.',
    { note: 'Attack is hidden behind the sword icon on the artwork; set to 4.' }),
  creature('frost_dragon', 'Frost Dragon', 5, 5, 5, 'legendary', 'swamp', 'ice',
    'Freeze all enemy creatures.',
    'When summoned: Freeze every enemy creature.'),
  creature('boulder_beast', 'Boulder Beast', 5, 5, 4, 'epic', 'sand', 'earth',
    'Charge. Deal 3 damage.',
    'Charge: can attack the turn it is summoned. When summoned: deal 3 damage to an enemy creature or the enemy hero.',
    { keywords: ['charge'], target: 'enemy_any' }),
  creature('plant_monster', 'Plant Monster', 5, 3, 6, 'epic', 'grass', 'nature',
    'Heal 2 HP and gain +1 Attack.',
    'When summoned: your hero restores 2 HP and this creature permanently gains +1 Attack.'),
  // ---------------------------------------------------------------- row 3
  creature('cosmic_wizard', 'Cosmic Wizard', 6, 3, 6, 'legendary', 'corn', 'arcane',
    'Deal 3 damage and draw a card.',
    'When summoned: deal 3 damage to an enemy creature or the enemy hero, then draw a card.', { target: 'enemy_any' }),
  creature('vampire', 'Vampire', 6, 4, 5, 'epic', 'swamp', 'shadow',
    'Heal 3 HP when this creature deals damage.',
    'Whenever this creature deals combat damage, your hero restores 3 HP.',
    { note: 'Attack is hidden behind the sword icon on the artwork; set to 4.' }),
  creature('golden_knight', 'Golden Knight', 6, 5, 6, 'legendary', 'corn', 'holy',
    'Gain +3 Attack and +1 Health.',
    'When summoned: permanently gains +3 Attack and +1 Health.'),
  creature('mega_slime', 'Mega Slime', 7, 4, 7, 'epic', 'grass', 'nature',
    'Deal 4 damage to an enemy creature.',
    'When summoned: deal 4 damage to an enemy creature you choose.', { target: 'enemy_creature' }),
  creature('dragon_lord', 'Dragon Lord', 7, 7, 7, 'legendary', 'corn', 'fire',
    'Deal 4 damage to all enemy creatures.',
    'When summoned: deal 4 damage to every enemy creature.'),
  creature('lich_king', 'Lich King', 7, 3, 6, 'legendary', 'swamp', 'shadow',
    'Revive a random creature from your graveyard.',
    'When summoned: a random creature from your graveyard returns to a free lane at full Health (its own summon ability does not trigger).'),
  creature('phoenix', 'Phoenix', 8, 6, 6, 'legendary', 'corn', 'fire',
    'Return this creature from the graveyard.',
    'When this creature is destroyed it returns to your hand instead of staying in the graveyard.'),
  creature('ice_titan', 'Ice Titan', 8, 7, 7, 'legendary', 'swamp', 'ice',
    'Freeze and deal 2 damage.',
    'When summoned: deal 2 damage to an enemy creature and Freeze it (or deal 2 damage to the enemy hero).', { target: 'enemy_any' }),
  // ---------------------------------------------------------------- row 4
  creature('demon_king', 'Demon King', 9, 8, 8, 'legendary', 'corn', 'fire',
    'Deal 5 damage to all enemy creatures.',
    'When summoned: deal 5 damage to every enemy creature.'),
  creature('nature_spirit', 'Nature Spirit', 9, 6, 7, 'legendary', 'grass', 'nature',
    'Heal 4 HP and gain +2 Attack.',
    'When summoned: your hero restores 4 HP and this creature permanently gains +2 Attack.'),
  creature('void_entity', 'Void Entity', 9, 8, 0, 'legendary', 'swamp', 'shadow',
    'Destroy an enemy creature.',
    'When summoned: destroy an enemy creature you choose. Its printed Health is 0, so it collapses back into the void right after — unless something has raised its Health (for example its home-land bonus).',
    { target: 'enemy_creature', note: 'The artwork prints 0 Health. Kept exactly as printed.' }),
  creature('ancient_dragon', 'Ancient Dragon', 10, 10, 10, 'legendary', 'corn', 'fire',
    'Deal 6 damage to all enemy creatures.',
    'When summoned: deal 6 damage to every enemy creature.',
    { note: 'Attack is smudged on the artwork ("00"); read as 10.' }),
  creature('king_slime', 'King Slime', 10, 6, 8, 'legendary', 'grass', 'nature',
    'Summon 2 Slimes.',
    'When summoned: summon up to two 1/1 Slimes in your free lanes.'),
  creature('the_lich', 'The Lich', 10, 9, 9, 'legendary', 'swamp', 'shadow',
    'Destroy all enemy creatures.',
    'When summoned: destroy every enemy creature.'),
  creature('magic_golem', 'Magic Golem', 10, 8, 10, 'legendary', 'sand', 'arcane',
    'Gain another turn.',
    'When summoned: you take an extra turn after this one.'),
  creature('chaos_wizard', 'Chaos Wizard', 10, 7, 7, 'legendary', 'sand', 'arcane',
    'Deal 7 damage and draw 2 cards.',
    'When summoned: deal 7 damage to an enemy creature or the enemy hero, then draw 2 cards.', { target: 'enemy_any' }),
  // ---------------------------------------------------------------- row 5 (spells)
  spell('healing_flower', 'Healing Flower', 1, 'common', 'nature',
    'Heal 2 HP.',
    'Restore 2 HP to your hero or to one of your creatures.', { target: 'friendly_any' }),
  spell('mana_potion', 'Mana Potion', 2, 'common', 'water',
    'Gain +2 Mana.',
    'Gain 2 mana crystals: +2 mana right now and +2 maximum mana (up to 10) for the rest of the match.'),
  spell('speed_boost', 'Speed Boost', 3, 'rare', 'holy',
    'Give a creature +2 Speed.',
    'One of your creatures becomes ready immediately and can attack 2 times this turn.', { target: 'friendly_creature' }),
  spell('shield_barrier', 'Shield Barrier', 4, 'rare', 'holy',
    'Give a creature +3 Defense.',
    'One of your creatures gains a Shield that absorbs the next 3 damage it would take.', { target: 'friendly_creature' }),
  spell('summon_portal', 'Summon Portal', 5, 'epic', 'arcane',
    'Summon a random creature.',
    'Summon a random creature from the whole collection into one of your free lanes (its summon ability does not trigger).', { target: 'empty_lane' }),
  spell('meteor', 'Meteor', 6, 'epic', 'fire',
    'Deal 5 damage to any target.',
    'Deal 5 damage to an enemy creature or to the enemy hero.', { target: 'enemy_any' }),
  spell('time_warp', 'Time Warp', 8, 'legendary', 'arcane',
    'Take another turn.',
    'You take an extra turn after this one.'),
  spell('apocalypse', 'Apocalypse', 10, 'legendary', 'fire',
    'Deal 10 damage and to all enemy creatures.',
    'Deal 10 damage to every enemy creature.',
    { note: 'The printed sentence is garbled; resolved as 10 damage to all enemy creatures.' }),
];

export const CARD = Object.fromEntries(CARDS.map((c) => [c.id, c]));
export const CREATURE_IDS = CARDS.filter((c) => c.type === 'creature').map((c) => c.id);
export const cardImg = (id) => `assets/cards/${id}.webp`;
export const cardThumb = (id) => `assets/cards/thumb/${id}.webp`;
export const cardArt = (id) => `assets/cards/art/${id}.webp`;
export const cardFig = (id) => `assets/cards/fig/${id}.webp`;

const aoe = (amount, element) => (g, ctx) => {
  const foes = g.creaturesOf(1 - ctx.p);
  g.fx('wave', ctx.self ? g.ref(ctx.self) : g.heroRef(ctx.p), foes.map((c) => g.ref(c)), element, { side: 1 - ctx.p });
  for (const c of foes) g.hitCreature(c, amount, ctx.self, 'ability');
};
const bolt = (amount, element, after) => (g, ctx) => {
  if (ctx.target) {
    g.fx('bolt', ctx.self ? g.ref(ctx.self) : g.heroRef(ctx.p), [ctx.target], element);
    g.dealDamage(ctx.target, amount, ctx.self);
  }
  if (after) after(g, ctx);
};

/** Gameplay hooks per card id. `g` is the Game (see game-engine.js). */
export const EFFECTS = {
  slime: { onTurnEnd: (g, c) => g.healHero(c.owner, 1, c) },
  fire_imp: { onPlay: bolt(1, 'fire') },
  ice_spirit: {
    onPlay: (g, ctx) => {
      const t = ctx.target && g.creatureByUid(ctx.target.uid);
      if (!t) return;
      g.fx('bolt', g.ref(ctx.self), [ctx.target], 'ice');
      g.freeze(t);
    },
  },
  shadow_fiend: { onTurnStart: (g, c) => g.buff(c, { atk: 1 }) },
  thunder_beast: { onPlay: aoe(1, 'lightning') },
  water_elemental: { onPlay: bolt(2, 'water') },
  crystal_golem: { onPlay: (g, ctx) => g.buff(ctx.self, { hp: 2 }) },
  fire_demon: { onPlay: aoe(2, 'fire') },
  frost_dragon: {
    onPlay: (g, ctx) => {
      const foes = g.creaturesOf(1 - ctx.p);
      g.fx('wave', g.ref(ctx.self), foes.map((c) => g.ref(c)), 'ice', { side: 1 - ctx.p });
      for (const c of foes) g.freeze(c);
    },
  },
  boulder_beast: { onPlay: bolt(3, 'earth') },
  plant_monster: { onPlay: (g, ctx) => { g.healHero(ctx.p, 2, ctx.self); g.buff(ctx.self, { atk: 1 }); } },
  cosmic_wizard: { onPlay: bolt(3, 'arcane', (g, ctx) => g.draw(ctx.p, 1)) },
  vampire: { onDealDamage: (g, c) => g.healHero(c.owner, 3, c) },
  golden_knight: { onPlay: (g, ctx) => g.buff(ctx.self, { atk: 3, hp: 1 }) },
  mega_slime: { onPlay: bolt(4, 'nature') },
  dragon_lord: { onPlay: aoe(4, 'fire') },
  lich_king: {
    onPlay: (g, ctx) => {
      const pl = g.s.players[ctx.p];
      const lanes = g.emptyLanes(ctx.p);
      const pool = pl.grave.map((id, i) => ({ id, i })).filter((x) => CARD[x.id].type === 'creature');
      if (!lanes.length || !pool.length) return;
      const pick = pool[Math.floor(g.rand() * pool.length)];
      pl.grave.splice(pick.i, 1);
      g.summon(ctx.p, lanes[Math.floor(g.rand() * lanes.length)], pick.id, { src: 'revive' });
    },
  },
  phoenix: { returnsToHand: true },
  ice_titan: {
    onPlay: (g, ctx) => {
      if (!ctx.target) return;
      g.fx('bolt', g.ref(ctx.self), [ctx.target], 'ice');
      g.dealDamage(ctx.target, 2, ctx.self);
      const t = ctx.target.kind === 'creature' && g.creatureByUid(ctx.target.uid);
      if (t && t.hp > 0) g.freeze(t);
    },
  },
  demon_king: { onPlay: aoe(5, 'fire') },
  nature_spirit: { onPlay: (g, ctx) => { g.healHero(ctx.p, 4, ctx.self); g.buff(ctx.self, { atk: 2 }); } },
  void_entity: {
    onPlay: (g, ctx) => {
      const t = ctx.target && g.creatureByUid(ctx.target.uid);
      if (!t) return;
      g.fx('bolt', g.ref(ctx.self), [ctx.target], 'shadow');
      g.destroy(t);
    },
  },
  ancient_dragon: { onPlay: aoe(6, 'fire') },
  king_slime: {
    onPlay: (g, ctx) => {
      const lanes = g.emptyLanes(ctx.p).sort((a, b) => Math.abs(a - ctx.self.lane) - Math.abs(b - ctx.self.lane));
      for (const lane of lanes.slice(0, 2)) g.summon(ctx.p, lane, 'slime', { src: 'token', token: true });
    },
  },
  the_lich: {
    onPlay: (g, ctx) => {
      const foes = g.creaturesOf(1 - ctx.p);
      g.fx('wave', g.ref(ctx.self), foes.map((c) => g.ref(c)), 'shadow', { side: 1 - ctx.p });
      for (const c of foes) g.destroy(c);
    },
  },
  magic_golem: { onPlay: (g, ctx) => g.extraTurn(ctx.p) },
  chaos_wizard: { onPlay: bolt(7, 'arcane', (g, ctx) => g.draw(ctx.p, 2)) },
  // ------------------------------------------------------------ spells
  healing_flower: {
    onPlay: (g, ctx) => {
      if (!ctx.target) return;
      g.fx('bless', g.heroRef(ctx.p), [ctx.target], 'nature');
      if (ctx.target.kind === 'hero') g.healHero(ctx.target.player, 2, null);
      else g.healCreature(g.creatureByUid(ctx.target.uid), 2);
    },
  },
  mana_potion: { onPlay: (g, ctx) => g.gainMana(ctx.p, 2) },
  speed_boost: {
    onPlay: (g, ctx) => {
      const t = ctx.target && g.creatureByUid(ctx.target.uid);
      if (!t) return;
      g.fx('bless', g.heroRef(ctx.p), [ctx.target], 'holy');
      g.haste(t, 2);
    },
  },
  shield_barrier: {
    onPlay: (g, ctx) => {
      const t = ctx.target && g.creatureByUid(ctx.target.uid);
      if (!t) return;
      g.fx('bless', g.heroRef(ctx.p), [ctx.target], 'holy');
      g.shield(t, 3);
    },
  },
  summon_portal: {
    onPlay: (g, ctx) => {
      if (ctx.lane == null || g.s.players[ctx.p].board[ctx.lane]) return;
      const id = CREATURE_IDS[Math.floor(g.rand() * CREATURE_IDS.length)];
      g.summon(ctx.p, ctx.lane, id, { src: 'portal' });
    },
  },
  meteor: { onPlay: bolt(5, 'fire') },
  time_warp: { onPlay: (g, ctx) => g.extraTurn(ctx.p) },
  apocalypse: { onPlay: aoe(10, 'fire') },
};
