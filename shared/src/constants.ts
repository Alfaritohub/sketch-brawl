import type { EffectInfo, InputState, PositiveBuffType, StageDef, StageId, StatusEffectType } from './types.js';

export const DRAW_SIZE = 160;
export const GRID_SIZE = 40;
export const CELL_PX = DRAW_SIZE / GRID_SIZE;
export const WORLD_SPRITE_SIZE = 104;
export const WORLD_CELL = WORLD_SPRITE_SIZE / GRID_SIZE;
export const MIN_BODY_CELLS = 22;
export const MIN_WEAPON_CELLS = 10;

export const ARENA_W = 1200;
export const ARENA_H = 720;
export const BLAST_MARGIN_X = 240;
export const BLAST_TOP = -240;
export const BLAST_BOTTOM = ARENA_H + 220;

export const GROUND_ACCEL = 2600;
export const AIR_ACCEL = 1550;
export const GRAVITY = 1620;
export const PARRY_WINDOW_SEC = 0.20;
export const PARRY_STUN_SEC = 1.0;

export const PALETTE = [
  '#38bdf8', '#0284c7', '#fb7185', '#ef4444', '#f97316', '#facc15', '#22c55e',
  '#14b8a6', '#a855f7', '#ec4899', '#f8fafc', '#94a3b8', '#475569', '#0f172a'
];

export const EFFECT_INFO: Record<StatusEffectType, EffectInfo> = {
  none: { label: 'Ninguno', desc: 'Sin alteración adicional', color: '#94a3b8', icon: '' },
  burn: { label: 'Quemadura', desc: 'Daño progresivo creciente (2s) · +Viento propaga fuego', color: '#fb923c', icon: '🔥' },
  poison: { label: 'Veneno', desc: 'Reduce PS gradualmente y baja 25% el daño (2s) · +Fuego explota', color: '#a855f7', icon: '☠' },
  frost: { label: 'Escarcha', desc: 'Gran daño inicial + ralentiza 50% (2s) · +Agua congela', color: '#67e8f9', icon: '❄' },
  freeze: { label: 'Congelación', desc: 'Inmoviliza brevemente · Un impacto rompe el hielo (+daño)', color: '#38bdf8', icon: '🧊' },
  shock: { label: 'Electrocución', desc: 'Daño e interrupciones aleatorias (2s) · +Mojado potencia', color: '#fde047', icon: '⚡' },
  bleed: { label: 'Hemorragia', desc: 'Pérdida progresiva constante de PS (2.4s)', color: '#ef4444', icon: '🩸' },
  stun: { label: 'Aturdimiento', desc: 'Impide actuar durante un breve período (0.75s)', color: '#facc15', icon: '💫' },
  blind: { label: 'Ceguera', desc: 'Oscurece la vista y dificulta apuntar (2s)', color: '#64748b', icon: '👁' },
  confusion: { label: 'Confusión', desc: 'Invierte temporalmente los controles izquierda/derecha (2s)', color: '#ec4899', icon: '🌀' },
  curse: { label: 'Maldición', desc: 'Aumenta 25% el daño recibido y bloquea curación (2.5s)', color: '#7e22ce', icon: '🕯' },
  corrosion: { label: 'Corrosión', desc: 'Reduce defensa y aumenta 30% el daño recibido (2.5s)', color: '#84cc16', icon: '🧪' },
  petrify: { label: 'Petrificación', desc: 'Inmoviliza al personaje convertido en piedra (1.1s)', color: '#9ca3af', icon: '🪨' },
  wet: { label: 'Mojado', desc: 'Vulnerable a combos con Electricidad y Escarcha (3s)', color: '#0ea5e9', icon: '💧' }
};

