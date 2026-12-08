// Gol Kilat — the match. One state machine runs the whole game: menu,
// countdown, play, goal celebration, kick-in, free kick, half-time, full
// time, penalties and the tournament bracket. The invariants live here and
// are checked by the self-test: the score only rises on a goal while the
// game is live in play, the clock only falls while the game is live in play,
// and a match always ends (a draw goes to penalties, and penalties always
// produce a winner).
import {
  BALL,
  COUNTDOWN_SECONDS,
  DIFFICULTY,
  GOAL_CELEBRATION_SECONDS,
  HALF_SECONDS,
  HALFTIME_SECONDS,
  KICKIN_FREEZE_SECONDS,
  MATCH_SECONDS,
  MOMENTUM,
  PENALTY_KICKS,
  PITCH,
  PLAYER,
  TEAMS,
} from './config.js';
import { createBall, kickBall, placeBall, stepBall } from './ball.js';
import { goalPosts } from './pitch.js';
import {
  createPlayer,
  formationSpots,
  hasBall,
  movePlayer,
  pass as doPass,
  separatePlayers,
  shoot as doShoot,
  tackle as doTackle,
  touchBall,
} from './players.js';
import { nearestToBall, penaltyKeeperSide, penaltyShooterAim, updateAi } from './ai.js';
import { createTournament, playOtherSemi, recordFinal, recordSemi } from './tournament.js';
import { addFlash, addShake, burstConfetti, burstSparks, createEffects, stepEffects } from './effects.js';
import { KEY } from './input.js';
import { playCheer, playClick, playHorn, playKick, playPost, playWhistle } from './audio.js';

export const STATES = {
  MENU: 'menu',
  COUNTDOWN: 'countdown',
  PLAY: 'play',
  GOAL: 'goal',
  KICKIN: 'kickin',
  FREEKICK: 'freekick',
  HALFTIME: 'halftime',
  PAUSE: 'pause',
  FULLTIME: 'fulltime',
  PENALTIES: 'penalties',
  BRACKET: 'bracket',
};

export const MENU_ITEMS = ['Quick Match', 'Tournament', 'Penalty Shootout', '2 Players'];
const DIFFICULTY_KEYS = ['rookie', 'pro', 'world'];

function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
}

export function createMatch(rng, seed) {
  return {
    rng,
    seed,
    fx: createEffects(),
    state: STATES.MENU,
    stateTimer: 0,
    mode: 'quick',
    difficulty: 'pro',
    teams: [TEAMS.pelita, TEAMS.kilat],
    players: [[], []],
    active: [4, 4], // the controlled outfield player per team (index 4 = striker)
    ball: createBall(PITCH.midX, PITCH.midY),
    posts: goalPosts(),
    score: [0, 0],
    half: 1,
    clockInHalf: 0,
    elapsedTotal: 0,
    scorers: [],
    cards: [],
    stats: {
      shots: [0, 0],
      onTarget: [0, 0],
      passes: [0, 0],
      passesDone: [0, 0],
      tackles: [0, 0],
      possession: [0, 0],
    },
    momentum: [0, 0],
    banner: null,
    tournament: null,
    penalties: null,
    charge: { power: 0, charging: false },
    charge2: { power: 0, charging: false },
    pendingPass: null,
    kickoffTeam: 0,
    autoPilot: false,
    events: [],
    menuIndex: 0,
    menuDifficulty: 1,
    winner: null,
    champion: false,
    time: 0,
    pausedFrom: STATES.PLAY,
    foulSpot: null,
    muted: false,
  };
}

function log(match, kind, detail) {
  match.events.push({ t: Number(match.time.toFixed(2)), kind, detail });
}

function setBanner(match, title, sub, seconds, tone) {
  match.banner = { title, sub: sub || '', timer: seconds, tone: tone || 'info' };
}

export function matchMinute(match) {
  return Math.min(90, Math.floor((match.elapsedTotal / MATCH_SECONDS) * 90) + 1);
}

