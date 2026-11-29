// GRAVITY YARD — the world: the junkyard scene, the three challenges,
// scoring, particles, and the scripted demo modes (?shot=).
// Pure logic: no DOM, no canvas, so the headless smoke test can import it.

import {
  WORLD_WIDTH,
  GROUND_TOP,
  GAP_START,
  GAP_END,
  DT,
  DEFAULT_SEED,
  DEFAULT_GRAVITY,
  DEFAULT_WIND,
  CART_GOAL_X,
  TOWER_TOPPLE,
  TOWER_CRATE,
  MATERIALS,
} from './config.js';
import { makeRng, rngRange } from './rng.js';
import {
  makeBody,
  detectContacts,
  integrateBodies,
  solveStep,
  makeSpring,
  makePin,
  applyExplosion,
  localToWorld,
  pointInBody,
} from './physics.js';

const CRANE_PIVOT = { x: 330, y: 120 };
const CHAIN_REST = 410;
const BASKET = { x0: 1112, x1: 1188, y0: 540, y1: 600 };
const MOTOR_TARGET = 9; // wheel rad/s: about 160 px/s of cart travel
const MOTOR_GAIN = 6000000; // must overpower friction's angular kick (~0.7 rad/s/step at full grip)
const MOTOR_MAX = 40000000;

function staticBox(world, x, y, w, h, label) {
  const body = makeBody({
    kind: 'box', x, y, w, h, isStatic: true,
    material: { density: 0, friction: 0.8, restitution: 0.1 },
    materialName: 'concrete', label,
  });
  world.bodies.push(body);
  return body;
}

function towerCrate(world, x, y) {
  const body = makeBody({
    kind: 'box', x, y, w: TOWER_CRATE, h: TOWER_CRATE,
    material: MATERIALS.wood, materialName: 'wood',
    label: 'tower', data: { tower: true, homeX: x, homeY: y },
  });
  world.bodies.push(body);
  world.tower.push(body);
  return body;
}

function buildGround(world) {
  // Left slab, the gap, the right slab. Slabs run past the canvas edge.
  staticBox(world, 200, GROUND_TOP + 50, 800, 100, 'ground-left');
  staticBox(world, 1120, GROUND_TOP + 50, 720, 100, 'ground-right');
  // Abutments: little concrete feet the bridge planks rest on, their tops
  // 14 px below the ground so a 14 px plank sits flush with the ground.
  staticBox(world, 590, 677, 20, 86, 'abutment-left');
  staticBox(world, 770, 677, 20, 86, 'abutment-right');
}

function buildTower(world) {
  const rows = [
    { y: 597, xs: [170, 218, 266] },
    { y: 550.5, xs: [170, 218, 266] },
    { y: 504, xs: [194, 242] },
  ];
  for (const row of rows) {
    for (const x of row.xs) towerCrate(world, x, row.y);
  }
}

function buildCrane(world) {
  // The mast is scenery: the renderer draws it at fixed coordinates
  // (drawCrane), so it must NOT be a physics body — a solid mast at
  // x 318-342 would block the wrecking ball's swing straight into the
  // tower. The chain anchors to a tiny static point at the pivot
  // instead; the ball swings at radius 410 around it and never comes
  // near the anchor.
  const anchor = makeBody({
    kind: 'circle', x: CRANE_PIVOT.x, y: CRANE_PIVOT.y, radius: 2,
    isStatic: true,
    material: { density: 0, friction: 0, restitution: 0 },
    materialName: 'steel', label: 'crane-mast',
  });
  world.bodies.push(anchor);
  const ball = makeBody({
    kind: 'circle', x: CRANE_PIVOT.x, y: CRANE_PIVOT.y + CHAIN_REST,
    radius: 30, material: MATERIALS.steel, materialName: 'steel',
    label: 'wrecker', data: { wrecker: true, protected: true },
  });
  world.bodies.push(ball);
  world.wrecker = ball;
  // The chain: a one-sided spring, taut only when stretched — a chain
  // can pull the ball, never push it.
  const chain = makeSpring(anchor, ball, 0, 0, 0, 0, CHAIN_REST, true);
  world.joints.push(chain);
  world.chain = chain;
}

function buildStar(world) {
  staticBox(world, 485, 410, 110, 20, 'shelf');
  const star = makeBody({
    kind: 'circle', x: 485, y: 380, radius: 20,
    material: MATERIALS.star, materialName: 'star',
    label: 'star', data: { star: true, protected: true },
  });
  world.bodies.push(star);
  world.star = star;
}

