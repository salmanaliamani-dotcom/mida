// The 3D world: luxury table, two chairs, four terrain lanes, lighting, camera.
import * as THREE from './vendor/three.module.min.js';
import { RoomEnvironment } from './vendor/addons/environments/RoomEnvironment.js';
import { EffectComposer } from './vendor/addons/postprocessing/EffectComposer.js';
import { RenderPass } from './vendor/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from './vendor/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from './vendor/addons/postprocessing/OutputPass.js';
import { updateTweens } from './anim.js';
import { settings } from './storage.js';

export const LANE_W = 1.5, LANE_GAP = 0.16, LANE_LEN = 5.2, SLOT_Z = 1.5;
export const laneX = (l) => (l - 1.5) * (LANE_W + LANE_GAP);
const TABLE = { hw: 6.0, hd: 3.55, ch: 1.0, floorY: -3.4 };
/** Distance from the table centre to where each player sits. */
export const SEAT_Z = TABLE.hd + 1.2;
const LAND_KEYS = ['grass', 'corn', 'swamp', 'sand'];

export const QUALITY = {
  low: { dpr: 1, shadows: false, bloom: false, density: 0.45, aa: false, shadowMap: 0 },
  medium: { dpr: 1.5, shadows: true, bloom: false, density: 0.75, aa: true, shadowMap: 1024 },
  high: { dpr: 2, shadows: true, bloom: true, density: 1, aa: true, shadowMap: 2048 },
};
export function resolveQuality(q = settings.quality) {
  if (QUALITY[q]) return q;
  const mobile = matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) < 620;
  return mobile ? 'medium' : 'high';
}

// ---------------------------------------------------------------- helpers
function canvasTex(w, h, draw, { repeat = false, srgb = true } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

function octShape(hw, hd, ch) {
  const s = new THREE.Shape();
  s.moveTo(-hw + ch, -hd); s.lineTo(hw - ch, -hd); s.lineTo(hw, -hd + ch); s.lineTo(hw, hd - ch);
  s.lineTo(hw - ch, hd); s.lineTo(-hw + ch, hd); s.lineTo(-hw, hd - ch); s.lineTo(-hw, -hd + ch);
  s.closePath();
  return s;
}
function octPath(hw, hd, ch) {
  const p = new THREE.Path();
  p.moveTo(-hw + ch, -hd); p.lineTo(-hw, -hd + ch); p.lineTo(-hw, hd - ch); p.lineTo(-hw + ch, hd);
  p.lineTo(hw - ch, hd); p.lineTo(hw, hd - ch); p.lineTo(hw, -hd + ch); p.lineTo(hw - ch, -hd);
  p.closePath();
  return p;
}
export function rrShape(w, h, r) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}
/** Extrude a flat (x,y) shape upward: the shape lies on the ground, depth becomes height. */
function slab(shape, height, y, mat, bevel = 0) {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 10,
  });
  geo.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geo, mat);
  m.position.y = y;
  m.castShadow = m.receiveShadow = true;
  return m;
}
/** Box with rounded vertical/side edges, centred, w along x, h along y, d along z. */
export function roundedBox(w, h, d, r, mat) {
  const geo = new THREE.ExtrudeGeometry(rrShape(w - r * 2, h - r * 2, Math.min(r, (Math.min(w, h) - r * 2) / 2.01)), {
    depth: d - r * 2, bevelEnabled: true, bevelThickness: r, bevelSize: r, bevelSegments: 3, curveSegments: 6,
  });
  geo.translate(0, 0, -(d - r * 2) / 2);
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = m.receiveShadow = true;
  return m;
}
function crownShape(s = 1) {
  const sh = new THREE.Shape();
  const pts = [[-0.5, 0], [0.5, 0], [0.64, 0.56], [0.33, 0.27], [0, 0.74], [-0.33, 0.27], [-0.64, 0.56]];
  pts.forEach(([x, y], i) => (i ? sh.lineTo(x * s, y * s) : sh.moveTo(x * s, y * s)));
  sh.closePath();
  return sh;
}

