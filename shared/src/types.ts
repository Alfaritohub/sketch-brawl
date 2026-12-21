export type GameMode = 'ai' | '2p' | 'online' | 'boss';
export type BattleRuleSet = 'classic' | 'hp';
export type AiDifficulty = 'easy' | 'normal' | 'hard';
export type StageId = 'infinity' | 'coliseum' | 'temple' | 'neon' | 'volcano';
export type BgmTrackId = 'asgore' | 'infinity' | 'neon' | 'custom' | 'spotify' | 'none';
export type PresetId = 'knight' | 'titan' | 'ninja' | 'brawler' | 'douma' | 'samurai' | 'mage' | 'cyber' | 'reaper';

export type NegativeStatusType =
  | 'burn'
  | 'poison'
  | 'frost'
  | 'freeze'
  | 'shock'
  | 'bleed'
  | 'stun'
  | 'blind'
  | 'confusion'
  | 'curse'
  | 'corrosion'
  | 'petrify'
  | 'wet';

export type PositiveBuffType =
  | 'none'
  | 'regen'
  | 'fortify'
  | 'haste'
  | 'fury'
  | 'lifesteal'
  | 'resist'
  | 'immunity';

export type StatusEffectType = 'none' | NegativeStatusType;
export type CoinState = 'available' | 'green' | 'red';

export interface GridCell {
  gx: number;
  gy: number;
}

export interface CompiledMaskData {
  bodyGrid: number[];
  bodyCells: GridCell[];
  weaponCells: GridCell[];
  bodyCount: number;
  weaponCount: number;
  projCount: number;
  validBody: boolean;
  validWeapon: boolean;
  validProj: boolean;
  massNorm: number;
  weapNorm: number;
  reachNorm: number;
  maxReachPx: number;
  weight: number;
  moveSpeed: number;
  jumpPower: number;
  attackStartup: number;
  attackActive: number;
  attackRecovery: number;
  attackDamage: number;
  projDamage: number;
  projSpeed: number;
  baseKnockback: number;
  kbScaling: number;
  feetOffsetY: number;
  headOffsetY: number;
  halfWidth: number;
}

export interface FighterBlueprintPayload {
  slot: 0 | 1;
  name: string;
  accent: string;
  bodyPng: string;
  weaponPng: string;
  projPng: string;
  compiled: CompiledMaskData;
}

export interface InputState {
  left: boolean;
  right: boolean;
  jump: boolean;
  down: boolean;
  attack: boolean;
  attackHeld: boolean;
  proj: boolean;
  block: boolean;
  dodge: boolean;
  special: boolean;
}

export interface SpotifyTrackPayload {
  trackId: string;
  uri: string;
  title: string;
  artist: string;
  previewUrl: string | null;
  embedUrl: string;
}

export interface MatchConfig {
  mode: GameMode;
  ruleSet: BattleRuleSet;
  initialHp: 100 | 150 | 200 | 300;
  dynamicEvents: boolean;
  coopBossOnline: boolean;
  aiDiff: AiDifficulty;
  stage: StageId;
  stocks: number;
  effect: StatusEffectType;
  buff: PositiveBuffType;
  bgm: BgmTrackId;
}

export interface PlatformDef {
  x: number;
  y: number;
  w: number;
  h: number;
  solid: boolean;
}

export interface StageDef {
  id: StageId;
  name: string;
  theme: StageId;
  enclosed: boolean;
  bgTop: string;
  bgMid: string;
  bgBot: string;
  platColor: string;
  platTop: string;
  softTop: string;
  platforms: PlatformDef[];
}

export interface EffectInfo {
  label: string;
  desc: string;
  color: string;
  icon: string;
  positive?: boolean;
}

export interface FighterState {
  id: 0 | 1;
  name: string;
  accent: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  grounded: boolean;
  jumpsLeft: number;
  jumpHeld: boolean;
  dropTimer: number;
  damage: number;
  hp: number;
  maxHp: number;
  dead: boolean;
  stocks: number;
  kos: number;
  damageDealt: number;
  blocking: boolean;
  blockElapsed: number;
  shield: number;
  shieldBrokenTimer: number;
  parryStunTimer: number;
  counterReadyTimer: number;
  hitstun: number;
  invuln: number;
  respawnPlatformTimer: number;
  attackTimer: number;
  attackTotal: number;
  attackHitDealt: boolean;
  attackDirY: number;
  attackChargeRatio: number;
  chargingAttack: boolean;
  chargeTime: number;
  dodgeTimer: number;
  dodgeCooldown: number;
  disarmTimer: number;
  rage: number; // 0..100
  comboCount: number;
  comboTimer: number;
  coinState: CoinState;
  coinUsed: boolean;
  projCooldown: number;
  flashTimer: number;
  walkCycle: number;
  statusType: StatusEffectType;
  statusTimer: number;
  statusTickTimer: number;
  statusTicksDone: number;
  shockStunTimer: number;
  buffType: PositiveBuffType;
  buffTimer: number;
  buffTickTimer: number;
  aiThinkTimer: number;
  aiAction: InputState;
}

