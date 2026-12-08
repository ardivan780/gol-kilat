// Gol Kilat — boot and the one loop. Input is read every frame, the world
// advances in fixed 1/120 s steps (several in a slow frame, none in a fast
// one), and the renderer paints what is there.
//
// ?seed=N fixes the match. ?shot=cover|kickoff|goal|end (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot. ?selftest=1 plays a whole match
// with both sides on autopilot and writes the verdict into the page, so a
// headless browser can prove the game ends, the score only moves on goals,
// and nothing soft-locks.
import { BEST_KEY, STEP } from './config.js';
import { makeRng } from './random.js';
import { createMatch, STATES, startQuickMatch, startPenaltyMode, stepMatch } from './match.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { drawMatch } from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const selftest = params.get('selftest') === '1';
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);
const rng = makeRng(seed);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const resultEl = document.getElementById('selftest-result');
const match = createMatch(rng, seed);
const audio = createAudio();
window.__match = match;
window.__seed = seed;

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score lasts this visit.
  }
}

function runShot(name) {
  stageShot(name, match);
  const ctx = canvas.getContext('2d');
  let painted = 0;
  function paint() {
    drawMatch(ctx, match, 1 / 60);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

// The self-test: two full autopilot matches (a quick match, which may go to
// penalties, and a penalty shootout on its own), checked against the game's
// invariants. It runs synchronously and reports into the DOM.
function runSelftest() {
  const input = {
    axis: () => ({ x: 0, y: 0 }),
    heldAny: () => false,
    consume: () => false,
    consumeClick: () => false,
    mouseFresh: () => false,
    mouse: { x: 640, y: 360, clickX: 0, clickY: 0 },
  };
  const checks = [];
  function check(name, ok, detail) {
    checks.push({ name, ok, detail: detail || '' });
  }
  function positionsFinite(m) {
    for (const team of m.players) {
      for (const p of team) {
        if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) return false;
      }
    }
    return Number.isFinite(m.ball.x) && Number.isFinite(m.ball.y);
  }

  // Match 1: a full quick match on autopilot.
  const rng1 = makeRng(7);
  const m1 = createMatch(rng1, 7);
  m1.autoPilot = true;
  startQuickMatch(m1, 'pro');
  let steps = 0;
  const maxSteps = 400000;
  let goalEvents = 0;
  let lastScore = 0;
  let scoreViolation = '';
  let clockAdvancedOutsidePlay = false;
  let steps1 = 0;
  while (m1.state !== STATES.FULLTIME && steps < maxSteps) {
    const before = m1.elapsedTotal;
    const wasPlay = m1.state === STATES.PLAY;
    stepMatch(m1, STEP, input, null);
    steps += 1;
    if (!wasPlay && m1.elapsedTotal !== before) clockAdvancedOutsidePlay = true;
    const score = m1.score[0] + m1.score[1];
    if (score !== lastScore) {
      const goalLogs = m1.events.filter((e) => e.kind === 'goal' || e.kind === 'penalty-goal').length;
      if (goalLogs !== score) scoreViolation = `score ${score} but ${goalLogs} goal events`;
      goalEvents = goalLogs;
      lastScore = score;
    }
    if (!positionsFinite(m1)) {
      check('positions-finite', false, `NaN at step ${steps}`);
      break;
    }
  }
  steps1 = steps;
  check('match-ends', m1.state === STATES.FULLTIME, `state=${m1.state} after ${steps1} steps`);
  check('score-moves-only-on-goal', scoreViolation === '', scoreViolation || `${goalEvents} goals, final ${m1.score[0]}-${m1.score[1]}`);
  check('clock-only-in-play', !clockAdvancedOutsidePlay, '');
  check('positions-finite', positionsFinite(m1), '');
  check('scorers-match-score', m1.scorers.length === m1.score[0] + m1.score[1], `${m1.scorers.length} scorers for ${m1.score[0] + m1.score[1]} goals`);
  check('no-negative-clock', m1.clockInHalf >= 0 && m1.elapsedTotal <= 90 + 0.01 + 30, `elapsed=${m1.elapsedTotal.toFixed(1)}`);

  // Match 2: a penalty shootout on its own.
  const rng2 = makeRng(21);
  const m2 = createMatch(rng2, 21);
  m2.autoPilot = true;
  startPenaltyMode(m2, 'pro');
  steps = 0;
  while (m2.state !== STATES.FULLTIME && steps < maxSteps) {
    stepMatch(m2, STEP, input, null);
    steps += 1;
    if (!positionsFinite(m2)) {
      check('penalties-positions-finite', false, `NaN at step ${steps}`);
      break;
    }
  }
  check('penalties-end', m2.state === STATES.FULLTIME, `state=${m2.state} after ${steps} steps`);
  check('penalties-decided', m2.score[0] !== m2.score[1], `score ${m2.score[0]}-${m2.score[1]}`);
  check('penalties-positions-finite', positionsFinite(m2), '');

  const failed = checks.filter((c) => !c.ok);
  const verdict = {
    pass: failed.length === 0,
    checks,
    match1: { score: m1.score, steps: steps1, events: m1.events.length },
    match2: { score: m2.score, steps },
  };
  const text = JSON.stringify(verdict);
  if (resultEl) resultEl.textContent = text;
  document.title = failed.length === 0 ? 'SELFTEST PASS' : 'SELFTEST FAIL';
  window.__selftest = verdict;
  // Paint the finished match so a screenshot shows a real end state.
  const ctx = canvas.getContext('2d');
  drawMatch(ctx, m1, 1 / 60);
  window.__shotReady = true;
}

function runGame() {
  const input = createInput(canvas);
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    accumulator += dt;
    input.tick(dt);
    let guard = 0;
    while (accumulator >= STEP && guard < 40) {
      const before = match.state;
      stepMatch(match, STEP, input, audio);
      accumulator -= STEP;
      guard += 1;
      if (match.state === STATES.FULLTIME && before !== STATES.FULLTIME) {
        const margin = match.score[0] - match.score[1];
        if (margin > best) {
          best = margin;
          saveBest(best);
        }
        announce(`Full time. ${match.teams[0].name} ${match.score[0]}, ${match.teams[1].name} ${match.score[1]}.`);
      }
    }
    const ctx = canvas.getContext('2d');
    drawMatch(ctx, match, dt);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && match.state === STATES.PLAY) {
      match.pausedFrom = STATES.PLAY;
      match.state = STATES.PAUSE;
      announce('Paused.');
    }
  });

  announce('Gol Kilat. Press Enter to play — WASD to move, Space to shoot.');
  requestAnimationFrame(frame);
}

if (selftest) runSelftest();
else if (shot) runShot(shot);
else runGame();
