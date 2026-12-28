// The two players sitting at the table. Original mascots built from simple
// shapes: Professor Hoot (a blue owl with spectacles) and Baron Bog (a green
// toad with a red top hat and monocle). They breathe, blink, play cards,
// flinch when their hero is hit and celebrate when they win.
import * as THREE from './vendor/three.module.min.js';
import { tween, ease } from './anim.js';

export const CHARACTER_INFO = [
  { key: 'owl', name: 'Professor Hoot' },
  { key: 'toad', name: 'Baron Bog' },
];

const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, metalness: 0, ...o });
function ball(r, material, sx = 1, sy = 1, sz = 1, seg = 26) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.round(seg * 0.7)), material);
  m.scale.set(sx, sy, sz); m.castShadow = true;
  return m;
}
const at = (obj, x, y, z) => { obj.position.set(x, y, z); return obj; };
const GOLD = () => new THREE.MeshStandardMaterial({ color: 0xf5b43c, metalness: 1, roughness: 0.3 });

class Character {
  constructor(kind, backTex) {
    this.kind = kind;
    this.group = new THREE.Group();
    this.tilt = new THREE.Group(); this.group.add(this.tilt);   // leans the whole figure back so it looks up at the table
    this.body = new THREE.Group(); this.tilt.add(this.body);
    this.tintable = []; this.eyes = []; this.cards = []; this.cardCount = -1;
    this.ph = Math.random() * 6.28; this.blinkAt = 2 + Math.random() * 3; this.lean = 0; this.leanGoal = 0; this.look = 0; this.lookGoal = 0;
    this.mood = 0; this.busy = false;
    this.cardMat = new THREE.MeshStandardMaterial({ map: backTex, roughness: 0.5, side: THREE.DoubleSide, transparent: true, alphaTest: 0.2 });
    this.cardGeo = new THREE.PlaneGeometry(0.42, 0.59);
    if (kind === 'owl') this.buildOwl(); else this.buildToad();
    this.hand = new THREE.Group(); this.armL.add(this.hand);
    this.setCards(5);
  }

