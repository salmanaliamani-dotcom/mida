// Everything that lives ON the table during a battle: creature figures, deck
// piles, lane highlights, spell effects, particles and tap/drag picking.
import * as THREE from './vendor/three.module.min.js';
import { CARD, cardArt } from './card-system.js';
import { tween, wait, ease } from './anim.js';
import { laneX, LANE_W, LANE_LEN, LANE_GAP, SLOT_Z, rrShape } from './scene.js';

export const ELEMENT_COLOR = {
  fire: 0xff6a2a, ice: 0x9fe8ff, nature: 0x7dff5a, shadow: 0xb46bff, arcane: 0xd98bff,
  holy: 0xffe27a, earth: 0xe0a060, lightning: 0xfff46a, water: 0x4ab4ff, neutral: 0xffffff,
};
const PLATE_W = 1.2, PLATE_H = 1.32, CW = 384, CH = 424;
const artCache = new Map();
function loadArt(id) {
  if (!artCache.has(id)) {
    artCache.set(id, new Promise((res) => {
      const img = new Image();
      img.crossOrigin = 'anonymous'; // keeps the canvas texture usable even if the host serves images cross-origin
      img.onload = () => res(img); img.onerror = () => res(null);
      img.src = cardArt(id);
    }));
  }
  return artCache.get(id);
}
export const preloadArt = (ids) => Promise.all(ids.map(loadArt));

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

