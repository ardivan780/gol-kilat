// Gol Kilat — the AI. Every outfield player has a role, not a crowd: the
// goalkeeper guards the line and dives, defenders hold shape and press,
// the midfielder supports the move, and the striker runs into space and
// shoots when the angle is open. Decisions are re-made only when a reaction
// timer expires, so each difficulty reads differently: Rookie hesitates,
// World Class answers at once. Both goalkeepers run this same code, so a
// save is never a hidden cheat.
import { DIFFICULTY, PITCH } from './config.js';
import { hasBall, movePlayer } from './players.js';

function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
}

function angleTo(from, to) {
  return Math.atan2(to.y - from.y, to.x - from.x);
}

function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

// Where a defender stands when it is not pressing: between the ball and its
// own goal, a step up the pitch from the goal line.
function holdSpot(player, ctx) {
  const t = 0.42;
  return {
    x: ctx.ownGoalX + (ctx.ball.x - ctx.ownGoalX) * t + (player.index - 1.5) * 46,
    y: PITCH.midY + (ctx.ball.y - PITCH.midY) * 0.55 + (player.index % 2 === 0 ? -58 : 58),
  };
}

// The closest mate to the ball presses it; everyone else holds shape.
function isClosestToBall(player, mates, ball) {
  let best = player;
  let bestD = dist(player, ball);
  for (const mate of mates) {
    const d = dist(mate, ball);
    if (d < bestD) {
      bestD = d;
      best = mate;
    }
  }
  return best === player;
}

// Is the goal open from here? The shooter aims for a corner — the far post
// or the near post — never straight at the keeper. The keeper's position
// decides: a corner the keeper cannot reach in time is open, a ball aimed
// at the keeper's chest is not. This is what makes shooting a decision
// instead of a lottery.
function shootingLaneOpen(player, ctx) {
  const goalX = ctx.attackGoalX;
  const keeper = ctx.opponents.find((p) => p.role === 'GK');
  const corner = ctx.rng.next() < 0.5 ? -1 : 1;
  const aimY = PITCH.midY + corner * (PITCH.goalHeight / 2 - 16) + ctx.rng.error(14);
  const angle = Math.atan2(aimY - player.y, goalX - player.x);
  if (!keeper) return { open: true, angle };
  const keeperDist = dist(keeper, { x: goalX, y: aimY });
  const range = dist(player, { x: goalX, y: aimY });
  // The keeper covers the corner when it is close to it; further out, the
  // shot beats the keeper's reaction. Point-blank, the keeper must be
  // beaten by placement alone.
  const needed = range < 150 ? 40 : 58;
  return { open: keeperDist > needed, angle };
}

function decideWithBall(player, ctx) {
  const goalX = ctx.attackGoalX;
  const range = dist(player, { x: goalX, y: PITCH.midY });
  const diff = ctx.difficulty;
  const lane = shootingLaneOpen(player, ctx);
  // Shoot when in range and the lane is open. Power from distance.
  if (range < diff.shootRange && lane.open) {
    const charge = clamp(1 - range / (diff.shootRange * 1.6), 0.25, 1);
    ctx.shoot(player, lane.angle + ctx.rng.error(diff.error * 0.12), charge, false);
    return;
  }
  // Pressed and a mate is free: pass to the best-placed mate.
  const nearestOpp = Math.min(...ctx.opponents.map((o) => dist(o, player)));
  if (nearestOpp < 70) {
    let bestMate = null;
    let bestScore = -1;
    for (const mate of ctx.mates) {
      if (mate === player || mate.role === 'GK') continue;
      const forward = (mate.x - player.x) * (goalX > player.x ? 1 : -1);
      const space = Math.min(...ctx.opponents.map((o) => dist(o, mate)));
      const score = forward * 0.6 + space;
      if (score > bestScore) {
        bestScore = score;
        bestMate = mate;
      }
    }
    if (bestMate) {
      const lead = 26;
      const tx = bestMate.x + bestMate.vx * 0.12 + (goalX > player.x ? lead : -lead);
      const ty = bestMate.y + bestMate.vy * 0.12;
      ctx.pass(player, Math.atan2(ty - player.y, tx - player.x) + ctx.rng.error(diff.passError));
      return;
    }
  }
  // Otherwise dribble toward the goal, bending away from the nearest defender.
  const nearest = ctx.opponents.reduce((a, b) => (dist(a, player) < dist(b, player) ? a : b));
  let mx = goalX - player.x;
  let my = PITCH.midY - player.y;
  const away = Math.atan2(player.y - nearest.y, player.x - nearest.x);
  mx += Math.cos(away) * 60;
  my += Math.sin(away) * 60;
  movePlayer(player, ctx.dt, mx, my, range > 260);
}

