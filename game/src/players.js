// Gol Kilat — players. One player is a circle with a role, a velocity, a
// stamina bar and a short memory of what it just did. Movement is
// acceleration toward a target velocity (so a player answers on the same
// frame the key is pressed, then eases up to speed), sprint drains stamina,
// a tackle is a short lunge with a cooldown, and a shot or a pass only fires
// when the player actually has the ball.
import { BALL, PITCH, PLAYER } from './config.js';
import { kickBall, passBall } from './ball.js';

// Roles, in formation order. A 5v5 side is one goalkeeper, two defenders,
// one midfielder and one striker.
export const ROLES = ['GK', 'DF', 'DF', 'MF', 'ST'];

export function createPlayer(team, index, x, y) {
  return {
    team, // 0 = home (left), 1 = away (right)
    index,
    role: ROLES[index],
    name: '',
    x,
    y,
    vx: 0,
    vy: 0,
    // Facing angle, radians. The shot and the pass go where the player faces.
    angle: team === 0 ? 0 : Math.PI,
    radius: PLAYER.radius,
    stamina: 1,
    sprinting: false,
    tackleTimer: 0,
    tackleCooldown: 0,
    // Fouls this player has committed; two earns a yellow card.
    fouls: 0,
    carded: false,
    // Seconds since this player last touched the ball.
    touchTimer: 99,
    // Dive animation timer (goalkeeper only).
    diveTimer: 0,
    diveAngle: 0,
    // Celebration timer after scoring.
    celebrateTimer: 0,
  };
}

// The kick-off formation for one side, facing the other goal. `team` 0 attacks
// right, team 1 attacks left.
export function formationSpots(team) {
  const left = PITCH.left;
  const right = PITCH.right;
  const mid = PITCH.midY;
  const attack = team === 0 ? 1 : -1;
  const base = team === 0 ? left : right;
  const dir = team === 0 ? 1 : -1;
  void attack;
  return [
    { x: base + dir * 42, y: mid }, // GK
    { x: base + dir * 250, y: mid - 130 }, // DF
    { x: base + dir * 250, y: mid + 130 }, // DF
    { x: base + dir * 430, y: mid }, // MF
    { x: base + dir * 620, y: mid }, // ST
  ];
}

// How close the ball must be for this player to own it.
export function hasBall(player, ball) {
  const dx = ball.x - player.x;
  const dy = ball.y - player.y;
  return Math.hypot(dx, dy) < player.radius + ball.radius + 6;
}

function clampToPitch(player) {
  const r = player.radius;
  player.x = Math.min(PITCH.right - r, Math.max(PITCH.left + r, player.x));
  player.y = Math.min(PITCH.bottom - r, Math.max(PITCH.top + r, player.y));
}

// Move a player toward a desired velocity for one fixed step. Sprint costs
// stamina; without it the player tops out at the jogging speed.
export function movePlayer(player, dt, wishX, wishY, wantSprint) {
  const wishLen = Math.hypot(wishX, wishY);
  let speed = PLAYER.maxSpeed;
  player.sprinting = false;
  if (wantSprint && wishLen > 0.01 && player.stamina > 0.05) {
    speed = PLAYER.sprintMaxSpeed;
    player.sprinting = true;
    player.stamina = Math.max(0, player.stamina - PLAYER.sprintDrainPerSecond * dt);
  } else {
    player.stamina = Math.min(1, player.stamina + PLAYER.sprintRegenPerSecond * dt);
  }
  const tx = wishLen > 0.01 ? (wishX / wishLen) * speed : 0;
  const ty = wishLen > 0.01 ? (wishY / wishLen) * speed : 0;
  const blend = 1 - Math.exp(-14 * dt);
  player.vx += (tx - player.vx) * blend;
  player.vy += (ty - player.vy) * blend;
  player.x += player.vx * dt;
  player.y += player.vy * dt;
  if (wishLen > 0.01) player.angle = Math.atan2(wishY, wishX);
  clampToPitch(player);
  if (player.tackleTimer > 0) player.tackleTimer -= dt;
  if (player.tackleCooldown > 0) player.tackleCooldown -= dt;
  if (player.diveTimer > 0) player.diveTimer -= dt;
  if (player.celebrateTimer > 0) player.celebrateTimer -= dt;
  player.touchTimer += dt;
}

