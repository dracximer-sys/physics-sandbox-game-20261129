// GRAVITY YARD — the entry point: boot, fixed-step loop, demo shots.
// One job: own the frame. The engine steps at a fixed 120 Hz; the
// browser only decides how many steps each animation frame runs.
// With ?shot=cover|collapse|vehicle|build the game instead plays one
// scripted, seeded scene and freezes on it, for the screenshots.

import { DT, DEFAULT_SEED, DEFAULT_GRAVITY, DEFAULT_WIND } from './config.js';
import {
  createWorld,
  stepWorld,
  runShot,
  challengeStatus,
  clearPlayerParts,
} from './world.js';
import { drawWorld } from './render.js';
import { initHud, updateHud, showToast } from './hud.js';
import { createTools } from './tools.js';
import { SoundFX } from './audio.js';

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed')) || DEFAULT_SEED;
const shot = params.get('shot');

const canvas = document.getElementById('stage');
const ctx = canvas.getContext('2d');
const world = createWorld(seed);
const sound = new SoundFX();
const state = {
  paused: false,
  muted: false,
  tool: 'grab',
  material: 'wood',
};
const doneSeen = { tower: false, star: false, bridge: false };

function resetWorld() {
  const fresh = createWorld(seed);
  for (const key of Object.keys(fresh)) world[key] = fresh[key];
  doneSeen.tower = false;
  doneSeen.star = false;
  doneSeen.bridge = false;
  tools.grabJoint = null;
  tools.springFirst = null;
  showToast('Yard direset.');
}

const hudHooks = {
  onTool(id) {
    state.tool = id;
    tools.tool = id;
    tools.springFirst = null;
  },
  onMaterial(id) {
    state.material = id;
    tools.material = id;
  },
  onGravity(value) {
    world.gravity = value;
  },
  onWind(value) {
    world.wind = value;
  },
  onPause() {
    state.paused = !state.paused;
  },
  onDrive() {
    world.cartDrive = !world.cartDrive;
    showToast(world.cartDrive ? 'Cart melaju!' : 'Cart berhenti.');
  },
  onReset() {
    resetWorld();
  },
  onClear() {
    clearPlayerParts(world);
    showToast('Bagian buatanmu dibersihkan.');
  },
  onToggleSound() {
    sound.ensure();
    state.muted = sound.toggleMuted();
  },
};

initHud(world, hudHooks);
document.getElementById('gravity-slider').value = String(DEFAULT_GRAVITY);
document.getElementById('wind-slider').value = String(DEFAULT_WIND);

const tools = createTools(canvas, world, {
  onPlace() {
    sound.ensure();
    sound.place();
  },
  onBoom() {
    sound.ensure();
    sound.boom();
  },
  onErase() {
    sound.erase();
  },
  onLink() {
    sound.ensure();
    sound.link();
  },
  onPin() {
    sound.ensure();
    sound.pin();
  },
  onTool(id) {
    state.tool = id;
  },
  onPause() {
    state.paused = !state.paused;
  },
  onDrive() {
    world.cartDrive = !world.cartDrive;
    showToast(world.cartDrive ? 'Cart melaju!' : 'Cart berhenti.');
  },
  onReset() {
    resetWorld();
  },
  onClear() {
    clearPlayerParts(world);
    showToast('Bagian buatanmu dibersihkan.');
  },
  onToggleSound() {
    sound.ensure();
    state.muted = sound.toggleMuted();
  },
});

window.addEventListener('pointerdown', () => sound.ensure(), { once: true });

function celebrate() {
  const status = challengeStatus(world);
  const names = {
    tower: 'Topple the Tower selesai! +250',
    star: 'Star in the Basket selesai! +250',
    bridge: 'Bridge the Gap selesai! +250',
  };
  if (status.towerDone && !doneSeen.tower) {
    doneSeen.tower = true;
    sound.chime();
    showToast(names.tower);
  }
  if (status.star && !doneSeen.star) {
    doneSeen.star = true;
    sound.chime();
    showToast(names.star);
  }
  if (status.bridge && !doneSeen.bridge) {
    doneSeen.bridge = true;
    sound.chime();
    showToast(names.bridge);
  }
}

function frame() {
  if (!state.paused) {
    stepWorld(world, 1);
    if (world.lastImpact > 220) {
      sound.thud(Math.min(1, world.lastImpact / 800));
    }
    celebrate();
  }
  drawWorld(ctx, world, {
    ghost: tools.ghost(),
    springFrom: tools.springFrom(),
  });
  updateHud(world, state);
}

// The demo shots run synchronously and freeze: the same URL always
// shows the same frame, which is what the screenshots are taken from.
if (shot) {
  runShot(world, shot);
  celebrate();
  drawWorld(ctx, world, { ghost: null, springFrom: null });
  updateHud(world, state);
} else {
  // Fixed-step loop: the simulation advances in 1/120 s slices, never
  // in frame-sized gulps, so play stays deterministic.
  let last = performance.now();
  let debt = 0;
  const maxSteps = 8;
  const tick = (now) => {
    debt += Math.min(100, now - last) / 1000;
    last = now;
    let steps = 0;
    while (debt >= DT && steps < maxSteps) {
      frame();
      debt -= DT;
      steps++;
    }
    if (steps === maxSteps) debt = 0;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
