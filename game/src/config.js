// Tiki Tempo — every tuning number and colour in one place.
// The pitch is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };
export const PITCH = { x: 70, y: 96, width: 1140, height: 528 };
export const GOAL = { width: 26, mouth: 150, depth: 34 };
export const STEP = 1 / 60;
export const MATCH_SECONDS = 120;
export const TEAM_SIZE = 5;

export const PLAYER = {
  radius: 15,
  speed: 235,
  sprintSpeed: 330,
  sprintDrain: 34,
  staminaRegen: 16,
  tackleRadius: 30,
  tackleCooldown: 1.6,
};

export const BALL = {
  radius: 9,
  friction: 0.55,
  maxSpeed: 780,
  dribbleOffset: 24,
  passSpeed: 520,
  shootSpeed: 640,
  shootBoost: 260,
};

export const MOMENTUM = {
  passesToFull: 5,
  chainWindow: 6,
  shotBonus: 1.0,
};

export const TEAMS = [
  { key: 'ember', name: 'Ember FC', short: 'EMB', kit: '#ff7a1a', trim: '#ffd23e', dark: '#a34a00' },
  { key: 'tide', name: 'Teal Tide', short: 'TEA', kit: '#14b8a6', trim: '#a7f3ea', dark: '#065f57' },
];

export const PALETTE = {
  backdrop: '#0c1a12',
  grassA: '#2e9e4f',
  grassB: '#279147',
  line: '#eaf7ee',
  crowdA: '#f4d35e',
  crowdB: '#ee964b',
  crowdC: '#f95738',
  crowdD: '#5aa9e6',
  panel: '#0f2a1c',
  panelEdge: '#1f5c3d',
  text: '#f2f7f2',
  muted: '#b7d3c0',
  gold: '#ffd23e',
  danger: '#ff5a5a',
  ball: '#ffffff',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
export const BEST_KEY = 'tiki-tempo.best';