export const BUFF_INFO: Record<PositiveBuffType, EffectInfo> = {
  none: { label: 'Sin Buff', desc: 'Sin mejora inicial', color: '#94a3b8', icon: '', positive: true },
  regen: { label: 'Regeneración', desc: 'Recupera PS progresivamente', color: '#4ade80', icon: '💚', positive: true },
  fortify: { label: 'Fortificación', desc: 'Aumenta defensa (-30% daño recibido)', color: '#60a5fa', icon: '🛡', positive: true },
  haste: { label: 'Velocidad', desc: 'Aumenta movilidad y aceleración (+35%)', color: '#22d3ee', icon: '💨', positive: true },
  fury: { label: 'Furia', desc: 'Aumenta el daño de todos los ataques (+35%)', color: '#f97316', icon: '💢', positive: true },
  lifesteal: { label: 'Absorción', desc: 'Convierte 35% del daño causado en PS', color: '#f43f5e', icon: '🩸', positive: true },
  resist: { label: 'Resistencia', desc: 'Reduce daño y retroceso recibido (-25%)', color: '#a78bfa', icon: '🔰', positive: true },
  immunity: { label: 'Inmunidad', desc: 'Protege contra estados negativos', color: '#fef08a', icon: '✨', positive: true }
};

export const STAGES: Record<StageId, StageDef> = {
  infinity: {
    id: 'infinity',
    name: 'Castillo Infinito',
    theme: 'infinity',
    enclosed: false,
    bgTop: '#160d07',
    bgMid: '#26150b',
    bgBot: '#0f0805',
    platColor: '#3b1f12',
    platTop: '#f59e0b',
    softTop: '#fde68a',
    platforms: [
      { x: 245, y: 540, w: 710, h: 38, solid: true },
      { x: 140, y: 410, w: 215, h: 16, solid: false },
      { x: 845, y: 395, w: 215, h: 16, solid: false },
      { x: 375, y: 275, w: 195, h: 16, solid: false },
      { x: 645, y: 245, w: 195, h: 16, solid: false }
    ]
  },
  coliseum: {
    id: 'coliseum',
    name: 'Coliseo Imperial',
    theme: 'coliseum',
    enclosed: true,
    bgTop: '#2a1812',
    bgMid: '#4c2617',
    bgBot: '#1b0f0a',
    platColor: '#5c4b3c',
    platTop: '#eab308',
    softTop: '#fcd34d',
    platforms: [
      { x: 0, y: 590, w: 1200, h: 130, solid: true },
      { x: 145, y: 450, w: 205, h: 16, solid: false },
      { x: 850, y: 450, w: 205, h: 16, solid: false },
      { x: 470, y: 350, w: 260, h: 16, solid: false }
    ]
  },
  temple: {
    id: 'temple',
    name: 'Templo Celestial',
    theme: 'temple',
    enclosed: false,
    bgTop: '#0b1429',
    bgMid: '#1e1b4b',
    bgBot: '#312e81',
    platColor: '#334155',
    platTop: '#38bdf8',
    softTop: '#facc15',
    platforms: [
      { x: 240, y: 525, w: 720, h: 36, solid: true },
      { x: 265, y: 390, w: 215, h: 14, solid: false },
      { x: 720, y: 390, w: 215, h: 14, solid: false },
      { x: 490, y: 260, w: 220, h: 14, solid: false }
    ]
  },
  neon: {
    id: 'neon',
    name: 'Distrito Neón',
    theme: 'neon',
    enclosed: false,
    bgTop: '#070414',
    bgMid: '#1c0d3d',
    bgBot: '#3b0764',
    platColor: '#1e1b4b',
    platTop: '#e879f9',
    softTop: '#22d3ee',
    platforms: [
      { x: 205, y: 535, w: 790, h: 34, solid: true },
      { x: 155, y: 395, w: 195, h: 14, solid: false },
      { x: 850, y: 395, w: 195, h: 14, solid: false },
      { x: 445, y: 335, w: 310, h: 14, solid: false }
    ]
  },
  volcano: {
    id: 'volcano',
    name: 'Caldera Volcánica',
    theme: 'volcano',
    enclosed: false,
    bgTop: '#140808',
    bgMid: '#3b0f0f',
    bgBot: '#7c2d12',
    platColor: '#292524',
    platTop: '#f97316',
    softTop: '#fbbf24',
    platforms: [
      { x: 270, y: 530, w: 660, h: 38, solid: true },
      { x: 195, y: 375, w: 205, h: 14, solid: false },
      { x: 800, y: 375, w: 205, h: 14, solid: false },
      { x: 500, y: 245, w: 200, h: 14, solid: false }
    ]
  }
};

export function createEmptyInput(): InputState {
  return {
    left: false,
    right: false,
    jump: false,
    down: false,
    attack: false,
    attackHeld: false,
    proj: false,
    block: false,
    dodge: false,
    special: false
  };
}

export function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
}