function keeperStep(player, ctx) {
  const ball = ctx.ball;
  const ownX = ctx.ownGoalX;
  const dir = ownX < PITCH.midX ? 1 : -1;
  if (player.react > 0) player.react -= ctx.dt;
  // Home: a step off the line, sliding with the ball. Close to the goal the
  // keeper follows the ball closely but never perfectly; further out it
  // holds the middle. The gap is what a corner shot exploits.
  const homeX = ownX + dir * 34;
  const ballDist = Math.abs(ball.x - ownX);
  const track = ballDist < 280 ? 0.86 : 0.72;
  const homeY = clamp(PITCH.midY + (ball.y - PITCH.midY) * track, PITCH.midY - 62, PITCH.midY + 62);
  // A shot in flight freezes the keeper's position: the keeper committed
  // before the shot and can only answer with a dive. Without this the
  // keeper rides the ball's line and no shot ever goes in.
  const ballSpeedToward = dir > 0 ? -ball.vx : ball.vx;
  if (ballSpeedToward < 300) player.keeperHomeY = homeY;
  const useY = player.keeperHomeY === undefined ? homeY : player.keeperHomeY;
  // A fast ball heading for the goal starts the keeper's read: the dive
  // itself only begins after the reaction delay, so a well-placed shot
  // beats the keeper to the corner. The dive aims where the keeper thinks
  // the ball is going, with a seeded error per difficulty.
  const ballComing = (dir > 0 && ball.vx < -200) || (dir < 0 && ball.vx > 200);
  const ballNear = ballDist < 430;
  if (player.pendingDive && player.react <= 0) {
    // Only dive if the ball is still coming; a cleared ball cancels it.
    if (ballComing) {
      player.diveTimer = 0.6;
      player.diveMoved = 0;
      player.diveAngle = Math.atan2(player.pendingDive.y - player.y, ball.x - player.x);
    }
    player.pendingDive = null;
  }
  if (ballComing && ballNear && !player.pendingDive && player.diveTimer <= 0 && player.react <= 0) {
    player.react = ctx.difficulty.reactSeconds;
    player.pendingDive = { y: ball.y + ball.vy * 0.22 + ctx.rng.error(ctx.difficulty.error) * 50 };
  }
  if (player.diveTimer > 0) {
    const step = 550 * ctx.dt;
    const room = 80 - (player.diveMoved || 0);
    const move = Math.min(step, Math.max(0, room));
    player.x += Math.cos(player.diveAngle) * move;
    player.y += Math.sin(player.diveAngle) * move;
    player.diveMoved = (player.diveMoved || 0) + move;
    player.diveTimer -= ctx.dt;
    if (player.diveMoved >= 80) player.diveTimer = 0;
    return;
  }
  const mx = homeX - player.x;
  const my = useY - player.y;
  movePlayer(player, ctx.dt, mx, my, false);
}