class Standee {
  constructor(view, snap) {
    this.view = view; this.c = snap; this.uid = snap.uid;
    const g = this.group = new THREE.Group();
    this.canvas = document.createElement('canvas'); this.canvas.width = CW; this.canvas.height = CH;
    this.tex = new THREE.CanvasTexture(this.canvas); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 8;
    const geo = view.plateGeo;
    this.faceMat = new THREE.MeshBasicMaterial({ map: this.tex });
    this.plate = new THREE.Mesh(geo, [this.faceMat, view.sideMat]);
    this.plate.position.y = PLATE_H / 2 + 0.02; this.plate.castShadow = true;
    this.plate.userData.uid = this.uid;
    this.tilt = new THREE.Group(); this.tilt.position.y = 0.09; this.tilt.rotation.x = -0.4; this.tilt.add(this.plate);
    const mine = snap.owner === view.viewPlayer;
    this.base = new THREE.Mesh(view.baseGeo, mine ? view.baseMatMine : view.baseMatFoe);
    this.base.scale.set(1, 1, 0.6); this.base.position.y = 0.045; this.base.castShadow = true; this.base.receiveShadow = true;
    this.ring = new THREE.Mesh(view.ringGeo, new THREE.MeshBasicMaterial({ map: view.ringTex, color: 0xffd257, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.ring.rotation.x = -Math.PI / 2; this.ring.position.y = 0.03; this.ring.scale.set(1, 0.68, 1);
    this.bubble = new THREE.Mesh(view.bubbleGeo, view.bubbleMat); this.bubble.position.set(0, 0.72, -0.2); this.bubble.visible = false;
    g.add(this.base, this.tilt, this.ring, this.bubble);
    this.ph = Math.random() * 6.28; this.mark = null; this.flash = 0;
    this.place();
    g.scale.setScalar(this.size);
    this.draw();
  }

  place() { this.group.position.copy(this.view.slotPos(this.c.owner, this.c.lane)); }
  get size() { return innerWidth < innerHeight ? 1.14 : 1; }

  update(snap) { this.c = { ...this.c, ...snap }; this.draw(); }

  async draw() {
    const c = this.c, card = CARD[c.id], g = this.canvas.getContext('2d');
    const img = await loadArt(c.id);
    if (this.dead) return;
    const mine = c.owner === this.view.viewPlayer;
    g.clearRect(0, 0, CW, CH);
    // frame
    const fg = g.createLinearGradient(0, 0, CW, CH); fg.addColorStop(0, '#ffe08a'); fg.addColorStop(0.5, '#e09a22'); fg.addColorStop(1, '#ffd060');
    rr(g, 0, 0, CW, CH, 30); g.fillStyle = fg; g.fill();
    rr(g, 9, 9, CW - 18, CH - 18, 23); g.fillStyle = mine ? '#1c63d6' : '#c4262b'; g.fill();
    rr(g, 15, 15, CW - 30, CH - 30, 19); g.fillStyle = '#14101f'; g.fill();
    // art (cover fit)
    const ax = 15, ay = 15, aw = CW - 30, ah = 296;
    g.save(); rr(g, ax, ay, aw, ah, 19); g.clip();
    if (img) {
      const s = Math.max(aw / img.width, ah / img.height), dw = img.width * s, dh = img.height * s;
      g.drawImage(img, ax + (aw - dw) / 2, ay + (ah - dh) / 2, dw, dh);
    } else { g.fillStyle = '#2a2140'; g.fillRect(ax, ay, aw, ah); }
    if (c.frozen) {
      const ig = g.createLinearGradient(0, ay, 0, ay + ah); ig.addColorStop(0, 'rgba(190,240,255,0.72)'); ig.addColorStop(1, 'rgba(80,170,255,0.6)');
      g.fillStyle = ig; g.fillRect(ax, ay, aw, ah);
      g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 3;
      for (let i = 0; i < 9; i++) { const x = ax + ((i * 97) % aw), y = ay + ((i * 61) % ah); g.beginPath(); g.moveTo(x - 18, y); g.lineTo(x + 18, y); g.moveTo(x, y - 18); g.lineTo(x, y + 18); g.moveTo(x - 12, y - 12); g.lineTo(x + 12, y + 12); g.moveTo(x - 12, y + 12); g.lineTo(x + 12, y - 12); g.stroke(); }
    }
    if (this.flash > 0) { g.fillStyle = `rgba(255,255,255,${this.flash})`; g.fillRect(ax, ay, aw, ah); }
    g.restore();
    // name plate
    const ng = g.createLinearGradient(0, 300, 0, CH); ng.addColorStop(0, '#231a36'); ng.addColorStop(1, '#0e0a18');
    g.fillStyle = ng; g.fillRect(15, 304, CW - 30, CH - 319 - 4);
    g.fillStyle = '#f5b43c'; g.fillRect(15, 302, CW - 30, 5);
    // name between the two badges, on one or two lines
    const words = card.name.split(' '), maxW = 126;
    let lines = [card.name], fs = 30;
    const font = (n) => { g.font = `700 ${n}px Fredoka, "Trebuchet MS", sans-serif`; };
    font(fs);
    if (g.measureText(card.name).width > maxW && words.length > 1) {
      const cut = Math.ceil(words.length / 2);
      lines = [words.slice(0, cut).join(' '), words.slice(cut).join(' ')];
    }
    while (Math.max(...lines.map((l) => g.measureText(l).width)) > maxW && fs > 15) font(--fs);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff4d6';
    lines.forEach((l, i) => g.fillText(l, CW / 2, 362 + (i - (lines.length - 1) / 2) * (fs + 3)));
    // attack badge
    const eatk = Math.max(0, c.atk + (c.tempAtk || 0));
    const bg = g.createRadialGradient(64, 340, 6, 68, 350, 62); bg.addColorStop(0, '#ffd36a'); bg.addColorStop(1, '#e8651a');
    g.beginPath(); g.arc(68, 350, 56, 0, 6.29); g.fillStyle = bg; g.fill(); g.lineWidth = 7; g.strokeStyle = '#3a1608'; g.stroke();
    statText(g, String(eatk), 68, 353, 74, eatk > card.atk ? '#9dff8a' : eatk < card.atk ? '#ffb0a8' : '#ffffff');
    // health badge
    heart(g, CW - 68, 352, 54); const hg = g.createLinearGradient(0, 300, 0, 410); hg.addColorStop(0, '#ff5a6a'); hg.addColorStop(1, '#c4101e');
    g.fillStyle = hg; g.fill(); g.lineWidth = 7; g.strokeStyle = '#3a0810'; g.stroke();
    const baseHp = card.hp + (c.home ? 1 : 0);
    statText(g, String(Math.max(0, c.hp)), CW - 68, 350, 68, c.hp < c.maxHp ? '#ffd0c8' : c.maxHp > baseHp ? '#9dff8a' : '#ffffff');
    // status chips
    const chips = [];
    if (c.frozen) chips.push(['FROZEN', '#2aa7ff']);
    if (c.shield > 0) chips.push([`SHIELD ${c.shield}`, '#19b8c9']);
    if (c.taunt) chips.push(['TAUNT', '#3fa34a']);
    if (c.defender) chips.push(['DEFENDER', '#6b7a94']);
    if (c.burrow) chips.push(['BURROW', '#b8823a']);
    if (c.maxAttacks > 1 && !c.sick) chips.push([`ATTACKS x${Math.max(0, c.maxAttacks - c.attacks)}`, '#d9a400']);
    if (c.home) chips.push(['HOME +1', '#2f9c56']);
    let cy = 26;
    g.font = '700 23px Fredoka, "Trebuchet MS", sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle';
    for (const [label, color] of chips.slice(0, 5)) {
      const w = g.measureText(label).width + 22;
      rr(g, 24, cy, w, 34, 12); g.fillStyle = color; g.fill(); g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,0.6)'; g.stroke();
      g.fillStyle = '#fff'; g.fillText(label, 35, cy + 18); cy += 40;
    }
    this.tex.needsUpdate = true;
    this.bubble.visible = !!c.shield;
  }

  tick(dt, t) {
    const c = this.c;
    const ready = c.ready && c.owner === this.view.viewPlayer && this.view.interactive;
    let op = 0, color = 0xffd257;
    if (this.mark === 'target') { op = 0.75 + 0.25 * Math.sin(t * 7); color = 0xff4a3a; }
    else if (this.mark === 'friend') { op = 0.75 + 0.25 * Math.sin(t * 7); color = 0x5aff8a; }
    else if (this.mark === 'selected') { op = 1; color = 0xffffff; }
    else if (ready) { op = 0.45 + 0.3 * Math.sin(t * 3.2 + this.ph); }
    this.ring.material.opacity += (op - this.ring.material.opacity) * Math.min(1, dt * 10);
    this.ring.material.color.setHex(color);
    if (!this.busy) {
      this.tilt.position.y = 0.09 + (ready || this.mark === 'selected' ? 0.05 + 0.04 * Math.sin(t * 3.2 + this.ph) : 0.012 * Math.sin(t * 1.4 + this.ph));
      const dim = c.sick && !c.frozen ? 0.78 : 1;
      this.faceMat.color.setScalar(this.faceMat.color.r + (dim - this.faceMat.color.r) * Math.min(1, dt * 6));
    }
    if (this.bubble.visible) this.bubble.rotation.y += dt * 0.8;
  }

  dispose() { this.dead = true; this.tex.dispose(); this.faceMat.dispose(); this.ring.material.dispose(); this.group.removeFromParent(); }
}

export class BoardView {
  constructor(scene3d, floaterLayer) {
    this.s3 = scene3d; this.scene = scene3d.scene; this.floaterLayer = floaterLayer;
    this.viewPlayer = 0; this.interactive = true;
    this.root = new THREE.Group(); this.scene.add(this.root);
    this.standees = new Map();
    this.ray = new THREE.Raycaster();
    // shared geometry / materials
    const pg = new THREE.ExtrudeGeometry(rrShape(PLATE_W, PLATE_H, 0.1), { depth: 0.05, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 2, curveSegments: 8 });
    const uv = pg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / PLATE_W + 0.5, uv.getY(i) / PLATE_H + 0.5);
    this.plateGeo = pg;
    this.sideMat = scene3d.mat.gold;
    this.baseGeo = new THREE.CylinderGeometry(0.62, 0.68, 0.09, 28);
    this.baseMatMine = new THREE.MeshStandardMaterial({ color: 0x2a6fe8, metalness: 0.7, roughness: 0.3, emissive: 0x0a2a70, emissiveIntensity: 0.7 });
    this.baseMatFoe = new THREE.MeshStandardMaterial({ color: 0xd8322c, metalness: 0.7, roughness: 0.3, emissive: 0x6a0c0a, emissiveIntensity: 0.7 });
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
    const st = new Standee(this, snap);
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
        st.base.material = snap.owner === this.viewPlayer ? this.baseMatMine : this.baseMatFoe;
        if (!st.busy) { st.place(); st.group.scale.setScalar(st.size); st.group.rotation.set(0, 0, 0); }
        st.draw();
      }
    }
    for (const [uid, st] of this.standees) if (!alive.has(uid) && !st.dying) { st.dispose(); this.standees.delete(uid); }
  }

  async summon(snap, src = 'hand') {
    const st = this.add(snap), card = CARD[snap.id], color = ELEMENT_COLOR[card.element] || 0xffffff;
    const g = st.group, y0 = g.position.y;
    st.busy = true; g.scale.setScalar(0.01);
    this.ringFx(g.position, color, 2.6, 0.6);
    this.glow(g.position.clone().setY(0.8), color, src === 'hand' ? 2.6 : 3.4, 0.5);
    await tween(0.42, (k, raw) => { g.scale.setScalar(Math.max(0.01, k * st.size)); g.position.y = y0 + (1 - raw) * (1 - raw) * 1.7; g.rotation.y = (1 - raw) * (src === 'hand' ? 1.2 : 3.2); }, ease.back);
    g.position.y = y0; g.rotation.y = 0; st.busy = false;
    this.burst(g.position.clone().setY(0.15), color, 26, { speed: 2.6, up: 1.2, size: 0.2 });
    this.s3.shake(0.06 + Math.min(0.14, card.cost * 0.014));
    if (snap.home) this.float(g.position.clone().setY(1.5), 'HOME LAND +1', 'heal');
  }

  async attack(uid, target, lane) {
    const st = this.get(uid); if (!st) return;
    const g = st.group, from = g.position.clone(), to = this.refPos(target, lane).setY(from.y);
    const dir = to.clone().sub(from), dist = dir.length(); dir.normalize();
    const reach = target.kind === 'hero' ? Math.min(dist, 2.7) : Math.max(0.3, dist - 0.95);
    st.busy = true;
    await tween(0.14, (k) => { g.position.copy(from).addScaledVector(dir, -0.28 * k); g.position.y = from.y + 0.18 * k; st.tilt.rotation.x = -0.4 - 0.15 * k; }, ease.out);
    await tween(0.15, (k) => { g.position.copy(from).addScaledVector(dir, -0.28 + (reach + 0.28) * k); g.position.y = from.y + 0.18 * (1 - k); st.tilt.rotation.x = -0.55 + 0.45 * k; }, ease.in);
    const hit = g.position.clone().addScaledVector(dir, 0.6).setY(0.7);
    this.glow(hit, 0xfff2c0, 2.2, 0.25); this.burst(hit, 0xffd9a0, 16, { speed: 3, up: 1.5, size: 0.18, life: 0.4 });
    this.s3.shake(target.kind === 'hero' ? 0.28 : 0.14);
    tween(0.3, (k) => { g.position.lerpVectors(g.position.clone(), from, k); st.tilt.rotation.x = -0.1 - 0.3 * k; }, ease.inOut).then(() => { if (!st.dead) { g.position.copy(from); st.tilt.rotation.x = -0.4; } st.busy = false; });
  }

  hit(uid, amount, absorbed) {
    const st = this.get(uid); if (!st) return;
    const pos = st.group.position.clone().setY(1.5);
    if (absorbed > 0) this.float(pos.clone().setY(1.9), `SHIELD -${absorbed}`, 'shield');
    if (amount > 0) {
      this.float(pos, `-${amount}`, 'dmg');
      st.flash = 0.85; st.draw();
      tween(0.3, (k) => { st.flash = 0.85 * (1 - k); st.group.rotation.z = Math.sin(k * 22) * 0.09 * (1 - k); }).then(() => { st.flash = 0; st.group.rotation.z = 0; st.draw(); });
      this.burst(st.group.position.clone().setY(0.8), 0xff5a4a, 14, { speed: 2.2, up: 1.4, size: 0.16, life: 0.45 });
    } else if (!absorbed) this.float(pos, 'BLOCKED', 'shield');
  }

  dodge(uid) {
    const st = this.get(uid); if (!st) return;
    this.float(st.group.position.clone().setY(1.5), 'BURROWED!', 'shield');
    this.burst(st.group.position.clone().setY(0.1), 0xe0a060, 30, { speed: 2.6, up: 2.2, size: 0.2 });
    const y = st.group.position.y;
    tween(0.5, (k) => { st.group.position.y = y - Math.sin(k * Math.PI) * 0.7; });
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
    const g = st.group;
    this.burst(g.position.clone().setY(0.7), 0x9a8cff, 26, { speed: 2.2, up: 2, size: 0.24, life: 0.8, gravity: 1 });
    this.burst(g.position.clone().setY(0.5), 0x444055, 18, { speed: 1.4, up: 1.2, size: 0.34, life: 0.9, gravity: -0.6 });
    await tween(0.42, (k) => { g.scale.setScalar(Math.max(0.01, (1 - k) * st.size)); st.tilt.rotation.x = -0.4 - k * 1.1; g.position.y = 0.02 + k * 0.5; g.rotation.y = k * 1.5; }, ease.in);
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
    const plates = []; for (const st of this.standees.values()) if (!st.dying) plates.push(st.plate, st.base);
    const hits = this.ray.intersectObjects(plates, false);
    let creature = null;
    if (hits.length) {
      const obj = hits[0].object;
      const st = [...this.standees.values()].find((s) => s.plate === obj || s.base === obj);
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