export class Scene3D {
  constructor(canvas) {
    this.canvas = canvas;
    this.q = resolveQuality();
    const Q = QUALITY[this.q];
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: Q.aa, powerPreference: 'high-performance', alpha: false });
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x07060e);
    this.scene.fog = new THREE.Fog(0x0b0814, 38, 86);
    this.camera = new THREE.PerspectiveCamera(38, 1, 0.5, 200);
    this.clock = new THREE.Clock();
    this.time = { value: 0 };
    this.updaters = [];
    this.running = false; this.paused = false;
    this.mode = 'menu';
    this.cam = { pos: new THREE.Vector3(0, 11, 14), target: new THREE.Vector3(0, -0.4, 0), goalPos: new THREE.Vector3(0, 11, 14), goalTarget: new THREE.Vector3(0, -0.4, 0) };
    this.pointer = { x: 0, y: 0 };
    this.shakeAmt = 0;
    this.insets = { top: 90, bottom: 200, left: 0, right: 0 };
    this.fps = { frames: 0, time: 0, low: 0 };
    this.tex = new THREE.TextureLoader();

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.42;
    pmrem.dispose();

    this.buildMaterials();
    this.buildRoom();
    this.buildHall();
    this.buildTable();
    this.buildChairs();
    this.buildLanes(Q.density);
    this.buildLights();
    this.buildDust(Q.density);
    this.applyQuality(this.q);
    this.resize();
    addEventListener('resize', () => this.resize());
    addEventListener('orientationchange', () => setTimeout(() => this.resize(), 250));
    addEventListener('pointermove', (e) => {
      this.pointer.x = (e.clientX / innerWidth) * 2 - 1;
      this.pointer.y = (e.clientY / innerHeight) * 2 - 1;
    }, { passive: true });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) this.clock.getDelta(); });
  }

  loadTex(url, srgb = true) {
    const t = this.tex.load(url);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }

  // ------------------------------------------------------------ materials
  buildMaterials() {
    const wood = canvasTex(1024, 512, (g, w, h) => {
      g.fillStyle = '#6b3414'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 520; i++) {
        const y = Math.random() * h, a = 0.04 + Math.random() * 0.13, dark = Math.random() < 0.62;
        g.strokeStyle = dark ? `rgba(38,14,4,${a})` : `rgba(214,128,58,${a})`;
        g.lineWidth = 0.6 + Math.random() * 2.4;
        g.beginPath();
        const amp = 2 + Math.random() * 7, ph = Math.random() * 6.28, fr = 0.004 + Math.random() * 0.01;
        for (let x = 0; x <= w; x += 16) g.lineTo(x, y + Math.sin(x * fr + ph) * amp);
        g.stroke();
      }
      for (let k = 0; k < 5; k++) {
        const x = Math.random() * w, y = Math.random() * h;
        for (let r = 22; r > 2; r -= 3) {
          g.strokeStyle = `rgba(40,16,5,${0.12 + (22 - r) * 0.008})`; g.lineWidth = 1.4;
          g.beginPath(); g.ellipse(x, y, r * 2.4, r, 0, 0, 6.29); g.stroke();
        }
      }
    }, { repeat: true });
    wood.repeat.set(0.16, 0.16);
    this.mat = {};
    this.mat.wood = new THREE.MeshPhysicalMaterial({ map: wood, color: 0xffffff, roughness: 0.42, metalness: 0, clearcoat: 0.7, clearcoatRoughness: 0.22 });
    this.mat.woodDark = new THREE.MeshPhysicalMaterial({ map: wood, color: 0x9a7460, roughness: 0.5, clearcoat: 0.5, clearcoatRoughness: 0.3 });
    this.mat.gold = new THREE.MeshStandardMaterial({ color: 0xf5b43c, metalness: 1, roughness: 0.27, envMapIntensity: 1.5 });
    this.mat.goldSoft = new THREE.MeshStandardMaterial({ color: 0xf0a52e, metalness: 1, roughness: 0.38, envMapIntensity: 1.4 });
    const velvet = canvasTex(512, 512, (g, w, h) => {
      g.fillStyle = '#17642a'; g.fillRect(0, 0, w, h);
      const img = g.getImageData(0, 0, w, h), d = img.data;
      for (let i = 0; i < d.length; i += 4) {
        const n = (Math.random() - 0.5) * 22;
        d[i] += n * 0.5; d[i + 1] += n; d[i + 2] += n * 0.5;
      }
      g.putImageData(img, 0, 0);
      const rg = g.createRadialGradient(w / 2, h / 2, w * 0.2, w / 2, h / 2, w * 0.72);
      rg.addColorStop(0, 'rgba(60,160,70,0.16)'); rg.addColorStop(0.55, 'rgba(0,0,0,0)'); rg.addColorStop(1, 'rgba(0,18,6,0.55)');
      g.fillStyle = rg; g.fillRect(0, 0, w, h);
    });
    this.mat.velvet = new THREE.MeshPhysicalMaterial({ map: velvet, roughness: 1, metalness: 0, sheen: 1, sheenColor: new THREE.Color(0x7be08c), sheenRoughness: 0.55 });
    const tuft = canvasTex(256, 256, (g, w, h) => {
      const img = g.createImageData(w, h), d = img.data, n = 4;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const u = x / w, v = y / h, a = (u + v) * n, b = (u - v) * n;
        const hgt = Math.pow(Math.abs(Math.sin(Math.PI * a)) * Math.abs(Math.sin(Math.PI * b)), 0.55);
        const i = (y * w + x) * 4;
        d[i] = d[i + 1] = d[i + 2] = hgt * 255; d[i + 3] = 255;
      }
      g.putImageData(img, 0, 0);
    }, { repeat: true, srgb: false });
    this.mat.leather = new THREE.MeshPhysicalMaterial({ color: 0x1b1a20, roughness: 0.42, metalness: 0, clearcoat: 0.55, clearcoatRoughness: 0.4, bumpMap: tuft, bumpScale: 2.2 });
    this.mat.leatherPlain = new THREE.MeshPhysicalMaterial({ color: 0x1b1a20, roughness: 0.45, clearcoat: 0.5, clearcoatRoughness: 0.4 });
    this.mat.stone = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0 });
  }

  // ------------------------------------------------------------ room
  buildRoom() {
    const floorTex = canvasTex(1024, 1024, (g, w, h) => {
      g.fillStyle = '#1b1320'; g.fillRect(0, 0, w, h);
      const n = 22, sz = w / n;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        g.fillStyle = (i + j) % 2 === 0 ? '#191122' : '#261a33';
        g.fillRect(i * sz + 1, j * sz + 1, sz - 2, sz - 2);
        g.strokeStyle = 'rgba(200,150,70,0.12)'; g.lineWidth = 1.5; g.strokeRect(i * sz + 0.5, j * sz + 0.5, sz - 1, sz - 1);
      }
      const rg = g.createRadialGradient(w / 2, h / 2, w * 0.12, w / 2, h / 2, w * 0.5);
      rg.addColorStop(0, 'rgba(255,190,110,0.16)'); rg.addColorStop(0.5, 'rgba(0,0,0,0.15)'); rg.addColorStop(1, 'rgba(7,6,14,1)');
      g.fillStyle = rg; g.fillRect(0, 0, w, h);
    });
    const floor = new THREE.Mesh(new THREE.CircleGeometry(46, 48), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.32, metalness: 0.15, envMapIntensity: 0.5 }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = TABLE.floorY; floor.receiveShadow = true;
    this.scene.add(floor);
    // round carpet under the table
    const rug = canvasTex(512, 512, (g, w, h) => {
      const rg = g.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w / 2);
      rg.addColorStop(0, '#4a101b'); rg.addColorStop(0.8, '#300a14'); rg.addColorStop(0.83, '#8a6a22'); rg.addColorStop(0.87, '#300a14');
      rg.addColorStop(0.93, '#8a6a22'); rg.addColorStop(0.95, '#22060e'); rg.addColorStop(1, 'rgba(34,6,14,0)');
      g.fillStyle = rg; g.fillRect(0, 0, w, h);
    });
    const carpet = new THREE.Mesh(new THREE.CircleGeometry(12.5, 48), new THREE.MeshStandardMaterial({ map: rug, roughness: 1, transparent: true }));
    carpet.rotation.x = -Math.PI / 2; carpet.position.y = TABLE.floorY + 0.02; carpet.receiveShadow = true;
    this.scene.add(carpet);
    // far-away warm bokeh lights for depth
    const dot = canvasTex(64, 64, (g) => {
      const rg = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      rg.addColorStop(0, 'rgba(255,255,255,1)'); rg.addColorStop(0.35, 'rgba(255,255,255,0.55)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = rg; g.fillRect(0, 0, 64, 64);
    });
    this.dotTex = dot;
    const bokeh = new THREE.Group();
    const cols = [0xffb45a, 0xff8f3a, 0xffd98a, 0x9c6bff, 0x6aa8ff];
    for (let i = 0; i < 46; i++) {
      const m = new THREE.SpriteMaterial({ map: dot, color: cols[i % cols.length], transparent: true, opacity: 0.1 + Math.random() * 0.22, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
      const s = new THREE.Sprite(m), a = Math.random() * Math.PI * 2, r = 17 + Math.random() * 8;
      s.position.set(Math.cos(a) * r, 1 + Math.random() * 11, Math.sin(a) * r);
      s.scale.setScalar(0.5 + Math.random() * 1.4);
      s.userData.ph = Math.random() * 6.28; s.userData.o = m.opacity;
      bokeh.add(s);
    }
    this.scene.add(bokeh);
    this.updaters.push((dt, t) => { for (const s of bokeh.children) s.material.opacity = s.userData.o * (0.75 + 0.25 * Math.sin(t * 1.3 + s.userData.ph)); });
  }


  // ------------------------------------------------------------ the royal game hall
  buildHall() {
    const R = 27, H = 17, y0 = TABLE.floorY, M = this.mat;
    const hall = new THREE.Group();
    const wallTex = canvasTex(512, 1024, (g, w, h) => {
      const top = h * 0.6;
      const pg = g.createLinearGradient(0, 0, 0, top); pg.addColorStop(0, '#1d1430'); pg.addColorStop(1, '#3a2452');
      g.fillStyle = pg; g.fillRect(0, 0, w, top);
      g.strokeStyle = 'rgba(245,190,90,0.13)'; g.lineWidth = 3;
      for (let y = -64; y < top; y += 128) for (let x = 0; x < w; x += 128) {
        g.beginPath(); g.moveTo(x + 64, y); g.lineTo(x + 128, y + 64); g.lineTo(x + 64, y + 128); g.lineTo(x, y + 64); g.closePath(); g.stroke();
        g.beginPath(); g.arc(x + 64, y + 64, 9, 0, 6.29); g.stroke();
      }
      const wg = g.createLinearGradient(0, top, 0, h); wg.addColorStop(0, '#6b3a18'); wg.addColorStop(1, '#3a1d0b');
      g.fillStyle = wg; g.fillRect(0, top, w, h - top);
      for (let i = 0; i < 2; i++) {
        const x = i * w / 2 + 26, pw = w / 2 - 52;
        g.fillStyle = 'rgba(30,12,4,0.55)'; g.fillRect(x, top + 60, pw, h - top - 120);
        g.strokeStyle = 'rgba(255,205,130,0.3)'; g.lineWidth = 5; g.strokeRect(x + 14, top + 74, pw - 28, h - top - 148);
      }
      const tg = g.createLinearGradient(0, top - 10, 0, top + 22); tg.addColorStop(0, '#ffe08a'); tg.addColorStop(0.5, '#d9962a'); tg.addColorStop(1, '#7a4a10');
      g.fillStyle = tg; g.fillRect(0, top - 10, w, 32);
    }, { repeat: true });
    wallTex.repeat.set(14, 1);
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(R, R, H, 56, 1, true), new THREE.MeshStandardMaterial({ map: wallTex, side: THREE.BackSide, roughness: 0.88 }));
    wall.position.y = y0 + H / 2; hall.add(wall);
    const N = 14, bayAng = (i) => -Math.PI / 2 + (i * 2 * Math.PI) / N;
    const facing = (obj, a, r, y) => { obj.position.set(Math.cos(a) * r, y, Math.sin(a) * r); obj.rotation.y = -a - Math.PI / 2; return obj; };
    // pillars with glowing torches
    const torches = [];
    for (let i = 0; i < N; i++) {
      const a = bayAng(i + 0.5);
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.86, H, 12), M.woodDark);
      col.position.set(Math.cos(a) * (R - 0.7), y0 + H / 2, Math.sin(a) * (R - 0.7)); hall.add(col);
      for (const yy of [0.5, 9.2, 10.2]) { const ringM = new THREE.Mesh(new THREE.CylinderGeometry(0.98, 0.98, 0.28, 12), M.goldSoft); ringM.position.set(col.position.x, y0 + yy, col.position.z); hall.add(ringM); }
      const fl = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.dotTex, color: 0xffa040, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      fl.position.set(Math.cos(a) * (R - 1.9), y0 + 6.6, Math.sin(a) * (R - 1.9)); fl.userData.ph = Math.random() * 6.28; hall.add(fl); torches.push(fl);
      const cup = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.7, 8), M.goldSoft); cup.rotation.x = Math.PI; cup.position.copy(fl.position).setY(y0 + 5.9); hall.add(cup);
    }
    // tall night windows and team banners alternate around the hall
    const windowTex = canvasTex(256, 512, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      g.beginPath(); g.moveTo(14, h - 8); g.lineTo(14, 150); g.quadraticCurveTo(14, 12, w / 2, 12); g.quadraticCurveTo(w - 14, 12, w - 14, 150); g.lineTo(w - 14, h - 8); g.closePath();
      g.save(); g.clip();
      const sg = g.createLinearGradient(0, 0, 0, h); sg.addColorStop(0, '#0b1440'); sg.addColorStop(0.7, '#27508f'); sg.addColorStop(1, '#5aa0c8');
      g.fillStyle = sg; g.fillRect(0, 0, w, h);
      g.fillStyle = '#fff'; for (let i = 0; i < 46; i++) { g.globalAlpha = 0.3 + Math.random() * 0.7; g.beginPath(); g.arc(Math.random() * w, Math.random() * h * 0.75, Math.random() * 1.8 + 0.4, 0, 6.29); g.fill(); }
      g.globalAlpha = 1; g.fillStyle = '#fdf6d0'; g.beginPath(); g.arc(w * 0.66, 130, 30, 0, 6.29); g.fill();
      g.fillStyle = '#0b1440'; g.beginPath(); g.arc(w * 0.66 + 14, 122, 27, 0, 6.29); g.fill();
      g.restore();
      g.strokeStyle = '#d9a23a'; g.lineWidth = 12; g.stroke();
      g.lineWidth = 6; g.beginPath(); g.moveTo(w / 2, 14); g.lineTo(w / 2, h - 8); g.moveTo(14, 200); g.lineTo(w - 14, 200); g.moveTo(14, 350); g.lineTo(w - 14, 350); g.stroke();
    });
    const bannerTex = (color, edge) => canvasTex(256, 640, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      g.beginPath(); g.moveTo(8, 0); g.lineTo(w - 8, 0); g.lineTo(w - 8, h - 110); g.lineTo(w / 2, h - 6); g.lineTo(8, h - 110); g.closePath();
      const bg = g.createLinearGradient(0, 0, w, 0); bg.addColorStop(0, edge); bg.addColorStop(0.5, color); bg.addColorStop(1, edge);
      g.fillStyle = bg; g.fill(); g.strokeStyle = '#f5c04a'; g.lineWidth = 12; g.stroke();
      g.fillStyle = '#f5c04a'; g.beginPath();
      const cx = w / 2, cy = 300, s = 120;
      [[-0.5, 0], [0.5, 0], [0.64, -0.56], [0.33, -0.27], [0, -0.74], [-0.33, -0.27], [-0.64, -0.56]].forEach(([x, y], i) => (i ? g.lineTo(cx + x * s, cy + y * s) : g.moveTo(cx + x * s, cy + y * s)));
      g.closePath(); g.fill(); g.fillRect(cx - 64, cy + 10, 128, 16);
    });
    const blue = bannerTex('#2456c8', '#16357f'), red = bannerTex('#c2262f', '#7a141b');
    for (let i = 1; i < N; i++) {
      if (i === N / 2) continue; // the wall behind the camera stays plain
      const a = bayAng(i), side = i < N / 2 ? 1 : -1, k = Math.min(i, N - i);
      if (k % 2 === 0) {
        const win = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 8.8), new THREE.MeshBasicMaterial({ map: windowTex, transparent: true }));
        hall.add(facing(win, a, R - 0.25, y0 + 8.6));
        const glowM = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.dotTex, color: 0x4a7ae0, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
        glowM.position.set(Math.cos(a) * (R - 2), y0 + 8, Math.sin(a) * (R - 2)); glowM.scale.setScalar(13); hall.add(glowM);
      } else {
        const ban = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 7.5), new THREE.MeshStandardMaterial({ map: side > 0 ? red : blue, transparent: true, alphaTest: 0.3, roughness: 0.95, side: THREE.DoubleSide }));
        hall.add(facing(ban, a, R - 0.5, y0 + 9.2));
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 3.6, 8), M.goldSoft); rod.rotation.z = Math.PI / 2;
        hall.add(facing(rod, a, R - 0.5, y0 + 13.0));
      }
    }
    // fireplace on the far wall, behind the opponent's chair
    {
      const fp = new THREE.Group();
      const stone = new THREE.MeshStandardMaterial({ color: 0x6f6a78, roughness: 0.95 });
      for (const sx of [-1, 1]) { const side = new THREE.Mesh(new THREE.BoxGeometry(1.4, 6.2, 1.6), stone); side.position.set(sx * 3.3, 3.1, 0); fp.add(side); }
      const mantle = new THREE.Mesh(new THREE.BoxGeometry(9.2, 1.1, 2.0), M.woodDark); mantle.position.set(0, 6.6, 0.1); fp.add(mantle);
      const trim = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.2, 2.1), M.goldSoft); trim.position.set(0, 7.2, 0.1); fp.add(trim);
      const hood = new THREE.Mesh(new THREE.BoxGeometry(6.4, 4.6, 1.2), stone); hood.position.set(0, 9.6, -0.2); fp.add(hood);
      const back = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 6), new THREE.MeshBasicMaterial({ color: 0x120805 })); back.position.set(0, 3, -0.5); fp.add(back);
      for (const [x, r] of [[-0.7, 0.3], [0.6, -0.25]]) { const log = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 3.2, 8), new THREE.MeshStandardMaterial({ color: 0x3a2010, roughness: 1 })); log.rotation.z = Math.PI / 2; log.rotation.y = r; log.position.set(x * 0.3, 0.45, 0.2); fp.add(log); }
      const crest = new THREE.Mesh(new THREE.ExtrudeGeometry(crownShape(2.2), { depth: 0.12, bevelEnabled: false }), M.gold); crest.position.set(0, 8.8, 0.45); fp.add(crest);
      this.flames = [];
      for (let i = 0; i < 6; i++) {
        const f = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.dotTex, color: [0xff6a1a, 0xffa030, 0xffd060][i % 3], transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
        f.position.set((i - 2.5) * 0.55, 1.2 + (i % 3) * 0.5, 0.5); f.userData = { ph: Math.random() * 6.28, y: f.position.y, s: 2.2 + (i % 3) * 0.7 }; fp.add(f); this.flames.push(f);
      }
      fp.position.set(0, y0, -(R - 1.0));
      hall.add(fp);
      this.fireLight = new THREE.PointLight(0xff8a3a, 1.1, 0, 0); this.fireLight.position.set(0, y0 + 3, -(R - 4)); this.scene.add(this.fireLight);
    }
    this.scene.add(hall);
    this.updaters.push((dt, t) => {
      for (const f of this.flames) { const u = f.userData, n = Math.sin(t * 9 + u.ph) * 0.5 + Math.sin(t * 15.3 + u.ph * 2) * 0.5; f.scale.set(u.s * (1 + 0.12 * n), u.s * (1.5 + 0.3 * n), 1); f.position.y = u.y + 0.25 * n; f.material.opacity = 0.7 + 0.25 * n; }
      this.fireLight.intensity = 1.0 + Math.sin(t * 11) * 0.12 + Math.sin(t * 17.7) * 0.1;
      for (const s of torches) { const n = Math.sin(t * 10 + s.userData.ph) * 0.5 + Math.sin(t * 16 + s.userData.ph * 3) * 0.5; s.scale.setScalar(2.2 + 0.35 * n); s.material.opacity = 0.75 + 0.2 * n; }
    });
  }

  // ------------------------------------------------------------ table
  buildTable() {
    const { hw, hd, ch } = TABLE, M = this.mat;
    const table = this.table = new THREE.Group();
    // velvet playing surface
    const vGeo = new THREE.ShapeGeometry(octShape(hw - 0.55, hd - 0.55, ch - 0.22));
    const vuv = vGeo.attributes.uv; for (let i = 0; i < vuv.count; i++) vuv.setXY(i, vuv.getX(i) / (hw * 2) + 0.5, vuv.getY(i) / (hd * 2) + 0.5);
    const velvet = new THREE.Mesh(vGeo, M.velvet);
    velvet.rotation.x = -Math.PI / 2; velvet.receiveShadow = true;
    table.add(velvet);
    // raised wooden rail
    const rail = octShape(hw, hd, ch); rail.holes.push(octPath(hw - 0.62, hd - 0.62, ch - 0.26));
    table.add(slab(rail, 0.3, -0.16, M.wood, 0.07));
    // gold trims: inner lip, outer band, lower band
    const ring = (o, i, h, y, mat, b = 0.012) => { const s = octShape(o, hd - (hw - o), ch - (hw - o) * 0.42); s.holes.push(octPath(i, hd - (hw - i), ch - (hw - i) * 0.42)); return slab(s, h, y, mat, b); };
    table.add(ring(hw - 0.56, hw - 0.7, 0.07, 0.0, M.gold));
    table.add(ring(hw + 0.085, hw - 0.02, 0.07, -0.06, M.gold));
    table.add(ring(hw - 0.2, hw - 0.3, 0.035, 0.2, M.goldSoft, 0.008));
    // body / apron under the rail
    table.add(slab(octShape(hw - 0.22, hd - 0.22, ch - 0.1), 0.62, -0.86, M.woodDark, 0.03));
    table.add(ring(hw - 0.14, hw - 0.3, 0.08, -0.9, M.gold));
    table.add(slab(octShape(hw - 0.8, hd - 0.8, ch - 0.3), 0.2, -1.08, M.woodDark, 0.02));
    // four legs with gold collars and feet
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const leg = new THREE.Group();
      const h = -1.0 - TABLE.floorY;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.44, h, 8), M.woodDark);
      post.position.y = -1.0 - h / 2; post.castShadow = true;
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.12, 8), M.gold); collar.position.y = -1.14;
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.6, 0.22, 8), M.gold); foot.position.y = TABLE.floorY + 0.11;
      leg.add(post, collar, foot);
      leg.position.set(sx * (hw - 1.55), 0, sz * (hd - 1.2));
      table.add(leg);
    }
    // crown plaques: one standing on the far rail, one on the near apron face
    const gemMat = (c, e) => new THREE.MeshStandardMaterial({ color: c, metalness: 0.3, roughness: 0.15, emissive: e });
    const crownMesh = (s, depth) => {
      const crown = new THREE.Mesh(new THREE.ExtrudeGeometry(crownShape(s), { depth, bevelEnabled: true, bevelThickness: 0.035 * s, bevelSize: 0.03 * s, bevelSegments: 3 }), M.gold);
      crown.castShadow = true;
      for (const [x, y] of [[0, 0.74], [-0.64, 0.56], [0.64, 0.56]]) {
        const gem = new THREE.Mesh(new THREE.SphereGeometry(0.07 * s, 12, 10), y > 0.7 ? gemMat(0xff3355, 0x55101c) : gemMat(0x3fa0ff, 0x0c2c66));
        gem.position.set(x * s, y * s, depth / 2); crown.add(gem);
      }
      return crown;
    };
    {
      const far = new THREE.Group();
      const base = roundedBox(2.3, 0.42, 0.6, 0.1, M.woodDark);
      const trim = roundedBox(2.42, 0.12, 0.72, 0.05, M.gold); trim.position.y = -0.17;
      const trim2 = roundedBox(2.42, 0.08, 0.72, 0.035, M.gold); trim2.position.y = 0.2;
      const crown = crownMesh(1.0, 0.1); crown.position.set(0, 0.26, -0.05); crown.rotation.x = -0.3;
      far.add(base, trim, trim2, crown);
      far.position.set(0, 0.12, -(hd - 0.12)); // (kept off the table: the opponent now sits here)
      const near = new THREE.Group();
      const plate = roundedBox(2.2, 0.62, 0.16, 0.06, M.woodDark);
      const rim = roundedBox(2.32, 0.74, 0.1, 0.05, M.gold); rim.position.z = -0.04;
      const c2 = crownMesh(0.55, 0.06); c2.position.set(0, -0.2, 0.08);
      near.add(rim, plate, c2);
      near.position.set(0, -0.55, hd - 0.16);
      table.add(near);
    }
    this.scene.add(table);
    // soft contact shadow under the table
    const blob = canvasTex(256, 256, (g) => {
      const rg = g.createRadialGradient(128, 128, 20, 128, 128, 128);
      rg.addColorStop(0, 'rgba(0,0,0,0.85)'); rg.addColorStop(0.6, 'rgba(0,0,0,0.5)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = rg; g.fillRect(0, 0, 256, 256);
    });
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(19, 13), new THREE.MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false }));
    sh.rotation.x = -Math.PI / 2; sh.position.y = TABLE.floorY + 0.04;
    this.scene.add(sh);
    // decorative blue die resting on the velvet
    const pips = canvasTex(128, 128, (g) => {
      g.fillStyle = '#1f5fe0'; g.fillRect(0, 0, 128, 128);
      g.fillStyle = '#fff';
      for (const [x, y] of [[32, 32], [96, 32], [64, 64], [32, 96], [96, 96]]) { g.beginPath(); g.arc(x, y, 11, 0, 6.29); g.fill(); }
    });
    const die = roundedBox(0.42, 0.42, 0.42, 0.07, new THREE.MeshPhysicalMaterial({ map: pips, roughness: 0.2, clearcoat: 1 }));
    die.geometry.computeBoundingBox();
    const uv = die.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 0.3 + 0.5, uv.getY(i) / 0.3 + 0.5);
    die.position.set(-4.55, 0.21, 0.05); die.rotation.y = 0.5;
    this.scene.add(die);
  }

  // ------------------------------------------------------------ chairs
  buildChairs() {
    const M = this.mat;
    const make = () => {
      const g = new THREE.Group();
      const seatY = -1.15;
      const frame = roundedBox(2.5, 0.55, 2.3, 0.08, M.woodDark); frame.position.y = seatY - 0.3;
      const band = roundedBox(2.56, 0.1, 2.36, 0.04, M.gold); band.position.y = seatY - 0.5;
      const seat = roundedBox(2.2, 0.42, 2.05, 0.18, M.leatherPlain); seat.position.set(0, seatY + 0.08, 0.05);
      g.add(frame, band, seat);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const h = seatY - 0.55 - TABLE.floorY;
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.11, h, 8), M.woodDark);
        leg.position.set(sx * 1.05, TABLE.floorY + h / 2, sz * 0.95); leg.castShadow = true;
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.16, 8), M.gold); cap.position.set(sx * 1.05, TABLE.floorY + 0.08, sz * 0.95);
        g.add(leg, cap);
      }
      // arched backrest
      const W = 2.5, H = 3.9;
      const back = new THREE.Shape();
      back.moveTo(-W / 2, 0); back.lineTo(W / 2, 0); back.lineTo(W / 2 + 0.08, H * 0.7);
      back.bezierCurveTo(W / 2 + 0.08, H * 0.93, W * 0.3, H, 0, H + 0.12);
      back.bezierCurveTo(-W * 0.3, H, -W / 2 - 0.08, H * 0.93, -W / 2 - 0.08, H * 0.7);
      back.closePath();
      const backMesh = new THREE.Mesh(new THREE.ExtrudeGeometry(back, { depth: 0.3, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 3 }), M.woodDark);
      backMesh.castShadow = true;
      const inner = new THREE.Shape();
      const w2 = W - 0.56, h2 = H - 0.42;
      inner.moveTo(-w2 / 2, 0.3); inner.lineTo(w2 / 2, 0.3); inner.lineTo(w2 / 2 + 0.05, h2 * 0.7);
      inner.bezierCurveTo(w2 / 2 + 0.05, h2 * 0.94, w2 * 0.3, h2, 0, h2 + 0.1);
      inner.bezierCurveTo(-w2 * 0.3, h2, -w2 / 2 - 0.05, h2 * 0.94, -w2 / 2 - 0.05, h2 * 0.7);
      inner.closePath();
      const padGeo = new THREE.ExtrudeGeometry(inner, { depth: 0.12, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.08, bevelSegments: 4 });
      const uv = padGeo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.55, uv.getY(i) * 0.55);
      const pad = new THREE.Mesh(padGeo, M.leather); pad.position.z = 0.3;
      // gold piping around the pad and around the frame
      const pipe = (shape, r, z) => {
        const pts = shape.getPoints(40).map((p) => new THREE.Vector3(p.x, p.y, 0));
        const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.05), 140, r, 6, true), M.gold);
        tube.position.z = z; return tube;
      };
      const backG = new THREE.Group();
      backG.add(backMesh, pad, pipe(inner, 0.05, 0.4), pipe(back, 0.06, 0.34));
      // tufting buttons
      const btn = new THREE.InstancedMesh(new THREE.SphereGeometry(0.05, 8, 6), M.gold, 24);
      const dm = new THREE.Object3D(); let bi = 0;
      for (let r = 0; r < 5; r++) for (let c = 0; c < (r % 2 ? 4 : 5); c++) {
        dm.position.set((c - (r % 2 ? 1.5 : 2)) * 0.42, 0.75 + r * 0.56, 0.535); dm.updateMatrix(); if (bi < 24) btn.setMatrixAt(bi++, dm.matrix);
      }
      btn.count = bi; backG.add(btn);
      // crown crest
      const crest = new THREE.Mesh(new THREE.ExtrudeGeometry(crownShape(0.85), { depth: 0.1, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.03, bevelSegments: 2 }), M.gold);
      crest.position.set(0, H - 0.72, 0.5); backG.add(crest);
      backG.position.set(0, seatY - 0.2, -1.2); backG.rotation.x = -0.1;
      g.add(backG);
      // arm rests
      for (const sx of [-1, 1]) {
        const post = roundedBox(0.2, 1.0, 0.24, 0.05, M.woodDark); post.position.set(sx * 1.2, seatY + 0.5, 0.75);
        const arm = roundedBox(0.3, 0.2, 2.05, 0.06, M.woodDark); arm.position.set(sx * 1.2, seatY + 1.0, -0.15);
        const padA = roundedBox(0.34, 0.16, 1.5, 0.07, M.leatherPlain); padA.position.set(sx * 1.2, seatY + 1.16, -0.2);
        const tip = roundedBox(0.36, 0.26, 0.2, 0.06, M.gold); tip.position.set(sx * 1.2, seatY + 1.0, 0.88);
        g.add(post, arm, padA, tip);
      }
      return g;
    };
    const far = make(); far.position.set(0, 0, -(TABLE.hd + 2.15));
    const near = make(); near.position.set(0, 0, TABLE.hd + 2.15); near.rotation.y = Math.PI;
    this.scene.add(far, near);
  }

  // ------------------------------------------------------------ lanes
  windMaterial(mat, strength = 0.14, speed = 1.8) {
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = this.time;
      sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          float ph = instanceMatrix[3][0] * 2.1 + instanceMatrix[3][2] * 1.7;
        #else
          float ph = 0.0;
        #endif
        float bend = position.y * position.y;
        transformed.x += (sin(uTime * ${speed.toFixed(2)} + ph) + 0.4 * sin(uTime * ${(speed * 2.3).toFixed(2)} + ph * 1.7)) * ${strength.toFixed(3)} * bend;
        transformed.z += cos(uTime * ${(speed * 0.8).toFixed(2)} + ph) * ${(strength * 0.5).toFixed(3)} * bend;`);
    };
    return mat;
  }

  buildLanes(density) {
    const lanes = this.lanes = new THREE.Group();
    const dummy = new THREE.Object3D(), col = new THREE.Color();
    const rnd = (a, b) => a + Math.random() * (b - a);
    // true if (x,z) (lane-local) sits where a creature stands
    const inSlot = (x, z, pad = 0) => Math.abs(x) < 0.62 + pad && Math.abs(Math.abs(z) - SLOT_Z) < 0.62 + pad;
    const scatter = (mesh, n, place) => {
      let i = 0, guard = 0;
      while (i < n && guard++ < n * 30) {
        const p = place();
        if (!p) continue;
        dummy.position.set(p.x, p.y ?? 0.02, p.z); dummy.rotation.set(p.rx ?? 0, p.ry ?? rnd(0, 6.28), p.rz ?? 0); dummy.scale.set(p.sx ?? 1, p.sy ?? 1, p.sz ?? p.sx ?? 1);
        dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
        if (p.c) mesh.setColorAt(i, col.set(p.c));
        i++;
      }
      mesh.count = i; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.castShadow = false; mesh.receiveShadow = false;
      return mesh;
    };
    const bladeGeo = new THREE.ConeGeometry(0.5, 1, 3, 3); bladeGeo.translate(0, 0.5, 0);
    for (let l = 0; l < 4; l++) {
      const key = LAND_KEYS[l], x0 = laneX(l);
      const g = new THREE.Group(); g.position.x = x0;
      const ground = new THREE.Mesh(new THREE.PlaneGeometry(LANE_W, LANE_LEN), new THREE.MeshStandardMaterial({ map: this.loadTex(`assets/textures/lane_${key}.webp`), roughness: 0.95, metalness: 0 }));
      ground.rotation.x = -Math.PI / 2; ground.position.y = 0.012; ground.receiveShadow = true;
      g.add(ground);
      if (key === 'grass') {
        const n = Math.round(420 * density);
        const m = new THREE.InstancedMesh(bladeGeo, this.windMaterial(new THREE.MeshLambertMaterial({ color: 0xffffff })), n);
        g.add(scatter(m, n, () => {
          const x = rnd(-0.7, 0.7), z = rnd(-2.5, 2.5);
          if (inSlot(x, z, -0.12) && Math.random() < 0.85) return null;
          const h = rnd(0.12, 0.3);
          return { x, z, sx: rnd(0.03, 0.06), sy: h, rz: rnd(-0.2, 0.2), c: [0x3fae2a, 0x63cf3a, 0x8fe04a, 0x2f9426][Math.floor(Math.random() * 4)] };
        }));
        const fl = new THREE.InstancedMesh(new THREE.SphereGeometry(0.05, 7, 5), new THREE.MeshLambertMaterial({ color: 0xffffff }), 22);
        g.add(scatter(fl, Math.round(22 * density), () => {
          const x = rnd(-0.68, 0.68), z = rnd(-2.4, 2.4);
          if (inSlot(x, z)) return null;
          return { x, z, y: rnd(0.1, 0.2), sx: rnd(0.8, 1.3), sy: 0.7, c: [0xffffff, 0xfff27a, 0xffc9e8][Math.floor(Math.random() * 3)] };
        }));
      } else if (key === 'corn') {
        const n = Math.round(110 * density);
        const stalk = new THREE.InstancedMesh(bladeGeo, this.windMaterial(new THREE.MeshLambertMaterial({ color: 0xffffff }), 0.1, 1.5), n);
        const cobGeo = new THREE.SphereGeometry(0.5, 6, 5);
        const cob = new THREE.InstancedMesh(cobGeo, this.windMaterial(new THREE.MeshLambertMaterial({ color: 0xffffff }), 0.1, 1.5), n);
        const spots = [];
        scatter(stalk, n, () => {
          const edge = Math.random() < 0.72;
          const x = edge ? (Math.random() < 0.5 ? -1 : 1) * rnd(0.6, 0.72) : rnd(-0.6, 0.6);
          const z = rnd(-2.5, 2.5);
          if (inSlot(x, z, 0.02)) return null;
          const h = edge && Math.abs(Math.abs(z) - SLOT_Z) < 0.8 ? rnd(0.28, 0.42) : rnd(0.45, 0.8);
          spots.push({ x, z, h });
          return { x, z, sx: rnd(0.045, 0.07), sy: h, c: [0xc9a52a, 0xe2bd35, 0x9fb53a, 0xf1cf4a][Math.floor(Math.random() * 4)] };
        });
        let k = 0;
        scatter(cob, stalk.count, () => { const s = spots[k++]; return s ? { x: s.x + 0.03, z: s.z, y: s.h * 0.62, sx: 0.07, sy: 0.19, sz: 0.07, ry: 0, c: 0xffd84a } : null; });
        g.add(stalk, cob);
      } else if (key === 'swamp') {
        // moving light on the water
        const water = new THREE.Mesh(new THREE.PlaneGeometry(LANE_W, LANE_LEN, 1, 1), new THREE.ShaderMaterial({
          transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
          uniforms: { uTime: this.time },
          vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
          fragmentShader: `varying vec2 vUv; uniform float uTime;
            float wave(vec2 p, float t){ return sin(p.x*9.0 + t*1.3 + sin(p.y*7.0 - t)*1.4) * sin(p.y*13.0 - t*1.9 + sin(p.x*6.0 + t*0.7)*1.6); }
            void main(){
              vec2 p = vUv * vec2(1.0, 3.4);
              float c = wave(p, uTime) * 0.5 + wave(p*1.9 + 3.1, uTime*1.4) * 0.5;
              float glint = smoothstep(0.55, 0.95, c) * 0.55 + smoothstep(0.2, 0.7, c) * 0.1;
              float edge = smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.92, vUv.x);
              gl_FragColor = vec4(vec3(0.75, 0.95, 1.0) * glint * edge, 1.0);
            }`,
        }));
        water.rotation.x = -Math.PI / 2; water.position.y = 0.022;
        g.add(water);
        const n = Math.round(70 * density);
        const reed = new THREE.InstancedMesh(bladeGeo, this.windMaterial(new THREE.MeshLambertMaterial({ color: 0xffffff }), 0.09, 1.3), n);
        g.add(scatter(reed, n, () => {
          const x = (Math.random() < 0.5 ? -1 : 1) * rnd(0.58, 0.73), z = rnd(-2.5, 2.5);
          const low = Math.abs(Math.abs(z) - SLOT_Z) < 0.8;
          return { x, z, sx: rnd(0.03, 0.05), sy: low ? rnd(0.2, 0.34) : rnd(0.35, 0.62), rz: rnd(-0.15, 0.15), c: [0x2f8f3a, 0x46b34c, 0x1f7a3a][Math.floor(Math.random() * 3)] };
        }));
        const pad = new THREE.InstancedMesh(new THREE.CircleGeometry(0.13, 12, 0.35, 5.6), new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide }), 14);
        g.add(scatter(pad, Math.round(14 * density), () => {
          const x = rnd(-0.6, 0.6), z = rnd(-2.3, 2.3);
          if (inSlot(x, z, -0.1)) return null;
          return { x, z, y: 0.03, rx: -Math.PI / 2, ry: 0, rz: rnd(0, 6.28), sx: rnd(0.7, 1.3), c: [0x3fae4a, 0x58c85a][Math.floor(Math.random() * 2)] };
        }));
      } else {
        const rock = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.5, 0), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, flatShading: true }), 22);
        g.add(scatter(rock, Math.round(22 * density), () => {
          const x = rnd(-0.68, 0.68), z = rnd(-2.45, 2.45);
          if (inSlot(x, z, 0.05)) return null;
          const s = rnd(0.07, 0.2);
          return { x, z, y: s * 0.3, sx: s, sy: s * 0.7, sz: s * rnd(0.8, 1.3), c: [0x9a8f86, 0x7d7068, 0xb9a48c][Math.floor(Math.random() * 3)] };
        })); rock.castShadow = true;
        // small 3D cacti at the lane edge
        const cmat = new THREE.MeshStandardMaterial({ color: 0x3f9a3a, roughness: 0.7 });
        for (const [cx, cz, s] of [[0.63, 0.1, 1], [-0.64, -0.35, 0.72]]) {
          const c = new THREE.Group();
          const trunk = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.42, 4, 8), cmat); trunk.position.y = 0.3;
          const a1 = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.16, 4, 8), cmat); a1.position.set(0.14, 0.36, 0);
          const a2 = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.12, 4, 8), cmat); a2.position.set(-0.13, 0.28, 0);
          const j1 = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), cmat); j1.position.set(0.09, 0.26, 0);
          const j2 = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), cmat); j2.position.set(-0.08, 0.2, 0);
          c.add(trunk, a1, a2, j1, j2); c.traverse((o) => { o.castShadow = true; });
          c.position.set(cx, 0, cz); c.scale.setScalar(s); g.add(c);
        }
      }
      lanes.add(g);
    }
    // stone curbs around every lane
    const stones = [];
    const step = 0.3, xs = [];
    for (let i = 0; i <= 4; i++) xs.push((i - 2) * (LANE_W + LANE_GAP));
    const zEdge = LANE_LEN / 2 + LANE_GAP / 2;
    for (const x of xs) for (let z = -zEdge + step / 2; z < zEdge; z += step) stones.push({ x, z, sx: LANE_GAP, sz: step - 0.02 });
    for (const z of [-zEdge, zEdge]) for (let x = xs[0] + step / 2; x < xs[4]; x += step) stones.push({ x, z, sx: step - 0.02, sz: LANE_GAP });
    const curb = new THREE.InstancedMesh(roundedBox(1, 1, 1, 0.18, this.mat.stone).geometry, this.mat.stone, stones.length);
    stones.forEach((s, i) => {
      dummy.position.set(s.x + rnd(-0.008, 0.008), 0.045, s.z); dummy.rotation.set(0, rnd(-0.04, 0.04), 0);
      dummy.scale.set(s.sx * rnd(0.92, 1.02), rnd(0.085, 0.115), s.sz * rnd(0.9, 1));
      dummy.updateMatrix(); curb.setMatrixAt(i, dummy.matrix);
      const v = rnd(0.2, 0.34); curb.setColorAt(i, col.setRGB(v * 0.95, v, v * 1.08));
    });
    curb.castShadow = true; curb.receiveShadow = true;
    lanes.add(curb);
    this.scene.add(lanes);
  }

  // ------------------------------------------------------------ lights
  buildLights() {
    this.hemi = new THREE.HemisphereLight(0xfff1dc, 0x241a3a, 0.5);
    this.scene.add(this.hemi);
    const key = this.key = new THREE.DirectionalLight(0xfff0d8, 2.0);
    key.position.set(-5, 13, 7);
    key.target.position.set(0, 0, 0);
    const sc = key.shadow.camera; sc.left = -11; sc.right = 11; sc.top = 8; sc.bottom = -8; sc.near = 2; sc.far = 34;
    key.shadow.bias = -0.0006; key.shadow.normalBias = 0.03;
    this.scene.add(key, key.target);
    const rim = new THREE.PointLight(0x7aa0ff, 0.9, 0, 0); rim.position.set(9, 5, -9); this.scene.add(rim);
    const warm = new THREE.PointLight(0xffa24a, 0.8, 0, 0); warm.position.set(-10, 3, -5); this.scene.add(warm);
    const fill = new THREE.PointLight(0xffe3b0, 0.35, 0, 0); fill.position.set(0, 4, 12); this.scene.add(fill);
  }

  buildDust(density) {
    const n = Math.round(160 * density), pos = new Float32Array(n * 3), seed = new Float32Array(n);
    for (let i = 0; i < n; i++) { pos[i * 3] = (Math.random() - 0.5) * 22; pos[i * 3 + 1] = Math.random() * 7; pos[i * 3 + 2] = (Math.random() - 0.5) * 14; seed[i] = Math.random() * 6.28; }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ map: this.dotTex, color: 0xffdfa8, size: 0.09, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true });
    const pts = new THREE.Points(geo, mat); pts.frustumCulled = false;
    this.scene.add(pts);
    this.updaters.push((dt, t) => {
      const a = geo.attributes.position;
      for (let i = 0; i < n; i++) {
        let y = a.getY(i) + dt * 0.12; if (y > 7) y = 0.1;
        a.setY(i, y); a.setX(i, a.getX(i) + Math.sin(t * 0.4 + seed[i]) * dt * 0.08);
      }
      a.needsUpdate = true;
    });
  }

  // ------------------------------------------------------------ quality
  applyQuality(q) {
    this.q = q;
    const Q = QUALITY[q];
    this.dpr = Math.min(devicePixelRatio || 1, Q.dpr);
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.shadowMap.enabled = Q.shadows;
    this.key.castShadow = Q.shadows;
    if (Q.shadows) { this.key.shadow.mapSize.set(Q.shadowMap, Q.shadowMap); this.key.shadow.map?.dispose(); this.key.shadow.map = null; }
    this.scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; });
    this.composer = null;
    if (Q.bloom) {
      const w = innerWidth, h = innerHeight;
      const rt = new THREE.WebGLRenderTarget(w * this.dpr, h * this.dpr, { type: THREE.HalfFloatType, samples: 4 });
      const composer = new EffectComposer(this.renderer, rt);
      composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.32, 0.7, 0.9);
      composer.addPass(this.bloom);
      composer.addPass(new OutputPass());
      this.composer = composer;
    }
    this.resize();
  }

  resize() {
    const w = innerWidth, h = innerHeight;
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(w, h, false);
    this.composer?.setPixelRatio(this.dpr);
    this.composer?.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.frame(true);
  }

  // ------------------------------------------------------------ camera
  /** Find a camera position along `dir` that fits `points` inside the screen minus insets. */
  fit(points, dir, insets, lookY = 0) {
    const cam = this.camera, W = innerWidth, H = innerHeight;
    const target = new THREE.Vector3(0, lookY, 0), pos = new THREE.Vector3(), v = new THREE.Vector3();
    const ground = new THREE.Vector3(dir.x, 0, dir.z).normalize();
    const elev = Math.asin(dir.y), right = new THREE.Vector3();
    let d = 16;
    const safe = { l: insets.left, r: W - insets.right, t: insets.top, b: H - insets.bottom };
    const savedPos = cam.position.clone(), savedQ = cam.quaternion.clone();
    for (let it = 0; it < 14; it++) {
      pos.copy(target).addScaledVector(dir, d);
      cam.position.copy(pos); cam.lookAt(target); cam.updateMatrixWorld();
      let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
      for (const p of points) {
        v.copy(p).project(cam);
        const x = (v.x * 0.5 + 0.5) * W, y = (-v.y * 0.5 + 0.5) * H;
        minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y);
      }
      const scale = Math.max((maxX - minX) / Math.max(40, safe.r - safe.l), (maxY - minY) / Math.max(40, safe.b - safe.t));
      const wpp = (2 * d * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2))) / H;
      right.setFromMatrixColumn(cam.matrixWorld, 0);
      const cx = (minX + maxX) / 2 - (safe.l + safe.r) / 2, cy = (minY + maxY) / 2 - (safe.t + safe.b) / 2;
      target.addScaledVector(right, cx * wpp * 0.9);
      target.addScaledVector(ground, (cy * wpp * 0.9) / Math.max(0.3, Math.sin(elev)));
      d *= 1 + (scale - 1) * 0.85;
    }
    cam.position.copy(savedPos); cam.quaternion.copy(savedQ); cam.updateMatrixWorld();
    return { pos: pos.copy(target).addScaledVector(dir, d), target };
  }

  setMode(mode, insets) {
    this.mode = mode;
    if (insets) this.insets = insets;
    this.frame(false);
  }

  /** Recompute the camera goal for the current mode / screen shape. */
  frame(snap) {
    const portrait = innerWidth < innerHeight;
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    // a wider lens in the landscape battle view: the board stays large while the opponent across the table still fits
    const fov = this.mode === 'battle' && !portrait ? 50 : 38;
    if (this.camera.fov !== fov) { this.camera.fov = fov; this.camera.updateProjectionMatrix(); }
    if (this.mode === 'battle') {
      const e = THREE.MathUtils.degToRad(portrait ? 56 : 46);
      const dir = V(0, Math.sin(e), Math.cos(e));
      const hx = laneX(3) + LANE_W / 2 + (portrait ? 0.1 : 0.22), hz = LANE_LEN / 2 + 0.2;
      const pts = [V(-hx, 0, hz), V(hx, 0, hz), V(-hx, 0, -hz), V(hx, 0, -hz), V(-hx, 1.45, -SLOT_Z - 0.4), V(hx, 1.45, -SLOT_Z - 0.4), V(-hx, 1.3, SLOT_Z), V(hx, 1.3, SLOT_Z),
        V(0, portrait ? 2.4 : 1.6, -SEAT_Z)]; // the opponent's face (whole head in portrait, where there is room)
      const r = this.fit(pts, dir, this.insets);
      this.cam.goalPos.copy(r.pos); this.cam.goalTarget.copy(r.target);
    } else {
      const e = THREE.MathUtils.degToRad(portrait ? 40 : 33);
      const dir = V(0, Math.sin(e), Math.cos(e));
      const pts = portrait
        ? [V(-6.2, 0.3, 3.7), V(6.2, 0.3, 3.7), V(-6.2, 0.3, -3.7), V(6.2, 0.3, -3.7), V(0, 2.6, -6.9)]
        : [V(-6.6, -2, 4.0), V(6.6, -2, 4.0), V(-6.6, 0, -3.8), V(6.6, 0, -3.8), V(0, 2.8, -6.9), V(0, -1.5, 6.9)];
      const ins = portrait ? { top: innerHeight * 0.25, bottom: innerHeight * 0.45, left: 0, right: 0 } : { top: innerHeight * 0.16, bottom: innerHeight * 0.05, left: innerWidth * 0.3, right: 0 };
      const r = this.fit(pts, dir, ins);
      this.cam.goalPos.copy(r.pos); this.cam.goalTarget.copy(r.target);
    }
    if (snap) { this.cam.pos.copy(this.cam.goalPos); this.cam.target.copy(this.cam.goalTarget); }
  }

  shake(amount = 0.2) { this.shakeAmt = Math.max(this.shakeAmt, amount); }

  updateCamera(dt, t) {
    const c = this.cam, k = 1 - Math.exp(-dt * 3.2);
    c.pos.lerp(c.goalPos, k); c.target.lerp(c.goalTarget, k);
    const cam = this.camera;
    cam.position.copy(c.pos);
    if (settings.cameraMotion) {
      const amp = this.mode === 'battle' ? 0.14 : 0.9;
      if (this.mode !== 'battle') {
        const a = Math.sin(t * 0.13) * 0.32, d = Math.hypot(c.pos.x - c.target.x, c.pos.z - c.target.z);
        cam.position.x = c.target.x + Math.sin(a) * d; cam.position.z = c.target.z + Math.cos(a) * d;
      }
      cam.position.x += this.pointer.x * amp * 0.5 + Math.sin(t * 0.31) * amp * 0.25;
      cam.position.y += -this.pointer.y * amp * 0.25 + Math.sin(t * 0.23) * amp * 0.15;
    }
    if (this.shakeAmt > 0.002) {
      cam.position.x += (Math.random() - 0.5) * this.shakeAmt; cam.position.y += (Math.random() - 0.5) * this.shakeAmt;
      this.shakeAmt *= Math.exp(-dt * 9);
    }
    cam.lookAt(c.target);
  }

  /** World position -> CSS pixel position. */
  project(v) {
    const p = v.clone().project(this.camera);
    return { x: (p.x * 0.5 + 0.5) * innerWidth, y: (-p.y * 0.5 + 0.5) * innerHeight };
  }

  // ------------------------------------------------------------ loop
  start() {
    if (this.running) return;
    this.running = true;
    this.clock.getDelta();
    const loop = () => {
      if (!this.running) return;
      requestAnimationFrame(loop);
      const dt = Math.min(0.05, this.clock.getDelta());
      updateTweens(dt);
      if (this.paused) return;
      this.time.value += dt;
      const t = this.time.value;
      for (const u of this.updaters) u(dt, t);
      this.updateCamera(dt, t);
      if (this.composer) this.composer.render(dt); else this.renderer.render(this.scene, this.camera);
      this.watchFps(dt);
    };
    requestAnimationFrame(loop);
  }

  /** In "auto" quality, step the graphics down if the device cannot keep up. */
  watchFps(dt) {
    if (settings.quality !== 'auto') return;
    const f = this.fps; f.frames++; f.time += dt;
    if (f.time < 3) return;
    const fps = f.frames / f.time; f.frames = 0; f.time = 0;
    f.low = fps < 34 ? f.low + 1 : 0;
    if (f.low >= 2) {
      f.low = 0;
      if (this.q === 'high') this.applyQuality('medium'); else if (this.q === 'medium') this.applyQuality('low');
    }
  }
}