function outfieldStep(player, ctx) {
  const ball = ctx.ball;
  const diff = ctx.difficulty;
  // Re-decide only when the reaction timer expires.
  if (player.react > 0) {
    player.react -= ctx.dt;
  } else {
    player.react = diff.reactSeconds * (0.7 + ctx.rng.next() * 0.6);
  }
  // The intended receiver of a pass runs to meet it: a pass nobody
  // collects is a turnover, not a completed pass.
  if (ctx.pendingPass && ctx.pendingPass.team === player.team && ctx.pendingPass.receiver === player.index) {
    const tx = ball.x + ball.vx * 0.22;
    const ty = ball.y + ball.vy * 0.22;
    const d = dist(player, ball);
    movePlayer(player, ctx.dt, tx - player.x, ty - player.y, d > 90);
    return;
  }
  if (hasBall(player, ball)) {
    decideWithBall(player, ctx);
    return;
  }
  // A loose ball belongs to whoever gets there first: the closest mate of
  // each team chases it. Without this the ball sits dead after a kick-in
  // or a loose touch, because nobody's role tells them to collect it.
  const anyoneHas = [...ctx.mates, ...ctx.opponents].some((p) => hasBall(p, ball));
  if (!anyoneHas && isClosestToBall(player, ctx.mates, ball)) {
    const mx = ball.x - player.x + ball.vx * 0.15;
    const my = ball.y - player.y + ball.vy * 0.15;
    movePlayer(player, ctx.dt, mx, my, dist(player, ball) > 130);
    return;
  }
  const myTeamHasBall = ball.lastTouch && ball.lastTouch.team === player.team;
  const closest = isClosestToBall(player, ctx.mates, ball);
  if (!myTeamHasBall && closest) {
    // Press the carrier. Tackle when close enough.
    const d = dist(player, ball);
    if (d < 44) ctx.tackle(player);
    const mx = ball.x - player.x + ball.vx * 0.1;
    const my = ball.y - player.y + ball.vy * 0.1;
    movePlayer(player, ctx.dt, mx, my, d > 120);
    return;
  }
  if (myTeamHasBall && player.role === 'ST') {
    // Run into space ahead of the ball.
    const goalX = ctx.attackGoalX;
    const dir = goalX > player.x ? 1 : -1;
    const tx = clamp(ball.x + dir * 190, PITCH.left + 60, PITCH.right - 60);
    const ty = clamp(PITCH.midY + (player.index % 2 === 0 ? -120 : 120), PITCH.top + 40, PITCH.bottom - 40);
    movePlayer(player, ctx.dt, tx - player.x, ty - player.y, false);
    return;
  }
  if (myTeamHasBall && player.role === 'MF') {
    // Support: a step ahead and wide of the ball, ready for a pass.
    const goalX = ctx.attackGoalX;
    const dir = goalX > player.x ? 1 : -1;
    const tx = clamp(ball.x + dir * 130, PITCH.left + 60, PITCH.right - 60);
    const ty = clamp(ball.y + (ball.y < PITCH.midY ? 110 : -110), PITCH.top + 40, PITCH.bottom - 40);
    movePlayer(player, ctx.dt, tx - player.x, ty - player.y, false);
    return;
  }
  // Defenders and everyone else without the ball: hold shape.
  const spot = holdSpot(player, ctx);
  movePlayer(player, ctx.dt, spot.x - player.x, spot.y - player.y, false);
}

// One AI step for one player. `ctx` carries the world and the callbacks that
// let the player act (shoot / pass / tackle); the match layer owns the ball.
export function updateAi(player, ctx) {
  if (player.react === undefined) player.react = 0;
  const speedScale = ctx.difficulty.speed;
  if (player.role === 'GK') {
    keeperStep(player, ctx);
  } else {
    outfieldStep(player, ctx);
  }
  // Difficulty caps top speed: Rookie is simply slower, never dumber in a
  // way the player cannot see.
  const max = 228 * speedScale + (player.sprinting ? 84 * speedScale : 0);
  const sp = Math.hypot(player.vx, player.vy);
  if (sp > max) {
    player.vx = (player.vx / sp) * max;
    player.vy = (player.vy / sp) * max;
  }
}

// The nearest player to the ball on a team: the auto-switch target.
export function nearestToBall(mates, ball) {
  let best = mates[0];
  let bestD = dist(mates[0], ball);
  for (const mate of mates) {
    const d = dist(mate, ball);
    if (d < bestD) {
      bestD = d;
      best = mate;
    }
  }
  return best;
}

// Penalty shootout: the keeper picks a side to dive to. Rookie guesses,
// World Class reads the shooter more often.
export function penaltyKeeperSide(rng, difficulty, shooterLean) {
  const read = difficulty === 'world' ? 0.55 : difficulty === 'pro' ? 0.38 : 0.2;
  if (rng.next() < read) return shooterLean;
  return rng.pick([-1, 0, 1]);
}

// Penalty shootout: where the shooter aims. A small error keeps it human.
export function penaltyShooterAim(rng, difficulty) {
  const side = rng.pick([-1, 0, 1]);
  const err = DIFFICULTY[difficulty].error;
  return { side, offset: rng.error(err) * 46 };
}