export interface CoinEventState {
  active: boolean;
  fighterId: 0 | 1;
  elapsed: number;
  spinDuration: number;
  totalDuration: number;
  result: 'green' | 'red';
  revealed: boolean;
  resolved: boolean;
}

export interface ArenaHazard {
  id: number;
  kind: 'barrel' | 'crate' | 'fire_zone' | 'ice_zone' | 'curse_zone' | 'blessing_orb';
  x: number;
  y: number;
  radius: number;
  hp: number;
  life: number;
  maxLife: number;
  buff?: PositiveBuffType;
}

export interface BossAdaptMemory {
  melee: number;
  proj: number;
  jumps: number;
  label: string;
}

export interface BossState {
  name: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  grounded: boolean;
  hp: number;
  maxHp: number;
  phase: 1 | 2;
  halfW: number;
  feetOffsetY: number;
  headOffsetY: number;
  blocking: boolean;
  blockTimer: number;
  attackTimer: number;
  attackTotal: number;
  attackHitDealt: boolean;
  roarTimer: number;
  roarCooldown: number;
  rainCooldown: number;
  actionCooldown: number;
  parryStunTimer: number;
  flashTimer: number;
  statusType: StatusEffectType;
  statusTimer: number;
  statusTickTimer: number;
  statusTicksDone: number;
  shockStunTimer: number;
  adapt: BossAdaptMemory;
}

export interface ProjectileState {
  id: number;
  ownerId: -1 | 0 | 1;
  isBoss: boolean;
  isLightning?: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  damage: number;
  life: number;
  color: string;
  size: number;
}

export interface SkyWarningState {
  x: number;
  timer: number;
  maxTimer: number;
  kind: 'meteor' | 'lightning';
}

export type NetFxEvent =
  | { k: 'hit'; x: number; y: number; d: number; h: boolean; isHp?: boolean; tag?: string }
  | { k: 'parry'; x: number; y: number }
  | { k: 'block'; x: number; y: number; text?: string }
  | { k: 'shieldBreak'; x: number; y: number }
  | { k: 'roar'; x: number; y: number; title?: string }
  | { k: 'rain'; x: number; y: number }
  | { k: 'shoot'; ownerId: number }
  | { k: 'jump'; x: number; y: number; isDouble: boolean }
  | { k: 'dodge'; x: number; y: number }
  | { k: 'swing'; heavy: boolean }
  | { k: 'shock'; x: number; y: number }
  | { k: 'statusTick'; x: number; y: number; effect: StatusEffectType; dmg: number }
  | { k: 'heal'; x: number; y: number; amount: number; tag?: string }
  | { k: 'comboReaction'; x: number; y: number; label: string; color: string }
  | { k: 'explosion'; x: number; y: number; color: string }
  | { k: 'eventBanner'; text: string; color: string }
  | { k: 'coinStart'; fighterId: 0 | 1 }
  | { k: 'coinReveal'; fighterId: 0 | 1; result: 'green' | 'red'; healAmount?: number }
  | { k: 'ko'; x: number; y: number; col: string; text?: string }
  | { k: 'countdown'; go: boolean };

export interface VictoryInfo {
  winnerIndex: number;
  customTitle?: string;
  customSub?: string;
  customColor?: string;
}

export interface BattleSnapshot {
  elapsed: number;
  countdown: number;
  isBossMode: boolean;
  ruleSet: BattleRuleSet;
  stage: StageId;
  stocks: number;
  effect: StatusEffectType;
  gravityScale: number;
  activeEventLabel: string;
  platformShiftX: number;
  over: boolean;
  victory: VictoryInfo | null;
  coinEvent: CoinEventState | null;
  fighters: FighterState[];
  boss: BossState | null;
  projectiles: ProjectileState[];
  skyWarnings: SkyWarningState[];
  hazards: ArenaHazard[];
}
