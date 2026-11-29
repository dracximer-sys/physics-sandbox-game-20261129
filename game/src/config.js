// GRAVITY YARD — world constants, materials, tools and challenges.
// One job: every number the engine, the scene and the HUD agree on.

export const WORLD_WIDTH = 1280;
export const WORLD_HEIGHT = 720;
export const GROUND_TOP = 620;
export const GAP_START = 600;
export const GAP_END = 760;
export const STEP_HZ = 120;
export const DT = 1 / STEP_HZ;
export const DEFAULT_SEED = 7;
export const DEFAULT_GRAVITY = 900;
export const DEFAULT_WIND = 0;

// Challenge targets.
export const CART_GOAL_X = 904;
export const TOWER_TOPPLE = 0.6;
export const TOWER_CRATE = 46;
export const TOWER_FRICTION = 0.3;

// Materials: density (mass per px^2), friction, restitution, colours.
export const MATERIALS = {
  wood: {
    density: 0.5, friction: 0.3, restitution: 0.15,
    fill: '#b07a3f', edge: '#7a4f22', name: 'Kayu',
  },
  steel: {
    density: 7.8, friction: 0.4, restitution: 0.35,
    fill: '#9aa7b5', edge: '#5d6b7a', name: 'Baja',
  },
  rubber: {
    density: 1.2, friction: 0.9, restitution: 0.75,
    fill: '#3a3f4a', edge: '#171a20', name: 'Karet',
  },
  // Cart tyres: same grip as rubber, but they must NOT bounce —
  // a bouncy tyre plus a stiff axle pin turns the cart into a pogo
  // stick (verified in the smoke test: the cart jumped 100 px).
  tire: {
    density: 1.2, friction: 0.9, restitution: 0.05,
    fill: '#3a3f4a', edge: '#171a20', name: 'Ban',
  },
  star: {
    density: 1.0, friction: 0.4, restitution: 0.4,
    fill: '#ffd94a', edge: '#a67c00', name: 'Bintang',
  },
};

// The nine tools on the toolbar, in order, with their hotkeys.
export const TOOLS = [
  { id: 'grab', key: '1', name: 'Grab' },
  { id: 'ball', key: '2', name: 'Ball' },
  { id: 'crate', key: '3', name: 'Crate' },
  { id: 'plank', key: '4', name: 'Plank' },
  { id: 'wheel', key: '5', name: 'Wheel' },
  { id: 'spring', key: '6', name: 'Spring' },
  { id: 'pin', key: '7', name: 'Pin' },
  { id: 'boom', key: '8', name: 'Boom' },
  { id: 'erase', key: '9', name: 'Erase' },
];

// The three challenges and what each one pays.
export const CHALLENGES = [
  {
    id: 'tower',
    name: 'Topple the Tower',
    hint: 'Runtuhkan menara 60% dengan wrecking ball',
    reward: 250,
  },
  {
    id: 'star',
    name: 'Star in the Basket',
    hint: 'Masukkan bintang emas ke keranjang kanan',
    reward: 250,
  },
  {
    id: 'bridge',
    name: 'Bridge the Gap',
    hint: 'Jembatani gap lalu lalui dengan cart',
    reward: 250,
  },
];

// Junkyard dusk palette, used by the renderer.
export const PALETTE = {
  skyTop: '#141a2e',
  skyBottom: '#4a2f45',
  sun: '#ffb347',
  farCrane: '#232a3d',
  fence: '#2c3247',
  ground: '#4a4238',
  groundEdge: '#6b5d4a',
  pit: '#0b0d14',
  hazard: '#e8b93a',
  concrete: '#7d7468',
  crane: '#d99a26',
  craneDark: '#8a5f14',
  basket: '#c25b4a',
  shelf: '#5d5347',
  ghost: 'rgba(255, 255, 255, 0.35)',
};
