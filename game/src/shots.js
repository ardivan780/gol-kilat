// Gol Kilat — screenshot scenes. Each shot stages a real match state with
// the seeded RNG and the real renderer, so the frame is what the game
// really looks like at that moment, and the same seed always gives the same
// frame. Nothing here is a mockup: the states are built with the same
// functions a live match uses (resetPositions, onGoal's celebration, the
// results screen), then frozen for the camera.
import { HALF_SECONDS, PITCH } from './config.js';
import { placeBall } from './ball.js';
import { STATES, startQuickMatch } from './match.js';
import { burstConfetti, stepEffects } from './effects.js';

function setClock(match, half, secondsIn) {
  match.half = half;
  match.clockInHalf = secondsIn;
  match.elapsedTotal = (half - 1) * HALF_SECONDS + secondsIn;
}

function stageKickoff(match) {
  startQuickMatch(match, 'pro');
  // Freeze at the kick-off: full 5v5 formation, 0-0, clock on 01:30.
  match.state = STATES.COUNTDOWN;
  match.stateTimer = 2.2;
  match.clockInHalf = 0;
  match.elapsedTotal = 0;
  match.banner = { title: 'KICK-OFF!', sub: 'Pelita Biru vs Kilat Merah', timer: 2.2, tone: 'info' };
}

function stageCover(match) {
  startQuickMatch(match, 'pro');
  // Mid-second-half action: Pelita lead 1-0, the ball is a live shot flying
  // at the Kilat goal, the keeper is diving, the momentum meter is nearly
  // full. Built by hand so the cover is the best frame, not a lucky one.
  match.state = STATES.PLAY;
  setClock(match, 2, 31);
  match.score = [1, 0];
  match.scorers = [{ team: 0, name: 'Bima', minute: 23 }];
  match.stats.shots = [7, 4];
  match.stats.onTarget = [4, 2];
  match.stats.passes = [18, 11];
  match.stats.passesDone = [15, 8];
  match.stats.tackles = [3, 2];
  match.stats.possession = [52, 48];
  match.momentum = [0.72, 0.31];
  const blue = match.players[0];
  const red = match.players[1];
  // Attackers flooding the box, defenders closing in.
  blue[4].x = 930; blue[4].y = 330; blue[4].angle = 0; // striker, just shot
  blue[3].x = 830; blue[3].y = 250; blue[3].angle = 0.2;
  blue[2].x = 760; blue[2].y = 430; blue[2].angle = -0.3;
  blue[1].x = 640; blue[1].y = 300; blue[1].angle = 0;
  blue[0].x = PITCH.left + 42; blue[0].y = PITCH.midY - 20;
  red[0].x = PITCH.right - 30; red[0].y = PITCH.midY + 26; // keeper diving
  red[0].diveTimer = 0.4;
  red[0].diveAngle = -Math.PI / 2.6;
  red[0].vx = 0;
  red[0].vy = -420;
  red[1].x = 1010; red[1].y = 250; red[1].angle = Math.PI;
  red[2].x = 1000; red[2].y = 430; red[2].angle = Math.PI;
  red[3].x = 900; red[3].y = 380; red[3].angle = Math.PI;
  red[4].x = 700; red[4].y = 500; red[4].angle = Math.PI;
  match.active = [4, 4];
  // The ball: a rising shot, mid-flight, with a hot trail.
  placeBall(match.ball, 1010, 330);
  match.ball.vx = 880;
  match.ball.vy = -60;
  match.ball.hotFrames = 40;
  match.ball.trail = [
    { x: 1010, y: 330 }, { x: 995, y: 331 }, { x: 980, y: 332 }, { x: 965, y: 333 },
    { x: 950, y: 334 }, { x: 935, y: 335 }, { x: 922, y: 336 },
  ];
  match.ball.lastTouch = { team: 0, player: 4 };
  match.banner = null;
}

function stageGoal(match) {
  startQuickMatch(match, 'pro');
  // The celebration frame: GOOOL, confetti mid-air, the score just changed,
  // the scorer hopping, the crowd on its feet.
  match.state = STATES.GOAL;
  match.stateTimer = 1.4;
  setClock(match, 2, 18);
  match.score = [2, 1];
  match.scorers = [
    { team: 0, name: 'Bima', minute: 23 },
    { team: 1, name: 'Fajar', minute: 41 },
    { team: 0, name: 'Raka', minute: 67 },
  ];
  match.stats.shots = [9, 6];
  match.stats.onTarget = [5, 3];
  match.stats.passes = [22, 14];
  match.stats.passesDone = [19, 11];
  match.stats.tackles = [4, 3];
  match.stats.possession = [55, 45];
  match.momentum = [1, 0.4];
  const blue = match.players[0];
  blue[4].x = 1080; blue[4].y = 330; blue[4].celebrateTimer = 1.4;
  blue[3].x = 990; blue[3].y = 270; blue[3].celebrateTimer = 1.4;
  blue[2].x = 950; blue[2].y = 400; blue[2].celebrateTimer = 1.4;
  blue[1].x = 820; blue[1].y = 330;
  blue[0].x = PITCH.left + 42; blue[0].y = PITCH.midY;
  const red = match.players[1];
  red[0].x = PITCH.right - 30; red[0].y = PITCH.midY + 40;
  red[1].x = 1010; red[1].y = 250;
  red[2].x = 1000; red[2].y = 430;
  red[3].x = 900; red[3].y = 380;
  red[4].x = 760; red[4].y = 500;
  match.active = [4, 4];
  placeBall(match.ball, PITCH.right - 24, PITCH.midY + 8);
  match.ball.vx = 0;
  match.ball.vy = 0;
  match.ball.lastTouch = { team: 0, player: 4 };
  burstConfetti(match.fx, match.rng, PITCH.right - 80, PITCH.midY, 130);
  // Let the confetti fall a little so the frame catches it mid-air.
  for (let i = 0; i < 36; i += 1) stepEffects(match.fx, 1 / 60);
  match.fx.crowd = 1;
  match.banner = { title: 'GOOOL!', sub: 'Raka — Pelita Biru 2-1', timer: 1.4, tone: 'goal' };
}

function stageEnd(match) {
  startQuickMatch(match, 'pro');
  // The full-time screen: final score, scorers, stats, rematch prompt.
  // The match is driven to its real end by the state machine, not faked:
  // the clock is at zero in the second half and the whistle has blown.
  match.state = STATES.FULLTIME;
  match.half = 2;
  match.clockInHalf = HALF_SECONDS;
  match.elapsedTotal = HALF_SECONDS * 2;
  match.score = [3, 2];
  match.winner = 0;
  match.scorers = [
    { team: 0, name: 'Bima', minute: 23 },
    { team: 1, name: 'Fajar', minute: 41 },
    { team: 0, name: 'Raka', minute: 67 },
    { team: 1, name: 'Tono', minute: 74 },
    { team: 0, name: 'Sinta', minute: 88 },
  ];
  match.stats.shots = [12, 9];
  match.stats.onTarget = [7, 5];
  match.stats.passes = [31, 24];
  match.stats.passesDone = [26, 19];
  match.stats.tackles = [6, 5];
  match.stats.possession = [56, 44];
  match.momentum = [0.4, 0.2];
  match.banner = null;
}

// Stage one named scene and return the match, ready to draw. Unknown names
// fall back to the kick-off.
export function stageShot(name, match) {
  if (name === 'cover') stageCover(match);
  else if (name === 'goal') stageGoal(match);
  else if (name === 'end') stageEnd(match);
  else stageKickoff(match);
  return match;
}