function buildBasket(world) {
  staticBox(world, 1150, 610, 100, 20, 'basket-floor');
  staticBox(world, 1106, 570, 12, 60, 'basket-left');
  staticBox(world, 1194, 570, 12, 60, 'basket-right');
}

function buildCart(world) {
  // The axle anchors sit 30 px below the chassis centre — exactly one
  // wheel radius below the chassis floor — so each wheel's top only
  // touches the chassis bottom instead of overlapping it by 18 px.
  // Overlapping wheel/chassis bodies made the contact solver shove the
  // chassis up and spin the wheels backwards (verified: the cart
  // jumped ~100 px and drove backwards before this fix).
  const chassis = makeBody({
    kind: 'box', x: 480, y: 572, w: 90, h: 24,
    material: MATERIALS.wood, materialName: 'wood',
    label: 'cart', data: { cart: true, protected: true },
  });
  const wheelL = makeBody({
    kind: 'circle', x: 448, y: 602, radius: 18,
    material: MATERIALS.tire, materialName: 'tire',
    label: 'wheel', data: { cart: true, protected: true },
  });
  const wheelR = makeBody({
    kind: 'circle', x: 512, y: 602, radius: 18,
    material: MATERIALS.tire, materialName: 'tire',
    label: 'wheel', data: { cart: true, protected: true },
  });
  world.bodies.push(chassis, wheelL, wheelR);
  // Axles: the wheel centres are pinned to the chassis, free to spin.
  world.joints.push(makePin(chassis, wheelL, -32, 30, 0, 0, 'axle'));
  world.joints.push(makePin(chassis, wheelR, 32, 30, 0, 0, 'axle'));
  world.cart = { chassis, wheelL, wheelR };
}

/** A fresh world: the whole yard, built from the seed. */
export function createWorld(seed) {
  const world = {
    seed: seed === undefined ? DEFAULT_SEED : seed,
    rng: makeRng(seed === undefined ? DEFAULT_SEED : seed),
    bodies: [],
    joints: [],
    particles: [],
    tower: [],
    playerBodies: [],
    score: 0,
    placed: 0,
    time: 0,
    gravity: DEFAULT_GRAVITY,
    wind: DEFAULT_WIND,
    cartDrive: false,
    lastImpact: 0,
    knocked: new Set(),
    done: { tower: false, star: false, bridge: false },
    wrecker: null,
    chain: null,
    star: null,
    cart: null,
    flash: 0,
  };
  buildGround(world);
  buildTower(world);
  buildCrane(world);
  buildStar(world);
  buildBasket(world);
  buildCart(world);
  return world;
}

// ---------------------------------------------------------------- spawning

function notePlaced(world, body) {
  world.playerBodies.push(body);
  world.placed++;
  world.score += 5;
}

export function spawnBall(world, x, y, materialName, radius) {
  const material = MATERIALS[materialName] || MATERIALS.wood;
  const body = makeBody({
    kind: 'circle', x, y, radius: radius || 22,
    material, materialName, label: 'ball',
  });
  world.bodies.push(body);
  notePlaced(world, body);
  return body;
}

export function spawnCrate(world, x, y, materialName, size) {
  const material = MATERIALS[materialName] || MATERIALS.wood;
  const body = makeBody({
    kind: 'box', x, y, w: size || TOWER_CRATE, h: size || TOWER_CRATE,
    material, materialName, label: 'crate',
  });
  world.bodies.push(body);
  notePlaced(world, body);
  return body;
}

export function spawnPlank(world, x, y, materialName, length, angle) {
  const material = MATERIALS[materialName] || MATERIALS.wood;
  const body = makeBody({
    kind: 'box', x, y, angle: angle || 0, w: length || 120, h: 14,
    material, materialName, label: 'plank',
  });
  world.bodies.push(body);
  notePlaced(world, body);
  return body;
}

export function spawnWheel(world, x, y, materialName, radius) {
  const material = MATERIALS[materialName] || MATERIALS.rubber;
  const body = makeBody({
    kind: 'circle', x, y, radius: radius || 20,
    material, materialName, label: 'wheel',
  });
  world.bodies.push(body);
  notePlaced(world, body);
  return body;
}

/** A two-sided spring between two body points; rest is their distance now. */
export function addSpringBetween(world, a, ax, ay, b, bx, by) {
  const pa = localToWorld(a, ax, ay);
  const pb = localToWorld(b, bx, by);
  const dx = pb.x - pa.x;
  const dy = pb.y - pa.y;
  const rest = Math.max(40, Math.sqrt(dx * dx + dy * dy));
  const joint = makeSpring(a, b, ax, ay, bx, by, rest, false);
  world.joints.push(joint);
  return joint;
}

