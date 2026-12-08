// Gol Kilat — the stadium: night match at Stadion Pelita. Stands full of
// crowd dots, advertising boards, floodlit mowing stripes, and every line a
// soccer pitch needs: touchlines, halfway line, centre circle, penalty boxes,
// six-yard boxes, penalty spots, arcs, and two goals with nets.
import { ADVERTS, PITCH, VIEW } from './config.js';

const STRIPES = 12;

function drawStands(ctx, time, celebrating, homeColour) {
  // The dark bowl around the pitch, with a crowd of dots that jumps when a
  // goal goes in: the crowd reacts to the ball crossing the line.
  ctx.fillStyle = '#0b1526';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const jump = celebrating ? 1 : 0;
  for (let row = 0; row < 3; row += 1) {
    const y = 18 + row * 20;
    for (let x = 14; x < VIEW.width - 10; x += 13) {
      const wave = Math.sin((x + time * 340) * 0.045 + row * 1.7);
      const lift = jump > 0 ? Math.abs(Math.sin(x * 0.11 + time * 9)) * 7 : 0;
      const shade = 0.45 + 0.55 * Math.abs(Math.sin(x * 0.37 + row * 2.1));
      const r = Math.floor(120 + 100 * shade);
      const g = Math.floor(110 + 90 * shade);
      const b = Math.floor(100 + 80 * shade);
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.beginPath();
      ctx.arc(x, y + wave * 1.5 - lift, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Floodlight glow in the corners.
  const glow = ctx.createRadialGradient(60, 30, 4, 60, 30, 260);
  glow.addColorStop(0, 'rgba(255,244,200,0.20)');
  glow.addColorStop(1, 'rgba(255,244,200,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 340, 200);
  const glow2 = ctx.createRadialGradient(VIEW.width - 60, 30, 4, VIEW.width - 60, 30, 260);
  glow2.addColorStop(0, 'rgba(255,244,200,0.20)');
  glow2.addColorStop(1, 'rgba(255,244,200,0)');
  ctx.fillStyle = glow2;
  ctx.fillRect(VIEW.width - 340, 0, 340, 200);
  void homeColour;
}

function drawAdverts(ctx) {
  const boards = [];
  const w = 172;
  const gap = 10;
  for (let i = 0; i < 6; i += 1) {
    boards.push({ x: PITCH.left + i * (w + gap), y: PITCH.top - 30, text: ADVERTS[i % ADVERTS.length] });
    boards.push({ x: PITCH.left + i * (w + gap), y: PITCH.bottom + 8, text: ADVERTS[(i + 2) % ADVERTS.length] });
  }
  for (const board of boards) {
    ctx.fillStyle = '#111827';
    ctx.fillRect(board.x, board.y, w, 20);
    ctx.strokeStyle = '#374151';
    ctx.lineWidth = 1;
    ctx.strokeRect(board.x + 0.5, board.y + 0.5, w, 20);
    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(board.text, board.x + w / 2, board.y + 11);
  }
}

function drawPitchGrass(ctx) {
  const stripeW = PITCH.width / STRIPES;
  for (let i = 0; i < STRIPES; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#2f9e44' : '#2a8f3d';
    ctx.fillRect(PITCH.left + i * stripeW, PITCH.top, stripeW + 1, PITCH.height);
  }
}

function drawPitchLines(ctx) {
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 3;
  // Touchlines and halfway line.
  ctx.strokeRect(PITCH.left, PITCH.top, PITCH.width, PITCH.height);
  ctx.beginPath();
  ctx.moveTo(PITCH.midX, PITCH.top);
  ctx.lineTo(PITCH.midX, PITCH.bottom);
  ctx.stroke();
  // Centre circle and spot.
  ctx.beginPath();
  ctx.arc(PITCH.midX, PITCH.midY, PITCH.centreRadius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH.midX, PITCH.midY, 4, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes, six-yard boxes, spots and arcs, both ends.
  for (const side of [-1, 1]) {
    const edge = side < 0 ? PITCH.left : PITCH.right;
    const bx = side < 0 ? edge : edge - PITCH.boxDepth;
    ctx.strokeRect(bx, PITCH.midY - PITCH.boxHeight / 2, PITCH.boxDepth, PITCH.boxHeight);
    const sx = side < 0 ? edge : edge - PITCH.sixYardDepth;
    ctx.strokeRect(sx, PITCH.midY - PITCH.sixYardHeight / 2, PITCH.sixYardDepth, PITCH.sixYardHeight);
    const spotX = side < 0 ? edge + PITCH.spotDistance : edge - PITCH.spotDistance;
    ctx.beginPath();
    ctx.arc(spotX, PITCH.midY, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    const arcX = side < 0 ? edge + PITCH.spotDistance : edge - PITCH.spotDistance;
    const start = side < 0 ? -0.93 : Math.PI - 0.93;
    const end = side < 0 ? 0.93 : Math.PI + 0.93;
    ctx.arc(arcX, PITCH.midY, 62, start, end);
    ctx.stroke();
    // Corner arcs.
    for (const cornerY of [PITCH.top, PITCH.bottom]) {
      ctx.beginPath();
      const a0 = cornerY === PITCH.top ? 0 : -Math.PI / 2;
      const a1 = cornerY === PITCH.top ? Math.PI / 2 : 0;
      const cx = side < 0 ? edge : edge;
      ctx.arc(cx, cornerY, 14, a0, a1);
      ctx.stroke();
    }
  }
}

function drawGoals(ctx) {
  for (const side of [-1, 1]) {
    const edge = side < 0 ? PITCH.left : PITCH.right;
    const gx = side < 0 ? edge - PITCH.goalDepth : edge;
    const top = PITCH.midY - PITCH.goalHeight / 2;
    // Net: pale grid behind the line.
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(gx, top, PITCH.goalDepth, PITCH.goalHeight);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 1;
    for (let x = gx + 6; x < gx + PITCH.goalDepth; x += 8) {
      ctx.beginPath();
      ctx.moveTo(x, top);
      ctx.lineTo(x, top + PITCH.goalHeight);
      ctx.stroke();
    }
    for (let y = top + 8; y < top + PITCH.goalHeight; y += 10) {
      ctx.beginPath();
      ctx.moveTo(gx, y);
      ctx.lineTo(gx + PITCH.goalDepth, y);
      ctx.stroke();
    }
    // Posts and crossbar: thick white.
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(edge, top);
    ctx.lineTo(gx + (side < 0 ? 0 : PITCH.goalDepth), top);
    ctx.lineTo(gx + (side < 0 ? 0 : PITCH.goalDepth), top + PITCH.goalHeight);
    ctx.lineTo(edge, top + PITCH.goalHeight);
    ctx.stroke();
  }
}

// The posts are circles the ball bounces off: two per goal.
export function goalPosts() {
  const posts = [];
  for (const side of [-1, 1]) {
    const edge = side < 0 ? PITCH.left : PITCH.right;
    for (const dy of [-PITCH.goalHeight / 2, PITCH.goalHeight / 2]) {
      posts.push({ x: edge, y: PITCH.midY + dy, r: 5 });
    }
  }
  return posts;
}

// Paint the whole stadium in one call. `time` is the accumulated match time
// (seconds), `celebrating` is true while a goal is being celebrated.
export function drawStadium(ctx, time, celebrating) {
  drawStands(ctx, time, celebrating, '#2563eb');
  drawPitchGrass(ctx);
  drawPitchLines(ctx);
  drawGoals(ctx);
  drawAdverts(ctx);
}
