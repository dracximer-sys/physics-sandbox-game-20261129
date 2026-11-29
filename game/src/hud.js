// GRAVITY YARD — the DOM HUD: score, challenges, toolbar, materials,
// sliders and buttons. One job: the page chrome around the canvas.
// The canvas draws the yard; this file draws the interface.

import { TOOLS, MATERIALS, CHALLENGES, CART_GOAL_X } from './config.js';
import { challengeStatus } from './world.js';

function el(id) {
  return document.getElementById(id);
}

function button(label, title, onClick) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = label;
  if (title) b.title = title;
  b.addEventListener('click', onClick);
  return b;
}

/**
 * Build the HUD once. `hooks` is what the game does when the player
 * touches a control: onTool, onMaterial, onGravity, onWind, onDrive,
 * onPause, onReset, onClear, onToggleSound.
 */
export function initHud(world, hooks) {
  // Toolbar: the nine tools, in order, with their hotkeys.
  const toolbar = el('toolbar');
  toolbar.innerHTML = '';
  for (const tool of TOOLS) {
    const b = button(
      `${tool.name}`,
      `${tool.name} (tombol ${tool.key})`,
      () => hooks.onTool(tool.id),
    );
    b.dataset.tool = tool.id;
    b.dataset.key = tool.key;
    toolbar.appendChild(b);
  }

  // Materials: wood, steel, rubber, star.
  const materials = el('materials');
  materials.innerHTML = '';
  for (const [id, mat] of Object.entries(MATERIALS)) {
    const b = button(mat.name, `Material ${mat.name}`, () => hooks.onMaterial(id));
    b.dataset.material = id;
    b.style.setProperty('--swatch', mat.fill);
    materials.appendChild(b);
  }

  // Challenge list.
  const list = el('challenge-list');
  list.innerHTML = '';
  for (const challenge of CHALLENGES) {
    const item = document.createElement('div');
    item.className = 'challenge';
    item.id = `challenge-${challenge.id}`;
    item.innerHTML =
      `<div class="challenge-name">${challenge.name}</div>` +
      `<div class="challenge-hint">${challenge.hint}</div>` +
      `<div class="challenge-bar"><div class="challenge-fill"></div></div>` +
      `<div class="challenge-progress"></div>`;
    list.appendChild(item);
  }

  // Sliders.
  const gravity = el('gravity-slider');
  gravity.addEventListener('input', () => hooks.onGravity(Number(gravity.value)));
  const wind = el('wind-slider');
  wind.addEventListener('input', () => hooks.onWind(Number(wind.value)));

  // Buttons.
  el('btn-drive').addEventListener('click', hooks.onDrive);
  el('btn-pause').addEventListener('click', hooks.onPause);
  el('btn-reset').addEventListener('click', hooks.onReset);
  el('btn-clear').addEventListener('click', hooks.onClear);
  el('btn-sound').addEventListener('click', hooks.onToggleSound);
}

/** Refresh every number and bar from the world. Call once a frame. */
export function updateHud(world, state) {
  el('score-value').textContent = String(world.score);
  el('placed-value').textContent = String(world.placed);
  el('gravity-value').textContent = `${Math.round(world.gravity)} px/s²`;
  el('wind-value').textContent = `${Math.round(world.wind)} px/s²`;
  el('btn-drive').textContent = world.cartDrive ? '■ Berhenti' : '▶ Drive';
  el('btn-pause').textContent = state.paused ? '▶ Lanjut' : '⏸ Jeda';
  el('btn-sound').textContent = state.muted ? '🔇 Suara Mati' : '🔊 Suara';

  for (const b of document.querySelectorAll('#toolbar button')) {
    b.classList.toggle('active', b.dataset.tool === state.tool);
  }
  for (const b of document.querySelectorAll('#materials button')) {
    b.classList.toggle('active', b.dataset.material === state.material);
  }

  const status = challengeStatus(world);
  const rows = {
    tower: {
      pct: Math.round(status.tower * 100),
      text: status.towerDone
        ? 'Selesai! +250'
        : `Menara runtuh ${Math.round(status.tower * 100)}% (target 60%)`,
      done: status.towerDone,
    },
    star: {
      pct: status.star ? 100 : 0,
      text: status.star ? 'Selesai! +250' : 'Bintang belum masuk keranjang',
      done: status.star,
    },
    bridge: {
      pct: Math.min(100, Math.round((status.cartX / CART_GOAL_X) * 100)),
      text: status.bridge
        ? 'Selesai! +250'
        : `Cart di x=${Math.round(status.cartX)} (target ${CART_GOAL_X})`,
      done: status.bridge,
    },
  };
  for (const [id, row] of Object.entries(rows)) {
    const item = el(`challenge-${id}`);
    if (!item) continue;
    item.classList.toggle('done', row.done);
    item.querySelector('.challenge-fill').style.width = `${row.pct}%`;
    item.querySelector('.challenge-progress').textContent = row.text;
  }
}

/** A short toast line under the toolbar ("Jembatan selesai! +250"). */
export function showToast(message) {
  const toast = el('toast');
  toast.textContent = message;
  toast.classList.add('show');
  window.clearTimeout(showToast.timer);
  showToast.timer = window.setTimeout(() => toast.classList.remove('show'), 2600);
}
