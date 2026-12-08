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
/** Seconds the goal celebration lasts before the next kick-off. */
export const GOAL_PAUSE = 2.5;

export const PLAYER = { radius: 16, speed: 300, aiSpeed: 245, gkSpeed: 260 };
export const BALL = { radius: 9, maxSpeed: 950, shootSpeed: 820, aiShootSpeed: 850 };

export const TEAMS = {
  red: { name: 'SENJA', full: 'Senja FC', color: '#e5484d', dark: '#a92c30', attack: 1 },
  blue: { name: 'BIRU', full: 'Biru Malam', color: '#3b82f6', dark: '#1d4fa8', attack: -1 },
};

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
