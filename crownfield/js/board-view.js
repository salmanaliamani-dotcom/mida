// Everything that lives ON the table during a battle: creature figures, deck
// piles, lane highlights, spell effects, particles and tap/drag picking.
import * as THREE from './vendor/three.module.min.js';
import { CARD, LAND_INFO, cardFig, cardThumb } from './card-system.js';
import { tween, wait, ease } from './anim.js';
import { laneX, LANE_W, LANE_LEN, LANE_GAP, SLOT_Z } from './scene.js';

export const ELEMENT_COLOR = {
  fire: 0xff6a2a, ice: 0x9fe8ff, nature: 0x7dff5a, shadow: 0xb46bff, arcane: 0xd98bff,
  holy: 0xffe27a, earth: 0xe0a060, lightning: 0xfff46a, water: 0x4ab4ff, neutral: 0xffffff,
};
const CW = 384, CH = 240;           // nameplate canvas
const texCache = new Map();
const loader = new THREE.TextureLoader();
function loadTex(url) {
  if (!texCache.has(url)) {
    texCache.set(url, new Promise((res) => {
      loader.load(url, (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; res(t); }, undefined, () => res(null));
    }));
  }
  return texCache.get(url);
}
export const preloadArt = (ids) => Promise.all(ids.flatMap((id) => (CARD[id].type === 'creature' ? [loadTex(cardFig(id)), loadTex(cardThumb(id))] : [])));

