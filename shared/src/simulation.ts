import {
  AIR_ACCEL,
  ARENA_H,
  ARENA_W,
  BLAST_BOTTOM,
  BLAST_MARGIN_X,
  BLAST_TOP,
  BUFF_INFO,
  GRAVITY,
  GRID_SIZE,
  GROUND_ACCEL,
  PARRY_STUN_SEC,
  PARRY_WINDOW_SEC,
  STAGES,
  WORLD_CELL,
  WORLD_SPRITE_SIZE,
  createEmptyInput,
  formatTime
} from './constants.js';
import type {
  ArenaHazard,
  BattleSnapshot,
  BossState,
  CoinEventState,
  CompiledMaskData,
  FighterState,
  InputState,
  MatchConfig,
  NetFxEvent,
  PositiveBuffType,
  ProjectileState,
  SkyWarningState,
  StatusEffectType,
  VictoryInfo
} from './types.js';

export interface SimFighterInit {
  id: 0 | 1;
  name: string;
  accent: string;
  compiled: CompiledMaskData;
  isAI: boolean;
}

const POSITIVE_POOL: PositiveBuffType[] = ['regen', 'fortify', 'haste', 'fury', 'lifesteal', 'resist', 'immunity'];

export function getWeaponTransform(
  f: Pick<FighterState, 'attackTimer' | 'attackTotal' | 'attackDirY'>,
  c: Pick<CompiledMaskData, 'attackStartup' | 'attackActive'>
): { angle: number; lunge: number; t: number } {
  const elapsed = f.attackTotal - f.attackTimer;
  const t = Math.max(0, Math.min(1, (elapsed - c.attackStartup) / Math.max(0.01, c.attackActive)));
  const angle = (-0.68 + f.attackDirY * 0.45) + 1.40 * t;
  return { angle, lunge: Math.sin(t * Math.PI) * 16, t };
}

export class BrawlSimulation {
  public config: MatchConfig;
  public isBossMode: boolean;
  public isHpMode: boolean;
  public fighters: FighterState[] = [];
  public compiled: [CompiledMaskData, CompiledMaskData];
  public isAI: [boolean, boolean];
  public boss: BossState | null = null;
  public projectiles: ProjectileState[] = [];
  public skyWarnings: SkyWarningState[] = [];
  public hazards: ArenaHazard[] = [];
  public coinEvent: CoinEventState | null = null;

  public elapsed = 0;
  public countdown = 3.0;
  public lastCountNum = 3;
  public hitstop = 0;
  public over = false;
  public victory: VictoryInfo | null = null;

  public gravityScale = 1.0;
  public gravityEventTimer = 0;
  public activeEventLabel = '';
  public activeEventLabelTimer = 0;
  public platformShiftX = 0;

  private nextProjId = 1;
  private nextHazardId = 1;
  private nextEventTimer = 11.0;
  private pendingFx: NetFxEvent[] = [];

  constructor(config: MatchConfig, f0: SimFighterInit, f1: SimFighterInit) {
    this.isBossMode = config.mode === 'boss' || (config.mode === 'online' && config.coopBossOnline);
    this.isHpMode = !this.isBossMode && config.ruleSet === 'hp';
    this.config = {
      ...config,
      stage: this.isBossMode ? 'coliseum' : config.stage
    };
    this.compiled = [f0.compiled, f1.compiled];
    this.isAI = [f0.isAI, f1.isAI];

    this.fighters = [this.createFighter(f0), this.createFighter(f1)];
    this.boss = this.isBossMode ? this.createBoss() : null;

    if (this.config.dynamicEvents && !this.isBossMode) {
      this.spawnInitialHazards();
    }
    this.pendingFx.push({ k: 'countdown', go: false });
  }

  public drainFx(): NetFxEvent[] {
    if (this.pendingFx.length === 0) return [];
    const out = this.pendingFx;
    this.pendingFx = [];
    return out;
  }

  public getSnapshot(): BattleSnapshot {
    return {
      elapsed: Math.round(this.elapsed * 100) / 100,
      countdown: Math.round(this.countdown * 100) / 100,
      isBossMode: this.isBossMode,
      ruleSet: this.isHpMode ? 'hp' : 'classic',
      stage: this.config.stage,
      stocks: this.config.stocks,
      effect: this.config.effect,
      gravityScale: this.gravityScale,
      activeEventLabel: this.activeEventLabel,
      platformShiftX: Math.round(this.platformShiftX * 10) / 10,
      over: this.over,
      victory: this.victory,
      coinEvent: this.coinEvent ? { ...this.coinEvent } : null,
      fighters: this.fighters.map((f) => ({ ...f })),
      boss: this.boss ? { ...this.boss, adapt: { ...this.boss.adapt } } : null,
      projectiles: this.projectiles.map((p) => ({ ...p })),
      skyWarnings: this.skyWarnings.map((w) => ({ ...w })),
      hazards: this.hazards.map((h) => ({ ...h }))
    };
  }

  private createFighter(init: SimFighterInit): FighterState {
    const startHp = this.isBossMode ? 160 : this.config.initialHp;
    const startBuff = this.config.buff || 'none';
    return {
      id: init.id,
      name: init.name,
      accent: init.accent,
      x: init.id === 0 ? 310 : (this.isBossMode ? 450 : 890),
      y: this.isBossMode ? 500 : 420,
      vx: 0,
      vy: 0,
      facing: init.id === 0 ? 1 : -1,
      grounded: false,
      jumpsLeft: 2,
      jumpHeld: false,
      dropTimer: 0,
      damage: 0,
      hp: startHp,
      maxHp: startHp,
      dead: false,
      stocks: this.config.stocks,
      kos: 0,
      damageDealt: 0,
      blocking: false,
      blockElapsed: 0,
      shield: 100,
      shieldBrokenTimer: 0,
      parryStunTimer: 0,
      counterReadyTimer: 0,
      hitstun: 0,
      invuln: 0,
      respawnPlatformTimer: 0,
      attackTimer: 0,
      attackTotal: 0,
      attackHitDealt: false,
      attackDirY: 0,
      attackChargeRatio: 0,
      chargingAttack: false,
      chargeTime: 0,
      dodgeTimer: 0,
      dodgeCooldown: 0,
      disarmTimer: 0,
      rage: 0,
      comboCount: 0,
      comboTimer: 0,
      coinState: 'available',
      coinUsed: false,
      projCooldown: 0,
      flashTimer: 0,
      walkCycle: 0,
      statusType: 'none',
      statusTimer: 0,
      statusTickTimer: 0,
      statusTicksDone: 0,
      shockStunTimer: 0,
      buffType: startBuff,
      buffTimer: startBuff !== 'none' ? 12.0 : 0,
      buffTickTimer: 0.5,
      aiThinkTimer: 0,
      aiAction: createEmptyInput()
    };
  }

  private createBoss(): BossState {
    const diffHp = this.config.aiDiff === 'easy' ? 650 : this.config.aiDiff === 'hard' ? 1250 : 900;
    return {
      name: 'SEÑOR ABISAL',
      x: 900,
      y: 460,
      vx: 0,
      vy: 0,
      facing: -1,
      grounded: false,
      hp: diffHp,
      maxHp: diffHp,
      phase: 1,
      halfW: 54,
      feetOffsetY: 96,
      headOffsetY: -92,
      blocking: false,
      blockTimer: 0,
      attackTimer: 0,
      attackTotal: 0,
      attackHitDealt: false,
      roarTimer: 0,
      roarCooldown: 6.5,
      rainCooldown: 7.5,
      actionCooldown: 1.2,
      parryStunTimer: 0,
      flashTimer: 0,
      statusType: 'none',
      statusTimer: 0,
      statusTickTimer: 0,
      statusTicksDone: 0,
      shockStunTimer: 0,
      adapt: { melee: 0, proj: 0, jumps: 0, label: 'IA Adaptativa: Estudiando tus movimientos...' }
    };
  }

  private spawnInitialHazards(): void {
    const stage = STAGES[this.config.stage];
    const main = stage.platforms[0];
    this.hazards.push({
      id: this.nextHazardId++,
      kind: 'barrel',
      x: main.x + main.w * 0.5,
      y: main.y - 22,
      radius: 22,
      hp: 15,
      life: 999,
      maxLife: 999
    });
    this.hazards.push({
      id: this.nextHazardId++,
      kind: 'crate',
      x: main.x + main.w * 0.28,
      y: main.y - 20,
      radius: 20,
      hp: 12,
      life: 999,
      maxLife: 999
    });
  }