  buildOwl() {
    const B = this.body;
    const feather = mat(0x2f86b8), dark = mat(0x1f5f8a), cream = mat(0xf4e9cc), orange = mat(0xf59a23), gold = GOLD();
    this.tintable.push(feather, dark, cream);
    B.add(at(ball(1.15, feather, 1, 1.3, 0.95), 0, 0.55, 0));
    B.add(at(ball(0.82, cream, 0.92, 1.05, 0.5), 0, 0.2, 0.62));
    // chest feather marks
    for (const [x, y] of [[-0.3, 0.25], [0.3, 0.25], [0, 0.0], [-0.3, -0.25], [0.3, -0.25]]) {
      const v = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.14, 3), dark); v.rotation.x = Math.PI; B.add(at(v, x, y + 0.1, 1.03));
    }
    // face discs, eyes and spectacles
    for (const sx of [-1, 1]) {
      B.add(at(ball(0.5, cream, 1, 1, 0.45), sx * 0.4, 1.28, 0.66));
      const eye = new THREE.Group();
      eye.add(ball(0.21, mat(0x16121c, { roughness: 0.2 })), at(ball(0.07, mat(0xffffff, { roughness: 0.2, emissive: 0x555555 })), 0.07, 0.08, 0.16));
      B.add(at(eye, sx * 0.4, 1.34, 0.86)); this.eyes.push(eye);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.045, 10, 30), gold); B.add(at(rim, sx * 0.4, 1.29, 0.9));
      const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.62, 10), dark); tuft.rotation.z = -sx * 0.5; tuft.castShadow = true; B.add(at(tuft, sx * 0.62, 2.05, 0.05));
    }
    const bridge = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.16, 8), gold); bridge.rotation.z = Math.PI / 2; B.add(at(bridge, 0, 1.3, 0.93));
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.34, 10), orange); beak.rotation.x = Math.PI * 0.62; B.add(at(beak, 0, 1.02, 0.98));
    // scarf
    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.96, 0.15, 10, 36), mat(0x2a5cd6)); scarf.rotation.x = Math.PI / 2; scarf.scale.set(1, 0.95, 0.8); B.add(at(scarf, 0, 0.74, 0.02));
    B.add(at(ball(0.2, mat(0x2a5cd6), 0.8, 1.6, 0.6), 0.42, 0.42, 0.86));
    // wings as arms
    this.armL = new THREE.Group(); this.armR = new THREE.Group();
    for (const [arm, sx] of [[this.armL, -1], [this.armR, 1]]) {
      const w = ball(0.42, feather, 0.75, 1.9, 1.0); w.position.y = -0.62; arm.add(w);
      const tip = ball(0.26, dark, 0.9, 1.2, 1.0); tip.position.set(0, -1.3, 0.12); arm.add(tip);
      arm.position.set(sx * 1.08, 0.95, 0.18); arm.rotation.set(-1.05, 0, sx * 0.28);
      B.add(arm);
    }
    this.armRest = { x: -1.05, z: 0.28 };
  }

  buildToad() {
    const B = this.body;
    const skin = mat(0x5cae3c), dark = mat(0x3f8a2c), belly = mat(0xeae7a6), red = mat(0xc8262f), gold = GOLD();
    this.tintable.push(skin, dark, belly);
    B.add(at(ball(1.2, skin, 1.18, 1.08, 1.0), 0, 0.38, 0));
    B.add(at(ball(0.9, belly, 1.05, 0.9, 0.5), 0, 0.05, 0.62));
    const cape = ball(1.25, red, 1.22, 1.15, 0.55); B.add(at(cape, 0, 0.25, -0.52));
    const collar = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.13, 10, 36), gold); collar.rotation.x = Math.PI / 2; collar.scale.set(1.1, 0.9, 0.6); B.add(at(collar, 0, 0.72, 0.1));
    // wide smile
    const smile = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.04, 8, 30, Math.PI * 0.8), mat(0x1c3a14));
    smile.rotation.set(0.25, 0, Math.PI + Math.PI * 0.1); B.add(at(smile, 0, 1.1, 0.78));
    // bulging eyes on top
    for (const sx of [-1, 1]) {
      B.add(at(ball(0.34, skin), sx * 0.52, 1.44, 0.26));
      // the eyeball sits on top of the bump and looks up at the player
      const eye = new THREE.Group();
      eye.add(ball(0.31, mat(0xfff6d8, { roughness: 0.25 })), at(ball(0.15, mat(0x16121c, { roughness: 0.2 }), 1.15, 1.0, 0.55), 0, 0.13, 0.24), at(ball(0.05, mat(0xffffff, { emissive: 0x666666 })), 0.06, 0.2, 0.3));
      B.add(at(eye, sx * 0.52, 1.66, 0.5)); this.eyes.push(eye);
    }
    const mono = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.04, 10, 30), gold); mono.rotation.x = -0.5; B.add(at(mono, 0.52, 1.74, 0.8));
    // top hat
    const hat = new THREE.Group();
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.3, 0.55, 20), red); top.position.y = 0.3; top.castShadow = true;
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.05, 24), red);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.325, 0.315, 0.12, 20), gold); band.position.y = 0.1;
    hat.add(top, brim, band); hat.rotation.z = -0.18; B.add(at(hat, -0.08, 1.72, -0.12));
    for (const [x, y, z] of [[-0.95, 0.8, 0.5], [0.9, 0.55, 0.62], [-0.7, 0.2, 0.86], [1.05, 0.95, 0.25]]) B.add(at(ball(0.09, dark), x, y, z));
    // arms with three-fingered hands
    this.armL = new THREE.Group(); this.armR = new THREE.Group();
    for (const [arm, sx] of [[this.armL, -1], [this.armR, 1]]) {
      const up = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.9, 6, 12), skin); up.position.y = -0.6; up.castShadow = true; arm.add(up);
      for (const fx of [-0.16, 0, 0.16]) arm.add(at(ball(0.13, skin), fx, -1.28, 0.08));
      arm.position.set(sx * 1.2, 0.85, 0.3); arm.rotation.set(-1.0, 0, sx * 0.22);
      B.add(arm);
    }
    this.armRest = { x: -1.0, z: 0.22 };
  }

  /** Fan of face-down cards held in the left hand. */
  setCards(n) {
    n = Math.max(0, Math.min(8, n));
    if (n === this.cardCount) return;
    this.cardCount = n;
    for (const c of this.cards) c.removeFromParent();
    this.cards = [];
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(this.cardGeo, this.cardMat), k = i - (n - 1) / 2;
      m.position.set(k * 0.15, 0.22 - Math.abs(k) * 0.025, i * 0.012); m.rotation.z = -k * 0.16; m.castShadow = true;
      this.hand.add(m); this.cards.push(m);
    }
    this.hand.position.set(0.18, -1.36, 0.22); this.hand.rotation.set(1.0, 0, 0.35);
  }

  flash(hex, dur = 0.5) {
    tween(dur, (k) => { for (const m of this.tintable) m.emissive.setHex(hex).multiplyScalar(1 - k); }).then(() => { for (const m of this.tintable) m.emissive.setHex(0); });
  }

  /** Reach forward as if putting a card on the table. */
  play() {
    if (this.busy) return; this.busy = true;
    const a = this.armR, r = this.armRest;
    tween(0.22, (k) => { a.rotation.x = r.x - 0.55 * k; this.body.rotation.x = 0.12 * k; }, ease.out)
      .then(() => tween(0.38, (k) => { a.rotation.x = r.x - 0.55 * (1 - k); this.body.rotation.x = 0.12 * (1 - k); }, ease.inOut))
      .then(() => { this.busy = false; });
  }

  hurt() {
    this.flash(0xff2a2a, 0.55);
    tween(0.5, (k) => { this.body.position.z = -0.35 * Math.sin(k * Math.PI); this.body.rotation.z = Math.sin(k * 26) * 0.07 * (1 - k); this.body.rotation.x = -0.16 * Math.sin(k * Math.PI); })
      .then(() => { this.body.position.z = 0; this.body.rotation.z = 0; if (!this.busy) this.body.rotation.x = 0; });
  }

  cheer() {
    tween(0.7, (k) => { this.body.position.y = Math.abs(Math.sin(k * Math.PI * 2)) * 0.35 * (1 - k * 0.4); this.armR.rotation.x = this.armRest.x - 1.6 * Math.sin(k * Math.PI); })
      .then(() => { this.body.position.y = 0; this.armR.rotation.x = this.armRest.x; });
  }

  setMood(m) { this.mood = m; } // 1 = winner, -1 = loser, 0 = normal

  tick(dt, t) {
    const b = Math.sin(t * 1.9 + this.ph);
    this.body.scale.set(1 + 0.012 * b, 1 - 0.018 * b, 1 + 0.012 * b);
    this.lean += (this.leanGoal - this.lean) * Math.min(1, dt * 3);
    this.look += (this.lookGoal - this.look) * Math.min(1, dt * 3);
    this.body.rotation.order = 'YXZ';
    this.tilt.rotation.x = -0.24 + this.lean * 0.1 + (this.mood < 0 ? 0.3 : 0);
    this.body.rotation.y = this.look * 0.25 + Math.sin(t * 0.5 + this.ph) * 0.04;
    if (this.mood > 0) this.body.position.y = Math.abs(Math.sin(t * 5)) * 0.25;
    this.armL.rotation.z = -this.armRest.z + Math.sin(t * 1.3 + this.ph) * 0.03;
    // blink
    this.blinkAt -= dt;
    const closed = this.blinkAt < 0.12 || this.mood < 0;
    for (const e of this.eyes) e.scale.y += ((closed ? (this.mood < 0 ? 0.45 : 0.08) : 1) - e.scale.y) * Math.min(1, dt * 30);
    if (this.blinkAt < 0) this.blinkAt = 2.2 + Math.random() * 3.5;
  }
}