/** Pin a body point to a fixed world point (a bolt into the yard). */
export function addPinAt(world, body, worldX, worldY) {
  const c = Math.cos(-body.angle);
  const s = Math.sin(-body.angle);
  const dx = worldX - body.x;
  const dy = worldY - body.y;
  const lx = dx * c - dy * s;
  const ly = dx * s + dy * c;
  const joint = makePin(body, null, lx, ly, worldX, worldY, 'pin');
  world.joints.push(joint);
  return joint;
}

/** Remove a dynamic, unprotected body and every joint touching it. */
export function eraseBody(world, body) {
  if (body.isStatic || body.data.protected) return false;
  world.bodies = world.bodies.filter((b) => b !== body);
  world.joints = world.joints.filter((j) => j.a !== body && j.b !== body);
  world.playerBodies = world.playerBodies.filter((b) => b !== body);
  world.tower = world.tower.filter((b) => b !== body);
  return true;
}

/** Remove every player-placed part and its joints. */
export function clearPlayerParts(world) {
  for (const body of world.playerBodies.slice()) eraseBody(world, body);
  world.playerBodies = [];
}

/** The topmost dynamic body under a point, or null. */
export function bodyAt(world, x, y) {
  for (let i = world.bodies.length - 1; i >= 0; i--) {
    const body = world.bodies[i];
    if (!body.isStatic && pointInBody(body, x, y)) return body;
  }
  return null;
}

/** An explosion at a point: kick bodies, throw sparks, flash the sky. */
export function explode(world, x, y) {
  applyExplosion(world.bodies, x, y, 260, 400);
  for (let i = 0; i < 26; i++) {
    const angle = rngRange(world.rng, 0, Math.PI * 2);
    const speed = rngRange(world.rng, 120, 520);
    world.particles.push({
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 160,
      life: rngRange(world.rng, 0.4, 0.9),
      maxLife: 0.9,
      size: rngRange(world.rng, 2, 5),
      color: ['#ffb347', '#ff7a3c', '#e8b93a', '#8a8f98'][i % 4],
    });
  }
  world.flash = 0.25;
  return true;
}

// ---------------------------------------------------------------- challenges

/** Fraction of tower crates knocked from their starting spot (0..1). */
export function towerCollapseRatio(world) {
  if (world.tower.length === 0) return 1;
  let displaced = 0;
  for (const crate of world.tower) {
    const dx = crate.x - crate.data.homeX;
    const dy = crate.y - crate.data.homeY;
    if (Math.sqrt(dx * dx + dy * dy) > 40 || Math.abs(crate.angle) > 0.5) displaced++;
  }
  return displaced / world.tower.length;
}

/** Whether the star rests inside the basket. */
export function starInBasket(world) {
  const s = world.star;
  return (
    s.x >= BASKET.x0 && s.x <= BASKET.x1 && s.y >= BASKET.y0 && s.y <= BASKET.y1
  );
}

/** Progress on all three challenges, for the HUD and the smoke test. */
export function challengeStatus(world) {
  const tower = towerCollapseRatio(world);
  return {
    tower,
    towerDone: tower >= TOWER_TOPPLE,
    star: starInBasket(world),
    bridge: world.cart.chassis.x >= CART_GOAL_X,
    cartX: world.cart.chassis.x,
  };
}

function scoreStep(world) {
  for (const crate of world.tower) {
    const dx = crate.x - crate.data.homeX;
    const dy = crate.y - crate.data.homeY;
    const gone =
      Math.sqrt(dx * dx + dy * dy) > 40 || Math.abs(crate.angle) > 0.5;
    if (gone && !world.knocked.has(crate.id)) {
      world.knocked.add(crate.id);
      world.score += 20;
    }
  }
  const status = challengeStatus(world);
  if (status.towerDone && !world.done.tower) {
    world.done.tower = true;
    world.score += 250;
  }
  if (status.star && !world.done.star) {
    world.done.star = true;
    world.score += 250;
  }
  if (status.bridge && !world.done.bridge) {
    world.done.bridge = true;
    world.score += 250;
  }
}

// ---------------------------------------------------------------- stepping

function driveCart(world) {
  if (!world.cartDrive) return;
  for (const wheel of [world.cart.wheelL, world.cart.wheelR]) {
    const torque = Math.max(
      -MOTOR_MAX,
      Math.min(MOTOR_MAX, (MOTOR_TARGET - wheel.w) * MOTOR_GAIN),
    );
    wheel.w += torque * wheel.invInertia * DT;
  }
}