  // ============================================================
  // LA MONEDA DEL DESTINO (HP Mode 0 PS Event)
  // ============================================================
  private checkHpZeroOutcome(loser: FighterState, killer: FighterState): void {
    if (!this.isHpMode || this.over || this.coinEvent?.active) return;
    if (loser.hp > 0) return;

    loser.hp = 0;

    if (!loser.coinUsed) {
      // Trigger LA MONEDA DEL DESTINO (once per player!)
      loser.coinUsed = true;
      for (const f of this.fighters) {
        f.vx = 0;
        f.vy = 0;
        f.attackTimer = 0;
        f.chargingAttack = false;
        f.chargeTime = 0;
        f.blocking = false;
      }
      this.projectiles = [];
      const result: 'green' | 'red' = Math.random() < 0.5 ? 'green' : 'red';
      this.coinEvent = {
        active: true,
        fighterId: loser.id,
        elapsed: 0,
        spinDuration: 2.0,
        totalDuration: 3.15,
        result,
        revealed: false,
        resolved: false
      };
      this.pendingFx.push({ k: 'coinStart', fighterId: loser.id });
    } else {
      // Already used coin -> immediate elimination!
      loser.dead = true;
      killer.kos++;
      this.pendingFx.push({ k: 'ko', x: loser.x, y: loser.y, col: loser.accent, text: '¡ELIMINADO!' });
      this.setVictory({
        winnerIndex: killer.id,
        customTitle: `¡${killer.name} GANA!`,
        customSub: `${loser.name} llegó a 0 PS sin moneda disponible (${formatTime(this.elapsed)}).`,
        customColor: killer.accent
      });
    }
  }

  private stepCoinEvent(dt: number): void {
    const ce = this.coinEvent;
    if (!ce || !ce.active) return;

    ce.elapsed += dt;
    const loser = this.fighters[ce.fighterId];
    const killer = this.fighters[1 - ce.fighterId];

    if (!ce.revealed && ce.elapsed >= ce.spinDuration) {
      ce.revealed = true;
      if (ce.result === 'green') {
        const heal = Math.max(1, Math.round(loser.maxHp * 0.20));
        loser.hp = heal;
        loser.coinState = 'green';
        loser.invuln = 2.0;
        loser.statusType = 'none';
        loser.statusTimer = 0;
        loser.hitstun = 0;
        loser.parryStunTimer = 0;
        this.pendingFx.push({ k: 'coinReveal', fighterId: loser.id, result: 'green', healAmount: heal });
      } else {
        loser.coinState = 'red';
        loser.dead = true;
        killer.kos++;
        this.pendingFx.push({ k: 'coinReveal', fighterId: loser.id, result: 'red' });
      }
    }

    if (!ce.resolved && ce.elapsed >= ce.totalDuration) {
      ce.resolved = true;
      ce.active = false;
      this.coinEvent = null;
      if (ce.result === 'red') {
        this.setVictory({
          winnerIndex: killer.id,
          customTitle: `¡${killer.name} GANA!`,
          customSub: `La Moneda del Destino salió ROJA para ${loser.name} (${formatTime(this.elapsed)}).`,
          customColor: killer.accent
        });
      }
    }
  }

  public step(dt: number, inputs: [InputState, InputState]): void {
    if (this.over) return;

    // Freeze everything cleanly during La Moneda del Destino!
    if (this.coinEvent && this.coinEvent.active) {
      this.stepCoinEvent(dt);
      return;
    }

    if (this.countdown > 0) {
      this.countdown = Math.max(0, this.countdown - dt);
      const num = Math.ceil(this.countdown);
      if (num < this.lastCountNum && num >= 1) {
        this.lastCountNum = num;
        this.pendingFx.push({ k: 'countdown', go: false });
      } else if (this.countdown <= 0 && this.lastCountNum > 0) {
        this.lastCountNum = 0;
        this.pendingFx.push({ k: 'countdown', go: true });
      }
      return;
    }

    if (this.hitstop > 0) {
      this.hitstop = Math.max(0, this.hitstop - dt);
      return;
    }

    this.elapsed += dt;

    if (this.config.dynamicEvents && !this.isBossMode) {
      this.platformShiftX = Math.sin(this.elapsed * 1.15) * 62;
      this.updateDynamicEvents(dt);
    } else {
      this.platformShiftX = 0;
    }

    const ctrl0 = this.isAI[0]
      ? this.updateAI(this.fighters[0], this.isBossMode ? this.boss : this.fighters[1], dt)
      : inputs[0];
    const ctrl1 = this.isAI[1]
      ? this.updateAI(this.fighters[1], this.isBossMode ? this.boss : this.fighters[0], dt)
      : inputs[1];

    this.updateFighter(this.fighters[0], this.fighters[1], ctrl0, dt);
    if (!this.over && !this.coinEvent?.active) this.updateFighter(this.fighters[1], this.fighters[0], ctrl1, dt);
    if (this.isBossMode && !this.over) this.updateBoss(dt);
    if (!this.over && !this.coinEvent?.active) this.updateSkyWarningsAndProjectiles(dt);
    if (this.config.dynamicEvents && !this.isBossMode && !this.over && !this.coinEvent?.active) {
      this.updateHazards(dt);
    }
  }

  // ============================================================
  // DYNAMIC STAGE EVENTS & HAZARDS
  // ============================================================
  private updateDynamicEvents(dt: number): void {
    if (this.gravityEventTimer > 0) {
      this.gravityEventTimer -= dt;
      if (this.gravityEventTimer <= 0) this.gravityScale = 1.0;
    }
    if (this.activeEventLabelTimer > 0) {
      this.activeEventLabelTimer -= dt;
      if (this.activeEventLabelTimer <= 0) this.activeEventLabel = '';
    }

    this.nextEventTimer -= dt;
    if (this.nextEventTimer > 0) return;
    this.nextEventTimer = 11 + Math.random() * 5;

    const stage = STAGES[this.config.stage];
    const main = stage.platforms[0];
    const roll = Math.floor(Math.random() * 6);

    if (roll === 0) {
      const buff = POSITIVE_POOL[Math.floor(Math.random() * POSITIVE_POOL.length)];
      this.hazards.push({
        id: this.nextHazardId++,
        kind: 'blessing_orb',
        x: main.x + 90 + Math.random() * (main.w - 180),
        y: main.y - 54,
        radius: 22,
        hp: 1,
        life: 10,
        maxLife: 10,
        buff
      });
      this.announceEvent(`✨ BENDICIÓN: ${BUFF_INFO[buff].label}`, BUFF_INFO[buff].color);
    } else if (roll === 1) {
      this.gravityScale = 0.52;
      this.gravityEventTimer = 6.5;
      this.announceEvent('🌙 GRAVEDAD LUNAR (6s)', '#a78bfa');
    } else if (roll === 2) {
      for (let i = 0; i < 4; i++) {
        const tx = main.x + 60 + Math.random() * (main.w - 120);
        const t = 0.8 + i * 0.25;
        this.skyWarnings.push({ x: tx, timer: t, maxTimer: t, kind: 'lightning' });
      }
      this.announceEvent('⚡ TORMENTA ELÉCTRICA', '#fde047');
    } else if (roll === 3) {
      const isIce = Math.random() < 0.5;
      this.hazards.push({
        id: this.nextHazardId++,
        kind: isIce ? 'ice_zone' : 'fire_zone',
        x: main.x + 120 + Math.random() * (main.w - 240),
        y: main.y,
        radius: 85,
        hp: 999,
        life: 8.5,
        maxLife: 8.5
      });
      this.announceEvent(isIce ? '❄ ZONA CONGELADA' : '🔥 ZONA INCENDIADA', isIce ? '#67e8f9' : '#fb923c');
    } else if (roll === 4) {
      this.hazards.push({
        id: this.nextHazardId++,
        kind: 'curse_zone',
        x: ARENA_W / 2,
        y: main.y,
        radius: 90,
        hp: 999,
        life: 8,
        maxLife: 8
      });
      this.announceEvent('🕯 ZONA DE MALDICIÓN', '#c084fc');
    } else {
      for (let i = 0; i < 4; i++) {
        const tx = main.x + 50 + Math.random() * (main.w - 100);
        const t = 0.75 + i * 0.2;
        this.skyWarnings.push({ x: tx, timer: t, maxTimer: t, kind: 'meteor' });
      }
      this.announceEvent('☄ LLUVIA DE PROYECTILES', '#f97316');
    }
  }