function rr(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
function heart(g, cx, cy, s) {
  g.beginPath(); g.moveTo(cx, cy + s * 0.9);
  g.bezierCurveTo(cx - s * 1.35, cy - s * 0.05, cx - s * 0.75, cy - s * 1.1, cx, cy - s * 0.38);
  g.bezierCurveTo(cx + s * 0.75, cy - s * 1.1, cx + s * 1.35, cy - s * 0.05, cx, cy + s * 0.9); g.closePath();
}
function statText(g, txt, x, y, size, color) {
  g.font = `700 ${size}px Fredoka, "Trebuchet MS", sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = size * 0.2; g.strokeStyle = '#1a0d08'; g.lineJoin = 'round';
  g.strokeText(txt, x, y); g.fillStyle = color; g.fillText(txt, x, y);
}

/**
 * A creature on the table: its card lies flat on the lane and the creature
 * itself stands on it as a living cut-out (it breathes, sways, leaps to attack),
 * with a small nameplate showing live Attack / Health and status.
 */
class Figure {
  constructor(view, snap) {
    this.view = view; this.c = snap; this.uid = snap.uid;
    const g = this.group = new THREE.Group();
    const mine = snap.owner === view.viewPlayer;
    this.ph = Math.random() * 6.28; this.mark = null; this.grow = 1; this.fade = 1;
    // the card it came from, lying on the lane
    this.cardG = new THREE.Group();
    this.cardMat = new THREE.MeshStandardMaterial({ color: 0x8d8d99, roughness: 0.55, metalness: 0, transparent: true, alphaTest: 0.05 });
    this.card = new THREE.Mesh(view.unitPlane, this.cardMat);
    this.card.rotation.x = -Math.PI / 2; this.card.rotation.z = (Math.random() - 0.5) * 0.16; this.card.position.y = 0.012; this.card.scale.set(1.02, 1.43, 1);
    this.card.receiveShadow = true; this.card.visible = false;
    this.cardG.add(this.card);
    // owner halo around the card + selection ring
    this.halo = new THREE.Mesh(view.ringGeo, new THREE.MeshBasicMaterial({ map: view.glowTex, color: mine ? 0x3a8cff : 0xff3d32, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.halo.rotation.x = -Math.PI / 2; this.halo.position.y = 0.006; this.halo.scale.set(0.86, 0.9, 1);
    this.ring = new THREE.Mesh(view.ringGeo, new THREE.MeshBasicMaterial({ map: view.ringTex, color: 0xffd257, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.ring.rotation.x = -Math.PI / 2; this.ring.position.y = 0.03; this.ring.scale.set(0.95, 0.8, 1);
    // the living figure
    this.u = { uTime: view.s3.time, uPhase: { value: this.ph }, uFlash: { value: 0 }, uFrozen: { value: 0 }, uDim: { value: 1 }, uAlive: { value: 1 } };
    this.figMat = new THREE.MeshBasicMaterial({ transparent: true, alphaTest: 0.02, depthWrite: false, side: THREE.DoubleSide });
    this.figMat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.u);
      sh.vertexShader = 'uniform float uTime; uniform float uPhase; uniform float uAlive;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        float bt = uTime * 2.3 + uPhase, b = sin(bt) * uAlive;
        transformed.y *= 1.0 + 0.04 * b;
        transformed.x *= 1.0 - 0.03 * b * (0.35 + position.y);
        transformed.x += sin(bt * 0.5 + position.y * 2.2) * 0.035 * position.y * uAlive;`);
      sh.fragmentShader = 'uniform float uFlash; uniform float uFrozen; uniform float uDim;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.5, 0.2))) * vec3(0.72, 0.95, 1.25) + 0.12, uFrozen * 0.8);
        diffuseColor.rgb = mix(diffuseColor.rgb * uDim, vec3(1.0), uFlash);`);
    };
    this.figMat.customProgramCacheKey = () => 'crownfield-figure';
    this.fig = new THREE.Mesh(view.footPlane, this.figMat);
    this.fig.renderOrder = 3; this.fig.visible = false;
    this.depthMat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, alphaTest: 0.5 });
    this.fig.customDepthMaterial = this.depthMat; this.fig.castShadow = true;
    this.figG = new THREE.Group(); this.figG.position.set(0, 0.05, -0.08); this.figG.rotation.x = -0.42; this.figG.add(this.fig);
    this.figW = 1.3; this.figH = 1.15;
    this.shadow = new THREE.Mesh(view.unitPlane, view.blobMat); this.shadow.rotation.x = -Math.PI / 2; this.shadow.position.set(0, 0.022, -0.02); this.shadow.scale.set(1.25, 0.6, 1);
    // nameplate with live stats, tilted toward the camera
    this.canvas = document.createElement('canvas'); this.canvas.width = CW; this.canvas.height = CH;
    this.tex = new THREE.CanvasTexture(this.canvas); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 8;
    this.hud = new THREE.Mesh(view.unitPlane, new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, depthWrite: false, depthTest: false }));
    this.hud.scale.set(1.42, 1.42 * CH / CW, 1); this.hud.position.set(0, 0.3, 0.7); this.hud.rotation.x = -0.85; this.hud.renderOrder = 6;
    this.bubble = new THREE.Mesh(view.bubbleGeo, view.bubbleMat); this.bubble.position.set(0, 0.7, -0.1); this.bubble.visible = false;
    // invisible box for tapping
    this.hitbox = new THREE.Mesh(view.hitGeo, view.hitMat); this.hitbox.position.set(0, 0.62, 0.05);
    g.add(this.halo, this.cardG, this.shadow, this.ring, this.figG, this.bubble, this.hud, this.hitbox);
    this.place(); g.scale.setScalar(this.size);
    this.load(); this.draw();
  }

  async load() {
    const [fig, card] = await Promise.all([loadTex(cardFig(this.c.id)), loadTex(cardThumb(this.c.id))]);
    if (this.dead) return;
    if (card) { this.cardMat.map = card; this.cardMat.needsUpdate = true; this.card.scale.set(0.96, 0.96 * card.image.height / card.image.width, 1); this.card.visible = true; }
    if (fig) {
      const asp = fig.image.width / fig.image.height;
      let h = 1.22, w = h * asp;
      if (w > 1.62) { w = 1.62; h = w / asp; }
      if (h < 0.86) { h = 0.86; w = Math.min(1.95, h * asp); }
      this.figW = w; this.figH = h;
      this.figMat.map = fig; this.figMat.needsUpdate = true; this.depthMat.map = fig; this.depthMat.needsUpdate = true;
      this.fig.visible = true;
    }
  }

  place() { this.group.position.copy(this.view.slotPos(this.c.owner, this.c.lane)); }
  get size() { return innerWidth < innerHeight ? 1.12 : 1; }

  update(snap) { this.c = { ...this.c, ...snap }; this.draw(); }

  /** Redraw the nameplate (Attack, name, Health, status chips). */
  draw() {
    const c = this.c, card = CARD[c.id], g = this.canvas.getContext('2d');
    const mine = c.owner === this.view.viewPlayer;
    g.clearRect(0, 0, CW, CH);
    // status chips in the top band
    const chips = [];
    if (c.frozen) chips.push(['FROZEN', '#2aa7ff']);
    if (c.shield > 0) chips.push([`SHIELD ${c.shield}`, '#19b8c9']);
    if (c.taunt) chips.push(['TAUNT', '#3fa34a']);
    if (c.defender) chips.push(['DEFENDER', '#6b7a94']);
    if (c.burrow) chips.push(['BURROW', '#b8823a']);
    if (c.maxAttacks > 1 && !c.sick) chips.push([`ATTACKS x${Math.max(0, c.maxAttacks - c.attacks)}`, '#d9a400']);
    if (c.home) chips.push(['HOME +1', '#2f9c56']);
    if (c.sick && !c.frozen) chips.push(['ZZZ', '#5c5478']);
    g.font = '700 24px Fredoka, "Trebuchet MS", sans-serif'; g.textBaseline = 'middle'; g.textAlign = 'left';
    const rows = [[], []]; let wsum = [0, 0];
    for (const ch of chips.slice(0, 6)) { const w = g.measureText(ch[0]).width + 22; const r = wsum[1] + w <= CW - 8 ? 1 : 0; if (wsum[r] + w > CW - 8) continue; rows[r].push([...ch, w]); wsum[r] += w + 6; }
    rows.forEach((row, r) => { let x = (CW - (wsum[r] - 6)) / 2; for (const [label, color, w] of row) { rr(g, x, 6 + r * 40, w, 34, 12); g.fillStyle = color; g.fill(); g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,0.65)'; g.stroke(); g.fillStyle = '#fff'; g.fillText(label, x + 11, 24 + r * 40); x += w + 6; } });
    // plate
    const y0 = 104, ph = 104;
    const fg = g.createLinearGradient(0, y0, 0, y0 + ph); fg.addColorStop(0, '#ffe08a'); fg.addColorStop(1, '#d98a1c');
    rr(g, 44, y0 + 12, CW - 88, ph - 24, 26); g.fillStyle = fg; g.fill();
    rr(g, 50, y0 + 18, CW - 100, ph - 36, 21); g.fillStyle = mine ? '#1c4fb0' : '#a81f24'; g.fill();
    rr(g, 54, y0 + 22, CW - 108, ph - 44, 18); g.fillStyle = '#15101f'; g.fill();
    const words = card.name.split(' '), maxW = 126;
    let lines = [card.name], fs = 30;
    const font = (n) => { g.font = `700 ${n}px Fredoka, "Trebuchet MS", sans-serif`; };
    font(fs);
    if (g.measureText(card.name).width > maxW && words.length > 1) { const cut = Math.ceil(words.length / 2); lines = [words.slice(0, cut).join(' '), words.slice(cut).join(' ')]; }
    while (Math.max(...lines.map((l) => g.measureText(l).width)) > maxW && fs > 15) font(--fs);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff4d6';
    lines.forEach((l, i) => g.fillText(l, CW / 2, y0 + ph / 2 + 1 + (i - (lines.length - 1) / 2) * (fs + 2)));
    // attack
    const eatk = Math.max(0, c.atk + (c.tempAtk || 0)), cy = y0 + ph / 2;
    const bg = g.createRadialGradient(60, cy - 12, 6, 64, cy, 56); bg.addColorStop(0, '#ffd36a'); bg.addColorStop(1, '#e8651a');
    g.beginPath(); g.arc(64, cy, 50, 0, 6.29); g.fillStyle = bg; g.fill(); g.lineWidth = 7; g.strokeStyle = '#3a1608'; g.stroke();
    statText(g, String(eatk), 64, cy + 3, 68, eatk > card.atk ? '#9dff8a' : eatk < card.atk ? '#ffb0a8' : '#ffffff');
    // health
    heart(g, CW - 64, cy + 2, 49); const hg = g.createLinearGradient(0, y0, 0, y0 + ph); hg.addColorStop(0, '#ff5a6a'); hg.addColorStop(1, '#c4101e');
    g.fillStyle = hg; g.fill(); g.lineWidth = 7; g.strokeStyle = '#3a0810'; g.stroke();
    const baseHp = card.hp + (c.home ? 1 : 0);
    statText(g, String(Math.max(0, c.hp)), CW - 64, cy, 62, c.hp < c.maxHp ? '#ffd0c8' : c.maxHp > baseHp ? '#9dff8a' : '#ffffff');
    this.tex.needsUpdate = true;
    this.bubble.visible = !!c.shield;
  }

  tick(dt, t) {
    const c = this.c, k = Math.min(1, dt * 10);
    const ready = c.ready && c.owner === this.view.viewPlayer && this.view.interactive;
    let op = 0, color = 0xffd257;
    if (this.mark === 'target') { op = 0.75 + 0.25 * Math.sin(t * 7); color = 0xff4a3a; }
    else if (this.mark === 'friend') { op = 0.75 + 0.25 * Math.sin(t * 7); color = 0x5aff8a; }
    else if (this.mark === 'selected') { op = 1; color = 0xffffff; }
    else if (ready) { op = 0.5 + 0.3 * Math.sin(t * 3.2 + this.ph); }
    this.ring.material.opacity += (op - this.ring.material.opacity) * k;
    this.ring.material.color.setHex(color);
    this.halo.material.opacity = (0.42 + 0.1 * Math.sin(t * 1.7 + this.ph)) * this.fade;
    this.u.uFrozen.value += ((c.frozen ? 1 : 0) - this.u.uFrozen.value) * k;
    this.u.uAlive.value += ((c.frozen ? 0 : 1) - this.u.uAlive.value) * k;
    this.u.uDim.value += ((c.sick && !c.frozen ? 0.78 : 1) - this.u.uDim.value) * Math.min(1, dt * 6);
    // little hop when it is ready to act
    const hop = ready || this.mark === 'selected' ? Math.abs(Math.sin(t * 3.2 + this.ph)) * 0.09 : 0;
    if (!this.busy) this.figG.position.y = 0.05 + hop;
    this.fig.scale.set(this.figW * (0.25 + 0.75 * this.grow), Math.max(0.001, this.figH * this.grow), 1);
    this.figMat.opacity = this.fade; this.cardMat.opacity = this.fade; this.hud.material.opacity = this.fade;
    this.shadow.material === this.view.blobMat && (this.shadow.visible = this.grow > 0.3 && this.fade > 0.5);
    if (this.bubble.visible) this.bubble.rotation.y += dt * 0.8;
  }

  dispose() {
    this.dead = true; this.tex.dispose(); this.figMat.dispose(); this.depthMat.dispose(); this.cardMat.dispose();
    this.hud.material.dispose(); this.ring.material.dispose(); this.halo.material.dispose(); this.group.removeFromParent();
  }
}

export class BoardView {
  constructor(scene3d, floaterLayer) {
    this.s3 = scene3d; this.scene = scene3d.scene; this.floaterLayer = floaterLayer;
    this.viewPlayer = 0; this.interactive = true;
    this.root = new THREE.Group(); this.scene.add(this.root);
    this.standees = new Map();
    this.ray = new THREE.Raycaster();
    // shared geometry / materials
    this.unitPlane = new THREE.PlaneGeometry(1, 1);
    this.footPlane = new THREE.PlaneGeometry(1, 1, 4, 6); this.footPlane.translate(0, 0.5, 0); // origin at the feet
    this.hitGeo = new THREE.BoxGeometry(1.35, 1.25, 1.5);
    this.hitMat = new THREE.MeshBasicMaterial({ visible: false });
    this.blobMat = new THREE.MeshBasicMaterial({ map: scene3d.dotTex, color: 0x000000, transparent: true, opacity: 0.55, depthWrite: false });
    this.ringGeo = new THREE.PlaneGeometry(2.05, 2.05);
    this.ringTex = this.makeTex(256, (g) => {
      const rg = g.createRadialGradient(128, 128, 60, 128, 128, 128);
      rg.addColorStop(0, 'rgba(255,255,255,0)'); rg.addColorStop(0.55, 'rgba(255,255,255,0.05)'); rg.addColorStop(0.74, 'rgba(255,255,255,1)'); rg.addColorStop(0.86, 'rgba(255,255,255,0.35)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = rg; g.fillRect(0, 0, 256, 256);
    });
    this.glowTex = scene3d.dotTex;
    this.bubbleGeo = new THREE.SphereGeometry(0.92, 20, 14);
    this.bubbleMat = new THREE.MeshPhysicalMaterial({ color: 0x7fe4ff, transparent: true, opacity: 0.22, roughness: 0.05, metalness: 0, emissive: 0x1a6aa0, emissiveIntensity: 0.6, depthWrite: false, side: THREE.DoubleSide });
    this.buildSlots();
    this.buildLandSigns();
    this.buildPiles();
    this.buildParticles();
    scene3d.updaters.push((dt, t) => this.tick(dt, t));
  }

  makeTex(size, draw) {
    const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'));
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }

  slotPos(owner, lane) { return new THREE.Vector3(laneX(lane), 0.02, owner === this.viewPlayer ? SLOT_Z : -SLOT_Z); }
  heroPos(player, lane = null) { return new THREE.Vector3(lane == null ? 0 : laneX(lane), 0.7, player === this.viewPlayer ? LANE_LEN / 2 + 1.3 : -LANE_LEN / 2 - 1.3); }
  refPos(ref, lane = null) {
    if (ref.kind === 'hero') return this.heroPos(ref.player, lane);
    const st = this.standees.get(ref.uid);
    return st ? st.group.position.clone().add(new THREE.Vector3(0, 0.75, 0)) : new THREE.Vector3(0, 0.7, 0);
  }

  // ------------------------------------------------------------ slots / piles
  buildSlots() {
    const tex = this.makeTex(256, (g) => {
      g.clearRect(0, 0, 256, 256);
      g.shadowColor = '#fff'; g.shadowBlur = 22; g.lineWidth = 9; g.strokeStyle = '#fff';
      rr(g, 30, 30, 196, 196, 34); g.stroke(); g.stroke();
      g.shadowBlur = 0; g.fillStyle = 'rgba(255,255,255,0.16)'; rr(g, 30, 30, 196, 196, 34); g.fill();
    });
    this.slots = [];
    for (let side = 0; side < 2; side++) for (let lane = 0; lane < 4; lane++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(LANE_W + 0.05, 2.05), new THREE.MeshBasicMaterial({ map: tex, color: 0x6dff7a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
      m.rotation.x = -Math.PI / 2; m.position.set(laneX(lane), 0.035, side === 0 ? SLOT_Z - 0.2 : -SLOT_Z + 0.2);
      m.userData = { side, lane, on: false, hover: false };
      this.root.add(m); this.slots.push(m);
    }
  }

  buildLandSigns() {
    this.signs = new THREE.Group();
    Object.values(LAND_INFO).forEach((L, lane) => {
      const tex = this.makeTexWH(512, 112, (g) => {
        rr(g, 4, 4, 504, 104, 30); g.fillStyle = 'rgba(16,10,30,0.88)'; g.fill(); g.lineWidth = 6; g.strokeStyle = L.color; g.stroke();
        g.font = '700 44px Fredoka, "Trebuchet MS", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillStyle = '#fff4d6'; g.fillText(L.short, 256, 60, 470);
      });
      const m = new THREE.Mesh(this.unitPlane, new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
      m.scale.set(1.5, 0.33, 1); m.rotation.x = -Math.PI / 2; m.position.set(laneX(lane), 0.02, -LANE_LEN / 2 - 0.36);
      this.signs.add(m);
    });
    this.root.add(this.signs);
  }
  /** Signs sit where they stay visible: below the lanes on tall screens, beyond them on wide ones. */
  showLandSigns(on = this.signs.visible) {
    this.signs.visible = !!on;
    const z = (innerWidth < innerHeight ? 1 : -1) * (LANE_LEN / 2 + 0.36);
    for (const m of this.signs.children) m.position.z = z;
  }
  makeTexWH(w, h, draw) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'));
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
  }

  buildPiles() {
    const back = this.s3.loadTex('assets/ui/cardback.webp');
    const edge = this.makeTex(64, (g) => { g.fillStyle = '#e9dcc0'; g.fillRect(0, 0, 64, 64); g.fillStyle = 'rgba(120,90,50,0.5)'; for (let y = 2; y < 64; y += 5) g.fillRect(0, y, 64, 1.4); });
    const sideMat = new THREE.MeshStandardMaterial({ map: edge, roughness: 0.9 });
    const topMat = new THREE.MeshStandardMaterial({ map: back, roughness: 0.55 });
    const greyTop = new THREE.MeshStandardMaterial({ map: back, color: 0x8f8aa8, roughness: 0.7 });
    this.piles = {};
    const defs = { deck0: [4.72, 1.45, 0.1, topMat], grave0: [-4.72, 1.45, -0.14, greyTop], deck1: [-4.72, -1.45, 3.2, topMat], grave1: [4.72, -1.45, 3.0, greyTop] };
    for (const [key, [x, z, rot, top]] of Object.entries(defs)) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.98, 1, 1.38), [sideMat, sideMat, top, sideMat, sideMat, sideMat]);
      m.position.set(x, 0, z); m.rotation.y = rot; m.castShadow = true; m.receiveShadow = true;
      this.root.add(m); this.piles[key] = m;
    }
    this.setPiles(40, 0, 40, 0);
  }

  /** Counts for the bottom (view) player and the top player. */
  setPiles(deckMine, graveMine, deckFoe, graveFoe) {
    const set = (m, n) => { const h = Math.max(0.012, n * 0.012); m.scale.y = h; m.position.y = h / 2 + 0.005; m.visible = n > 0; };
    set(this.piles.deck0, deckMine); set(this.piles.grave0, graveMine); set(this.piles.deck1, deckFoe); set(this.piles.grave1, graveFoe);
  }
  pileTop(key) { const m = this.piles[key]; return new THREE.Vector3(m.position.x, m.scale.y + 0.1, m.position.z); }

  // ------------------------------------------------------------ particles
  buildParticles() {
    const N = this.pN = 700;
    this.pPos = new Float32Array(N * 3); this.pCol = new Float32Array(N * 3); this.pSize = new Float32Array(N);
    this.pVel = new Float32Array(N * 3); this.pLife = new Float32Array(N); this.pMax = new Float32Array(N); this.pGrav = new Float32Array(N); this.pBase = new Float32Array(N);
    const geo = this.pGeo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pPos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.pCol, 3));
    geo.setAttribute('size', new THREE.BufferAttribute(this.pSize, 1));
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: this.glowTex }, scale: { value: 600 } },
      vertexShader: 'attribute float size; attribute vec3 color; varying vec3 vC; uniform float scale; void main(){ vC = color; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = size * scale / -mv.z; gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform sampler2D map; varying vec3 vC; void main(){ vec4 t = texture2D(map, gl_PointCoord); gl_FragColor = vec4(vC * t.a, t.a); }',
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    });
    this.points = new THREE.Points(geo, mat); this.points.frustumCulled = false; this.points.renderOrder = 5;
    this.root.add(this.points); this.pNext = 0;
  }

  burst(pos, color, n = 24, { speed = 2.4, up = 1.6, size = 0.22, life = 0.7, gravity = 3, spread = 0.12 } = {}) {
    const col = new THREE.Color(color);
    for (let k = 0; k < n; k++) {
      const i = this.pNext = (this.pNext + 1) % this.pN, a = Math.random() * 6.28, r = Math.random();
      this.pPos[i * 3] = pos.x + (Math.random() - 0.5) * spread; this.pPos[i * 3 + 1] = pos.y + (Math.random() - 0.5) * spread; this.pPos[i * 3 + 2] = pos.z + (Math.random() - 0.5) * spread;
      this.pVel[i * 3] = Math.cos(a) * speed * r; this.pVel[i * 3 + 1] = up * (0.3 + Math.random()); this.pVel[i * 3 + 2] = Math.sin(a) * speed * r;
      const b = 0.6 + Math.random() * 0.6;
      this.pCol[i * 3] = col.r * b; this.pCol[i * 3 + 1] = col.g * b; this.pCol[i * 3 + 2] = col.b * b;
      this.pBase[i] = size * (0.5 + Math.random()); this.pLife[i] = this.pMax[i] = life * (0.6 + Math.random() * 0.7); this.pGrav[i] = gravity;
    }
  }

  ringFx(pos, color, to = 2.4, dur = 0.5) {
    const m = new THREE.Mesh(this.ringGeo, new THREE.MeshBasicMaterial({ map: this.ringTex, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.position.set(pos.x, 0.06, pos.z); this.root.add(m);
    tween(dur, (k) => { m.scale.setScalar(0.3 + k * to); m.material.opacity = 1 - k; }).then(() => { m.removeFromParent(); m.material.dispose(); });
  }

  glow(pos, color, size = 2.2, dur = 0.4) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    s.position.copy(pos); this.root.add(s);
    tween(dur, (k) => { s.scale.setScalar(size * (0.5 + k)); s.material.opacity = 1 - k; }).then(() => { s.removeFromParent(); s.material.dispose(); });
  }

  /** Floating combat text in screen space. */
  float(pos, text, kind = 'dmg') {
    if (!this.floaterLayer) return;
    const p = this.s3.project(pos), el = document.createElement('div');
    el.className = `floater ${kind}`; el.textContent = text;
    el.style.left = `${p.x}px`; el.style.top = `${p.y}px`;
    this.floaterLayer.appendChild(el);
    setTimeout(() => el.remove(), 1300);
  }

  // ------------------------------------------------------------ creatures
  get(uid) { return this.standees.get(uid); }

  reset() { for (const s of this.standees.values()) s.dispose(); this.standees.clear(); this.clearMarks(); }

  setView(p) { this.viewPlayer = p; }

  add(snap) {
    const st = new Figure(this, snap);
    this.standees.set(snap.uid, st); this.root.add(st.group);
    return st;
  }

  /** Make the table match the game state exactly (no animation). */
  sync(game) {
    const alive = new Set();
    for (const c of game.allCreatures()) {
      alive.add(c.uid);
      const snap = game.snap(c);
      let st = this.standees.get(c.uid);
      if (!st) st = this.add(snap);
      else {
        st.c = snap;
        st.halo.material.color.setHex(snap.owner === this.viewPlayer ? 0x3a8cff : 0xff3d32);
        if (!st.busy) { st.place(); st.group.scale.setScalar(st.size); st.group.rotation.set(0, 0, 0); }
        st.draw();
      }
    }
    for (const [uid, st] of this.standees) if (!alive.has(uid) && !st.dying) { st.dispose(); this.standees.delete(uid); }
  }

  async summon(snap, src = 'hand') {
    const st = this.add(snap), card = CARD[snap.id], color = ELEMENT_COLOR[card.element] || 0xffffff;
    const pos = st.group.position;
    st.busy = true; st.grow = 0; st.hud.visible = false;
    // the card drops onto the lane...
    await tween(0.26, (k) => { st.cardG.position.y = (1 - k) * 2.4; st.cardG.rotation.y = (1 - k) * (src === 'hand' ? 2.2 : 5); st.cardG.rotation.x = (1 - k) * 0.9; }, ease.in);
    st.cardG.position.y = 0; st.cardG.rotation.set(0, 0, 0);
    this.ringFx(pos, color, 2.6, 0.55);
    this.burst(pos.clone().setY(0.1), color, 22, { speed: 2.6, up: 1.0, size: 0.2 });
    this.s3.shake(0.06 + Math.min(0.14, card.cost * 0.014));
    // ...and the creature rises out of it
    this.glow(pos.clone().setY(0.7), color, 3.2, 0.55);
    this.burst(pos.clone().setY(0.2), color, 26, { speed: 0.9, up: 3.2, size: 0.22, gravity: -0.5, life: 0.8 });
    await tween(0.42, (k) => { st.grow = Math.max(0, k); }, ease.back);
    st.grow = 1; st.hud.visible = true; st.busy = false;
    if (snap.home) this.float(pos.clone().setY(1.5), 'HOME LAND +1', 'heal');
  }

  /** The creature leaps off its card, strikes, and hops back. */
  async attack(uid, target, lane) {
    const st = this.get(uid); if (!st) return;
    const fg = st.figG, home = new THREE.Vector3(0, 0.05, -0.08), sc = st.size;
    const to = this.refPos(target, lane).sub(st.group.position).divideScalar(sc); to.y = 0.05;
    const dist = to.length(), dir = to.clone().setY(0).normalize();
    const reach = target.kind === 'hero' ? Math.min(dist, 3.0) : Math.max(0.3, dist - 0.8);
    const end = home.clone().addScaledVector(dir, reach);
    st.busy = true;
    await tween(0.13, (k) => { fg.position.copy(home).addScaledVector(dir, -0.25 * k); fg.scale.set(1 + 0.12 * k, 1 - 0.16 * k, 1); }, ease.out);
    await tween(0.2, (k, raw) => { fg.position.lerpVectors(home, end, k); fg.position.y = 0.05 + Math.sin(raw * Math.PI) * 0.75; fg.scale.set(1 - 0.1 * Math.sin(raw * Math.PI), 1 + 0.16 * Math.sin(raw * Math.PI), 1); fg.rotation.x = -0.42 + 0.3 * raw; }, ease.in);
    const hit = st.group.position.clone().addScaledVector(end.clone().addScaledVector(dir, 0.5), sc).setY(0.7);
    this.glow(hit, 0xfff2c0, 2.4, 0.25); this.burst(hit, 0xffd9a0, 18, { speed: 3, up: 1.5, size: 0.18, life: 0.4 });
    this.s3.shake(target.kind === 'hero' ? 0.28 : 0.14);
    fg.scale.set(1.18, 0.84, 1);
    tween(0.34, (k, raw) => { fg.position.lerpVectors(end, home, k); fg.position.y = 0.05 + Math.sin(raw * Math.PI) * 0.45; fg.scale.set(1.18 - 0.18 * k, 0.84 + 0.16 * k, 1); fg.rotation.x = -0.12 - 0.3 * k; }, ease.inOut)
      .then(() => { if (!st.dead) { fg.position.copy(home); fg.scale.set(1, 1, 1); fg.rotation.x = -0.42; } st.busy = false; });
  }

  hit(uid, amount, absorbed) {
    const st = this.get(uid); if (!st) return;
    const pos = st.group.position.clone().setY(1.5);
    if (absorbed > 0) this.float(pos.clone().setY(1.9), `SHIELD -${absorbed}`, 'shield');
    if (amount > 0) {
      this.float(pos, `-${amount}`, 'dmg');
      tween(0.34, (k) => { st.u.uFlash.value = 0.9 * (1 - k); st.figG.rotation.z = Math.sin(k * 24) * 0.16 * (1 - k); st.fig.position.x = Math.sin(k * 30) * 0.07 * (1 - k); })
        .then(() => { st.u.uFlash.value = 0; st.figG.rotation.z = 0; st.fig.position.x = 0; });
      this.burst(st.group.position.clone().setY(0.8), 0xff5a4a, 14, { speed: 2.2, up: 1.4, size: 0.16, life: 0.45 });
    } else if (!absorbed) this.float(pos, 'BLOCKED', 'shield');
  }

  dodge(uid) {
    const st = this.get(uid); if (!st) return;
    this.float(st.group.position.clone().setY(1.5), 'BURROWED!', 'shield');
    this.burst(st.group.position.clone().setY(0.1), 0xe0a060, 30, { speed: 2.6, up: 2.2, size: 0.2 });
    tween(0.55, (k) => { st.grow = 1 - Math.sin(k * Math.PI) * 0.95; }).then(() => { st.grow = 1; });
  }

  note(uid, text, kind = 'buff') { const st = this.get(uid); if (st) this.float(st.group.position.clone().setY(1.6), text, kind); }

  statusFx(uid, type) {
    const st = this.get(uid); if (!st) return;
    const p = st.group.position.clone().setY(0.8);
    const col = { freeze: 0x9fe8ff, shield: 0x7fe4ff, buff: 0x9dff8a, heal: 0x7dff9a, haste: 0xffe27a, thaw: 0xcfefff, destroy: 0xb46bff }[type] || 0xffffff;
    this.burst(p, col, type === 'thaw' ? 10 : 22, { speed: 1.6, up: type === 'destroy' ? 0.4 : 2.2, size: 0.2, gravity: type === 'buff' || type === 'heal' || type === 'haste' ? -1.5 : 3 });
    this.ringFx(p, col, 2, 0.45);
    if (type === 'destroy') this.glow(p, col, 3, 0.5);
  }

  async die(uid) {
    const st = this.get(uid); if (!st) return;
    st.dying = true; st.busy = true;
    const p = st.group.position;
    this.burst(p.clone().setY(0.7), 0x9a8cff, 26, { speed: 2.2, up: 2, size: 0.24, life: 0.8, gravity: 1 });
    this.burst(p.clone().setY(0.5), 0x444055, 18, { speed: 1.4, up: 1.2, size: 0.34, life: 0.9, gravity: -0.6 });
    st.hud.visible = false; st.bubble.visible = false; st.c = { ...st.c, shield: 0 };
    // the creature fades back into its card, then the card is swept away
    await tween(0.3, (k) => { st.grow = 1 - k; st.u.uFlash.value = k * 0.8; st.figG.position.y = 0.05 + k * 0.35; }, ease.in);
    await tween(0.24, (k) => { st.fade = 1 - k; st.cardG.rotation.y = k * 2.2; st.cardG.position.y = k * 0.5; st.cardG.scale.setScalar(Math.max(0.01, 1 - k * 0.6)); }, ease.in);
    st.dispose(); this.standees.delete(uid);
  }

  // ------------------------------------------------------------ spell effects
  async bolt(from, to, color, size = 1) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    s.scale.setScalar(0.9 * size); this.root.add(s);
    const mid = from.clone().lerp(to, 0.5); mid.y += 1.6 + from.distanceTo(to) * 0.12;
    const curve = new THREE.QuadraticBezierCurve3(from, mid, to);
    await tween(0.34, (k) => { curve.getPoint(k, s.position); this.burst(s.position, color, 2, { speed: 0.4, up: 0.1, size: 0.16 * size, life: 0.35, gravity: 0 }); }, ease.in);
    s.removeFromParent(); s.material.dispose();
    this.glow(to, color, 2.6 * size, 0.35); this.burst(to, color, 22, { speed: 2.8, up: 1.6, size: 0.2 * size });
    this.ringFx(to, color, 2.2, 0.4);
  }

  async fx(e) {
    const color = ELEMENT_COLOR[e.element] || 0xffffff;
    const from = e.from ? this.refPos(e.from) : new THREE.Vector3(0, 1, 0);
    if (e.name === 'bolt') {
      await Promise.all(e.to.map((t) => this.bolt(from, this.refPos(t), color, 1.1)));
    } else if (e.name === 'wave') {
      this.ringFx(from, color, 7, 0.7); this.glow(from, color, 4, 0.5);
      this.s3.shake(0.22);
      if (!e.to.length) { await wait(0.3); return; }
      await Promise.all(e.to.map((t, i) => wait(i * 0.05).then(() => this.bolt(from, this.refPos(t), color, 0.9))));
    } else if (e.name === 'bless') {
      for (const t of e.to) {
        const p = this.refPos(t);
        this.ringFx(p, color, 2.4, 0.6); this.glow(p, color, 2.6, 0.5);
        this.burst(p.clone().setY(0.2), color, 30, { speed: 1.2, up: 2.6, size: 0.2, gravity: -1.2, life: 0.9 });
      }
      await wait(0.35);
    }
  }

  // ------------------------------------------------------------ highlights
  clearMarks() { for (const s of this.slots) s.userData.on = s.userData.hover = false; for (const st of this.standees.values()) st.mark = null; }
  markSlots(lanes, side = 0, color = 0x6dff7a) { for (const s of this.slots) if (s.userData.side === side && lanes.includes(s.userData.lane)) { s.userData.on = true; s.material.color.setHex(color); } }
  hoverSlot(lane, side = 0) { for (const s of this.slots) s.userData.hover = lane != null && s.userData.side === side && s.userData.lane === lane && s.userData.on; }
  markCreatures(uids, kind) { for (const uid of uids) { const st = this.get(uid); if (st) st.mark = kind; } }

  // ------------------------------------------------------------ picking
  pick(clientX, clientY) {
    const ndc = new THREE.Vector2((clientX / innerWidth) * 2 - 1, -(clientY / innerHeight) * 2 + 1);
    this.ray.setFromCamera(ndc, this.s3.camera);
    const plates = []; for (const st of this.standees.values()) if (!st.dying) plates.push(st.hitbox);
    const hits = this.ray.intersectObjects(plates, false);
    let creature = null;
    if (hits.length) {
      const obj = hits[0].object;
      const st = [...this.standees.values()].find((s) => s.hitbox === obj);
      if (st) creature = { uid: st.uid, owner: st.c.owner, lane: st.c.lane };
    }
    const o = this.ray.ray.origin, d = this.ray.ray.direction;
    let slot = null;
    if (Math.abs(d.y) > 1e-4) {
      const t = -o.y / d.y, x = o.x + d.x * t, z = o.z + d.z * t;
      const pitch = LANE_W + LANE_GAP, lane = Math.floor(x / pitch + 2);
      if (t > 0 && lane >= 0 && lane < 4 && Math.abs(z) < LANE_LEN / 2 + 0.5) slot = { lane, near: z > 0, owner: z > 0 ? this.viewPlayer : 1 - this.viewPlayer };
    }
    if (creature && !slot) slot = { lane: creature.lane, near: creature.owner === this.viewPlayer, owner: creature.owner };
    return { creature, slot };
  }

  screenPos(ref, lane = null) { return this.s3.project(this.refPos(ref, lane)); }

  tick(dt, t) {
    for (const st of this.standees.values()) st.tick(dt, t);
    for (const s of this.slots) {
      const u = s.userData, goal = u.on ? (u.hover ? 1 : 0.4 + 0.2 * Math.sin(t * 4)) : 0;
      s.material.opacity += (goal - s.material.opacity) * Math.min(1, dt * 12);
      s.visible = s.material.opacity > 0.01;
    }
    // particles
    let any = false;
    for (let i = 0; i < this.pN; i++) {
      if (this.pLife[i] <= 0) { if (this.pSize[i] !== 0) { this.pSize[i] = 0; any = true; } continue; }
      any = true;
      this.pLife[i] -= dt;
      this.pVel[i * 3 + 1] -= this.pGrav[i] * dt;
      this.pPos[i * 3] += this.pVel[i * 3] * dt; this.pPos[i * 3 + 1] += this.pVel[i * 3 + 1] * dt; this.pPos[i * 3 + 2] += this.pVel[i * 3 + 2] * dt;
      this.pSize[i] = this.pBase[i] * Math.max(0, this.pLife[i] / this.pMax[i]);
    }
    if (any) { this.pGeo.attributes.position.needsUpdate = true; this.pGeo.attributes.size.needsUpdate = true; this.pGeo.attributes.color.needsUpdate = true; }
  }
}