// A tackle: a short lunge toward the ball. Returns 'clean' when the ball was
// won, 'foul' when an opponent was hit without the ball, 'miss' otherwise.
// The caller decides the free kick and the card. Shielding: a tackler
// chasing from directly behind the carrier cannot win the ball cleanly
// unless it is right on top of it — the carrier's body is between the
// tackler and the ball. A tackler meeting the carrier head-on wins it.
export function tackle(player, ball, opponents, dt) {
  if (player.tackleCooldown > 0 || player.tackleTimer > 0) return 'none';
  player.tackleCooldown = PLAYER.tackleCooldownSeconds;
  player.tackleTimer = 0.22;
  const angle = Math.atan2(ball.y - player.y, ball.x - player.x);
  player.vx = Math.cos(angle) * PLAYER.tackleLungeSpeed;
  player.vy = Math.sin(angle) * PLAYER.tackleLungeSpeed;
  const ballDist = Math.hypot(ball.x - player.x, ball.y - player.y);
  if (ballDist < player.radius + ball.radius + PLAYER.tackleReach) {
    // Find the carrier: the opponent closest to the ball.
    let carrier = null;
    let bestD = Infinity;
    for (const opp of opponents) {
      const d = Math.hypot(opp.x - ball.x, opp.y - ball.y);
      if (d < bestD) {
        bestD = d;
        carrier = opp;
      }
    }
    if (carrier && hasBall(carrier, ball)) {
      const carrierSpeed = Math.hypot(carrier.vx, carrier.vy);
      if (carrierSpeed > 60) {
        const chaseX = carrier.x - player.x;
        const chaseY = carrier.y - player.y;
        const chaseLen = Math.hypot(chaseX, chaseY) || 1;
        // Dot > 0: the tackler is behind the carrier, running the same way.
        const dot = (chaseX / chaseLen) * (carrier.vx / carrierSpeed)
          + (chaseY / chaseLen) * (carrier.vy / carrierSpeed);
        if (dot > 0.3 && ballDist > player.radius + ball.radius + 6) return 'miss';
      }
    }
    // Clean: pop the ball loose toward the tackle direction.
    const pop = Math.atan2(ball.y - player.y, ball.x - player.x);
    ball.vx = Math.cos(pop) * 380;
    ball.vy = Math.sin(pop) * 380;
    ball.lastTouch = { team: player.team, player: player.index };
    player.touchTimer = 0;
    return 'clean';
  }
  for (const opp of opponents) {
    const d = Math.hypot(opp.x - player.x, opp.y - player.y);
    if (d < player.radius + opp.radius + 8) {
      opp.vx += Math.cos(angle) * 180;
      opp.vy += Math.sin(angle) * 180;
      return 'foul';
    }
  }
  void dt;
  return 'miss';
}

// Shoot toward `angle` with charge 0..1. `power` marks a Power Shot.
export function shoot(player, ball, angle, charge, power) {
  kickBall(ball, angle, charge, power);
  ball.lastTouch = { team: player.team, player: player.index };
  player.touchTimer = 0;
}

// Pass toward `angle`. The receiver is chosen by the caller.
export function pass(player, ball, angle) {
  passBall(ball, angle, 0);
  ball.lastTouch = { team: player.team, player: player.index };
  player.touchTimer = 0;
}

// The ball meets a player: a soft dribble touch. A moving player nudges the
// ball along; a still player traps it. Called for the closest player only,
// so the ball never sticks to two players at once.
export function touchBall(player, ball, dt) {
  const dx = ball.x - player.x;
  const dy = ball.y - player.y;
  const dist = Math.hypot(dx, dy);
  const min = player.radius + ball.radius;
  if (dist >= min || dist === 0) return false;
  const nx = dx / dist;
  const ny = dy / dist;
  // Push the ball out of the overlap first.
  ball.x = player.x + nx * min;
  ball.y = player.y + ny * min;
  const speed = Math.hypot(player.vx, player.vy);
  const along = ball.vx * nx + ball.vy * ny;
  const push = Math.max(0, speed * 0.85 - along);
  ball.vx += nx * push;
  ball.vy += ny * push;
  // A slow ball at a slow player's feet is trapped into a dribble.
  if (Math.hypot(ball.vx, ball.vy) < BALL.dribbleSpeed && speed < 140) {
    ball.vx = player.vx * 0.9;
    ball.vy = player.vy * 0.9;
  }
  ball.lastTouch = { team: player.team, player: player.index };
  player.touchTimer = 0;
  void dt;
  return true;
}

// Keep two players from standing inside each other.
export function separatePlayers(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const min = a.radius + b.radius - 2;
  if (dist >= min || dist === 0) return;
  const nx = dx / dist;
  const ny = dy / dist;
  const push = (min - dist) / 2;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;
}
