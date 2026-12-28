// Boot: load assets, build the 3D scene, wire the screens together.
import { Scene3D, resolveQuality, SEAT_Z } from './scene.js';
import { Characters } from './characters.js';
import { BoardView } from './board-view.js';
import { Battle } from './battle.js';
import { initUI, go, $ } from './ui-system.js';
import { CARDS, cardThumb } from './card-system.js';
import { audio } from './audio-system.js';

const UI_IMAGES = ['crown', 'gem', 'heart', 'deck', 'endturn', 'cardback', 'alt_demon', 'alt_treant', 'alt_slime'].map((n) => `assets/ui/${n}.webp`);
const TEXTURES = ['grass', 'corn', 'swamp', 'sand'].map((n) => `assets/textures/lane_${n}.webp`);

function preload(urls, onProgress) {
  let done = 0;
  return Promise.all(urls.map((src) => new Promise((res) => {
    const img = new Image();
    img.onload = img.onerror = () => { onProgress(++done / urls.length); res(); };
    img.src = src;
  })));
}

async function boot() {
  const fill = $('#load-fill'), msg = $('#load-msg');
  const progress = (p) => { fill.style.width = `${Math.round(p * 100)}%`; };
  progress(0.05);
  try { await Promise.race([Promise.all([document.fonts.load('700 20px Fredoka'), document.fonts.load('900 20px Cinzel')]), new Promise((r) => setTimeout(r, 2500))]); } catch { /* fonts are optional */ }
  msg.textContent = 'Shuffling 40 cards…';
  await preload([...UI_IMAGES, ...TEXTURES, ...CARDS.map((c) => cardThumb(c.id))], (p) => progress(0.05 + p * 0.75));

  msg.textContent = 'Polishing the table…';
  let scene;
  try {
    scene = new Scene3D($('#gl'));
  } catch (err) {
    console.error(err);
    msg.textContent = 'This browser could not start WebGL, which the 3D table needs. Try the latest Safari, Chrome, Edge or Firefox.';
    return;
  }
  progress(0.95);
  const board = new BoardView(scene, $('#floaters'));
  board.root.visible = false;
  const chars = new Characters(scene, SEAT_Z);
  const app = { scene, board, chars, audio, resolveQuality };
  app.battle = new Battle(app);
  initUI(app);
  scene.start();
  window.crownfield = app; // handy for debugging in the console
  progress(1);
  await new Promise((r) => setTimeout(r, 350));
  go('menu');
}

// audio can only start after a user gesture
const unlock = () => { audio.unlock(); audio.music(audio.pendingMode || 'menu'); };
for (const ev of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(ev, unlock, { passive: true });
document.addEventListener('visibilitychange', () => { if (document.hidden) audio.suspend(); else audio.resume(); });
audio.pendingMode = 'menu';

// stop iOS Safari gestures from zooming / scrolling the game
for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(ev, (e) => e.preventDefault());
document.addEventListener('contextmenu', (e) => { if (!e.target.closest?.('input, select')) e.preventDefault(); });
addEventListener('error', (e) => { console.error(e.error || e.message); });
addEventListener('unhandledrejection', (e) => { console.error(e.reason); });

boot().catch((err) => { console.error(err); $('#load-msg').textContent = `Could not start: ${err.message}`; });
