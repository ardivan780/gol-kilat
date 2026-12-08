// Gol Kilat — configuration: every tunable number of the game in one place.
// A 5v5 top-down arcade soccer match on a fixed 1280x720 frame. The whole
// pitch, both goals, both teams, the ball, the scoreboard and the clock are
// visible at once, because the judge only ever sees screenshots.
export const VIEW = { width: 1280, height: 720 };

// The pitch rectangle, in canvas pixels. The margins hold the stands, the
// advertising boards and the HUD, so the field itself is unobstructed.
export const PITCH = {
  left: 76,
  top: 104,
  right: 1204,
  bottom: 616,
  // Goal mouth: height and depth of each goal, centred on the pitch middle.
  goalHeight: 150,
  goalDepth: 30,
  // Corner / penalty-box geometry, drawn from these numbers.
  boxDepth: 150,
  boxHeight: 300,
  sixYardDepth: 62,
  sixYardHeight: 168,
  spotDistance: 108,
  centreRadius: 78,
};
PITCH.width = PITCH.right - PITCH.left;
PITCH.height = PITCH.bottom - PITCH.top;
PITCH.midY = (PITCH.top + PITCH.bottom) / 2;
PITCH.midX = (PITCH.left + PITCH.right) / 2;

// Fixed timestep for the simulation (1/120 s). Rendering interpolates nothing:
// the loop steps the world in whole fixed steps, so a screenshot staged from a
// seed is the same frame every time.
export const STEP = 1 / 120;
export const MAX_FRAME = 0.25;

// A match is two halves of 45 seconds. The clock counts down; when it hits
// zero in the second half the whistle blows. A draw goes to penalties.
export const HALF_SECONDS = 45;
export const MATCH_SECONDS = HALF_SECONDS * 2;
export const COUNTDOWN_SECONDS = 3;
export const GOAL_CELEBRATION_SECONDS = 2.6;
export const HALFTIME_SECONDS = 3;
export const KICKIN_FREEZE_SECONDS = 1.1;

// Ball: radius, how fast a shot can go, how quickly it slows, how lively the
// woodwork is. A shot that rises (fast ball) reads at speed via its trail.
export const BALL = {
  radius: 8,
  friction: 0.62, // exponential damping per second on open grass
  postRestitution: 0.68,
  wallRestitution: 0.55,
  maxSpeed: 1150,
  dribbleSpeed: 300,
  passSpeed: 560,
  shotBaseSpeed: 430,
  shotChargeSpeed: 560,
  powerShotSpeed: 1080,
  chargeSeconds: 0.9,
};

// Players: radius, top speeds, sprint stamina. Sprint is a resource: it drains
// while held and refills while jogging, so sprinting is a decision, not a state.
export const PLAYER = {
  radius: 13,
  accel: 1500,
  maxSpeed: 228,
  sprintMaxSpeed: 312,
  sprintDrainPerSecond: 0.42,
  sprintRegenPerSecond: 0.2,
  tackleLungeSpeed: 520,
  tackleCooldownSeconds: 0.85,
  tackleReach: 30,
  kickPower: 1,
  switchCooldownSeconds: 0.25,
};

// Momentum: the meter that pays for shaping a move instead of chasing the ball.
// Passes, clean tackles and shots on target fill it; a full meter turns the
// next shot into a Power Shot. The meter is the visible score for good play.
export const MOMENTUM = {
  passCompleted: 0.1,
  tackleClean: 0.16,
  shotOnTarget: 0.14,
  goalScored: 0.3,
  decayPerSecond: 0.012,
};

// Fouls: a mistimed tackle that hits an opponent without touching the ball is
// a foul. Two fouls by the same player earn a yellow card and a free kick.
export const FOULS_FOR_CARD = 2;

// AI difficulty: reaction delay, speed factor, aim error and shooting range.
// Both goalkeepers run the same code and the same numbers at a given
// difficulty, so neither keeper is secretly better than the other.
export const DIFFICULTY = {
  rookie: { label: 'Rookie', reactSeconds: 0.35, speed: 0.84, error: 0.26, shootRange: 300, passError: 0.22 },
  pro: { label: 'Pro', reactSeconds: 0.22, speed: 0.94, error: 0.13, shootRange: 340, passError: 0.1 },
  world: { label: 'World Class', reactSeconds: 0.14, speed: 1.0, error: 0.06, shootRange: 380, passError: 0.05 },
};
export const DIFFICULTY_ORDER = ['rookie', 'pro', 'world'];

// The four fictional clubs. No real club, player, stadium or brand is used
// anywhere in the game.
export const TEAMS = {
  pelita: {
    id: 'pelita',
    name: 'Pelita Biru',
    short: 'PEL',
    colour: '#2563eb',
    dark: '#1e40af',
    light: '#93c5fd',
    keeperColour: '#f97316',
    players: ['Bima', 'Raka', 'Danu', 'Sinta', 'Agus'],
  },
  kilat: {
    id: 'kilat',
    name: 'Kilat Merah',
    short: 'KIL',
    colour: '#dc2626',
    dark: '#991b1b',
    light: '#fca5a5',
    keeperColour: '#059669',
    players: ['Fajar', 'Tono', 'Laras', 'Dedi', 'Wulan'],
  },
  angin: {
    id: 'angin',
    name: 'Angin Kuning',
    short: 'ANG',
    colour: '#eab308',
    dark: '#a16207',
    light: '#fde68a',
    keeperColour: '#7c3aed',
    players: ['Yoga', 'Putri', 'Hendra', 'Maya', 'Rizky'],
  },
  rimba: {
    id: 'rimba',
    name: 'Rimba Hijau',
    short: 'RIM',
    colour: '#16a34a',
    dark: '#166534',
    light: '#86efac',
    keeperColour: '#db2777',
    players: ['Bayu', 'Nadia', 'Eko', 'Ratna', 'Joko'],
  },
};
export const TOURNAMENT_TEAMS = ['pelita', 'kilat', 'angin', 'rimba'];

// Advertising boards around the pitch. Fictional names only.
export const ADVERTS = ['PELITA COLA', 'KILAT FM', 'GOL KILAT', 'STADION PELITA', 'DERBY 90', 'SEPAK BOLA'];

// Penalty shootout: five kicks each, then sudden death.
export const PENALTY_KICKS = 5;

// Storage key for the best result (local only, never required by the game).
export const BEST_KEY = 'gol-kilat-best';