function stepParticles(world) {
  for (const p of world.particles) {
    p.vy += 900 * DT;
    p.x += p.vx * DT;
    p.y += p.vy * DT;
    p.life -= DT;
  }
  world.particles = world.particles.filter((p) => p.life > 0);
  if (world.flash > 0) world.flash = Math.max(0, world.flash - DT);
}

/** Advance the world `steps` fixed steps of 1/120 s. */
export function stepWorld(world, steps) {
  for (let i = 0; i < steps; i++) {
    driveCart(world);
    integrateBodies(world.bodies, DT, world.gravity, world.wind);
    const contacts = detectContacts(world.bodies);
    solveStep(world.bodies, contacts, world.joints, DT);
    // Hardest hit this step, for the thud sound (0 when nothing hit).
    world.lastImpact = 0;
    for (const contact of contacts) {
      if (-contact.vn0 > world.lastImpact) world.lastImpact = -contact.vn0;
    }
    stepParticles(world);
    scoreStep(world);
    world.time++;
  }
}

// ---------------------------------------------------------------- determinism

/** A short hash of every body's state, for the determinism check. */
export function hashState(world) {
  let hash = 0x811c9dc5;
  const mix = (n) => {
    const q = Math.round(n * 1000);
    hash ^= q & 0xffff;
    hash = Math.imul(hash, 0x01000193) >>> 0;
    hash ^= (q >> 16) & 0xffff;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  };
  for (const body of world.bodies) {
    mix(body.x);
    mix(body.y);
    mix(body.angle);
    mix(body.vx);
    mix(body.vy);
    mix(body.w);
  }
  return ('0000000' + hash.toString(16)).slice(-8);
}

/** Every body finite and inside a generous yard (the smoke test's bar). */
export function allBodiesSane(world) {
  for (const body of world.bodies) {
    const nums = [body.x, body.y, body.angle, body.vx, body.vy, body.w];
    for (const n of nums) {
      if (!Number.isFinite(n)) return false;
    }
    if (body.x < -400 || body.x > WORLD_WIDTH + 420) return false;
    if (body.y < -400 || body.y > 1000) return false;
  }
  return true;
}

// ---------------------------------------------------------------- demo shots

/**
 * Scripted, seeded scenes for the screenshots. Each one steps the world
 * a fixed number of times and freezes: the same URL always shows the
 * same frame.
 */
export function runShot(world, name) {
  if (name === 'cover') {
    // Wrecker pulled back on a taut chain, let go mid-swing; cart rolling.
    const angle = (-40 * Math.PI) / 180;
    world.wrecker.x = CRANE_PIVOT.x + CHAIN_REST * Math.sin(angle);
    world.wrecker.y = CRANE_PIVOT.y + CHAIN_REST * Math.cos(angle);
    world.wrecker.vx = 0;
    world.wrecker.vy = 0;
    world.cartDrive = true;
    stepWorld(world, 45);
  } else if (name === 'collapse') {
    // The crane's ball, pulled back to +40 deg and released, caught
    // mid-swing as it smashes through the tower.
    const angle = (40 * Math.PI) / 180;
    world.wrecker.x = CRANE_PIVOT.x + CHAIN_REST * Math.sin(angle);
    world.wrecker.y = CRANE_PIVOT.y + CHAIN_REST * Math.cos(angle);
    world.wrecker.vx = 0;
    world.wrecker.vy = 0;
    stepWorld(world, 200);
  } else if (name === 'vehicle') {
    // A bridge already pinned across the gap; the cart halfway over it.
    // The plank spans exactly the gap (160 px), so its top sits flush
    // with the ground and the cart rolls on without a step.
    const plank = spawnPlank(world, 680, 627, 'wood', 160, 0);
    addPinAt(world, plank, 640, 627);
    addPinAt(world, plank, 720, 627);
    world.cartDrive = true;
    stepWorld(world, 200);
  } else if (name === 'build') {
    // Half a bridge pinned level, a crate mid-drop above the gap.
    const plank = spawnPlank(world, 640, 618, 'wood', 120, 0);
    addPinAt(world, plank, 600, 618);
    addPinAt(world, plank, 680, 618);
    spawnCrate(world, 700, 300, 'wood', 46);
    stepWorld(world, 90);
  } else {
    stepWorld(world, 30);
  }
  world.cartDrive = false;
  return world;
}
