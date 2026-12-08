// Gol Kilat — the renderer. One canvas, one frame, everything the judge
// sees: the stadium, the players with their numbers and the active ring,
// the ball with its trail, the scoreboard with the clock, the momentum
// meter, the banners, and the menu, results and bracket screens. Text is
// drawn large and high-contrast because the cover is read at 300 pixels
// wide: if it is not readable small, it is not in the game.
import { PITCH, TEAMS, VIEW } from './config.js';
import { drawStadium } from './pitch.js';
import { ballSpeed } from './ball.js';
import { MENU_ITEMS, STATES, clockText } from './match.js';
import { drawEffects, shakeOffset } from './effects.js';
import { bracketLines } from './tournament.js';

const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, colour, weight, align) {
  ctx.font = `${weight || 'bold'} ${size}px ${FONT}`;
  ctx.fillStyle = colour;
  ctx.textAlign = align || 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

function shadowedText(ctx, str, x, y, size, colour, weight, align) {
  ctx.font = `${weight || 'bold'} ${size}px ${FONT}`;
  ctx.textAlign = align || 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = Math.max(3, size / 7);
  ctx.strokeStyle = 'rgba(0,0,0,0.65)';
  ctx.strokeText(str, x, y);
  ctx.fillStyle = colour;
  ctx.fillText(str, x, y);
}

function drawBall(ctx, match) {
  const ball = match.ball;
  // Trail: the shot that rises is the shot you can see.
  for (let i = ball.trail.length - 1; i >= 1; i -= 1) {
    const p = ball.trail[i];
    const alpha = (1 - i / ball.trail.length) * 0.4;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = ball.hotFrames > 0 ? '#fb923c' : '#ffffff';
    ctx.beginPath();
    ctx.arc(p.x, p.y, ball.radius * (1 - i / (ball.trail.length * 1.6)), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(ball.x + 3, ball.y + 5, ball.radius * 0.9, ball.radius * 0.45, 0, 0, Math.PI * 2);
  ctx.fill();
  if (ball.hotFrames > 0) {
    ctx.fillStyle = 'rgba(251,146,60,0.35)';
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, ball.radius + 7, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(ball.x, ball.y, ball.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Classic pentagon dots.
  ctx.fillStyle = '#111827';
  const speed = ballSpeed(ball);
  const spin = match.time * (2 + speed / 240);
  for (let i = 0; i < 5; i += 1) {
    const a = spin + (i * Math.PI * 2) / 5;
    ctx.beginPath();
    ctx.arc(ball.x + Math.cos(a) * 4.4, ball.y + Math.sin(a) * 4.4, 1.7, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPlayer(ctx, match, player) {
  const team = match.teams[player.team];
  const isKeeper = player.role === 'GK';
  const colour = isKeeper ? team.keeperColour : team.colour;
  const dark = isKeeper ? '#7c2d12' : team.dark;
  let x = player.x;
  let y = player.y;
  // Celebration: a hop.
  if (player.celebrateTimer > 0) {
    y -= Math.abs(Math.sin(match.time * 10)) * 8;
  }
  const active = match.players[player.team][match.active[player.team]] === player
    && (match.state === STATES.PLAY || match.state === STATES.COUNTDOWN);
  const humanControlled = match.mode !== '2p'
    ? player.team === 0 && active
    : active;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(x + 2, y + 5, 13, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  // Active ring + arrow for the controlled player.
  if (humanControlled && (match.state === STATES.PLAY || match.state === STATES.COUNTDOWN)) {
    const pulse = 1 + Math.sin(match.time * 6) * 0.08;
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, 19 * pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.moveTo(x, y - 30);
    ctx.lineTo(x - 7, y - 40);
    ctx.lineTo(x + 7, y - 40);
    ctx.closePath();
    ctx.fill();
  }
  // Body: bold kit colour, dark rim, white number.
  ctx.fillStyle = colour;
  ctx.strokeStyle = dark;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(x, y, player.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Facing tick.
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + Math.cos(player.angle) * (player.radius + 4), y + Math.sin(player.angle) * (player.radius + 4));
  ctx.stroke();
  text(ctx, String(player.index + 1), x, y + 0.5, 12, '#ffffff', 'bold');
  // Sprinting: a small motion streak behind the player.
  if (player.sprinting) {
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x - player.vx * 0.03, y - player.vy * 0.03);
    ctx.lineTo(x - player.vx * 0.07, y - player.vy * 0.07);
    ctx.stroke();
  }
  // Yellow card marker.
  if (player.carded) {
    ctx.fillStyle = '#facc15';
    ctx.fillRect(x + 10, y - 22, 7, 10);
    ctx.strokeStyle = '#713f12';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 10, y - 22, 7, 10);
  }
  // Charge bar above the controlled player while a shot is charging.
  if (humanControlled && match.charge.charging && player.team === 0) {
    drawChargeBar(ctx, x, y - 48, match.charge.power);
  }
  if (humanControlled && match.charge2.charging && player.team === 1) {
    drawChargeBar(ctx, x, y - 48, match.charge2.power);
  }
  // Stamina bar under the controlled player.
  if (humanControlled && (match.state === STATES.PLAY)) {
    const w = 30;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(x - w / 2, y + 20, w, 5);
    ctx.fillStyle = player.stamina > 0.35 ? '#4ade80' : '#f87171';
    ctx.fillRect(x - w / 2, y + 20, w * player.stamina, 5);
  }
}

function drawChargeBar(ctx, x, y, power) {
  const w = 46;
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  roundRect(ctx, x - w / 2, y, w, 8, 4);
  ctx.fill();
  const grad = ctx.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
  grad.addColorStop(0, '#facc15');
  grad.addColorStop(1, '#ef4444');
  ctx.fillStyle = grad;
  roundRect(ctx, x - w / 2, y, w * power, 8, 4);
  ctx.fill();
  if (power >= 0.99) text(ctx, 'MAX', x, y - 10, 10, '#f87171', 'bold');
}

function drawScoreboard(ctx, match) {
  const w = 560;
  const x = (VIEW.width - w) / 2;
  const y = 8;
  const h = 52;
  ctx.fillStyle = 'rgba(10,15,30,0.88)';
  roundRect(ctx, x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, x, y, w, h, 12);
  ctx.stroke();
  // Team names and score.
  text(ctx, match.teams[0].short, x + 92, y + 26, 22, match.teams[0].light, 'bold');
  text(ctx, String(match.score[0]), x + 218, y + 27, 34, '#ffffff', 'bold');
  text(ctx, '-', x + 280, y + 27, 28, '#94a3b8', 'bold');
  text(ctx, String(match.score[1]), x + 342, y + 27, 34, '#ffffff', 'bold');
  text(ctx, match.teams[1].short, x + 468, y + 26, 22, match.teams[1].light, 'bold');
  // Clock and half, centred under the score.
  const clock = match.state === STATES.PENALTIES ? 'PEN' : clockText(match);
  const half = match.state === STATES.PENALTIES ? 'SHOOTOUT' : `BABAK ${match.half}`;
  text(ctx, `${clock}  •  ${half}`, x + 280, y + h - 12, 11, '#cbd5e1', 'bold');
  // Mode + difficulty, bottom-left; mute state, bottom-right.
  const modeLabel = match.mode === 'quick' ? 'QUICK MATCH'
    : match.mode === 'tournament' ? `TOURNAMENT — ${match.tournament ? match.tournament.stage.toUpperCase() : ''}`
      : match.mode === '2p' ? '2 PLAYERS — LOCAL'
        : 'PENALTY SHOOTOUT';
  text(ctx, `${modeLabel}  •  ${match.difficulty.toUpperCase()}`, 14, VIEW.height - 12, 12, '#e2e8f0', 'bold', 'left');
  text(ctx, match.muted ? 'M — MUTED' : 'M — SOUND ON', VIEW.width - 14, VIEW.height - 12, 12, '#e2e8f0', 'bold', 'right');
}

function drawMomentum(ctx, match) {
  const w = 320;
  const x = (VIEW.width - w) / 2;
  const y = VIEW.height - 34;
  const team = 0;
  const value = match.momentum[team];
  const ready = value >= 1;
  ctx.fillStyle = 'rgba(10,15,30,0.8)';
  roundRect(ctx, x - 92, y, w + 184, 24, 12);
  ctx.fill();
  text(ctx, 'MOMENTUM', x - 78, y + 13, 11, '#fbbf24', 'bold', 'left');
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  roundRect(ctx, x, y + 5, w, 14, 7);
  ctx.fill();
  const grad = ctx.createLinearGradient(x, 0, x + w, 0);
  grad.addColorStop(0, '#38bdf8');
  grad.addColorStop(1, '#f97316');
  ctx.fillStyle = grad;
  if (value > 0.01) {
    roundRect(ctx, x, y + 5, w * value, 14, 7);
    ctx.fill();
  }
  if (ready) {
    text(ctx, 'POWER SHOT READY!', x + w + 10, y + 13, 12, '#fb923c', 'bold', 'left');
  } else {
    text(ctx, 'Pass • Tackle • Shoot to fill', x + w + 10, y + 13, 11, '#94a3b8', 'bold', 'left');
  }
}

function drawBanner(ctx, match, dt) {
  const banner = match.banner;
  if (!banner) return;
  // Spring the banner in: fast, with a little overshoot, and interruptible —
  // a new banner restarts the spring instead of queuing behind the old one.
  if (!match.ui) match.ui = { scale: 0.6, vel: 0, key: null };
  const ui = match.ui;
  const key = banner.title + banner.sub;
  if (ui.key !== key) {
    ui.key = key;
    ui.scale = 0.6;
    ui.vel = 0;
  }
  ui.vel += (1 - ui.scale) * 170 * dt;
  ui.vel *= Math.exp(-9 * dt);
  ui.scale += ui.vel * dt;
  const cx = VIEW.width / 2;
  const cy = 300;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(ui.scale, ui.scale);
  const colour = banner.tone === 'goal' ? '#fbbf24' : banner.tone === 'card' ? '#facc15' : '#ffffff';
  shadowedText(ctx, banner.title, 0, -12, 64, colour, 'bold');
  if (banner.sub) shadowedText(ctx, banner.sub, 0, 34, 22, '#ffffff', 'bold');
  ctx.restore();
}

function drawCountdown(ctx, match) {
  // The banner (KICK-OFF!, BABAK 2…) already says what is happening and
  // sits on the same spot — never print the number over it.
  if (match.banner) return;
  const n = Math.ceil(match.stateTimer);
  const label = n > 0 ? String(n) : 'GO!';
  shadowedText(ctx, label, VIEW.width / 2, 300, 92, '#ffffff', 'bold');
}

function drawControlsHint(ctx, match) {
  const lines = match.mode === '2p'
    ? ['P1: WASD move • SPACE shoot (hold = power) • E pass • F tackle • Q switch • SHIFT sprint',
      'P2: ARROWS move • . shoot • , pass • / tackle • R-SHIFT sprint    •    P pause • M mute']
    : ['WASD / ARROWS move • SPACE shoot (hold to charge) • E pass • F tackle • Q switch • SHIFT sprint',
      'Click to shoot toward the mouse • P pause • R rematch • M mute'];
  text(ctx, lines[0], VIEW.width / 2, 648, 13, 'rgba(255,255,255,0.85)', 'bold');
  text(ctx, lines[1], VIEW.width / 2, 668, 13, 'rgba(255,255,255,0.85)', 'bold');
}

function drawMenu(ctx, match) {
  ctx.fillStyle = 'rgba(4,8,20,0.72)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const cx = VIEW.width / 2;
  shadowedText(ctx, 'GOL KILAT', cx, 130, 84, '#fbbf24', 'bold');
  shadowedText(ctx, 'Derby kilat di Stadion Pelita  •  5 v 5  •  90 detik', cx, 186, 20, '#ffffff', 'bold');
  // Mode list.
  const listY = 250;
  MENU_ITEMS.forEach((item, i) => {
    const y = listY + i * 52;
    const selected = i === match.menuIndex;
    if (selected) {
      ctx.fillStyle = 'rgba(251,191,36,0.92)';
      roundRect(ctx, cx - 220, y - 22, 440, 44, 10);
      ctx.fill();
      text(ctx, item, cx, y, 24, '#111827', 'bold');
    } else {
      text(ctx, item, cx, y, 24, '#e2e8f0', 'bold');
    }
  });
  // Difficulty selector.
  const diffY = listY + MENU_ITEMS.length * 52 + 18;
  const diffs = ['Rookie', 'Pro', 'World Class'];
  const labels = diffs.map((d, i) => (i === match.menuDifficulty ? `[ ${d} ]` : d)).join('    ');
  text(ctx, `Difficulty:  ${labels}`, cx, diffY, 19, '#fbbf24', 'bold');
  text(ctx, '↑ ↓ choose mode   •   ← → difficulty   •   ENTER play   •   Click = Quick Match', cx, diffY + 36, 15, '#cbd5e1', 'bold');
  text(ctx, 'Pelita Biru vs Kilat Merah  •  Tournament: 4 clubs, semi-final + final  •  Penalties decide a draw', cx, 560, 15, '#ffffff', 'bold');
  drawControlsHint(ctx, match);
}

function drawResults(ctx, match) {
  ctx.fillStyle = 'rgba(4,8,20,0.78)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const cx = VIEW.width / 2;
  const title = match.champion ? 'CHAMPIONS!' : match.state === STATES.BRACKET ? 'TO THE FINAL!' : 'FULL TIME';
  const titleColour = match.champion ? '#fbbf24' : '#ffffff';
  shadowedText(ctx, title, cx, 96, 64, titleColour, 'bold');
  if (match.champion) shadowedText(ctx, 'Pelita Biru lift the Pelita Cup', cx, 146, 20, '#fde68a', 'bold');
  // Score.
  text(ctx, match.teams[0].name, cx - 190, 196, 24, match.teams[0].light, 'bold');
  text(ctx, `${match.score[0]}  —  ${match.score[1]}`, cx, 196, 52, '#ffffff', 'bold');
  text(ctx, match.teams[1].name, cx + 190, 196, 24, match.teams[1].light, 'bold');
  // Scorers.
  const scorers = match.scorers.map((s) => `${s.name} ${s.minute === 'PEN' ? '(pen)' : `${s.minute}'`}`).join('   •   ');
  text(ctx, scorers || 'No goals — a goalless draw', cx, 244, 17, '#e2e8f0', 'bold');
  // Stats table.
  const s = match.stats;
  const totalPoss = s.possession[0] + s.possession[1];
  const poss0 = totalPoss > 0 ? Math.round((s.possession[0] / totalPoss) * 100) : 50;
  const rows = [
    ['Shots', s.shots[0], s.shots[1]],
    ['On target', s.onTarget[0], s.onTarget[1]],
    ['Passes', s.passes[0], s.passes[1]],
    ['Clean tackles', s.tackles[0], s.tackles[1]],
    ['Possession', `${poss0}%`, `${100 - poss0}%`],
  ];
  const tableY = 292;
  text(ctx, match.teams[0].short, cx - 150, tableY, 15, match.teams[0].light, 'bold');
  text(ctx, match.teams[1].short, cx + 150, tableY, 15, match.teams[1].light, 'bold');
  rows.forEach((row, i) => {
    const y = tableY + 30 + i * 28;
    text(ctx, row[0], cx, y, 16, '#94a3b8', 'bold');
    text(ctx, String(row[1]), cx - 150, y, 16, '#ffffff', 'bold');
    text(ctx, String(row[2]), cx + 150, y, 16, '#ffffff', 'bold');
  });
  // Cards.
  if (match.cards.length > 0) {
    const cards = match.cards.map((c) => c.name).join(',  ');
    text(ctx, 'Yellow cards: ' + cards, cx, tableY + 30 + rows.length * 28 + 8, 15, '#facc15', 'bold');
  }
  // Tournament bracket mini.
  if (match.tournament) {
    drawBracketMini(ctx, match, 560);
  }
  text(ctx, 'R — Main Lagi      •      ENTER / ESC — Menu', cx, 668, 17, '#fbbf24', 'bold');
}

function drawBracketMini(ctx, match, y) {
  const cx = VIEW.width / 2;
  const lines = bracketLines(match.tournament);
  text(ctx, 'PELITA CUP — BRACKET', cx, y, 14, '#94a3b8', 'bold');
  lines.forEach((line, i) => {
    const tie = line.tie;
    const home = TEAMS[tie.home];
    const away = TEAMS[tie.away];
    const score = tie.score ? `${tie.score.home}-${tie.score.away}${tie.score.pens ? ` (pens ${tie.score.pens})` : ''}` : 'vs';
    text(ctx, `${line.label}:  ${home.short} ${score} ${away.short}`, cx, y + 24 + i * 22, 15, '#e2e8f0', 'bold');
  });
}

function drawBracketScreen(ctx, match) {
  ctx.fillStyle = 'rgba(4,8,20,0.8)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const cx = VIEW.width / 2;
  shadowedText(ctx, 'TO THE FINAL!', cx, 120, 64, '#fbbf24', 'bold');
  shadowedText(ctx, `${match.teams[0].name} win the semi-final ${match.score[0]}-${match.score[1]}`, cx, 176, 20, '#ffffff', 'bold');
  const lines = bracketLines(match.tournament);
  lines.forEach((line, i) => {
    const tie = line.tie;
    const home = TEAMS[tie.home];
    const away = TEAMS[tie.away];
    const score = tie.score ? `${tie.score.home}-${tie.score.away}${tie.score.pens ? ` (pens ${tie.score.pens})` : ''}` : 'vs';
    const y = 250 + i * 44;
    text(ctx, line.label, cx, y - 14, 13, '#94a3b8', 'bold');
    text(ctx, `${home.name}  ${score}  ${away.name}`, cx, y + 12, 24, '#ffffff', 'bold');
  });
  text(ctx, 'ENTER — Play the final', cx, 560, 20, '#fbbf24', 'bold');
}

function drawPenaltyOverlay(ctx, match) {
  const pen = match.penalties;
  if (!pen) return;
  const cx = VIEW.width / 2;
  const y = 640;
  const shooting = pen.shooterTeam === 0;
  const label = pen.phase === 'aim'
    ? (shooting ? 'SHOOT!  ← → pick a side, hold SPACE, release to shoot' : 'KEEPER!  ← → pick a dive side')
    : pen.message;
  text(ctx, label, cx, y - 34, 16, '#ffffff', 'bold');
  // Three side boxes.
  for (let i = -1; i <= 1; i += 1) {
    const bx = cx + i * 74 - 30;
    const picked = shooting ? pen.side === i : pen.keeperPick === i;
    ctx.fillStyle = picked ? '#fbbf24' : 'rgba(255,255,255,0.14)';
    roundRect(ctx, bx, y - 14, 60, 28, 8);
    ctx.fill();
    text(ctx, i === -1 ? '◀ LEFT' : i === 0 ? 'CENTRE' : 'RIGHT ▶', bx + 30, y + 1, 11, picked ? '#111827' : '#e2e8f0', 'bold');
  }
  // Penalty score.
  text(ctx, `PENALTIES  ${match.teams[0].short} ${pen.scores[0]} — ${pen.scores[1]} ${match.teams[1].short}   (taken ${pen.taken[0]}–${pen.taken[1]})`, cx, y + 34, 15, '#fbbf24', 'bold');
  if (match.charge.charging && shooting) drawChargeBar(ctx, cx, y - 66, match.charge.power);
}

function drawPause(ctx) {
  ctx.fillStyle = 'rgba(4,8,20,0.7)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  shadowedText(ctx, 'PAUSED', VIEW.width / 2, 300, 64, '#ffffff', 'bold');
  text(ctx, 'P — resume      •      ESC — quit to menu', VIEW.width / 2, 360, 18, '#cbd5e1', 'bold');
}

// The frame. `dt` is the real frame time, used only for the banner spring.
export function drawMatch(ctx, match, dt) {
  const celebrating = match.state === STATES.GOAL || match.fx.crowd > 0.4;
  ctx.save();
  const shake = shakeOffset(match.fx, match.rng);
  ctx.translate(shake.x, shake.y);
  drawStadium(ctx, match.time, celebrating);
  const inGame = match.state !== STATES.MENU;
  if (inGame) {
    for (const team of match.players) {
      for (const player of team) drawPlayer(ctx, match, player);
    }
    drawBall(ctx, match);
  }
  drawEffects(ctx, match.fx);
  ctx.restore();

  // HUD above the world, unshaken so it stays readable.
  if (inGame) {
    drawScoreboard(ctx, match);
    if (match.state === STATES.PLAY || match.state === STATES.COUNTDOWN || match.state === STATES.GOAL) {
      drawMomentum(ctx, match);
    }
  }
  if (match.state === STATES.MENU) {
    drawMenu(ctx, match);
  } else if (match.state === STATES.COUNTDOWN) {
    drawCountdown(ctx, match);
  } else if (match.state === STATES.FULLTIME) {
    drawResults(ctx, match);
  } else if (match.state === STATES.BRACKET) {
    drawBracketScreen(ctx, match);
  } else if (match.state === STATES.PENALTIES) {
    drawPenaltyOverlay(ctx, match);
  } else if (match.state === STATES.PAUSE) {
    drawPause(ctx);
  }
  if (match.state === STATES.PLAY || match.state === STATES.GOAL || match.state === STATES.KICKIN || match.state === STATES.FREEKICK) {
    drawControlsHint(ctx, match);
  }
  drawBanner(ctx, match, dt);
}
