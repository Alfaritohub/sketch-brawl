import {
  ARENA_H,
  ARENA_W,
  BUFF_INFO,
  EFFECT_INFO,
  GRID_SIZE,
  STAGES,
  WORLD_CELL,
  WORLD_SPRITE_SIZE,
  getWeaponTransform,
  type BattleSnapshot,
  type BossState,
  type StageDef
} from '@sketch-brawl/shared';
import type { LocalFighterBlueprint } from '../editor/drawingEditor';

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  size: number;
  life: number;
  maxLife: number;
}

export interface TimedEffect {
  x: number;
  y: number;
  color?: string;
  life: number;
  maxLife: number;
}

export interface GhostTrail {
  fighterId: 0 | 1;
  x: number;
  y: number;
  facing: 1 | -1;
  life: number;
  maxLife: number;
}

export class ArenaRenderer {
  private ctx: CanvasRenderingContext2D;
  private infinityBgImg: HTMLImageElement;
  private bgStars: { x: number; y: number; r: number; spd: number; phase: number }[];

  public particles: Particle[] = [];
  public floatingTexts: FloatingText[] = [];
  public parryBursts: TimedEffect[] = [];
  public roarWaves: TimedEffect[] = [];
  public ringOuts: TimedEffect[] = [];
  public impactRings: TimedEffect[] = [];
  public ghosts: GhostTrail[] = [];
  public shake = 0;
  public goBannerTimer = 0;
  public eventBannerText = '';
  public eventBannerColor = '#facc15';
  public eventBannerTimer = 0;
  private ghostAccum = 0;

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!;
    this.infinityBgImg = new Image();
    this.infinityBgImg.src = './assets/castillo_infinito.jpg';
    this.bgStars = Array.from({ length: 42 }, () => ({
      x: Math.random() * ARENA_W,
      y: Math.random() * ARENA_H,
      r: 1.2 + Math.random() * 2.4,
      spd: 12 + Math.random() * 24,
      phase: Math.random() * Math.PI * 2
    }));
  }

  public resetEffects(): void {
    this.particles = [];
    this.floatingTexts = [];
    this.parryBursts = [];
    this.roarWaves = [];
    this.ringOuts = [];
    this.impactRings = [];
    this.ghosts = [];
    this.shake = 0;
    this.goBannerTimer = 0;
    this.eventBannerTimer = 0;
  }

  public showEventBanner(text: string, color = '#facc15'): void {
    this.eventBannerText = text;
    this.eventBannerColor = color;
    this.eventBannerTimer = 2.6;
  }

  public spawnParticles(x: number, y: number, color: string, count = 12, speed = 260): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = speed * (0.35 + Math.random() * 0.85);
      this.particles.push({
        x, y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: 2.5 + Math.random() * 4,
        color,
        life: 0.25 + Math.random() * 0.3,
        maxLife: 0.55
      });
    }
    if (count >= 18) {
      this.impactRings.push({ x, y, color, life: 0.32, maxLife: 0.32 });
    }
  }

  public addFloatingText(x: number, y: number, text: string, color = '#fff', size = 20): void {
    this.floatingTexts.push({ x, y, vy: -68, text, color, size, life: 0.9, maxLife: 0.9 });
  }

  public stepVisuals(dt: number, snap?: BattleSnapshot | null): void {
    if (this.shake > 0) this.shake = Math.max(0, this.shake - 42 * dt);
    if (this.goBannerTimer > 0) this.goBannerTimer = Math.max(0, this.goBannerTimer - dt);
    if (this.eventBannerTimer > 0) this.eventBannerTimer = Math.max(0, this.eventBannerTimer - dt);

    // Spawn smooth afterimage ghosts during dodge or high-speed knockback
    if (snap) {
      this.ghostAccum += dt;
      if (this.ghostAccum >= 0.035) {
        this.ghostAccum = 0;
        for (const f of snap.fighters) {
          if (!f.dead && (f.dodgeTimer > 0 || Math.hypot(f.vx, f.vy) > 640)) {
            this.ghosts.push({ fighterId: f.id, x: f.x, y: f.y, facing: f.facing, life: 0.2, maxLife: 0.2 });
          }
        }
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 450 * dt;
      pt.life -= dt;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }
    for (const list of [this.ringOuts, this.parryBursts, this.roarWaves, this.impactRings]) {
      for (let i = list.length - 1; i >= 0; i--) {
        list[i].life -= dt;
        if (list[i].life <= 0) list.splice(i, 1);
      }
    }
    for (let i = this.ghosts.length - 1; i >= 0; i--) {
      this.ghosts[i].life -= dt;
      if (this.ghosts[i].life <= 0) this.ghosts.splice(i, 1);
    }
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.y += ft.vy * dt;
      ft.life -= dt;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }
  }

  private drawGroundShadow(stage: StageDef, shiftX: number, x: number, footY: number, baseRadius: number): void {
    let bestY = Infinity;
    for (const p of stage.platforms) {
      const px = p.solid ? p.x : p.x + shiftX;
      if (x >= px + 4 && x <= px + p.w - 4 && p.y >= footY - 12 && p.y < bestY) {
        bestY = p.y;
      }
    }
    if (!Number.isFinite(bestY)) return;
    const dist = Math.max(0, bestY - footY);
    if (dist > 260) return;
    const factor = 1 - dist / 260;
    this.ctx.save();
    this.ctx.fillStyle = `rgba(0, 0, 0, ${(0.38 * factor).toFixed(2)})`;
    this.ctx.beginPath();
    this.ctx.ellipse(x, bestY + 2, baseRadius * (0.55 + 0.45 * factor), 5 * factor + 1.5, 0, 0, Math.PI * 2);
    this.ctx.fill();
    this.ctx.restore();
  }

  private drawStageBackground(stage: StageDef, elapsed: number): void {
    const gCtx = this.ctx;
    if (stage.theme === 'infinity') {
      if (this.infinityBgImg.complete && this.infinityBgImg.naturalWidth > 0) {
        gCtx.drawImage(this.infinityBgImg, 0, 0, ARENA_W, ARENA_H);
        const vig = gCtx.createRadialGradient(ARENA_W / 2, ARENA_H * 0.45, 140, ARENA_W / 2, ARENA_H / 2, ARENA_W * 0.72);
        vig.addColorStop(0, 'rgba(15,8,4,0.14)');
        vig.addColorStop(1, 'rgba(10,5,2,0.56)');
        gCtx.fillStyle = vig;
        gCtx.fillRect(0, 0, ARENA_W, ARENA_H);
      } else {
        gCtx.fillStyle = '#1c1008';
        gCtx.fillRect(0, 0, ARENA_W, ARENA_H);
      }
      for (const st of this.bgStars) {
        const dy = ((st.y - elapsed * st.spd) % ARENA_H + ARENA_H) % ARENA_H;
        gCtx.fillStyle = `rgba(253,224,71,${0.25 + 0.5 * Math.sin(elapsed * 3 + st.phase)})`;
        gCtx.beginPath(); gCtx.arc(st.x, dy, st.r, 0, Math.PI * 2); gCtx.fill();
      }
      return;
    }

    const grad = gCtx.createLinearGradient(0, 0, 0, ARENA_H);
    grad.addColorStop(0, stage.bgTop);
    grad.addColorStop(0.55, stage.bgMid);
    grad.addColorStop(1, stage.bgBot);
    gCtx.fillStyle = grad;
    gCtx.fillRect(0, 0, ARENA_W, ARENA_H);

    if (stage.theme === 'coliseum') {
      gCtx.fillStyle = 'rgba(20, 10, 6, 0.55)';
      for (let ax = 80; ax < ARENA_W - 80; ax += 180) {
        gCtx.beginPath();
        gCtx.roundRect(ax, 250, 110, 340, [55, 55, 0, 0]);
        gCtx.fill();
        gCtx.strokeStyle = 'rgba(234,179,8,0.22)';
        gCtx.lineWidth = 3;
        gCtx.stroke();
      }
      [110, 1090].forEach((tx) => {
        const glow = gCtx.createRadialGradient(tx, 210, 5, tx, 210, 90);
        glow.addColorStop(0, 'rgba(251,146,60,0.85)');
        glow.addColorStop(1, 'rgba(251,146,60,0)');
        gCtx.fillStyle = glow; gCtx.beginPath(); gCtx.arc(tx, 210, 90, 0, Math.PI * 2); gCtx.fill();
        gCtx.fillStyle = '#fef08a'; gCtx.beginPath(); gCtx.arc(tx, 210, 10, 0, Math.PI * 2); gCtx.fill();
      });
      gCtx.fillStyle = '#261a14';
      gCtx.fillRect(0, 0, 26, ARENA_H);
      gCtx.fillRect(ARENA_W - 26, 0, 26, ARENA_H);
      gCtx.strokeStyle = '#eab308'; gCtx.lineWidth = 3;
      gCtx.strokeRect(24, 0, 4, ARENA_H);
      gCtx.strokeRect(ARENA_W - 28, 0, 4, ARENA_H);
    }

    for (const st of this.bgStars) {
      gCtx.fillStyle = `rgba(251,191,36,${0.2 + 0.4 * Math.sin(elapsed * 2 + st.phase)})`;
      gCtx.beginPath(); gCtx.arc(st.x, st.y, st.r, 0, Math.PI * 2); gCtx.fill();
    }
  }

  private drawHazards(snap: BattleSnapshot): void {
    const gCtx = this.ctx;
    for (const h of snap.hazards) {
      gCtx.save();
      gCtx.translate(h.x, h.y);
      if (h.kind === 'barrel') {
        gCtx.fillStyle = '#b91c1c';
        gCtx.strokeStyle = '#fbbf24';
        gCtx.lineWidth = 3;
        gCtx.beginPath();
        gCtx.roundRect(-18, -22, 36, 44, 6);
        gCtx.fill();
        gCtx.stroke();
        gCtx.fillStyle = '#fef08a';
        gCtx.font = '900 18px Inter, sans-serif';
        gCtx.textAlign = 'center';
        gCtx.textBaseline = 'middle';
        gCtx.fillText('💥', 0, 0);
      } else if (h.kind === 'crate') {
        gCtx.fillStyle = '#78350f';
        gCtx.strokeStyle = '#facc15';
        gCtx.lineWidth = 3;
        gCtx.beginPath();
        gCtx.roundRect(-20, -20, 40, 40, 5);
        gCtx.fill();
        gCtx.stroke();
        gCtx.fillStyle = '#fef08a';
        gCtx.font = '900 20px Inter, sans-serif';
        gCtx.textAlign = 'center';
        gCtx.textBaseline = 'middle';
        gCtx.fillText('?', 0, 1);
      } else if (h.kind === 'fire_zone' || h.kind === 'ice_zone' || h.kind === 'curse_zone') {
        const col = h.kind === 'fire_zone' ? '#f97316' : h.kind === 'ice_zone' ? '#38bdf8' : '#a855f7';
        const pulse = 0.78 + Math.sin(snap.elapsed * 6) * 0.16;
        gCtx.fillStyle = `${col}33`;
        gCtx.strokeStyle = col;
        gCtx.lineWidth = 3;
        gCtx.beginPath();
        gCtx.ellipse(0, 0, h.radius * pulse, 16, 0, 0, Math.PI * 2);
        gCtx.fill();
        gCtx.stroke();
      } else if (h.kind === 'blessing_orb') {
        const bob = Math.sin(snap.elapsed * 5) * 6;
        const glow = gCtx.createRadialGradient(0, bob, 4, 0, bob, 32);
        glow.addColorStop(0, 'rgba(74,222,128,0.95)');
        glow.addColorStop(1, 'rgba(74,222,128,0)');
        gCtx.fillStyle = glow;
        gCtx.beginPath(); gCtx.arc(0, bob, 32, 0, Math.PI * 2); gCtx.fill();
        gCtx.fillStyle = '#dcfce7';
        gCtx.beginPath(); gCtx.arc(0, bob, 12, 0, Math.PI * 2); gCtx.fill();
      }
      gCtx.restore();
    }
  }

  private drawBoss(b: BossState, elapsed: number): void {
    const gCtx = this.ctx;
    gCtx.save();
    const breath = 1 + Math.sin(elapsed * 3.5) * 0.025;
    gCtx.translate(b.x, b.y);
    const pulse = 1 + Math.sin(elapsed * 6) * 0.08;
    const aura = gCtx.createRadialGradient(0, 0, 20, 0, 0, 145 * pulse);
    aura.addColorStop(0, b.phase === 2 ? 'rgba(239,68,68,0.55)' : 'rgba(168,85,247,0.42)');
    aura.addColorStop(1, 'rgba(0,0,0,0)');
    gCtx.fillStyle = aura; gCtx.beginPath(); gCtx.arc(0, 0, 145 * pulse, 0, Math.PI * 2); gCtx.fill();

    if (b.parryStunTimer > 0) gCtx.rotate(Math.sin(elapsed * 28) * 0.12);
    gCtx.scale(b.facing * (2 - breath), breath);

    gCtx.fillStyle = b.flashTimer > 0 ? '#fff' : '#0f0814';
    gCtx.beginPath(); gCtx.roundRect(-50, -60, 100, 128, 18); gCtx.fill();
    gCtx.strokeStyle = b.phase === 2 ? '#ef4444' : '#f59e0b'; gCtx.lineWidth = 4; gCtx.stroke();

    gCtx.fillStyle = '#1e1029';
    gCtx.beginPath(); gCtx.ellipse(-52, -40, 28, 20, -0.3, 0, Math.PI * 2); gCtx.fill();
    gCtx.beginPath(); gCtx.ellipse(52, -40, 28, 20, 0.3, 0, Math.PI * 2); gCtx.fill();

    gCtx.fillStyle = b.phase === 2 ? '#ef4444' : '#facc15';
    gCtx.beginPath();
    gCtx.moveTo(-36, -60); gCtx.lineTo(-56, -112); gCtx.lineTo(-14, -74);
    gCtx.lineTo(0, -104); gCtx.lineTo(14, -74); gCtx.lineTo(56, -112); gCtx.lineTo(36, -60);
    gCtx.closePath(); gCtx.fill();

    gCtx.fillStyle = '#ef4444'; gCtx.shadowColor = '#ef4444'; gCtx.shadowBlur = 14;
    gCtx.fillRect(4, -36, 18, 9); gCtx.fillRect(28, -36, 14, 9); gCtx.shadowBlur = 0;

    const swingAng = b.attackTimer > 0 ? -1.1 + ((b.attackTotal - b.attackTimer) / Math.max(0.01, b.attackTotal)) * 2.1 : -0.35;
    gCtx.save(); gCtx.translate(36, 0); gCtx.rotate(swingAng);
    gCtx.fillStyle = b.phase === 2 ? '#ef4444' : '#cbd5e1';
    gCtx.fillRect(0, -12, 118, 24);
    gCtx.fillStyle = '#facc15'; gCtx.fillRect(-10, -28, 16, 56);
    gCtx.restore();
    gCtx.restore();

    if (b.blocking) {
      gCtx.save(); gCtx.strokeStyle = '#a855f7'; gCtx.fillStyle = 'rgba(168,85,247,0.22)'; gCtx.lineWidth = 6;
      gCtx.beginPath(); gCtx.arc(b.x, b.y, 110, 0, Math.PI * 2); gCtx.fill(); gCtx.stroke(); gCtx.restore();
    }
    if (b.parryStunTimer > 0) {
      gCtx.save(); gCtx.fillStyle = '#fef08a';
      for (let s = 0; s < 5; s++) {
        const a = elapsed * 8 + (s * Math.PI * 2) / 5;
        gCtx.beginPath(); gCtx.arc(b.x + Math.cos(a) * 52, b.y - 108 + Math.sin(a) * 10, 6, 0, Math.PI * 2); gCtx.fill();
      }
      gCtx.restore();
    }
  }

  private drawCoinOfDestiny(snap: BattleSnapshot): void {
    const ce = snap.coinEvent;
    if (!ce || !ce.active) return;
    const f = snap.fighters[ce.fighterId];
    if (!f) return;

    const gCtx = this.ctx;
    const coinX = f.x;
    const floatLift = ce.revealed ? 0 : Math.sin(ce.elapsed * 9) * 10;
    const coinY = f.y - 96 + floatLift;

    gCtx.save();
    gCtx.translate(coinX, coinY);

    const haloColor = !ce.revealed
      ? 'rgba(250,204,21,0.55)'
      : ce.result === 'green'
        ? 'rgba(34,197,94,0.85)'
        : 'rgba(239,68,68,0.85)';
    const halo = gCtx.createRadialGradient(0, 0, 8, 0, 0, ce.revealed ? 78 : 54);
    halo.addColorStop(0, haloColor);
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    gCtx.fillStyle = halo;
    gCtx.beginPath(); gCtx.arc(0, 0, ce.revealed ? 78 : 54, 0, Math.PI * 2); gCtx.fill();

    let spinCos = 1;
    let showGreenFace = ce.result === 'green';
    if (!ce.revealed) {
      const spinSpeed = 19 * (1 - (ce.elapsed / Math.max(0.1, ce.spinDuration)) * 0.45);
      spinCos = Math.cos(ce.elapsed * spinSpeed);
      showGreenFace = spinCos >= 0;
    }
    const sx = Math.max(0.12, Math.abs(spinCos));
    gCtx.scale(sx, 1);

    gCtx.fillStyle = '#facc15';
    gCtx.beginPath(); gCtx.arc(0, 0, 34, 0, Math.PI * 2); gCtx.fill();
    gCtx.lineWidth = 4;
    gCtx.strokeStyle = '#fef08a';
    gCtx.stroke();

    gCtx.fillStyle = showGreenFace ? '#16a34a' : '#dc2626';
    gCtx.beginPath(); gCtx.arc(0, 0, 27, 0, Math.PI * 2); gCtx.fill();

    gCtx.fillStyle = '#ffffff';
    gCtx.font = '900 24px Inter, sans-serif';
    gCtx.textAlign = 'center';
    gCtx.textBaseline = 'middle';
    gCtx.fillText(showGreenFace ? '♥' : '☠', 0, 1);

    gCtx.restore();
  }

  public render(
    snap: BattleSnapshot,
    blueprints: [LocalFighterBlueprint, LocalFighterBlueprint],
    showHitboxes: boolean
  ): void {
    const gCtx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;
    const stage = STAGES[snap.stage];
    gCtx.fillStyle = stage.bgBot;
    gCtx.fillRect(0, 0, W, H);

    const baseScale = Math.min(W / ARENA_W, H / ARENA_H);
    const ox = (W - ARENA_W * baseScale) / 2;
    const oy = (H - ARENA_H * baseScale) / 2;
    const sx = this.shake > 0 ? (Math.random() - 0.5) * this.shake * 2 : 0;
    const sy = this.shake > 0 ? (Math.random() - 0.5) * this.shake * 2 : 0;

    let camZoom = 1;
    let camFocusX = ARENA_W / 2;
    let camFocusY = ARENA_H / 2;
    if (snap.coinEvent?.active) {
      const ce = snap.coinEvent;
      const target = snap.fighters[ce.fighterId];
      const other = snap.fighters[ce.fighterId === 0 ? 1 : 0];
      if (target && other) {
        const ease = Math.min(1, ce.elapsed / 0.45);
        camZoom = 1 + 0.52 * ease;
        camFocusX = Math.max(280, Math.min(ARENA_W - 280, target.x * 0.72 + other.x * 0.28));
        camFocusY = Math.max(210, Math.min(ARENA_H - 180, (target.y - 40) * 0.75 + other.y * 0.25));
      }
    }

    gCtx.save();
    gCtx.translate(ox + sx * baseScale, oy + sy * baseScale);
    gCtx.scale(baseScale, baseScale);
    gCtx.beginPath();
    gCtx.rect(0, 0, ARENA_W, ARENA_H);
    gCtx.clip();

    if (camZoom > 1.001) {
      gCtx.translate(ARENA_W / 2, ARENA_H / 2);
      gCtx.scale(camZoom, camZoom);
      gCtx.translate(-camFocusX, -camFocusY);
    }

    this.drawStageBackground(stage, snap.elapsed);

    for (const p of stage.platforms) {
      const px = p.solid ? p.x : p.x + snap.platformShiftX;
      gCtx.fillStyle = stage.platColor;
      gCtx.beginPath(); gCtx.roundRect(px, p.y, p.w, p.h, 6); gCtx.fill();
      gCtx.fillStyle = p.solid ? stage.platTop : stage.softTop;
      gCtx.fillRect(px + 4, p.y, p.w - 8, 5);
    }

    this.drawHazards(snap);

    for (const w of snap.skyWarnings) {
      gCtx.save();
      const isBolt = w.kind === 'lightning';
      gCtx.strokeStyle = isBolt ? 'rgba(250,204,21,0.85)' : 'rgba(239,68,68,0.65)';
      gCtx.lineWidth = isBolt ? 4 : 3;
      gCtx.setLineDash([8, 8]);
      gCtx.beginPath(); gCtx.moveTo(w.x, 0); gCtx.lineTo(w.x, 590); gCtx.stroke(); gCtx.setLineDash([]);
      gCtx.fillStyle = isBolt ? 'rgba(250,204,21,0.9)' : 'rgba(249,115,22,0.75)';
      gCtx.beginPath(); gCtx.arc(w.x, 36, 16, 0, Math.PI * 2); gCtx.fill();
      gCtx.restore();
    }

    for (const rw of this.roarWaves) {
      const prog = 1 - rw.life / rw.maxLife;
      gCtx.save(); gCtx.globalAlpha = 1 - prog; gCtx.strokeStyle = '#ef4444'; gCtx.lineWidth = 18 * (1 - prog);
      gCtx.beginPath(); gCtx.arc(rw.x, rw.y, 40 + prog * 340, 0, Math.PI * 2); gCtx.stroke(); gCtx.restore();
    }

    if (snap.boss && snap.boss.hp > 0) {
      this.drawGroundShadow(stage, snap.platformShiftX, snap.boss.x, snap.boss.y + snap.boss.feetOffsetY, 56);
      this.drawBoss(snap.boss, snap.elapsed);
    }

    if (snap.coinEvent?.active) {
      gCtx.fillStyle = 'rgba(5, 8, 20, 0.52)';
      gCtx.fillRect(-400, -400, ARENA_W + 800, ARENA_H + 800);
    }

    // Dodge & knockback afterimage ghosts
    for (const gh of this.ghosts) {
      const alpha = (gh.life / gh.maxLife) * 0.34;
      const bp = blueprints[gh.fighterId];
      gCtx.save();
      gCtx.translate(gh.x, gh.y);
      gCtx.scale(gh.facing, 1);
      gCtx.globalAlpha = alpha;
      gCtx.drawImage(bp.bodyCanvas, -WORLD_SPRITE_SIZE / 2, -WORLD_SPRITE_SIZE / 2, WORLD_SPRITE_SIZE, WORLD_SPRITE_SIZE);
      gCtx.restore();
    }

    for (const f of snap.fighters) {
      if (f.dead) continue;
      const bp = blueprints[f.id];
      const c = bp.compiled;

      // Ground shadow
      this.drawGroundShadow(stage, snap.platformShiftX, f.x, f.y + c.feetOffsetY, Math.max(20, c.halfWidth * 1.1));

      // Dynamic squash & stretch, run lean, and idle breathing
      const isRunning = f.grounded && Math.abs(f.vx) > 30;
      const bobY = isRunning ? Math.sin(f.walkCycle) * 3.5 : Math.sin(snap.elapsed * 4 + f.id) * 1.4;
      let scaleX = 1;
      let scaleY = 1;
      let tilt = 0;
      if (!f.grounded) {
        const stretch = Math.min(0.14, Math.abs(f.vy) / 4200);
        scaleY = 1 + stretch;
        scaleX = 1 - stretch * 0.7;
        tilt = Math.max(-0.18, Math.min(0.18, (f.vx / 900) * 0.14));
      } else if (isRunning) {
        tilt = Math.max(-0.13, Math.min(0.13, (f.vx / 480) * 0.11));
        scaleY = 1 - Math.abs(Math.sin(f.walkCycle)) * 0.04;
        scaleX = 1 + Math.abs(Math.sin(f.walkCycle)) * 0.04;
      } else {
        const breath = Math.sin(snap.elapsed * 3.8 + f.id * 2) * 0.022;
        scaleY = 1 + breath;
        scaleX = 1 - breath * 0.6;
      }
      if (f.hitstun > 0) tilt = -f.facing * 0.22;

      if (f.rage >= 100) {
        gCtx.save();
        const rg = gCtx.createRadialGradient(f.x, f.y, 12, f.x, f.y, 58);
        rg.addColorStop(0, 'rgba(250,204,21,0.55)');
        rg.addColorStop(0.6, 'rgba(239,68,68,0.28)');
        rg.addColorStop(1, 'rgba(0,0,0,0)');
        gCtx.fillStyle = rg;
        gCtx.beginPath(); gCtx.arc(f.x, f.y, 58, 0, Math.PI * 2); gCtx.fill();
        gCtx.restore();
      }

      if (f.buffTimer > 0 && f.buffType !== 'none') {
        const bInfo = BUFF_INFO[f.buffType];
        gCtx.save();
        gCtx.strokeStyle = bInfo.color;
        gCtx.lineWidth = 2.5;
        gCtx.setLineDash([6, 4]);
        gCtx.beginPath(); gCtx.arc(f.x, f.y, 50, 0, Math.PI * 2); gCtx.stroke();
        gCtx.restore();
      }

      gCtx.save();
      gCtx.translate(f.x, f.y + bobY);
      if (f.parryStunTimer > 0 || f.shieldBrokenTimer > 0) gCtx.rotate(Math.sin(snap.elapsed * 26) * 0.16);
      else gCtx.rotate(tilt);
      if (f.dodgeTimer > 0) gCtx.globalAlpha = 0.52;
      else if (f.invuln > 0 && Math.floor(f.invuln * 16) % 2 === 0) gCtx.globalAlpha = 0.45;
      gCtx.scale(f.facing * scaleX, scaleY);

      gCtx.drawImage(bp.bodyCanvas, -WORLD_SPRITE_SIZE / 2, -WORLD_SPRITE_SIZE / 2, WORLD_SPRITE_SIZE, WORLD_SPRITE_SIZE);
      if (f.flashTimer > 0) {
        gCtx.globalCompositeOperation = 'source-atop';
        gCtx.fillStyle = 'rgba(255,255,255,0.75)';
        gCtx.fillRect(-WORLD_SPRITE_SIZE / 2, -WORLD_SPRITE_SIZE / 2, WORLD_SPRITE_SIZE, WORLD_SPRITE_SIZE);
        gCtx.globalCompositeOperation = 'source-over';
      }
      if (showHitboxes) {
        gCtx.fillStyle = 'rgba(34,197,94,0.4)';
        const cg = GRID_SIZE / 2;
        for (const cell of c.bodyCells) {
          gCtx.fillRect((cell.gx - cg) * WORLD_CELL, (cell.gy - cg) * WORLD_CELL, WORLD_CELL, WORLD_CELL);
        }
      }
      gCtx.restore();

      // Weapon + Slash Arc Trail
      if (f.disarmTimer <= 0) {
        if (f.attackTimer > 0) {
          const { angle, lunge } = getWeaponTransform(f, c);
          const progress = 1 - f.attackTimer / Math.max(0.01, f.attackTotal);

          // Luminous slash arc during active swing
          if (progress > 0.18 && progress < 0.85) {
            const arcAlpha = Math.sin(((progress - 0.18) / 0.67) * Math.PI) * 0.62;
            const arcRadius = Math.max(40, c.maxReachPx * 0.95);
            gCtx.save();
            gCtx.translate(f.x + f.facing * (lunge * 0.5), f.y);
            gCtx.scale(f.facing, 1);
            gCtx.strokeStyle = f.attackChargeRatio > 0.4 ? `rgba(250,204,21,${arcAlpha})` : `${f.accent}`;
            gCtx.globalAlpha = arcAlpha;
            gCtx.lineWidth = f.attackChargeRatio > 0.4 ? 14 : 9;
            gCtx.lineCap = 'round';
            gCtx.beginPath();
            gCtx.arc(0, 0, arcRadius, angle - 0.9, angle + 0.15);
            gCtx.stroke();
            gCtx.restore();
          }

          gCtx.save();
          gCtx.translate(f.x + f.facing * lunge, f.y);
          gCtx.scale(f.facing, 1);
          gCtx.rotate(angle);
          gCtx.drawImage(bp.weaponCanvas, -WORLD_SPRITE_SIZE / 2, -WORLD_SPRITE_SIZE / 2, WORLD_SPRITE_SIZE, WORLD_SPRITE_SIZE);
          if (showHitboxes) {
            gCtx.fillStyle = 'rgba(239,68,68,0.55)';
            const cg = GRID_SIZE / 2;
            for (const cell of c.weaponCells) {
              gCtx.fillRect((cell.gx - cg) * WORLD_CELL, (cell.gy - cg) * WORLD_CELL, WORLD_CELL, WORLD_CELL);
            }
          }
          gCtx.restore();
        } else {
          gCtx.save();
          gCtx.translate(f.x, f.y + bobY);
          gCtx.rotate(tilt * 0.7);
          gCtx.scale(f.facing * scaleX, scaleY);
          gCtx.globalAlpha = f.dodgeTimer > 0 ? 0.45 : 0.92;
          gCtx.drawImage(bp.weaponCanvas, -WORLD_SPRITE_SIZE / 2, -WORLD_SPRITE_SIZE / 2, WORLD_SPRITE_SIZE, WORLD_SPRITE_SIZE);
          gCtx.restore();
        }
      } else {
        gCtx.save();
        gCtx.font = '900 12px Inter, sans-serif';
        gCtx.textAlign = 'center';
        gCtx.fillStyle = '#fca5a5';
        gCtx.fillText('🚫 DESARMADO', f.x, f.y - 54);
        gCtx.restore();
      }

      if (f.chargingAttack && f.chargeTime > 0.08) {
        const ratio = Math.min(1, f.chargeTime / 1.1);
        gCtx.save();
        gCtx.fillStyle = 'rgba(15,23,42,0.8)';
        gCtx.fillRect(f.x - 28, f.y + 46, 56, 7);
        gCtx.fillStyle = ratio > 0.75 ? '#ef4444' : '#facc15';
        gCtx.fillRect(f.x - 27, f.y + 47, 54 * ratio, 5);
        gCtx.restore();
      }

      if (f.statusTimer > 0 && f.statusType !== 'none') {
        const info = EFFECT_INFO[f.statusType];
        gCtx.save();
        if (f.statusType === 'freeze' || f.statusType === 'petrify') {
          gCtx.fillStyle = f.statusType === 'freeze' ? 'rgba(56,189,248,0.34)' : 'rgba(148,163,184,0.45)';
          gCtx.strokeStyle = info.color;
          gCtx.lineWidth = 3;
          gCtx.beginPath(); gCtx.roundRect(f.x - 32, f.y - 44, 64, 88, 10); gCtx.fill(); gCtx.stroke();
        } else {
          gCtx.strokeStyle = info.color; gCtx.lineWidth = 3; gCtx.globalAlpha = 0.72;
          gCtx.beginPath(); gCtx.arc(f.x, f.y, 44, 0, Math.PI * 2); gCtx.stroke();
        }
        gCtx.restore();
      }

      if (f.blocking) {
        gCtx.save(); gCtx.fillStyle = 'rgba(56,189,248,0.24)'; gCtx.strokeStyle = '#38bdf8'; gCtx.lineWidth = 3;
        gCtx.beginPath(); gCtx.arc(f.x, f.y, Math.max(34, (f.shield / 100) * 54), 0, Math.PI * 2); gCtx.fill(); gCtx.stroke(); gCtx.restore();
      }
      if (f.parryStunTimer > 0 || f.shieldBrokenTimer > 0) {
        gCtx.save(); gCtx.fillStyle = '#fef08a';
        for (let s = 0; s < 4; s++) {
          const a = snap.elapsed * 8 + (s * Math.PI * 2) / 4;
          gCtx.beginPath(); gCtx.arc(f.x + Math.cos(a) * 26, f.y + c.headOffsetY - 8 + Math.sin(a) * 6, 4.5, 0, Math.PI * 2); gCtx.fill();
        }
        gCtx.restore();
      }
    }

    this.drawCoinOfDestiny(snap);

    for (const pr of snap.projectiles) {
      // Glowing motion trail behind projectile
      gCtx.save();
      gCtx.strokeStyle = pr.color || '#38bdf8';
      gCtx.globalAlpha = 0.38;
      gCtx.lineWidth = pr.isBoss ? 12 : 7;
      gCtx.lineCap = 'round';
      gCtx.beginPath();
      gCtx.moveTo(pr.x, pr.y);
      gCtx.lineTo(pr.x - pr.vx * 0.045, pr.y - pr.vy * 0.045);
      gCtx.stroke();
      gCtx.restore();

      gCtx.save();
      gCtx.translate(pr.x, pr.y);
      if (pr.isLightning) {
        gCtx.fillStyle = '#fef08a'; gCtx.shadowColor = '#facc15'; gCtx.shadowBlur = 18;
        gCtx.fillRect(-5, -24, 10, 48);
      } else if (pr.isBoss) {
        gCtx.fillStyle = '#ef4444'; gCtx.shadowColor = '#f97316'; gCtx.shadowBlur = 14;
        gCtx.beginPath(); gCtx.arc(0, 0, 18, 0, Math.PI * 2); gCtx.fill();
        gCtx.fillStyle = '#fef08a'; gCtx.beginPath(); gCtx.arc(0, 0, 8, 0, Math.PI * 2); gCtx.fill();
      } else if (pr.ownerId === 0 || pr.ownerId === 1) {
        gCtx.scale(pr.facing, 1);
        gCtx.drawImage(blueprints[pr.ownerId].projCanvas, -pr.size / 2, -pr.size / 2, pr.size, pr.size);
      }
      gCtx.restore();
    }

    // Impact shockwave rings
    for (const ring of this.impactRings) {
      const prog = 1 - ring.life / ring.maxLife;
      gCtx.save();
      gCtx.globalAlpha = (1 - prog) * 0.75;
      gCtx.strokeStyle = ring.color || '#facc15';
      gCtx.lineWidth = 6 * (1 - prog);
      gCtx.beginPath();
      gCtx.arc(ring.x, ring.y, 12 + prog * 78, 0, Math.PI * 2);
      gCtx.stroke();
      gCtx.restore();
    }

    for (const b of this.parryBursts) {
      const prog = 1 - b.life / b.maxLife;
      const alpha = Math.max(0, 1 - prog);
      gCtx.save(); gCtx.translate(b.x, b.y);
      const lg = gCtx.createRadialGradient(0, 0, 4, 0, 0, 28 + prog * 170);
      lg.addColorStop(0, `rgba(255,255,255,${alpha * 0.95})`);
      lg.addColorStop(0.35, `rgba(254,240,138,${alpha * 0.72})`);
      lg.addColorStop(1, 'rgba(250,204,21,0)');
      gCtx.fillStyle = lg; gCtx.beginPath(); gCtx.arc(0, 0, 28 + prog * 170, 0, Math.PI * 2); gCtx.fill();
      gCtx.strokeStyle = `rgba(255,255,255,${alpha * 0.9})`; gCtx.lineWidth = 5 * alpha;
      for (let r = 0; r < 8; r++) {
        const ang = (r * Math.PI) / 4 + prog * 0.35;
        gCtx.beginPath();
        gCtx.moveTo(Math.cos(ang) * (12 + prog * 22), Math.sin(ang) * (12 + prog * 22));
        gCtx.lineTo(Math.cos(ang) * (42 + prog * 125), Math.sin(ang) * (42 + prog * 125));
        gCtx.stroke();
      }
      gCtx.restore();
    }

    for (const pt of this.particles) {
      gCtx.save(); gCtx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      gCtx.fillStyle = pt.color; gCtx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size); gCtx.restore();
    }
    for (const ft of this.floatingTexts) {
      gCtx.save(); gCtx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
      gCtx.font = `900 ${ft.size}px Inter, system-ui, sans-serif`; gCtx.textAlign = 'center';
      gCtx.lineWidth = 4; gCtx.strokeStyle = '#090d1a'; gCtx.strokeText(ft.text, ft.x, ft.y);
      gCtx.fillStyle = ft.color; gCtx.fillText(ft.text, ft.x, ft.y); gCtx.restore();
    }

    gCtx.restore();
    gCtx.save();
    gCtx.translate(ox, oy);
    gCtx.scale(baseScale, baseScale);

    if (snap.coinEvent?.active) {
      const ce = snap.coinEvent;
      const f = snap.fighters[ce.fighterId];
      const bannerText = !ce.revealed
        ? `🪙 LA MONEDA DEL DESTINO · ${f?.name || 'JUGADOR'} (0 PS)`
        : ce.result === 'green'
          ? `🟢 ¡SEGUNDA OPORTUNIDAD! (+${Math.round((f?.maxHp || 100) * 0.2)} PS)`
          : `🔴 ELIMINACIÓN DEFINITIVA`;
      const bannerCol = !ce.revealed ? '#facc15' : ce.result === 'green' ? '#4ade80' : '#f87171';
      gCtx.save();
      gCtx.fillStyle = 'rgba(9,13,26,0.85)';
      gCtx.beginPath(); gCtx.roundRect(ARENA_W / 2 - 340, 108, 680, 56, 14); gCtx.fill();
      gCtx.strokeStyle = bannerCol; gCtx.lineWidth = 3; gCtx.stroke();
      gCtx.font = '900 24px Inter, sans-serif';
      gCtx.textAlign = 'center'; gCtx.textBaseline = 'middle';
      gCtx.fillStyle = bannerCol;
      gCtx.fillText(bannerText, ARENA_W / 2, 136);
      gCtx.restore();
    } else if (this.eventBannerTimer > 0) {
      gCtx.save();
      gCtx.globalAlpha = Math.min(1, this.eventBannerTimer);
      gCtx.fillStyle = 'rgba(9,13,26,0.84)';
      gCtx.beginPath(); gCtx.roundRect(ARENA_W / 2 - 260, 106, 520, 44, 12); gCtx.fill();
      gCtx.strokeStyle = this.eventBannerColor; gCtx.lineWidth = 2.5; gCtx.stroke();
      gCtx.font = '900 18px Inter, sans-serif';
      gCtx.textAlign = 'center'; gCtx.textBaseline = 'middle';
      gCtx.fillStyle = this.eventBannerColor;
      gCtx.fillText(this.eventBannerText, ARENA_W / 2, 128);
      gCtx.restore();
    }

    if (snap.countdown > 0 || this.goBannerTimer > 0) {
      const isGo = snap.countdown <= 0;
      const num = Math.max(1, Math.min(3, Math.ceil(snap.countdown)));
      const txt = isGo ? '¡PELEA!' : String(num);
      const frac = isGo ? this.goBannerTimer / 0.75 : snap.countdown - Math.floor(snap.countdown);
      const sc = isGo ? 1 + (1 - frac) * 0.25 : 0.95 + frac * 0.45;
      gCtx.save(); gCtx.translate(ARENA_W / 2, ARENA_H / 2 - 45); gCtx.scale(sc, sc);
      if (isGo) gCtx.globalAlpha = Math.min(1, frac * 1.4);
      gCtx.font = isGo ? '900 92px Inter, sans-serif' : '900 116px Inter, sans-serif';
      gCtx.textAlign = 'center'; gCtx.textBaseline = 'middle';
      gCtx.lineWidth = 12; gCtx.strokeStyle = '#090d1a'; gCtx.strokeText(txt, 0, 0);
      gCtx.fillStyle = isGo ? '#facc15' : num === 1 ? '#fb7185' : num === 2 ? '#fde047' : '#38bdf8';
      gCtx.fillText(txt, 0, 0); gCtx.restore();
    }

    gCtx.restore();
  }
}