export class Characters {
  /** seatZ: distance of each seat from the table centre. */
  constructor(scene3d, seatZ) {
    this.seatZ = seatZ;
    const back = scene3d.loadTex('assets/ui/cardback.webp');
    this.list = [new Character('owl', back), new Character('toad', back)];
    this.root = new THREE.Group();
    for (const c of this.list) this.root.add(c.group);
    scene3d.scene.add(this.root);
    this.setView(0);
    scene3d.updaters.push((dt, t) => { for (const c of this.list) c.tick(dt, t); });
  }

  of(p) { return this.list[p]; }

  /** The viewing player sits at the near side, the other one across the table. */
  setView(p) {
    this.view = p;
    for (let i = 0; i < 2; i++) {
      const c = this.list[i], near = i === p;
      c.group.position.set(0, -0.2, near ? this.seatZ : -this.seatZ); c.group.scale.setScalar(0.92);
      c.group.rotation.y = near ? Math.PI : 0;
      c.group.visible = !(this.battle && near);
    }
  }

  /** In battle only the opponent is shown; the menu shows both players. */
  setBattle(on) { this.battle = on; for (let i = 0; i < 2; i++) this.list[i].group.visible = !(on && i === this.view); }

  setActive(p) { for (let i = 0; i < 2; i++) this.list[i].leanGoal = i === p ? 1 : -0.4; }
  lookAtLane(p, lane) { this.list[p].lookGoal = lane == null ? 0 : (lane - 1.5) / 1.5 * (p === this.view ? 1 : -1); }
  reset() { for (const c of this.list) { c.setMood(0); c.leanGoal = 0; c.lookGoal = 0; c.body.position.set(0, 0, 0); } }
}
