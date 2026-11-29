// GRAVITY YARD — seeded random numbers.
// One job: every "random" choice in the game, reproducible from a seed.
// The game never calls Math.random or Date.now; this is the only source
// of chance, so the same seed always plays the same yard.

/** A mulberry32 generator: small, fast, deterministic across engines. */
export function makeRng(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A float in [low, high). */
export function rngRange(rng, low, high) {
  return low + rng() * (high - low);
}

/** An integer in [low, high] inclusive. */
export function rngInt(rng, low, high) {
  return low + Math.floor(rng() * (high - low + 1));
}

/** One element of an array, picked by the generator. */
export function rngPick(rng, items) {
  return items[Math.floor(rng() * items.length)];
}

/** A shuffled copy of an array (Fisher-Yates, driven by the generator). */
export function rngShuffle(rng, items) {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}
