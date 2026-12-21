import {
  createEmptyInput,
  type FighterBlueprintPayload,
  type InputState,
  type MatchConfig
} from '@sketch-brawl/shared';

export interface RoomPlayer {
  sessionId: string;
  slot: 0 | 1;
  blueprint: FighterBlueprintPayload | null;
  input: InputState;
  queuedAttack: boolean;
  queuedProj: boolean;
  queuedDodge: boolean;
  queuedSpecial: boolean;
}

const ROOM_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateRoomCode(requested?: unknown): string {
  if (typeof requested === 'string') {
    const clean = requested.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    if (clean.length === 6) return clean;
  }
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += ROOM_CHARS[Math.floor(Math.random() * ROOM_CHARS.length)];
  }
  return out;
}

export function createDefaultMatchConfig(): MatchConfig {
  return {
    mode: 'online',
    ruleSet: 'classic',
    initialHp: 100,
    dynamicEvents: true,
    coopBossOnline: false,
    aiDiff: 'normal',
    stage: 'infinity',
    stocks: 3,
    effect: 'none',
    buff: 'none',
    bgm: 'asgore'
  };
}

export function createRoomPlayer(sessionId: string, slot: 0 | 1): RoomPlayer {
  return {
    sessionId,
    slot,
    blueprint: null,
    input: createEmptyInput(),
    queuedAttack: false,
    queuedProj: false,
    queuedDodge: false,
    queuedSpecial: false
  };
}

export function applyPlayerInput(player: RoomPlayer, inp: Partial<InputState>): void {
  player.input.left = !!inp.left;
  player.input.right = !!inp.right;
  player.input.jump = !!inp.jump;
  player.input.down = !!inp.down;
  player.input.block = !!inp.block;
  player.input.attackHeld = !!inp.attackHeld;
  if (inp.attack) player.queuedAttack = true;
  if (inp.proj) player.queuedProj = true;
  if (inp.dodge) player.queuedDodge = true;
  if (inp.special) player.queuedSpecial = true;
}

export function consumePlayerTickInput(player?: RoomPlayer): InputState {
  if (!player) return createEmptyInput();
  const frameInput: InputState = {
    ...player.input,
    attack: player.queuedAttack,
    proj: player.queuedProj,
    dodge: player.queuedDodge,
    special: player.queuedSpecial
  };
  player.queuedAttack = false;
  player.queuedProj = false;
  player.queuedDodge = false;
  player.queuedSpecial = false;
  return frameInput;
}