export function clockText(match) {
  const left = Math.max(0, HALF_SECONDS - match.clockInHalf);
  const m = Math.floor(left / 60);
  const s = Math.floor(left % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function totalClockText(match) {
  const left = Math.max(0, MATCH_SECONDS - match.elapsedTotal);
  const m = Math.floor(left / 60);
  const s = Math.floor(left % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function buildTeams(match, homeId, awayId) {
  match.teams = [TEAMS[homeId], TEAMS[awayId]];
  match.players = [[], []];
  for (let team = 0; team < 2; team += 1) {
    const spots = formationSpots(team);
    const names = match.teams[team].players;
    for (let i = 0; i < 5; i += 1) {
      const p = createPlayer(team, i, spots[i].x, spots[i].y);
      p.name = names[i];
      match.players[team].push(p);
    }
  }
  match.active = [4, 4];
}

function resetPositions(match, kickoffTeam) {
  for (let team = 0; team < 2; team += 1) {
    const spots = formationSpots(team);
    match.players[team].forEach((p, i) => {
      p.x = spots[i].x;
      p.y = spots[i].y;
      p.vx = 0;
      p.vy = 0;
      p.angle = team === 0 ? 0 : Math.PI;
      p.tackleTimer = 0;
      p.tackleCooldown = 0;
      p.diveTimer = 0;
      p.celebrateTimer = 0;
      p.stamina = 1;
    });
  }
  // The kick-off taker stands on the ball; the other striker waits a step off.
  const taker = match.players[kickoffTeam][4];
  taker.x = PITCH.midX + (kickoffTeam === 0 ? -16 : 16);
  taker.y = PITCH.midY;
  // The opposing striker waits outside the centre circle, 150 px off: a
  // kick-off the other team can tackle in the first step is not a kick-off,
  // it is a turnover, and it hands the first attack to the same side every
  // match.
  const other = match.players[1 - kickoffTeam][4];
  other.x = PITCH.midX + (kickoffTeam === 0 ? 150 : -150);
  other.y = PITCH.midY - 40;
  placeBall(match.ball, PITCH.midX, PITCH.midY);
  match.ball.lastTouch = { team: kickoffTeam, player: 4 };
  match.active = [4, 4];
  match.pendingPass = null;
}

function startCountdown(match, seconds, bannerTitle) {
  match.state = STATES.COUNTDOWN;
  match.stateTimer = seconds;
  if (bannerTitle) setBanner(match, bannerTitle, '', seconds, 'info');
}

export function startMatch(match, mode, difficulty, homeId, awayId) {
  match.mode = mode;
  match.difficulty = difficulty;
  buildTeams(match, homeId, awayId);
  match.score = [0, 0];
  match.half = 1;
  match.clockInHalf = 0;
  match.elapsedTotal = 0;
  match.scorers = [];
  match.cards = [];
  match.stats = { shots: [0, 0], onTarget: [0, 0], passes: [0, 0], passesDone: [0, 0], tackles: [0, 0], possession: [0, 0] };
  match.momentum = [0, 0];
  match.winner = null;
  match.champion = false;
  match.penalties = null;
  match.kickoffTeam = 0;
  resetPositions(match, 0);
  startCountdown(match, COUNTDOWN_SECONDS, 'KICK-OFF!');
  log(match, 'start', { mode, difficulty, homeId, awayId });
}

export function startQuickMatch(match, difficulty) {
  startMatch(match, 'quick', difficulty, 'pelita', 'kilat');
}

export function startTwoPlayer(match, difficulty) {
  startMatch(match, '2p', difficulty, 'pelita', 'kilat');
}

export function startTournamentMatch(match, difficulty) {
  match.tournament = createTournament(match.rng, 'pelita');
  playOtherSemi(match.tournament);
  startMatch(match, 'tournament', difficulty, 'pelita', match.tournament.semi1.away);
}

export function startPenaltyMode(match, difficulty) {
  match.mode = 'penalty';
  match.difficulty = difficulty;
  buildTeams(match, 'pelita', 'kilat');
  match.score = [0, 0];
  match.stats = { shots: [0, 0], onTarget: [0, 0], passes: [0, 0], passesDone: [0, 0], tackles: [0, 0], possession: [0, 0] };
  match.momentum = [0, 0];
  match.scorers = [];
  match.cards = [];
  startPenalties(match);
  log(match, 'start', { mode: 'penalty', difficulty });
}

// ---- penalties -----------------------------------------------------------

function startPenalties(match) {
  match.penalties = {
    phase: 'aim',
    timer: 0,
    shooterTeam: 0,
    kickNumber: 0, // 0..4 per team, then sudden death pairs
    side: 0,
    keeperPick: 0, // the human keeper's chosen dive side (-1, 0, 1)
    targetY: PITCH.midY,
    scores: [0, 0],
    taken: [0, 0],
    suddenDeath: false,
    message: '',
  };
  setupPenaltyKick(match);
  match.state = STATES.PENALTIES;
  setBanner(match, 'PENALTY SHOOTOUT', 'Best of 5 — pick a side, hold SPACE to shoot', 2.5, 'info');
  log(match, 'penalties-start', {});
}

function setupPenaltyKick(match) {
  const pen = match.penalties;
  pen.phase = 'aim';
  pen.timer = 0;
  pen.side = 0;
  pen.keeperPick = 0;
  match.charge.power = 0;
  match.charge.charging = false;
  // Shooter: the striker, on the spot; keeper: on the line of the goal
  // being attacked. Team 0 shoots at the right goal, team 1 at the left.
  const shooterTeam = pen.shooterTeam;
  const goalX = shooterTeam === 0 ? PITCH.right : PITCH.left;
  const spotX = shooterTeam === 0 ? goalX - 108 : goalX + 108;
  const shooter = match.players[shooterTeam][4];
  const keeper = match.players[1 - shooterTeam][0];
  for (let team = 0; team < 2; team += 1) {
    const spots = formationSpots(team);
    match.players[team].forEach((p, i) => {
      p.x = spots[i].x;
      p.y = spots[i].y;
      p.vx = 0;
      p.vy = 0;
      p.diveTimer = 0;
    });
  }
  shooter.x = spotX;
  shooter.y = PITCH.midY;
  shooter.angle = shooterTeam === 0 ? 0 : Math.PI;
  keeper.x = goalX + (shooterTeam === 0 ? -26 : 26);
  keeper.y = PITCH.midY;
  placeBall(match.ball, spotX, PITCH.midY);
  match.ball.lastTouch = { team: shooterTeam, player: 4 };
}

function resolvePenaltyKick(match) {
  const pen = match.penalties;
  const shooterTeam = pen.shooterTeam;
  const keeperTeam = 1 - shooterTeam;
  const diff = DIFFICULTY[match.difficulty];
  const rng = match.rng;
  // The shooter's aim: side plus a seeded error. Too much error is wide.
  let outcome = 'goal';
  const wide = Math.abs(pen.targetY - PITCH.midY) > PITCH.goalHeight / 2 + 4;
  if (wide) {
    outcome = 'miss';
  } else {
    // The keeper's side was decided when the kick was taken (see
    // takePenaltyShot): the human keeper's pick, or the AI's seeded read.
    const saveChance = match.difficulty === 'world' ? 0.62 : match.difficulty === 'pro' ? 0.5 : 0.38;
    if (pen.keeperSide === pen.side && rng.next() < saveChance) outcome = 'saved';
  }
  pen.taken[shooterTeam] += 1;
  if (outcome === 'goal') {
    pen.scores[shooterTeam] += 1;
    match.score[shooterTeam] += 1;
    const shooter = match.players[shooterTeam][4];
    match.scorers.push({ team: shooterTeam, name: shooter.name, minute: 'PEN' });
    burstConfetti(match.fx, rng, pen.shooterTeam === 0 ? PITCH.right - 60 : PITCH.left + 60, PITCH.midY, 60);
    addShake(match.fx, 6);
    pen.message = 'GOAL! ' + match.teams[shooterTeam].name + ' scores';
    log(match, 'penalty-goal', { team: shooterTeam });
  } else if (outcome === 'saved') {
    pen.message = 'SAVED! ' + match.teams[keeperTeam].name + ' keeper reads it';
    log(match, 'penalty-saved', { team: shooterTeam });
  } else {
    pen.message = 'WIDE! Off target';
    log(match, 'penalty-miss', { team: shooterTeam });
  }
  pen.phase = 'result';
  pen.timer = 1.1;
  setBanner(match, pen.message, `${match.teams[0].short} ${pen.scores[0]} — ${pen.scores[1]} ${match.teams[1].short}`, 1.1, outcome === 'goal' ? 'goal' : 'info');
}

function penaltiesOver(match) {
  const pen = match.penalties;
  const [a, b] = pen.taken;
  const [sa, sb] = pen.scores;
  if (!pen.suddenDeath) {
    if (a === 5 && b === 5) return sa !== sb;
    const remA = PENALTY_KICKS - a;
    const remB = PENALTY_KICKS - b;
    if (sa > sb + remB) return true;
    if (sb > sa + remA) return true;
    return false;
  }
  // Sudden death: decided once both have taken the same number past five.
  return a === b && a > PENALTY_KICKS && sa !== sb;
}

function nextPenaltyKick(match) {
  const pen = match.penalties;
  if (penaltiesOver(match)) {
    finishMatch(match);
    return;
  }
  const [a, b] = pen.taken;
  if (!pen.suddenDeath && a === 5 && b === 5) {
    pen.suddenDeath = true;
    setBanner(match, 'SUDDEN DEATH', 'Next goal wins the shootout', 1.6, 'info');
  }
  pen.shooterTeam = a === b ? 0 : 1;
  setupPenaltyKick(match);
}

function stepPenalties(match, dt, input, audio) {
  const pen = match.penalties;
  pen.timer += dt;
  // Tick the animation timers the play loop normally ticks.
  for (const team of match.players) {
    for (const p of team) {
      if (p.diveTimer > 0) p.diveTimer -= dt;
      if (p.celebrateTimer > 0) p.celebrateTimer -= dt;
    }
  }
  const humanShooter = pen.shooterTeam === 0 && !match.autoPilot;
  const humanKeeper = pen.shooterTeam === 1 && !match.autoPilot;
  if (pen.phase === 'aim') {
    if (humanShooter) {
      if (input.consume(['ArrowLeft', 'KeyA'])) pen.side = -1;
      if (input.consume(['ArrowRight', 'KeyD'])) pen.side = 1;
      if (input.consume(['ArrowUp', 'KeyW'])) pen.side = 0;
      const charging = input.heldAny(KEY.shoot);
      if (charging) {
        match.charge.power = Math.min(1, match.charge.power + dt / 0.9);
        match.charge.charging = true;
      } else if (match.charge.charging) {
        match.charge.charging = false;
        takePenaltyShot(match, pen.side, match.charge.power);
        match.charge.power = 0;
        return;
      }
      if (input.consumeClick()) {
        takePenaltyShot(match, pen.side, 0.6);
        return;
      }
      // A human who waits too long shoots straight down the middle.
      if (pen.timer > 6) takePenaltyShot(match, pen.side, 0.6);
    } else if (humanKeeper) {
      // The human keeper picks a dive side; the AI shooter aims after a beat.
      if (input.consume(['ArrowLeft', 'KeyA'])) pen.keeperPick = -1;
      if (input.consume(['ArrowRight', 'KeyD'])) pen.keeperPick = 1;
      if (input.consume(['ArrowUp', 'KeyW'])) pen.keeperPick = 0;
      if (pen.timer > 1.4) {
        // The AI shooter picks its aim; the human keeper already picked a side.
        const aim = penaltyShooterAim(match.rng, match.difficulty);
        takePenaltyShot(match, aim.side, 0.7, aim.offset);
      }
    } else {
      // Both sides AI (autopilot / AI shooter): pick and shoot after a beat.
      if (pen.timer > 0.9) {
        const aim = penaltyShooterAim(match.rng, match.difficulty);
        takePenaltyShot(match, aim.side, 0.7, aim.offset);
      }
    }
  } else if (pen.phase === 'flight') {
    stepBall(match.ball, dt, match.posts);
    // The keeper's dive, started when the kick was taken, plays out while
    // the ball travels: a capped burst toward the chosen side.
    const keeper = match.players[1 - pen.shooterTeam][0];
    if (keeper.diveTimer > 0 && pen.keeperSide !== 0) {
      const step = 800 * dt;
      const room = 85 - (keeper.diveMoved || 0);
      const move = Math.min(step, Math.max(0, room));
      keeper.x += Math.cos(keeper.diveAngle) * move;
      keeper.y += Math.sin(keeper.diveAngle) * move;
      keeper.diveMoved = (keeper.diveMoved || 0) + move;
      if (keeper.diveMoved >= 85) keeper.diveTimer = 0;
    }
    if (pen.timer > 0.75) resolvePenaltyKick(match);
  } else if (pen.phase === 'result') {
    if (pen.timer > 1.1) nextPenaltyKick(match);
  }
}

function takePenaltyShot(match, side, power, aimOffset) {
  const pen = match.penalties;
  const shooterTeam = pen.shooterTeam;
  const keeperTeam = 1 - shooterTeam;
  const goalX = shooterTeam === 0 ? PITCH.right : PITCH.left;
  pen.side = side;
  const offset = (aimOffset === undefined ? 0 : aimOffset) + match.rng.error(DIFFICULTY[match.difficulty].error) * 26;
  pen.targetY = PITCH.midY + side * 52 + offset;
  // The keeper commits now, as the ball leaves the foot: the human keeper's
  // pick when a human is in goal, otherwise the AI's seeded read.
  const humanKeeper = !match.autoPilot && shooterTeam === 1;
  pen.keeperSide = humanKeeper ? pen.keeperPick : penaltyKeeperSide(match.rng, match.difficulty, side);
  const keeper = match.players[keeperTeam][0];
  keeper.diveTimer = 0.55;
  keeper.diveMoved = 0;
  keeper.diveAngle = pen.keeperSide === 0 ? 0 : (pen.keeperSide > 0 ? Math.PI / 2 : -Math.PI / 2);
  keeper.vx = 0;
  keeper.vy = pen.keeperSide * 420;
  const shooter = match.players[shooterTeam][4];
  const angle = Math.atan2(pen.targetY - match.ball.y, goalX - match.ball.x);
  kickBall(match.ball, angle, 0.55 + power * 0.45, false);
  match.ball.lastTouch = { team: shooterTeam, player: 4 };
  match.stats.shots[shooterTeam] += 1;
  match.stats.onTarget[shooterTeam] += 1;
  pen.phase = 'flight';
  pen.timer = 0;
  void shooter;
}

// ---- goals, restarts, cards ----------------------------------------------

function onGoal(match, scoringTeam, audio) {
  // Invariant: a goal only counts while the game is live in play.
  if (match.state !== STATES.PLAY) return;
  match.score[scoringTeam] += 1;
  const scorer = match.ball.lastTouch && match.ball.lastTouch.team === scoringTeam
    ? match.players[scoringTeam][match.ball.lastTouch.player]
    : nearestToBall(match.players[scoringTeam], match.ball);
  scorer.celebrateTimer = GOAL_CELEBRATION_SECONDS;
  match.scorers.push({ team: scoringTeam, name: scorer.name, minute: matchMinute(match) });
  match.momentum[scoringTeam] = Math.min(1, match.momentum[scoringTeam] + MOMENTUM.goalScored);
  const goalX = scoringTeam === 0 ? PITCH.right : PITCH.left;
  burstConfetti(match.fx, match.rng, goalX + (scoringTeam === 0 ? -70 : 70), PITCH.midY, 130);
  addShake(match.fx, 10);
  addFlash(match.fx, 1);
  setBanner(match, 'GOOOL!', `${scorer.name} — ${match.teams[scoringTeam].name} ${match.score[0]}-${match.score[1]}`, GOAL_CELEBRATION_SECONDS, 'goal');
  match.state = STATES.GOAL;
  match.stateTimer = GOAL_CELEBRATION_SECONDS;
  log(match, 'goal', { team: scoringTeam, scorer: scorer.name, score: [...match.score] });
  if (audio) {
    audio.ensure();
    playHorn(audio);
    playCheer(audio, true);
    playWhistle(audio, 1);
  }
}

function kickOffAfterGoal(match) {
  // The team that conceded kicks off.
  const scorerTeam = match.scorers[match.scorers.length - 1].team;
  match.kickoffTeam = 1 - scorerTeam;
  resetPositions(match, match.kickoffTeam);
  startCountdown(match, 1.2, 'KICK-OFF');
}

function nearestOutfield(team, ball) {
  const outfield = team.filter((p) => p.role !== 'GK');
  return nearestToBall(outfield.length > 0 ? outfield : team, ball);
}

function handleBallOut(match, where) {
  const last = match.ball.lastTouch;
  const awarded = last ? 1 - last.team : 0;
  const y = where === 'out-top' ? PITCH.top + BALL.radius + 2 : PITCH.bottom - BALL.radius - 2;
  const x = clamp(match.ball.x, PITCH.left + 50, PITCH.right - 50);
  placeBall(match.ball, x, y);
  // The nearest outfield player of the awarded team steps up to take it,
  // close enough to own the ball at once.
  const taker = nearestOutfield(match.players[awarded], match.ball);
  taker.x = x;
  taker.y = y + (where === 'out-top' ? 20 : -20);
  taker.vx = 0;
  taker.vy = 0;
  match.ball.lastTouch = { team: awarded, player: taker.index };
  match.state = STATES.KICKIN;
  match.stateTimer = KICKIN_FREEZE_SECONDS;
  setBanner(match, 'KICK-IN', `${match.teams[awarded].name} takes it`, KICKIN_FREEZE_SECONDS, 'info');
  log(match, 'kickin', { team: awarded });
}

function handleFoul(match, fouler, audio) {
  fouler.fouls += 1;
  const fouledTeam = 1 - fouler.team;
  const spot = { x: fouler.x, y: fouler.y };
  match.foulSpot = spot;
  placeBall(match.ball, spot.x, spot.y);
  const taker = nearestOutfield(match.players[fouledTeam], match.ball);
  taker.x = spot.x + (fouledTeam === 0 ? -20 : 20);
  taker.y = spot.y;
  taker.vx = 0;
  taker.vy = 0;
  match.ball.lastTouch = { team: fouledTeam, player: taker.index };
  let title = 'TENDANGAN BEBAS';
  let sub = `${match.teams[fouledTeam].name} — foul by ${fouler.name}`;
  if (fouler.fouls >= 2 && !fouler.carded) {
    fouler.carded = true;
    match.cards.push({ team: fouler.team, name: fouler.name });
    title = 'KARTU KUNING!';
    sub = `${fouler.name} (${match.teams[fouler.team].name}) — second foul`;
    log(match, 'yellow-card', { player: fouler.name, team: fouler.team });
  }
  match.state = STATES.FREEKICK;
  match.stateTimer = KICKIN_FREEZE_SECONDS;
  setBanner(match, title, sub, KICKIN_FREEZE_SECONDS, fouler.carded ? 'card' : 'info');
  log(match, 'foul', { player: fouler.name, team: fouler.team });
  void audio;
}

function finishMatch(match) {
  match.state = STATES.FULLTIME;
  match.winner = match.score[0] > match.score[1] ? 0 : match.score[1] > match.score[0] ? 1 : null;
  if (match.mode === 'tournament' && match.tournament) {
    if (match.tournament.stage === 'semi') {
      const playerWon = match.winner === 0;
      const next = recordSemi(match.tournament, playerWon, match.score);
      if (playerWon && next) {
        match.state = STATES.BRACKET;
        setBanner(match, 'TO THE FINAL!', `${match.teams[0].name} vs ${TEAMS[next].name}`, 0, 'info');
      }
    } else if (match.tournament.stage === 'final') {
      const playerWon = match.winner === 0;
      recordFinal(match.tournament, playerWon, match.score);
      match.champion = playerWon;
      if (playerWon) setBanner(match, 'CHAMPIONS!', `${match.teams[0].name} lift the Pelita Cup`, 0, 'goal');
    }
  }
  log(match, 'fulltime', { score: [...match.score], winner: match.winner });
}

function endHalf(match, audio) {
  if (match.half === 1) {
    match.half = 2;
    match.clockInHalf = 0;
    match.kickoffTeam = 1;
    resetPositions(match, 1);
    match.state = STATES.HALFTIME;
    match.stateTimer = HALFTIME_SECONDS;
    setBanner(match, 'BABAK KEDUA', 'Second half — 45 seconds', HALFTIME_SECONDS, 'info');
    log(match, 'halftime', { score: [...match.score] });
    if (audio) playWhistle(audio, 1);
  } else {
    if (audio) playWhistle(audio, 3);
    if (match.score[0] === match.score[1] && match.mode !== 'penalty') {
      setBanner(match, 'DRAW — PENALTIES', 'Level after 90 seconds', 1.5, 'info');
      startPenalties(match);
    } else {
      finishMatch(match);
    }
  }
}

// ---- human control ---------------------------------------------------------

function bestPassTarget(match, player, angle) {
  const mates = match.players[player.team].filter((m) => m !== player && m.role !== 'GK');
  let best = null;
  let bestScore = -Infinity;
  for (const mate of mates) {
    const dx = mate.x - player.x;
    const dy = mate.y - player.y;
    const d = Math.hypot(dx, dy);
    if (d < 30 || d > 620) continue;
    const mateAngle = Math.atan2(dy, dx);
    let diff = Math.abs(mateAngle - angle);
    if (diff > Math.PI) diff = Math.PI * 2 - diff;
    if (diff > 1.1) continue;
    const forward = (mate.x - player.x) * (player.team === 0 ? 1 : -1);
    const space = Math.min(...match.players[1 - player.team].map((o) => Math.hypot(o.x - mate.x, o.y - mate.y)));
    const score = forward * 0.5 + space - d * 0.2 - diff * 60;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

function humanShoot(match, player, angle, charge, audio) {
  const power = match.momentum[player.team] >= 1;
  if (power) match.momentum[player.team] = 0;
  doShoot(player, match.ball, angle, charge, power);
  match.stats.shots[player.team] += 1;
  const goalX = player.team === 0 ? PITCH.right : PITCH.left;
  const mouthAngle = Math.atan2(PITCH.midY - player.y, goalX - player.x);
  const spread = Math.atan2(PITCH.goalHeight / 2, Math.abs(goalX - player.x));
  if (Math.abs(angle - mouthAngle) < spread + 0.08) {
    match.stats.onTarget[player.team] += 1;
    match.momentum[player.team] = Math.min(1, match.momentum[player.team] + MOMENTUM.shotOnTarget);
  }
  if (power) {
    addShake(match.fx, 8);
    setBanner(match, 'POWER SHOT!', '', 0.8, 'goal');
  }
  if (audio) playKick(audio, power || charge > 0.6);
  log(match, 'shot', { team: player.team, charge: Number(charge.toFixed(2)), power });
}

function humanPass(match, player, angle, audio) {
  const target = bestPassTarget(match, player, angle);
  if (!target) return;
  const lead = 0.12;
  const tx = target.x + target.vx * lead;
  const ty = target.y + target.vy * lead;
  const passAngle = Math.atan2(ty - player.y, tx - player.x);
  doPass(player, match.ball, passAngle);
  match.stats.passes[player.team] += 1;
  match.pendingPass = { team: player.team, receiver: target.index, timer: 1.6 };
  if (audio) playKick(audio, false);
  log(match, 'pass', { team: player.team, to: target.name });
}

function applyHumanControl(match, team, input, dt, audio, chargeState, moveKeys, shootKeys, passKeys, tackleKeys, sprintKeys) {
  const player = match.players[team][match.active[team]];
  const axis = input.axis(moveKeys);
  const sprint = input.heldAny(sprintKeys);
  movePlayer(player, dt, axis.x, axis.y, sprint);

  // Charge the shot while Space is held with the ball; release to shoot.
  // Losing the ball mid-charge cancels the charge: no shot without the ball.
  const has = hasBall(player, match.ball);
  const shootHeld = input.heldAny(shootKeys);
  if (shootHeld && has) {
    chargeState.power = Math.min(1, chargeState.power + dt / 0.9);
    chargeState.charging = true;
  } else if (chargeState.charging) {
    if (has) {
      const aim = input.mouseFresh(2)
        ? Math.atan2(input.mouse.y - player.y, input.mouse.x - player.x)
        : player.angle;
      humanShoot(match, player, aim, chargeState.power, audio);
    }
    chargeState.power = 0;
    chargeState.charging = false;
  }
  if (input.consumeClick() && has && !chargeState.charging) {
    const aim = Math.atan2(input.mouse.clickY - player.y, input.mouse.clickX - player.x);
    humanShoot(match, player, aim, 0.6, audio);
  }
  if (input.consume(passKeys) && has) {
    const aim = input.mouseFresh(2)
      ? Math.atan2(input.mouse.y - player.y, input.mouse.x - player.x)
      : player.angle;
    humanPass(match, player, aim, audio);
  }
  if (input.consume(tackleKeys)) {
    const result = doTackle(player, match.ball, match.players[1 - team], dt);
    if (result === 'clean') {
      match.stats.tackles[team] += 1;
      match.momentum[team] = Math.min(1, match.momentum[team] + MOMENTUM.tackleClean);
      if (audio) playKick(audio, false);
      log(match, 'tackle-clean', { team });
    } else if (result === 'foul') {
      handleFoul(match, player, audio);
      return;
    }
  }
  // Auto-switch: when the ball is loose or with the other team, control the
  // mate nearest to it. Q switches by hand.
  const switchPressed = input.consume(KEY.switch);
  const nearest = nearestToBall(match.players[team], match.ball);
  const activeDist = Math.hypot(player.x - match.ball.x, player.y - match.ball.y);
  if (switchPressed) {
    const order = [...match.players[team]].sort((a, b) => Math.hypot(a.x - match.ball.x, a.y - match.ball.y) - Math.hypot(b.x - match.ball.x, b.y - match.ball.y));
    const next = order.find((p) => p.role !== 'GK' && p.index !== match.active[team]) || order[0];
    match.active[team] = next.index;
  } else if (nearest.index !== match.active[team] && nearest.role !== 'GK' && activeDist > 240 && match.ball.lastTouch?.team !== team) {
    match.active[team] = nearest.index;
  }
}

// ---- the step ---------------------------------------------------------------

function aiContext(match, team, dt) {
  const diff = DIFFICULTY[match.difficulty];
  return {
    ball: match.ball,
    mates: match.players[team],
    opponents: match.players[1 - team],
    pendingPass: match.pendingPass,
    ownGoalX: team === 0 ? PITCH.left : PITCH.right,
    attackGoalX: team === 0 ? PITCH.right : PITCH.left,
    difficulty: diff,
    rng: match.rng,
    dt,
    shoot(player, angle, charge, power) {
      if (power) match.momentum[player.team] = 0;
      doShoot(player, match.ball, angle, charge, power);
      match.stats.shots[player.team] += 1;
      const goalX = player.team === 0 ? PITCH.right : PITCH.left;
      const mouthAngle = Math.atan2(PITCH.midY - player.y, goalX - player.x);
      const spread = Math.atan2(PITCH.goalHeight / 2, Math.abs(goalX - player.x));
      if (Math.abs(angle - mouthAngle) < spread + 0.08) {
        match.stats.onTarget[player.team] += 1;
        match.momentum[player.team] = Math.min(1, match.momentum[player.team] + MOMENTUM.shotOnTarget);
      }
      log(match, 'shot', { team: player.team, charge: Number(charge.toFixed(2)), power, ai: true });
    },
    pass(player, angle) {
      doPass(player, match.ball, angle);
      match.stats.passes[player.team] += 1;
      // Name the intended receiver so it runs to meet the ball.
      const px = match.ball.x + Math.cos(angle) * 200;
      const py = match.ball.y + Math.sin(angle) * 200;
      let receiver = null;
      let bestD = Infinity;
      for (const mate of match.players[player.team]) {
        if (mate === player || mate.role === 'GK') continue;
        const d = Math.hypot(mate.x - px, mate.y - py);
        if (d < bestD) {
          bestD = d;
          receiver = mate;
        }
      }
      if (receiver) match.pendingPass = { team: player.team, receiver: receiver.index, timer: 1.6 };
    },
    tackle(player) {
      const result = doTackle(player, match.ball, match.players[1 - team], dt);
      if (result === 'clean') {
        match.stats.tackles[team] += 1;
        match.momentum[team] = Math.min(1, match.momentum[team] + MOMENTUM.tackleClean);
      } else if (result === 'foul') {
        handleFoul(match, player, null);
      }
    },
  };
}

function stepPlay(match, dt, input, audio) {
  match.clockInHalf += dt;
  match.elapsedTotal += dt;
  const touchTeam = match.ball.lastTouch ? match.ball.lastTouch.team : null;
  if (touchTeam !== null) match.stats.possession[touchTeam] += dt;

  // Human control (or AI for both sides in autopilot / self-test).
  const twoPlayer = match.mode === '2p';
  if (!match.autoPilot) {
    const p1Keys = twoPlayer
      ? { up: ['KeyW'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'] }
      : { up: KEY.up, down: KEY.down, left: KEY.left, right: KEY.right };
    applyHumanControl(match, 0, input, dt, audio, match.charge, p1Keys, KEY.shoot, KEY.pass, KEY.tackle, KEY.sprint);
    if (twoPlayer) {
      applyHumanControl(match, 1, input, dt, audio, match.charge2,
        { up: KEY.p2Up, down: KEY.p2Down, left: KEY.p2Left, right: KEY.p2Right },
        KEY.p2Shoot, KEY.p2Pass, KEY.p2Tackle, KEY.p2Sprint);
    }
  }
  // A foul during human control already changed the state: stop here.
  if (match.state !== STATES.PLAY) return;

  // AI for every player the humans are not controlling.
  for (let team = 0; team < 2; team += 1) {
    const ctx = aiContext(match, team, dt);
    for (const player of match.players[team]) {
      const controlled = !match.autoPilot && (team === 0 ? player.index === match.active[0] : twoPlayer && player.index === match.active[1]);
      if (controlled) continue;
      updateAi(player, ctx);
      if (match.state !== STATES.PLAY) return; // a foul changed the state
    }
  }

  // The ball: one step, then the event it reports.
  const event = stepBall(match.ball, dt, match.posts);
  if (event === 'goal-left') {
    onGoal(match, 1, audio);
    return;
  }
  if (event === 'goal-right') {
    onGoal(match, 0, audio);
    return;
  }
  if (event === 'out-top' || event === 'out-bottom') {
    handleBallOut(match, event);
    return;
  }
  if (event === 'post') {
    burstSparks(match.fx, match.rng, match.ball.x, match.ball.y);
    if (audio) playPost(audio);
    log(match, 'post', {});
  }

  // Ball-to-player contact, nearest player first so the ball has one owner.
  const all = [...match.players[0], ...match.players[1]]
    .map((p) => ({ p, d: Math.hypot(p.x - match.ball.x, p.y - match.ball.y) }))
    .sort((a, b) => a.d - b.d);
  for (const { p } of all) {
    if (touchBall(p, match.ball, dt)) break;
  }
  // A completed pass fills the meter: the intended receiver trapped it.
  if (match.pendingPass) {
    const pp = match.pendingPass;
    pp.timer -= dt;
    const receiver = match.players[pp.team][pp.receiver];
    if (receiver.touchTimer < 0.05) {
      match.stats.passesDone[pp.team] += 1;
      match.momentum[pp.team] = Math.min(1, match.momentum[pp.team] + MOMENTUM.passCompleted);
      match.pendingPass = null;
    } else if (pp.timer <= 0) {
      match.pendingPass = null;
    }
  }
  // Players never overlap.
  for (let i = 0; i < all.length; i += 1) {
    for (let j = i + 1; j < all.length; j += 1) {
      separatePlayers(all[i].p, all[j].p);
    }
  }
  for (let team = 0; team < 2; team += 1) {
    match.momentum[team] = Math.max(0, match.momentum[team] - MOMENTUM.decayPerSecond * dt);
  }
  stepEffects(match.fx, dt);

  if (match.clockInHalf >= HALF_SECONDS) endHalf(match, audio);
}

export function stepMatch(match, dt, input, audio) {
  match.time += dt;
  if (match.banner && match.banner.timer > 0) {
    match.banner.timer -= dt;
    if (match.banner.timer <= 0 && match.banner.timer !== 0) match.banner = null;
  }
  switch (match.state) {
    case STATES.MENU: {
      if (input.consume(KEY.confirm) || input.consumeClick()) {
        const item = MENU_ITEMS[match.menuIndex];
        match.difficulty = DIFFICULTY_KEYS[match.menuDifficulty];
        if (audio) audio.ensure();
        if (item === 'Quick Match') startQuickMatch(match, match.difficulty);
        else if (item === 'Tournament') startTournamentMatch(match, match.difficulty);
        else if (item === 'Penalty Shootout') startPenaltyMode(match, match.difficulty);
        else if (item === '2 Players') startTwoPlayer(match, match.difficulty);
      }
      if (input.consume(['ArrowUp', 'KeyW'])) {
        match.menuIndex = (match.menuIndex + MENU_ITEMS.length - 1) % MENU_ITEMS.length;
        if (audio) playClick(audio);
      }
      if (input.consume(['ArrowDown', 'KeyS'])) {
        match.menuIndex = (match.menuIndex + 1) % MENU_ITEMS.length;
        if (audio) playClick(audio);
      }
      if (input.consume(['ArrowLeft', 'KeyA'])) {
        match.menuDifficulty = (match.menuDifficulty + DIFFICULTY_KEYS.length - 1) % DIFFICULTY_KEYS.length;
        if (audio) playClick(audio);
      }
      if (input.consume(['ArrowRight', 'KeyD'])) {
        match.menuDifficulty = (match.menuDifficulty + 1) % DIFFICULTY_KEYS.length;
        if (audio) playClick(audio);
      }
      break;
    }
    case STATES.COUNTDOWN: {
      match.stateTimer -= dt;
      if (match.stateTimer <= 0) {
        match.state = STATES.PLAY;
        match.banner = null;
        if (audio) playWhistle(audio, 1);
        log(match, 'kickoff', { half: match.half });
      }
      break;
    }
    case STATES.PLAY: {
      if (input.consume(KEY.pause)) {
        match.pausedFrom = STATES.PLAY;
        match.state = STATES.PAUSE;
        if (audio) playClick(audio);
        break;
      }
      if (input.consume(KEY.mute) && audio) {
        match.muted = !match.muted;
        audio.setMuted(match.muted);
      }
      stepPlay(match, dt, input, audio);
      break;
    }
    case STATES.GOAL: {
      match.stateTimer -= dt;
      stepEffects(match.fx, dt);
      if (match.stateTimer <= 0) kickOffAfterGoal(match);
      break;
    }
    case STATES.KICKIN:
    case STATES.FREEKICK: {
      match.stateTimer -= dt;
      if (match.stateTimer <= 0) {
        match.state = STATES.PLAY;
        match.banner = null;
      }
      break;
    }
    case STATES.HALFTIME: {
      match.stateTimer -= dt;
      stepEffects(match.fx, dt);
      if (match.stateTimer <= 0) startCountdown(match, 1.5, 'BABAK 2 — KICK-OFF');
      break;
    }
    case STATES.PAUSE: {
      if (input.consume(['Escape'])) {
        match.state = STATES.MENU;
        match.banner = null;
      } else if (input.consume(['KeyP']) || input.consume(KEY.confirm)) {
        match.state = match.pausedFrom;
      }
      break;
    }
    case STATES.FULLTIME: {
      if (input.consume(KEY.rematch)) {
        if (match.mode === 'tournament' && match.tournament && match.tournament.stage === 'final') {
          startTournamentMatch(match, match.difficulty);
        } else if (match.mode === 'penalty') {
          startPenaltyMode(match, match.difficulty);
        } else if (match.mode === '2p') {
          startTwoPlayer(match, match.difficulty);
        } else {
          startQuickMatch(match, match.difficulty);
        }
      } else if (input.consume(['Escape']) || input.consume(KEY.confirm)) {
        match.state = STATES.MENU;
        match.banner = null;
      }
      break;
    }
    case STATES.PENALTIES: {
      if (input.consume(KEY.pause)) {
        match.pausedFrom = STATES.PENALTIES;
        match.state = STATES.PAUSE;
        break;
      }
      stepPenalties(match, dt, input, audio);
      stepEffects(match.fx, dt);
      break;
    }
    case STATES.BRACKET: {
      if (input.consume(KEY.confirm) || input.consumeClick()) {
        const final = match.tournament.final;
        startMatch(match, 'tournament', match.difficulty, final.home, final.away);
        match.tournament.stage = 'final';
      }
      break;
    }
    default:
      break;
  }
  void PLAYER;
  void BALL;
}
