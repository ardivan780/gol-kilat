// Gol Kilat — the ball. One position, one velocity, friction, and honest
// bounces: the posts are circles, the touchlines bounce the ball back in
// play, and the goal lines only let it through inside the mouth. The ball
// remembers its last positions so the renderer can draw a trail that reads
// at speed: a shot that rises is a shot you can see.
import { BALL, PITCH } from './config.js';

export function createBall(x, y) {
  return {
    x,
    y,
    vx: 0,
    vy: 0,
    radius: BALL.radius,
    // Last positions, newest first, for the motion trail.
    trail: [],
    // Who touched it last: { team: 0 | 1, player: index } or null.
    lastTouch: null,
    // Frames since it was last kicked hard (for the trail glow).
    hotFrames: 0,
  };
}

export function ballSpeed(ball) {
  return Math.hypot(ball.vx, ball.vy);
}

function damp(ball, dt) {
  const factor = Math.exp(-BALL.friction * dt);
  ball.vx *= factor;
  ball.vy *= factor;
  const speed = ballSpeed(ball);
  if (speed > BALL.maxSpeed) {
    ball.vx = (ball.vx / speed) * BALL.maxSpeed;
    ball.vy = (ball.vy / speed) * BALL.maxSpeed;
  }
  if (speed < 4) {
    ball.vx = 0;
    ball.vy = 0;
  }
}

// Bounce off one post circle. Returns true when a bounce happened.
function bouncePost(ball, post) {
  const dx = ball.x - post.x;
  const dy = ball.y - post.y;
  const dist = Math.hypot(dx, dy);
  const min = ball.radius + post.r;
  if (dist >= min || dist === 0) return false;
  const nx = dx / dist;
  const ny = dy / dist;
  const into = ball.vx * nx + ball.vy * ny;
  if (into < 0) {
    ball.vx -= (1 + BALL.postRestitution) * into * nx;
    ball.vy -= (1 + BALL.postRestitution) * into * ny;
  }
  ball.x = post.x + nx * min;
  ball.y = post.y + ny * min;
  return true;
}

// Step the ball one fixed step. `posts` come from pitch.goalPosts().
// Returns an event string: 'goal-left' | 'goal-right' | 'out-top' |
// 'out-bottom' | 'post' | null. A goal only counts when the caller is in
// live play; this function only reports the crossing.
export function stepBall(ball, dt, posts) {
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  damp(ball, dt);
  ball.trail.unshift({ x: ball.x, y: ball.y });
  if (ball.trail.length > 14) ball.trail.pop();
  if (ball.hotFrames > 0) ball.hotFrames -= 1;

  let hitPost = false;
  for (const post of posts) {
    if (bouncePost(ball, post)) hitPost = true;
  }

  const inMouth = Math.abs(ball.y - PITCH.midY) < PITCH.goalHeight / 2 - 2;
  // Goal lines: the ball crossing the line inside the mouth is a goal. The
  // check uses the ball's leading edge, the same edge the wall bounce below
  // uses: a centre-based check can never fire, because the wall bounce
  // catches the ball's edge 8 px before its centre crosses the line.
  // The match layer counts it only while the game is live in play.
  if (inMouth && ball.x - ball.radius < PITCH.left) return 'goal-left';
  if (inMouth && ball.x + ball.radius > PITCH.right) return 'goal-right';
  // Outside the mouth the goal line is a wall.
  if (ball.x - ball.radius < PITCH.left) {
    ball.x = PITCH.left + ball.radius;
    if (ball.vx < 0) ball.vx = -ball.vx * BALL.wallRestitution;
  } else if (ball.x + ball.radius > PITCH.right) {
    ball.x = PITCH.right - ball.radius;
    if (ball.vx > 0) ball.vx = -ball.vx * BALL.wallRestitution;
  }

  // Touchlines: crossing one is a kick-in, handled by the match layer (the
  // ball is placed on the line and the other team takes it). No bounce here:
  // a kick-in is a visible rule, and it keeps the ball from camping in a
  // corner forever.
  if (ball.y < PITCH.top - ball.radius) return 'out-top';
  if (ball.y > PITCH.bottom + ball.radius) return 'out-bottom';
  if (hitPost) return 'post';
  return null;
}

// Kick the ball in a direction. `power` is 0..1 (1 = full charge), `boost`
// marks a Power Shot for the trail and the shake.
export function kickBall(ball, angle, power, boost) {
  const speed = BALL.shotBaseSpeed + BALL.shotChargeSpeed * power + (boost ? 260 : 0);
  ball.vx = Math.cos(angle) * speed;
  ball.vy = Math.sin(angle) * speed;
  ball.hotFrames = boost ? 40 : 18;
}

// A pass: a firm, flat ball toward a point, stopping short of a full shot.
export function passBall(ball, angle, lead) {
  const speed = BALL.passSpeed + (lead || 0);
  ball.vx = Math.cos(angle) * speed;
  ball.vy = Math.sin(angle) * speed;
  ball.hotFrames = 10;
}

// Put the ball dead still at a spot (kick-off, kick-in, free kick, penalty).
export function placeBall(ball, x, y) {
  ball.x = x;
  ball.y = y;
  ball.vx = 0;
  ball.vy = 0;
  ball.trail.length = 0;
  ball.hotFrames = 0;
}
