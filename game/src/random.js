// Gol Kilat — seeded randomness. Every die roll in the game comes from one
// of these generators, so a match staged from a seed replays frame for frame.
// Nothing in the simulation calls Math.random or Date.now.
export function createRandom(seed) {
  let a = seed >>> 0;
  if (a === 0) a = 0x9e3779b9;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A small bundle of helpers over one generator, so call sites read plainly.
export function makeRng(seed) {
  const next = createRandom(seed);
  return {
    next,
    // Uniform in [min, max).
    range(min, max) {
      return min + next() * (max - min);
    },
    // Integer in [min, max] inclusive.
    int(min, max) {
      return min + Math.floor(next() * (max - min + 1));
    },
    // Pick one element of an array.
    pick(list) {
      return list[Math.floor(next() * list.length)];
    },
    // True with probability p.
    chance(p) {
      return next() < p;
    },
    // Gaussian-ish error in [-1, 1] for aim and AI mistakes.
    error(amount) {
      return (next() + next() + next() - 1.5) * (2 / 3) * amount;
    },
  };
}
