// Gol Kilat — effects. Canvas 2D particles only: confetti bursts for goals,
// sparks off the woodwork, and a short screen shake for power shots and
// goals. Every particle is spawned from the seeded RNG, so a staged
// screenshot replays the same burst every time. No library, no images.
import { VIEW } from './config.js';

export function createEffects() {
  return {
    particles: [],
    shake: 0,
    flash: 0,
    // Crowd excitement 0..1, decays back to calm.
    crowd: 0,
  };
}

const CONFETTI_COLOURS = ['#fbbf24', '#f87171', '#60a5fa', '#34d399', '#f472b6', '#ffffff'];

// A goal burst: rotating paper rectangles with gravity and air drag, the way
// confetti reads as confetti.
export function burstConfetti(fx, rng, x, y, count) {
  for (let i = 0; i < count; i += 1) {
    const angle = rng.next() * Math.PI * 2;
    const speed = 180 + rng.next() * 420;
    fx.particles.push({
      kind: 'confetti',
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 220,
      rot: rng.next() * Math.PI * 2,
      vr: (rng.next() - 0.5) * 14,
      size: 5 + rng.next() * 6,
      colour: CONFETTI_COLOURS[Math.floor(rng.next() * CONFETTI_COLOURS.length)],
      life: 1,
      decay: 0.45 + rng.next() * 0.35,
    });
  }
  fx.crowd = 1;
}

// Sparks off a post: short-lived, fast-fading, additive-looking dots.
export function burstSparks(fx, rng, x, y) {
  for (let i = 0; i < 18; i += 1) {
    const angle = rng.next() * Math.PI * 2;
    const speed = 120 + rng.next() * 260;
    fx.particles.push({
      kind: 'spark',
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      rot: 0,
      vr: 0,
      size: 2 + rng.next() * 3,
      colour: '#fef08a',
      life: 1,
      decay: 2.2 + rng.next(),
    });
  }
}

export function addShake(fx, amount) {
  fx.shake = Math.max(fx.shake, amount);
}

export function addFlash(fx, amount) {
  fx.flash = Math.max(fx.flash, amount);
}

export function stepEffects(fx, dt) {
  for (const p of fx.particles) {
    if (p.kind === 'confetti') {
      p.vy += 520 * dt;
      p.vx *= Math.exp(-1.4 * dt);
      p.vy *= Math.exp(-0.4 * dt);
      p.rot += p.vr * dt;
    } else {
      p.vx *= Math.exp(-2.4 * dt);
      p.vy *= Math.exp(-2.4 * dt);
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= p.decay * dt;
  }
  fx.particles = fx.particles.filter((p) => p.life > 0 && p.y < VIEW.height + 40);
  if (fx.shake > 0) fx.shake = Math.max(0, fx.shake - dt * 26);
  if (fx.flash > 0) fx.flash = Math.max(0, fx.flash - dt * 2.2);
  if (fx.crowd > 0) fx.crowd = Math.max(0, fx.crowd - dt * 0.25);
}

// The shake offset for this frame. A spring-free decay keeps it short and
// interruptible: it never outlives the moment that caused it.
export function shakeOffset(fx, rng) {
  if (fx.shake <= 0.2) return { x: 0, y: 0 };
  const s = fx.shake;
  return { x: (rng.next() - 0.5) * s, y: (rng.next() - 0.5) * s };
}

export function drawEffects(ctx, fx) {
  for (const p of fx.particles) {
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
    ctx.fillStyle = p.colour;
    if (p.kind === 'confetti') {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      ctx.restore();
    } else {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  if (fx.flash > 0) {
    ctx.fillStyle = `rgba(255,255,255,${(fx.flash * 0.28).toFixed(3)})`;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }
}