  private announceEvent(text: string, color: string): void {
    this.activeEventLabel = text;
    this.activeEventLabelTimer = 4.0;
    this.pendingFx.push({ k: 'eventBanner', text, color });
  }

  private updateHazards(dt: number): void {
    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const hz = this.hazards[i];
      hz.life -= dt;
      if (hz.life <= 0 || hz.hp <= 0) {
        if (hz.kind === 'barrel' && hz.hp <= 0) {
          this.pendingFx.push({ k: 'explosion', x: hz.x, y: hz.y, color: '#f97316' });
          for (const f of this.fighters) {
            if (!f.dead && Math.hypot(f.x - hz.x, f.y - hz.y) < 135) {
              this.dealEnvironmentalDamage(f, 16, 'burn', Math.sign(f.x - hz.x || 1) * 420, -280);
            }
          }
        } else if (hz.kind === 'crate' && hz.hp <= 0) {
          const buff = POSITIVE_POOL[Math.floor(Math.random() * POSITIVE_POOL.length)];
          this.hazards.push({
            id: this.nextHazardId++,
            kind: 'blessing_orb',
            x: hz.x,
            y: hz.y - 12,
            radius: 22,
            hp: 1,
            life: 9,
            maxLife: 9,
            buff
          });
          this.pendingFx.push({ k: 'explosion', x: hz.x, y: hz.y, color: '#facc15' });
        }
        this.hazards.splice(i, 1);
        continue;
      }

      for (const f of this.fighters) {
        if (f.dead) continue;
        const dist = Math.hypot(f.x - hz.x, f.y - hz.y);
        if (hz.kind === 'blessing_orb' && dist < hz.radius + 30 && hz.buff) {
          f.buffType = hz.buff;
          f.buffTimer = 8.0;
          f.buffTickTimer = 0.5;
          this.pendingFx.push({ k: 'comboReaction', x: f.x, y: f.y - 44, label: `${BUFF_INFO[hz.buff].icon} ${BUFF_INFO[hz.buff].label}`, color: BUFF_INFO[hz.buff].color });
          hz.life = 0;
          break;
        } else if ((hz.kind === 'fire_zone' || hz.kind === 'ice_zone' || hz.kind === 'curse_zone') && Math.abs(f.x - hz.x) < hz.radius && Math.abs(f.y + this.compiled[f.id].feetOffsetY - hz.y) < 28) {
          if (hz.kind === 'fire_zone' && f.statusType !== 'burn') this.applyStatusEffect(f, 'burn');
          else if (hz.kind === 'ice_zone' && f.statusType !== 'frost') this.applyStatusEffect(f, 'frost');
          else if (hz.kind === 'curse_zone' && f.statusType !== 'curse') this.applyStatusEffect(f, 'curse');
        }
      }
    }
  }

  private dealEnvironmentalDamage(target: FighterState, dmg: number, status: StatusEffectType, pushVx: number, pushVy: number): void {
    if (target.invuln > 0 || target.dead || this.coinEvent?.active) return;
    if (this.isHpMode || this.isBossMode) target.hp = Math.max(0, target.hp - dmg);
    else target.damage += dmg;
    target.vx = pushVx;
    target.vy = pushVy;
    target.flashTimer = 0.14;
    this.applyStatusEffect(target, status);
    this.pendingFx.push({ k: 'hit', x: target.x, y: target.y, d: dmg, h: true, isHp: this.isHpMode || this.isBossMode });
    if (this.isHpMode && target.hp <= 0) {
      this.checkHpZeroOutcome(target, this.fighters[1 - target.id]);
    }
  }

  // ============================================================
  // STATUS EFFECTS, BUFFS & ELEMENTAL INTERACTIONS
  // ============================================================
  private applyStatusEffect(target: FighterState | BossState, effectType: StatusEffectType, isWindOrProj = false): void {
    if (!effectType || effectType === 'none') return;
    if ('buffType' in target && target.buffType === 'immunity' && target.buffTimer > 0) {
      this.pendingFx.push({ k: 'comboReaction', x: target.x, y: target.y - 45, label: '✨ INMUNE', color: '#fef08a' });
      return;
    }

    const prev = target.statusType;
    // Elemental Interactions!
    if ((prev === 'wet' && effectType === 'shock') || (prev === 'shock' && effectType === 'wet')) {
      this.applyBonusReactionDamage(target, 12, '⚡💧 ¡SOBRECARGA!', '#38bdf8');
    } else if ((prev === 'frost' && effectType === 'wet') || (prev === 'wet' && effectType === 'frost')) {
      effectType = 'freeze';
      this.pendingFx.push({ k: 'comboReaction', x: target.x, y: target.y - 54, label: '🧊 ¡CONGELADO!', color: '#67e8f9' });
    } else if ((prev === 'poison' && effectType === 'burn') || (prev === 'burn' && effectType === 'poison')) {
      this.applyBonusReactionDamage(target, 16, '☠🔥 ¡EXPLOSIÓN TÓXICA!', '#c084fc');
      this.pendingFx.push({ k: 'explosion', x: target.x, y: target.y, color: '#a855f7' });
    } else if (prev === 'burn' && isWindOrProj) {
      this.applyBonusReactionDamage(target, 8, '🔥💨 ¡FUEGO PROPAGADO!', '#fb923c');
    }

    const durMap: Record<StatusEffectType, number> = {
      none: 0,
      burn: 2.0,
      poison: 2.0,
      frost: 2.0,
      freeze: 1.15,
      shock: 2.0,
      bleed: 2.4,
      stun: 0.75,
      blind: 2.0,
      confusion: 2.0,
      curse: 2.5,
      corrosion: 2.5,
      petrify: 1.1,
      wet: 3.0
    };

    target.statusType = effectType;
    target.statusTimer = durMap[effectType] ?? 2.0;
    target.statusTickTimer = 0.08;
    target.statusTicksDone = 0;
  }

  private applyBonusReactionDamage(target: FighterState | BossState, dmg: number, label: string, color: string): void {
    if ('maxHp' in target && !('stocks' in target)) {
      target.hp = Math.max(0, target.hp - dmg * 1.4);
    } else {
      const f = target as FighterState;
      if (this.isHpMode || this.isBossMode) f.hp = Math.max(0, f.hp - dmg);
      else f.damage += dmg;
    }
    this.pendingFx.push({ k: 'comboReaction', x: target.x, y: target.y - 56, label: `${label} -${dmg}`, color });
  }

  private updateStatusEffect(entity: FighterState | BossState, dt: number, isBoss: boolean): void {
    if (entity.shockStunTimer > 0) entity.shockStunTimer = Math.max(0, entity.shockStunTimer - dt);

    // Positive Buff tick (Fighter only)
    if (!isBoss) {
      const f = entity as FighterState;
      if (f.buffTimer > 0 && f.buffType !== 'none') {
        f.buffTimer -= dt;
        if (f.buffType === 'regen') {
          f.buffTickTimer -= dt;
          if (f.buffTickTimer <= 0) {
            f.buffTickTimer = 0.65;
            if (f.statusType !== 'curse' && (this.isHpMode || this.isBossMode)) {
              const heal = 3;
              f.hp = Math.min(f.maxHp, f.hp + heal);
              this.pendingFx.push({ k: 'heal', x: f.x, y: f.y - 36, amount: heal });
            }
          }
        }
        if (f.buffTimer <= 0) f.buffType = 'none';
      }
    }

    if (entity.statusTimer <= 0 || entity.statusType === 'none') {
      entity.statusType = 'none';
      return;
    }
    entity.statusTimer -= dt;
    entity.statusTickTimer -= dt;

    if (
      (entity.statusType === 'frost' || entity.statusType === 'burn' || entity.statusType === 'poison' || entity.statusType === 'bleed') &&
      entity.statusTickTimer <= 0 &&
      entity.statusTicksDone < 5
    ) {
      const frostCurve = [7, 5, 4, 2, 1];
      const burnCurve = [1, 2, 4, 5, 7];
      const dmg =
        entity.statusType === 'frost'
          ? frostCurve[entity.statusTicksDone]
          : entity.statusType === 'burn'
            ? burnCurve[entity.statusTicksDone]
            : entity.statusType === 'bleed'
              ? 3
              : 2;
      entity.statusTicksDone++;
      entity.statusTickTimer = 0.40;

      if (isBoss) {
        (entity as BossState).hp = Math.max(0, (entity as BossState).hp - dmg * 1.4);
      } else if (this.isHpMode || this.isBossMode) {
        const f = entity as FighterState;
        f.hp = Math.max(0, f.hp - dmg);
        if (this.isHpMode && f.hp <= 0) {
          this.checkHpZeroOutcome(f, this.fighters[1 - f.id]);
        }
      } else {
        (entity as FighterState).damage += dmg;
      }
      this.pendingFx.push({ k: 'statusTick', x: entity.x, y: entity.y, effect: entity.statusType, dmg });
    }

    if (entity.statusType === 'shock' && Math.random() < dt * 2.4 && entity.shockStunTimer <= 0) {
      entity.shockStunTimer = 0.24;
      entity.attackTimer = 0;
      entity.blocking = false;
      this.pendingFx.push({ k: 'shock', x: entity.x, y: entity.y });
    }

    if (entity.statusTimer <= 0) entity.statusType = 'none';
  }

  private checkExactWeaponHit(
    attacker: FighterState,
    targetX: number,
    targetY: number,
    targetGrid: number[] | null,
    targetFacing: 1 | -1,
    targetInvuln: number
  ): { x: number; y: number } | null {
    if (targetInvuln > 0) return null;
    if (Math.hypot(attacker.x - targetX, attacker.y - targetY) > WORLD_SPRITE_SIZE * 1.65) return null;

    const c = this.compiled[attacker.id];
    const { angle, lunge } = getWeaponTransform(attacker, c);
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const centerG = GRID_SIZE / 2;
    const ox = attacker.x + attacker.facing * lunge;
    const oy = attacker.y;
    const wCells = c.weaponCells;
    let hitCount = 0;
    let sumX = 0;
    let sumY = 0;

    for (let i = 0; i < wCells.length; i++) {
      const cell = wCells[i];
      const lx = (cell.gx + 0.5 - centerG) * WORLD_CELL;
      const ly = (cell.gy + 0.5 - centerG) * WORLD_CELL;
      const wx = ox + (lx * cosA - ly * sinA) * attacker.facing;
      const wy = oy + (lx * sinA + ly * cosA);

      if (targetGrid) {
        const dgx = Math.floor(((wx - targetX) * targetFacing) / WORLD_CELL + centerG);
        const dgy = Math.floor((wy - targetY) / WORLD_CELL + centerG);
        if (dgx >= 0 && dgx < GRID_SIZE && dgy >= 0 && dgy < GRID_SIZE && targetGrid[dgy * GRID_SIZE + dgx] === 1) {
          hitCount++;
          sumX += wx;
          sumY += wy;
          if (hitCount >= 3) break;
        }
      } else {
        if (Math.abs(wx - targetX) <= 58 && wy >= targetY - 94 && wy <= targetY + 96) {
          hitCount++;
          sumX += wx;
          sumY += wy;
          if (hitCount >= 2) break;
        }
      }
    }
    return hitCount > 0 ? { x: sumX / hitCount, y: sumY / hitCount } : null;
  }

  private fireProjectile(f: FighterState): void {
    if (f.projCooldown > 0) return;
    const c = this.compiled[f.id];
    f.projCooldown = 0.52;
    const dmgMult = (f.statusType === 'poison' ? 0.75 : 1.0) * (f.buffType === 'fury' && f.buffTimer > 0 ? 1.35 : 1.0);
    const dmg = Math.max(2, Math.round(c.projDamage * dmgMult));
    const blindSpread = f.statusType === 'blind' ? (Math.random() - 0.5) * 180 : 0;
    this.projectiles.push({
      id: this.nextProjId++,
      ownerId: f.id,
      isBoss: false,
      x: f.x + f.facing * 36,
      y: f.y - 4,
      vx: f.facing * c.projSpeed,
      vy: blindSpread,
      facing: f.facing,
      damage: dmg,
      life: 2.2,
      color: f.accent,
      size: 54
    });
    this.pendingFx.push({ k: 'shoot', ownerId: f.id });
    if (this.boss) this.boss.adapt.proj++;
  }

  private updateAI(ai: FighterState, target: FighterState | BossState | null, dt: number): InputState {
    const diffTable = {
      easy: { react: 0.28, blockChance: 0.16, aggro: 0.45 },
      normal: { react: 0.14, blockChance: 0.36, aggro: 0.72 },
      hard: { react: 0.06, blockChance: 0.62, aggro: 0.9 }
    };
    const diffParams = diffTable[this.config.aiDiff];
    ai.aiThinkTimer -= dt;
    if (ai.aiThinkTimer > 0) return ai.aiAction;
    ai.aiThinkTimer = diffParams.react * (0.7 + Math.random() * 0.6);

    const stage = STAGES[this.config.stage];
    const mainPlat = stage.platforms[0];
    const act = createEmptyInput();
    if (!target) {
      ai.aiAction = act;
      return act;
    }

    if (!stage.enclosed && (ai.x < mainPlat.x + 25 || ai.x > mainPlat.x + mainPlat.w - 25 || ai.y > mainPlat.y + 10)) {
      if (ai.x < mainPlat.x + mainPlat.w / 2) act.right = true;
      else act.left = true;
      if (ai.y > mainPlat.y - 35 && ai.vy > -120 && ai.jumpsLeft > 0) act.jump = true;
      ai.aiAction = act;
      return act;
    }

    const c = this.compiled[ai.id];
    const dx = target.x - ai.x;
    const dy = target.y - ai.y;
    const dist = Math.hypot(dx, dy);
    const reach = c.maxReachPx + (this.isBossMode ? 55 : 24);

    if (ai.rage >= 100 && dist < 210 && Math.random() < 0.65) {
      ai.facing = dx >= 0 ? 1 : -1;
      act.special = true;
      ai.aiAction = act;
      return act;
    }
    if (target.attackTimer > 0 && dist < reach + 40 && ai.shield > 25 && Math.random() < diffParams.blockChance) {
      if (ai.dodgeCooldown <= 0 && Math.random() < 0.35) act.dodge = true;
      else act.block = true;
      ai.aiAction = act;
      return act;
    }
    if (Math.abs(dx) > reach * 0.8) {
      if (dx > 0) act.right = true;
      else act.left = true;
    }
    if (dy < -75 && (ai.grounded || ai.jumpsLeft > 0)) act.jump = true;
    else if (dy > 85 && ai.grounded && ai.y < mainPlat.y - 20) act.down = true;

    if (dist <= reach && Math.abs(dy) < 75 && Math.random() < diffParams.aggro) {
      ai.facing = dx >= 0 ? 1 : -1;
      act.attack = true;
    } else if (dist > reach + 35 && dist < 560 && Math.abs(dy) < 90 && ai.projCooldown <= 0 && Math.random() < 0.35) {
      ai.facing = dx >= 0 ? 1 : -1;
      act.proj = true;
    }
    ai.aiAction = act;
    return act;
  }

  private updateFighter(f: FighterState, other: FighterState, rawCtrl: InputState, dt: number): void {
    if (f.dead) return;
    const c = this.compiled[f.id];

    // Confusion inverts left/right!
    const ctrl: InputState =
      f.statusType === 'confusion' && f.statusTimer > 0
        ? { ...rawCtrl, left: rawCtrl.right, right: rawCtrl.left }
        : rawCtrl;

    if (f.flashTimer > 0) f.flashTimer = Math.max(0, f.flashTimer - dt);
    if (f.invuln > 0) f.invuln = Math.max(0, f.invuln - dt);
    if (f.dropTimer > 0) f.dropTimer = Math.max(0, f.dropTimer - dt);
    if (f.projCooldown > 0) f.projCooldown = Math.max(0, f.projCooldown - dt);
    if (f.dodgeTimer > 0) f.dodgeTimer = Math.max(0, f.dodgeTimer - dt);
    if (f.dodgeCooldown > 0) f.dodgeCooldown = Math.max(0, f.dodgeCooldown - dt);
    if (f.disarmTimer > 0) f.disarmTimer = Math.max(0, f.disarmTimer - dt);
    if (f.counterReadyTimer > 0) f.counterReadyTimer = Math.max(0, f.counterReadyTimer - dt);
    if (f.comboTimer > 0) {
      f.comboTimer = Math.max(0, f.comboTimer - dt);
      if (f.comboTimer <= 0) f.comboCount = 0;
    }
    if (f.respawnPlatformTimer > 0) {
      f.respawnPlatformTimer = Math.max(0, f.respawnPlatformTimer - dt);
      if (ctrl.left || ctrl.right || ctrl.jump || ctrl.attack || ctrl.proj) f.respawnPlatformTimer = 0;
    }

    this.updateStatusEffect(f, dt, false);
    if (this.coinEvent?.active || this.over) return;
    if (this.isBossMode && f.hp <= 0) {
      f.dead = true;
      this.pendingFx.push({ k: 'ko', x: f.x, y: f.y, col: f.accent, text: 'CAÍDO' });
      return;
    }

    const immobilized =
      f.statusTimer > 0 && (f.statusType === 'freeze' || f.statusType === 'stun' || f.statusType === 'petrify');

    if (f.parryStunTimer > 0) {
      f.parryStunTimer = Math.max(0, f.parryStunTimer - dt);
      f.blocking = false;
      f.chargingAttack = false;
      f.vx *= Math.pow(0.04, dt);
    } else if (f.shockStunTimer > 0 || immobilized) {
      f.blocking = false;
      f.chargingAttack = false;
      f.vx *= Math.pow(0.05, dt);
    } else if (f.shieldBrokenTimer > 0) {
      f.shieldBrokenTimer = Math.max(0, f.shieldBrokenTimer - dt);
      f.blocking = false;
      f.chargingAttack = false;
      f.vx *= Math.pow(0.05, dt);
      if (f.shieldBrokenTimer <= 0) f.shield = 50;
    } else if (f.hitstun > 0) {
      f.hitstun = Math.max(0, f.hitstun - dt);
      f.blocking = false;
      f.chargingAttack = false;
    } else if (f.dodgeTimer > 0) {
      // Active dodge dash
      f.blocking = false;
      f.vx *= Math.pow(0.25, dt);
    } else {
      // Dodge / Dash
      if (ctrl.dodge && f.dodgeCooldown <= 0 && f.attackTimer <= 0) {
        const dir = ctrl.right ? 1 : ctrl.left ? -1 : f.facing;
        f.facing = dir > 0 ? 1 : -1;
        f.vx = f.facing * 680;
        f.vy = -60;
        f.dodgeTimer = 0.20;
        f.invuln = Math.max(f.invuln, 0.22);
        f.dodgeCooldown = 1.1;
        this.pendingFx.push({ k: 'dodge', x: f.x, y: f.y });
      } else if (ctrl.special && f.rage >= 100 && f.attackTimer <= 0) {
        // Rage Ultimate / Execution!
        f.rage = 0;
        this.triggerRageSpecial(f, other);
      } else if (ctrl.block && f.attackTimer <= 0 && f.shield > 5) {
        if (!f.blocking) f.blockElapsed = 0;
        else f.blockElapsed += dt;
        f.blocking = true;
        f.chargingAttack = false;
        f.shield = Math.max(0, f.shield - 34 * dt);
        f.vx *= Math.pow(0.002, dt);
        if (f.shield <= 0) {
          f.blocking = false;
          f.blockElapsed = 0;
          f.shieldBrokenTimer = 1.65;
          this.pendingFx.push({ k: 'shieldBreak', x: f.x, y: f.y });
        }
      } else {
        f.blocking = false;
        f.blockElapsed = 0;
        f.shield = Math.min(100, f.shield + 22 * dt);

        const slowMult = f.statusType === 'frost' && f.statusTimer > 0 ? 0.5 : 1.0;
        const hasteMult = f.buffType === 'haste' && f.buffTimer > 0 ? 1.35 : 1.0;
        const accel = (f.grounded ? GROUND_ACCEL : AIR_ACCEL) * slowMult * hasteMult;
        const moveDir = (ctrl.right ? 1 : 0) - (ctrl.left ? 1 : 0);
        const speedMult = (f.attackTimer > 0 ? 0.52 : f.chargingAttack ? 0.35 : 1) * hasteMult;

        if (moveDir !== 0) {
          f.vx += moveDir * accel * dt;
          const maxSpd = c.moveSpeed * speedMult;
          if (Math.abs(f.vx) > maxSpd) f.vx = Math.sign(f.vx) * Math.max(maxSpd, Math.abs(f.vx) - 1200 * dt);
          if (f.attackTimer <= 0) f.facing = moveDir > 0 ? 1 : -1;
          if (f.grounded) f.walkCycle += dt * 13;
        } else {
          f.vx *= Math.pow(f.grounded ? 0.0008 : 0.16, dt);
          if (Math.abs(f.vx) < 8) f.vx = 0;
        }

        if (ctrl.jump && !f.jumpHeld && f.jumpsLeft > 0) {
          const isDouble = !f.grounded;
          f.vy = -c.jumpPower * (isDouble ? 0.92 : 1);
          f.grounded = false;
          f.jumpsLeft--;
          f.jumpHeld = true;
          this.pendingFx.push({ k: 'jump', x: f.x, y: f.y + c.feetOffsetY, isDouble });
          if (this.boss) this.boss.adapt.jumps++;
        }
        if (!ctrl.jump) f.jumpHeld = false;

        if (ctrl.down) {
          if (f.grounded && !STAGES[this.config.stage].enclosed) {
            f.dropTimer = 0.22;
            f.grounded = false;
            f.y += 4;
          } else if (f.grounded && f.y < 520) {
            f.dropTimer = 0.22;
            f.grounded = false;
            f.y += 4;
          } else if (f.vy > 0 && f.vy < 820) {
            f.vy += 1500 * dt;
          }
        }

        // Charged Attack vs Instant Attack (blocked if disarmed!)
        if (f.disarmTimer <= 0 && f.attackTimer <= 0) {
          if (ctrl.attackHeld) {
            f.chargingAttack = true;
            f.chargeTime = Math.min(1.0, f.chargeTime + dt);
          } else if (f.chargingAttack || ctrl.attack) {
            const chargeRatio = f.chargingAttack ? f.chargeTime : 0;
            f.chargingAttack = false;
            f.chargeTime = 0;
            this.launchMeleeAttack(f, ctrl, chargeRatio);
          }
        }

        if (ctrl.proj && f.projCooldown <= 0) {
          this.fireProjectile(f);
        }
      }
    }

    if (f.attackTimer > 0) {
      f.attackTimer = Math.max(0, f.attackTimer - dt);
      const elapsed = f.attackTotal - f.attackTimer;
      if (elapsed >= c.attackStartup && elapsed <= c.attackStartup + c.attackActive && !f.attackHitDealt) {
        // Check destructible barrels/crates
        for (const hz of this.hazards) {
          if ((hz.kind === 'barrel' || hz.kind === 'crate') && Math.hypot(hz.x - (f.x + f.facing * 48), hz.y - f.y) < hz.radius + 36) {
            hz.hp -= c.attackDamage;
          }
        }

        if (this.isBossMode && this.boss && this.boss.hp > 0) {
          const hitPt = this.checkExactWeaponHit(f, this.boss.x, this.boss.y, null, this.boss.facing, 0);
          if (hitPt) {
            f.attackHitDealt = true;
            this.resolveHitOnBoss(f, hitPt, Math.round(c.attackDamage * (1 + f.attackChargeRatio * 0.8)));
          }
        } else if (!this.isBossMode) {
          const otherGrid = this.compiled[other.id].bodyGrid;
          const hitPt = this.checkExactWeaponHit(f, other.x, other.y, otherGrid, other.facing, other.invuln);
          if (hitPt) {
            f.attackHitDealt = true;
            const chargedDmg = Math.round(c.attackDamage * (1 + f.attackChargeRatio * 0.8));
            this.resolveHit(f, other, hitPt, chargedDmg, false, f.attackChargeRatio >= 0.72);
          }
        }
      }
    }

    const stage = STAGES[this.config.stage];
    if (f.respawnPlatformTimer > 0) {
      f.vx = 0;
      f.vy = 0;
    } else {
      f.vy = Math.min(980, f.vy + GRAVITY * this.gravityScale * dt);
      const prevBottom = f.y + c.feetOffsetY;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      const nextBottom = f.y + c.feetOffsetY;
      f.grounded = false;

      for (const p of stage.platforms) {
        const px = p.solid ? p.x : p.x + this.platformShiftX;
        const withinX = f.x + c.halfWidth * 0.65 > px && f.x - c.halfWidth * 0.65 < px + p.w;
        if (!withinX) continue;
        if (p.solid && f.vy >= 0 && prevBottom <= p.y + 12 && nextBottom >= p.y) {
          f.y = p.y - c.feetOffsetY;
          f.vy = 0;
          f.grounded = true;
          f.jumpsLeft = 2;
        } else if (!p.solid && f.dropTimer <= 0 && f.vy >= 0 && prevBottom <= p.y + 10 && nextBottom >= p.y) {
          f.y = p.y - c.feetOffsetY;
          f.vy = 0;
          f.grounded = true;
          f.jumpsLeft = 2;
        }
      }

      if (stage.enclosed) {
        if (f.x < 48) { f.x = 48; f.vx = Math.max(0, f.vx * -0.4); }
        if (f.x > ARENA_W - 48) { f.x = ARENA_W - 48; f.vx = Math.min(0, f.vx * -0.4); }
        if (f.y < 60) { f.y = 60; f.vy = Math.max(0, f.vy * -0.3); }
        if (f.y + c.feetOffsetY > 590) {
          f.y = 590 - c.feetOffsetY;
          f.vy = 0;
          f.grounded = true;
          f.jumpsLeft = 2;
        }
      }
    }

    if (!stage.enclosed && (f.x < -BLAST_MARGIN_X || f.x > ARENA_W + BLAST_MARGIN_X || f.y < BLAST_TOP || f.y > BLAST_BOTTOM)) {
      if (this.isHpMode) {
        // In HP Mode, falling NEVER eliminates! Safe respawn with brief protection.
        f.x = ARENA_W / 2 + (f.id === 0 ? -120 : 120);
        f.y = 180;
        f.vx = 0;
        f.vy = 0;
        f.jumpsLeft = 2;
        f.invuln = 1.5;
        f.respawnPlatformTimer = 0.8;
        this.pendingFx.push({ k: 'comboReaction', x: f.x, y: f.y - 40, label: '🛡 REAPARICIÓN SEGURA', color: '#38bdf8' });
      } else {
        this.handleRingOut(f, other);
      }
    }
  }

  private launchMeleeAttack(f: FighterState, ctrl: InputState, chargeRatio: number): void {
    const c = this.compiled[f.id];
    f.attackTotal = c.attackStartup + c.attackActive + c.attackRecovery;
    f.attackTimer = f.attackTotal;
    f.attackHitDealt = false;
    f.attackChargeRatio = chargeRatio;
    f.attackDirY = ctrl.jump ? -0.45 : ctrl.down ? 0.45 : 0;
    this.pendingFx.push({ k: 'swing', heavy: c.weapNorm > 0.55 || chargeRatio >= 0.5 });
    if (this.boss) this.boss.adapt.melee++;
  }

  private triggerRageSpecial(attacker: FighterState, defender: FighterState): void {
    const isExec = this.isHpMode && !defender.dead && defender.hp <= defender.maxHp * 0.22;
    const baseDmg = isExec ? 34 : 22;
    this.pendingFx.push({
      k: 'roar',
      x: attacker.x,
      y: attacker.y,
      title: isExec ? '💀 ¡EJECUCIÓN!' : '🔥 ¡FURIA EXTREMA!'
    });

    if (this.isBossMode && this.boss && this.boss.hp > 0 && Math.hypot(this.boss.x - attacker.x, this.boss.y - attacker.y) < 260) {
      this.resolveHitOnBoss(attacker, { x: this.boss.x, y: this.boss.y }, baseDmg);
    } else if (!this.isBossMode && !defender.dead && Math.hypot(defender.x - attacker.x, defender.y - attacker.y) < 240) {
      this.resolveHit(attacker, defender, { x: defender.x, y: defender.y }, baseDmg, false, true);
    }
  }

  private updateBoss(dt: number): void {
    const b = this.boss;
    if (!b || b.hp <= 0) return;

    if (b.phase === 1 && b.hp <= b.maxHp * 0.5) {
      b.phase = 2;
      this.pendingFx.push({ k: 'roar', x: b.x, y: b.y, title: '¡FASE 2: FURIA ABISAL!' });
    }

    if (b.flashTimer > 0) b.flashTimer = Math.max(0, b.flashTimer - dt);
    if (b.roarTimer > 0) b.roarTimer = Math.max(0, b.roarTimer - dt);
    if (b.blockTimer > 0) {
      b.blockTimer = Math.max(0, b.blockTimer - dt);
      b.blocking = b.blockTimer > 0;
    }
    b.roarCooldown -= dt;
    b.rainCooldown -= dt;
    b.actionCooldown -= dt;

    this.updateStatusEffect(b, dt, true);
    if (b.hp <= 0) {
      this.setVictory({
        winnerIndex: 0,
        customTitle: '¡JEFE DERROTADO!',
        customSub: `Vencieron al Señor Abisal en ${formatTime(this.elapsed)}.`,
        customColor: '#facc15'
      });
      return;
    }

    if (b.parryStunTimer > 0) {
      b.parryStunTimer = Math.max(0, b.parryStunTimer - dt);
      b.blocking = false;
      b.vx *= Math.pow(0.04, dt);
      b.y = Math.min(590 - b.feetOffsetY, b.y + b.vy * dt);
      b.vy += 1500 * dt;
      return;
    }
    if (b.shockStunTimer > 0 || b.statusType === 'freeze' || b.statusType === 'petrify' || b.statusType === 'stun') {
      b.vx *= Math.pow(0.06, dt);
      return;
    }

    const ad = b.adapt;
    const total = ad.melee + ad.proj + ad.jumps;
    let antiMode: 'balanced' | 'proj' | 'melee' | 'air' = 'balanced';
    if (total >= 3) {
      if (ad.proj > ad.melee * 1.15 && ad.proj >= ad.jumps) {
        antiMode = 'proj';
        ad.label = 'IA Adaptada: Anti-Proyectil (Más Escudo + Lluvia)';
      } else if (ad.melee > ad.proj * 1.15) {
        antiMode = 'melee';
        ad.label = 'IA Adaptada: Anti-Cuerpo a Cuerpo (Más Grito Repulsor)';
      } else if (ad.jumps > ad.melee) {
        antiMode = 'air';
        ad.label = 'IA Adaptada: Anti-Aéreo (Más Lluvia del Cielo)';
      } else {
        ad.label = 'IA Adaptada: Estrategia Mixta Implacable';
      }
    }

    const living = this.fighters.filter((f) => !f.dead);
    if (living.length === 0) {
      this.setVictory({
        winnerIndex: -1,
        customTitle: 'DERROTA',
        customSub: 'El Señor Abisal conquistó el Coliseo...',
        customColor: '#ef4444'
      });
      return;
    }

    let target = living[0];
    let bestDist = Math.hypot(target.x - b.x, target.y - b.y);
    for (const p of living) {
      const d = Math.hypot(p.x - b.x, p.y - b.y);
      if (d < bestDist) {
        bestDist = d;
        target = p;
      }
    }

    const speedScale =
      (b.phase === 2 ? 1.32 : 1.0) *
      (b.statusType === 'frost' ? 0.5 : 1.0) *
      (this.config.aiDiff === 'hard' ? 1.2 : this.config.aiDiff === 'easy' ? 0.8 : 1.0);
    const dx = target.x - b.x;
    b.facing = dx >= 0 ? 1 : -1;

    if (b.rainCooldown <= 0) {
      b.rainCooldown = (b.phase === 2 ? 4.8 : 6.8) * (antiMode === 'proj' || antiMode === 'air' ? 0.72 : 1.0);
      const count = b.phase === 2 ? 7 : 5;
      for (let i = 0; i < count; i++) {
        const tx = i < living.length ? living[i].x + (Math.random() - 0.5) * 90 : 100 + Math.random() * 1000;
        const clamped = Math.max(70, Math.min(ARENA_W - 70, tx));
        const t = 0.72 + i * 0.14;
        this.skyWarnings.push({ x: clamped, timer: t, maxTimer: t, kind: 'meteor' });
      }
      this.pendingFx.push({ k: 'rain', x: b.x, y: b.y });
    }

    if (b.roarCooldown <= 0 && bestDist < 260) {
      b.roarCooldown = (b.phase === 2 ? 5.0 : 6.8) * (antiMode === 'melee' ? 0.65 : 1.0);
      b.roarTimer = 0.55;
      this.pendingFx.push({ k: 'roar', x: b.x, y: b.y, title: '¡GRITO ABISAL!' });
      for (const p of living) {
        const pushDir = p.x - b.x >= 0 ? 1 : -1;
        p.vx = pushDir * 780;
        p.vy = -340;
        p.hitstun = 0.35;
        const dmg = b.phase === 2 ? 12 : 8;
        p.hp = Math.max(0, p.hp - dmg);
        if (p.hp <= 0) {
          p.dead = true;
          this.pendingFx.push({ k: 'ko', x: p.x, y: p.y, col: p.accent, text: 'CAÍDO' });
        }
      }
    }

    const incomingProj = this.projectiles.some((pr) => !pr.isBoss && Math.hypot(pr.x - b.x, pr.y - b.y) < 170);
    if (incomingProj && b.blockTimer <= 0 && Math.random() < (antiMode === 'proj' ? 0.68 : 0.34)) {
      b.blockTimer = 0.65;
      b.blocking = true;
    }

    if (!b.blocking) {
      if (Math.abs(dx) > 105) b.vx += Math.sign(dx) * 900 * speedScale * dt;
      else b.vx *= Math.pow(0.02, dt);
      const maxBSpd = 240 * speedScale;
      if (Math.abs(b.vx) > maxBSpd) b.vx = Math.sign(b.vx) * maxBSpd;

      if (b.actionCooldown <= 0 && bestDist < 170) {
        b.actionCooldown = (b.phase === 2 ? 1.05 : 1.45) / speedScale;
        b.attackTotal = 0.42;
        b.attackTimer = 0.42;
        b.attackHitDealt = false;
        this.pendingFx.push({ k: 'swing', heavy: true });
      }
    }

    if (b.attackTimer > 0) {
      b.attackTimer = Math.max(0, b.attackTimer - dt);
      const elapsed = b.attackTotal - b.attackTimer;
      if (elapsed > 0.16 && elapsed < 0.32 && !b.attackHitDealt) {
        for (const p of living) {
          if (Math.abs(p.x - (b.x + b.facing * 68)) < 85 && Math.abs(p.y - b.y) < 92) {
            b.attackHitDealt = true;
            if (p.blocking && p.shield > 0) {
              if (p.blockElapsed <= PARRY_WINDOW_SEC) {
                b.parryStunTimer = PARRY_STUN_SEC;
                b.attackTimer = 0;
                p.counterReadyTimer = 1.5;
                this.pendingFx.push({ k: 'parry', x: p.x + p.facing * 30, y: p.y });
                break;
              }
              p.shield = Math.max(0, p.shield - 30);
              this.pendingFx.push({ k: 'block', x: p.x, y: p.y });
            } else {
              const bossDmg = Math.round((b.phase === 2 ? 22 : 16) * (b.statusType === 'poison' ? 0.75 : 1.0));
              p.hp = Math.max(0, p.hp - bossDmg);
              p.rage = Math.min(100, p.rage + 18);
              p.vx = b.facing * 460;
              p.vy = -260;
              p.hitstun = 0.28;
              p.flashTimer = 0.15;
              this.pendingFx.push({ k: 'hit', x: p.x, y: p.y, d: bossDmg, h: true, isHp: true });
              if (p.hp <= 0) {
                p.dead = true;
                this.pendingFx.push({ k: 'ko', x: p.x, y: p.y, col: p.accent, text: 'CAÍDO' });
              }
            }
          }
        }
      }
    }

    b.vy = Math.min(980, b.vy + 1600 * dt);
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    if (b.y + b.feetOffsetY >= 590) {
      b.y = 590 - b.feetOffsetY;
      b.vy = 0;
      b.grounded = true;
    }
    b.x = Math.max(90, Math.min(ARENA_W - 90, b.x));
  }

  private updateSkyWarningsAndProjectiles(dt: number): void {
    for (let i = this.skyWarnings.length - 1; i >= 0; i--) {
      const w = this.skyWarnings[i];
      w.timer -= dt;
      if (w.timer <= 0) {
        this.projectiles.push({
          id: this.nextProjId++,
          ownerId: -1,
          isBoss: true,
          isLightning: w.kind === 'lightning',
          x: w.x,
          y: -20,
          vx: 0,
          vy: w.kind === 'lightning' ? 920 : 560,
          facing: 1,
          damage: w.kind === 'lightning' ? 11 : 13,
          life: 2.2,
          color: w.kind === 'lightning' ? '#fde047' : '#f97316',
          size: 36
        });
        this.skyWarnings.splice(i, 1);
      }
    }

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      pr.life -= dt;

      let remove = pr.life <= 0 || pr.x < -120 || pr.x > ARENA_W + 120 || pr.y > ARENA_H + 60;

      // Projectiles can detonate barrels/crates
      if (!pr.isBoss) {
        for (const hz of this.hazards) {
          if ((hz.kind === 'barrel' || hz.kind === 'crate') && Math.hypot(pr.x - hz.x, pr.y - hz.y) < hz.radius + 20) {
            hz.hp -= pr.damage;
            remove = true;
            break;
          }
        }
      }

      if (!remove && pr.isBoss) {
        for (const f of this.fighters) {
          if (!f.dead && f.invuln <= 0 && Math.hypot(pr.x - f.x, pr.y - f.y) < 38) {
            if (f.blocking && f.shield > 0) {
              f.shield = Math.max(0, f.shield - 22);
              this.pendingFx.push({ k: 'block', x: f.x, y: f.y });
            } else {
              if (this.isHpMode || this.isBossMode) f.hp = Math.max(0, f.hp - pr.damage);
              else f.damage += pr.damage;
              f.flashTimer = 0.14;
              if (pr.isLightning) this.applyStatusEffect(f, 'shock');
              this.pendingFx.push({ k: 'hit', x: f.x, y: f.y, d: pr.damage, h: false, isHp: this.isHpMode || this.isBossMode });
              if (this.isHpMode && f.hp <= 0) this.checkHpZeroOutcome(f, this.fighters[1 - f.id]);
              else if (this.isBossMode && f.hp <= 0) f.dead = true;
            }
            remove = true;
            break;
          }
        }
      } else if (!remove && (pr.ownerId === 0 || pr.ownerId === 1)) {
        const owner = this.fighters[pr.ownerId];
        if (this.isBossMode && this.boss && this.boss.hp > 0) {
          if (Math.abs(pr.x - this.boss.x) < 62 && Math.abs(pr.y - this.boss.y) < 92) {
            this.resolveHitOnBoss(owner, { x: pr.x, y: pr.y }, pr.damage);
            remove = true;
          }
        } else if (!this.isBossMode) {
          const def = this.fighters[1 - pr.ownerId];
          if (def && !def.dead && def.invuln <= 0 && Math.hypot(pr.x - def.x, pr.y - def.y) < 42) {
            this.resolveHit(owner, def, { x: pr.x, y: pr.y }, pr.damage, true, false);
            remove = true;
          }
        }
      }
      if (remove) this.projectiles.splice(i, 1);
    }
  }

  private resolveHitOnBoss(attacker: FighterState, hitPt: { x: number; y: number }, rawDmg: number): void {
    const b = this.boss;
    if (!b) return;
    const dmgMult =
      (attacker.statusType === 'poison' ? 0.75 : 1.0) *
      (attacker.buffType === 'fury' && attacker.buffTimer > 0 ? 1.35 : 1.0) *
      (attacker.counterReadyTimer > 0 ? 1.45 : 1.0);
    attacker.counterReadyTimer = 0;

    const dmg = Math.max(2, Math.round(rawDmg * dmgMult * (b.blocking ? 0.25 : 1.0)));

    if (b.blocking) {
      this.pendingFx.push({ k: 'block', x: hitPt.x, y: hitPt.y, text: 'ESCUDO' });
    } else {
      b.flashTimer = 0.12;
      this.applyStatusEffect(b, this.config.effect);
      this.pendingFx.push({ k: 'hit', x: hitPt.x, y: hitPt.y, d: dmg, h: dmg >= 14, isHp: true });
    }

    b.hp = Math.max(0, b.hp - dmg);
    attacker.damageDealt += dmg;
    attacker.rage = Math.min(100, attacker.rage + 12);
    if (b.hp <= 0) {
      this.setVictory({
        winnerIndex: 0,
        customTitle: '¡JEFE DERROTADO!',
        customSub: `¡Vencieron al Señor Abisal en ${formatTime(this.elapsed)}!`,
        customColor: '#facc15'
      });
    }
  }

  private resolveHit(
    attacker: FighterState,
    defender: FighterState,
    hitPt: { x: number; y: number },
    rawDmg: number,
    isProj: boolean,
    isHeavyCharged: boolean
  ): void {
    if (this.coinEvent?.active || defender.dead) return;

    if (defender.blocking && defender.shield > 0) {
      if (defender.blockElapsed <= PARRY_WINDOW_SEC) {
        if (!isProj) {
          attacker.parryStunTimer = PARRY_STUN_SEC;
          attacker.attackTimer = 0;
          attacker.vx = -attacker.facing * 260;
          attacker.vy = -120;
          attacker.flashTimer = 0.25;
        }
        defender.shield = Math.min(100, defender.shield + 20);
        defender.counterReadyTimer = 1.6; // Perfect counter boost!
        defender.rage = Math.min(100, defender.rage + 15);
        this.hitstop = 0.14;
        this.pendingFx.push({ k: 'parry', x: hitPt.x, y: hitPt.y });
        return;
      }

      const shieldDrain = (16 + rawDmg * 1.2) * (defender.statusType === 'corrosion' ? 1.45 : 1.0);
      defender.shield = Math.max(0, defender.shield - shieldDrain);
      defender.vx = attacker.facing * 180;
      this.hitstop = 0.04;
      this.pendingFx.push({ k: 'block', x: hitPt.x, y: hitPt.y });
      if (defender.shield <= 0) {
        defender.blocking = false;
        defender.shieldBrokenTimer = 1.65;
        this.pendingFx.push({ k: 'shieldBreak', x: defender.x, y: defender.y });
      }
      return;
    }

    // Combo counter
    attacker.comboCount = attacker.comboTimer > 0 ? attacker.comboCount + 1 : 1;
    attacker.comboTimer = 1.6;

    // Modifiers: Weak Point (headshot), Counter, Combo, Interrupt, Freeze Shatter, Buffs & Debuffs
    let mult = 1.0;
    let tag: string | undefined;

    if (attacker.statusType === 'poison' && attacker.statusTimer > 0) mult *= 0.75;
    if (attacker.buffType === 'fury' && attacker.buffTimer > 0) mult *= 1.35;
    if (attacker.counterReadyTimer > 0) {
      mult *= 1.45;
      attacker.counterReadyTimer = 0;
      tag = '¡CONTRAATAQUE!';
    }
    if (defender.buffType === 'fortify' && defender.buffTimer > 0) mult *= 0.70;
    if (defender.buffType === 'resist' && defender.buffTimer > 0) mult *= 0.75;
    if (defender.statusType === 'curse' && defender.statusTimer > 0) mult *= 1.25;
    if (defender.statusType === 'corrosion' && defender.statusTimer > 0) mult *= 1.30;

    // Weak point (upper 30% of hurtbox)
    const defC = this.compiled[defender.id];
    if (hitPt.y < defender.y + defC.headOffsetY + 26) {
      mult *= 1.35;
      tag = tag || '¡PUNTO DÉBIL!';
    }

    // Chained combo bonus
    if (attacker.comboCount >= 3) {
      mult *= 1.20;
      tag = `¡COMBO ${attacker.comboCount}x!`;
    }

    // Interrupt opponent mid-attack/charge!
    let extraBonus = 0;
    if (defender.attackTimer > 0 || defender.chargingAttack) {
      defender.attackTimer = 0;
      defender.chargingAttack = false;
      extraBonus += 4;
      tag = '¡INTERRUMPIDO!';
    }

    // Freeze + Impact -> Shatter!
    if (defender.statusType === 'freeze' && defender.statusTimer > 0) {
      defender.statusType = 'none';
      defender.statusTimer = 0;
      extraBonus += 12;
      this.pendingFx.push({ k: 'comboReaction', x: defender.x, y: defender.y - 52, label: '🧊💥 ¡HIELO ROTO! +12', color: '#38bdf8' });
    }

    // Disarm on heavy charged strike
    if (isHeavyCharged && defender.disarmTimer <= 0) {
      defender.disarmTimer = 2.2;
      this.pendingFx.push({ k: 'comboReaction', x: defender.x, y: defender.y - 68, label: '⚔ ¡DESARMADO!', color: '#facc15' });
    }

    const dmg = Math.max(2, Math.round(rawDmg * mult) + extraBonus);
    attacker.damageDealt += dmg;
    attacker.rage = Math.min(100, attacker.rage + 10);
    defender.rage = Math.min(100, defender.rage + 16);

    // Lifesteal buff
    if (attacker.buffType === 'lifesteal' && attacker.buffTimer > 0 && attacker.statusType !== 'curse' && this.isHpMode) {
      const heal = Math.max(1, Math.round(dmg * 0.35));
      attacker.hp = Math.min(attacker.maxHp, attacker.hp + heal);
      this.pendingFx.push({ k: 'heal', x: attacker.x, y: attacker.y - 34, amount: heal });
    }

    if (this.isHpMode) {
      defender.hp = Math.max(0, defender.hp - dmg);
    } else {
      defender.damage += dmg;
    }

    const ac = this.compiled[attacker.id];
    const kbResist = defender.buffType === 'resist' && defender.buffTimer > 0 ? 0.75 : 1.0;
    const kbBase = this.isHpMode ? 240 + dmg * 6 : (isProj ? 190 : ac.baseKnockback) + defender.damage * (isProj ? 1.8 : ac.kbScaling);
    const kbForce = (kbBase / defC.weight) * kbResist;
    const ang = isProj ? -0.35 : (attacker.attackDirY < 0 ? -0.95 : -0.52);

    defender.vx = Math.cos(ang) * kbForce * attacker.facing;
    defender.vy = Math.sin(ang) * kbForce;
    defender.grounded = false;
    defender.hitstun = Math.min(0.62, 0.14 + kbForce / 1850);
    defender.flashTimer = 0.14;
    defender.attackTimer = 0;

    this.applyStatusEffect(defender, this.config.effect, isProj);

    const isHeavy = dmg >= 14 || kbForce > 560 || isHeavyCharged;
    this.hitstop = isHeavy ? 0.08 : 0.04;
    this.pendingFx.push({ k: 'hit', x: hitPt.x, y: hitPt.y, d: dmg, h: isHeavy, isHp: this.isHpMode, tag });

    if (this.isHpMode && defender.hp <= 0) {
      this.checkHpZeroOutcome(defender, attacker);
    }
  }

  private handleRingOut(loser: FighterState, killer: FighterState): void {
    loser.stocks--;
    killer.kos++;
    const cx = Math.max(40, Math.min(ARENA_W - 40, loser.x));
    const cy = Math.max(40, Math.min(ARENA_H - 40, loser.y));
    this.pendingFx.push({ k: 'ko', x: cx, y: cy, col: loser.accent });

    if (loser.stocks <= 0) {
      this.setVictory({ winnerIndex: killer.id });
      return;
    }

    loser.x = ARENA_W / 2 + (loser.id === 0 ? -120 : 120);
    loser.y = 170;
    loser.vx = 0;
    loser.vy = 0;
    loser.damage = 0;
    loser.shield = 100;
    loser.hitstun = 0;
    loser.shieldBrokenTimer = 0;
    loser.parryStunTimer = 0;
    loser.blockElapsed = 0;
    loser.statusType = 'none';
    loser.statusTimer = 0;
    loser.attackTimer = 0;
    loser.jumpsLeft = 2;
    loser.invuln = 2.2;
    loser.respawnPlatformTimer = 1.4;
  }

  private setVictory(info: VictoryInfo): void {
    if (this.over) return;
    this.over = true;
    this.victory = info;
  }
}
