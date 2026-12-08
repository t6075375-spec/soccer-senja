// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical area;
// the renderer scales it to the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The pitch itself, under the scoreboard strip at the top. */
export const PITCH = { x: 40, y: 96, width: 1200, height: 584 };
/** Goal mouths, in pitch coordinates (y range inside the pitch). */
export const GOAL = { top: 300, bottom: 420, depth: 26 };

export const STEP = 1 / 60;

/** A full match lasts 90 real seconds, shown as 90 match minutes. */
export const MATCH_LENGTH = 90;
/** Seconds the goal celebration lasts before the next kick-off: the banner
 * shows first, then a slow-motion replay of the goal. */
export const GOAL_PAUSE = 4.0;

export const PLAYER = { radius: 16, speed: 300, aiSpeed: 245, gkSpeed: 260 };
export const BALL = { radius: 9, maxSpeed: 950, shootSpeed: 820, aiShootSpeed: 850 };

/** Speed by role: forwards are the quickest, keepers the slowest. */
export const ROLE_SPEED = { fw: 330, mf: 305, df: 285, gk: 265 };
export const ROLE_LABEL = { gk: 'GK', df: 'DF', mf: 'MF', fw: 'FW' };

export const TEAMS = {
  red: { name: 'SENJA', full: 'Senja FC', color: '#e5484d', dark: '#a92c30', attack: 1 },
  blue: { name: 'BIRU', full: 'Biru Malam', color: '#3b82f6', dark: '#1d4fa8', attack: -1 },
};

/** Four opponents, each harder than the last: name, shirt colour, AI skill. */
export const OPPONENTS = [
  { name: 'BIRU', full: 'Biru Malam', color: '#3b82f6', dark: '#1d4fa8', skill: 1.0 },
  { name: 'RIMBA', full: 'Hijau Rimba', color: '#22a06b', dark: '#14663f', skill: 1.06 },
  { name: 'PETIR', full: 'Kuning Petir', color: '#f2b705', dark: '#9a7400', skill: 1.12 },
  { name: 'BADAI', full: 'Ungu Badai', color: '#8b5cf6', dark: '#5b21b6', skill: 1.18 },
];

/** Three stadiums: dusk, night under floodlights, and rain. */
export const STADIUMS = {
  senja: {
    key: 'senja', name: 'Stadion Senja', stripeA: '#2e9e4f', stripeB: '#279144',
    backdrop: '#0c1f14', stand: '#12291a', sky: '#ff9a3d', stars: false, rain: false,
  },
  malam: {
    key: 'malam', name: 'Stadion Malam', stripeA: '#1f7a44', stripeB: '#1a6b3a',
    backdrop: '#060d1f', stand: '#0d1830', sky: '#7dd3fc', stars: true, rain: false,
  },
  hujan: {
    key: 'hujan', name: 'Stadion Hujan', stripeA: '#2b8a6b', stripeB: '#247a5e',
    backdrop: '#0a1a1c', stand: '#10262a', sky: '#94a3b8', stars: false, rain: true,
  },
};
export const STADIUM_KEYS = ['senja', 'malam', 'hujan'];

/** Home formation spots, red attacks right, blue attacks left. */
export const FORMATION = {
  red: [
    { role: 'gk', x: 90, y: 360 },
    { role: 'df', x: 300, y: 220 },
    { role: 'df', x: 300, y: 500 },
    { role: 'mf', x: 560, y: 360 },
    { role: 'fw', x: 820, y: 360 },
  ],
  blue: [
    { role: 'gk', x: 1190, y: 360 },
    { role: 'df', x: 980, y: 220 },
    { role: 'df', x: 980, y: 500 },
    { role: 'mf', x: 720, y: 360 },
    { role: 'fw', x: 460, y: 360 },
  ],
};

export const PALETTE = {
  backdrop: '#0c1f14',
  stripeA: '#2e9e4f',
  stripeB: '#279144',
  line: 'rgba(255,255,255,0.9)',
  panel: 'rgba(10, 26, 18, 0.92)',
  text: '#f4f7f5',
  muted: '#c8d6cc',
  gold: '#f2c94c',
  ball: '#ffffff',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
export const BEST_KEY = 'sepak-bola-senja.best';
