import './styles.css';
import {
  AIR_ACCEL,
  ARENA_W,
  BUFF_INFO,
  GRAVITY,
  GROUND_ACCEL,
  BrawlSimulation,
  DRAW_SIZE,
  EFFECT_INFO,
  PALETTE,
  STAGES,
  createEmptyInput,
  formatTime,
  type AiDifficulty,
  type BattleRuleSet,
  type BattleSnapshot,
  type BgmTrackId,
  type GameMode,
  type MatchConfig,
  type NetFxEvent,
  type PositiveBuffType,
  type PresetId,
  type SpotifyTrackPayload,
  type StageId,
  type StatusEffectType,
  type VictoryInfo
} from '@sketch-brawl/shared';
import { SoundEngine } from './audio/soundEngine';
import { SpotifyClient } from './audio/spotifyClient';
import {
  applyBlueprintPayload,
  compileBlueprint,
  createOffscreen,
  serializeBlueprint,
  type DrawLayer,
  type LocalFighterBlueprint
} from './editor/drawingEditor';
import { drawPresetOnBlueprint } from './editor/presets';
import { InputManager } from './input/inputManager';
import { ColyseusNetClient, getDefaultServerUrl, saveServerUrl } from './net/colyseusClient';
import { ArenaRenderer } from './render/renderer';

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;

const audio = new SoundEngine();
const spotify = new SpotifyClient();

const config: MatchConfig = {
  mode: 'ai',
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

let showHitboxes = false;
let showTouch = false;

const blueprints: [LocalFighterBlueprint, LocalFighterBlueprint] = [0, 1].map((idx) => {
  const bp: LocalFighterBlueprint = {
    id: idx as 0 | 1,
    name: idx === 0 ? 'JUGADOR 1' : 'IA RIVAL',
    accent: idx === 0 ? '#38bdf8' : '#fb7185',
    bodyCanvas: createOffscreen(),
    weaponCanvas: createOffscreen(),
    projCanvas: createOffscreen(),
    bodyHistory: [],
    weaponHistory: [],
    projHistory: [],
    compiled: null as unknown as LocalFighterBlueprint['compiled']
  };
  return bp;
}) as [LocalFighterBlueprint, LocalFighterBlueprint];

const editor = {
  activeFighter: 0 as 0 | 1,
  activeLayer: 'body' as DrawLayer,
  tool: 'brush' as 'brush' | 'eraser',
  color: '#38bdf8',
  brushSize: 8,
  drawing: false,
  lastX: 0,
  lastY: 0
};

let toastTimer: number | null = null;
function showToast(msg: string): void {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('show');
  if (toastTimer !== null) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el.classList.remove('show'), 3400);
}

// ============================================================
// SPOTIFY SYNCED PLAYER (HOST + GUEST)
// ============================================================
function mountSpotifyTrack(track: SpotifyTrackPayload, fromRemote = false): void {
  spotify.currentTrack = track;
  const dock = $('spotifyDock');
  dock.style.display = 'block';
  $('spotifyDockTitle').textContent = `🎵 ${track.title} — ${track.artist}`;
  const wrap = $('spotifyEmbedWrap');
  wrap.innerHTML = `<iframe style="border-radius:10px; display:block;" src="${track.embedUrl}" width="100%" height="80" frameBorder="0" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" loading="lazy"></iframe>`;

  const spBtn = $('btnSpotifyBgm');
  spBtn.style.display = 'inline-flex';
  spBtn.textContent = `🎵 ${track.title.slice(0, 14)}`;
  selectBgmButton('spotify');
  audio.stopBgm();

  if (!fromRemote && config.mode === 'online' && net.role === 'host') {
    net.sendSpotifyTrack(track);
    net.sendConfig({ bgm: 'spotify' });
    showToast(`🎵 Spotify sincronizado con el Invitado: ${track.title}`);
  } else if (fromRemote) {
    showToast(`🎵 Spotify del Host cargado: ${track.title} (tocá ▶ en el reproductor abajo a la izquierda)`);
  } else {
    showToast(`🎵 Spotify listo: ${track.title}`);
  }
}

function renderSpotifyResults(tracks: SpotifyTrackPayload[]): void {
  const box = $('spotifyResults');
  box.innerHTML = '';
  if (tracks.length === 0) {
    box.innerHTML = '<small class="setup-hint">No se encontraron canciones.</small>';
    return;
  }
  for (const tr of tracks) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'spotify-track-btn';
    btn.innerHTML = `<strong>🎵 ${tr.title}</strong><span>${tr.artist}</span>`;
    btn.addEventListener('click', () => mountSpotifyTrack(tr, false));
    box.appendChild(btn);
  }
}

function refreshSpotifyAuthUI(): void {
  const connected = spotify.isConnected();
  const pill = $('spotifyStatusBadge');
  pill.className = `status-pill ${connected ? 'connected' : ''}`;
  $('spotifyStatusText').textContent = connected
    ? `Conectado: ${spotify.user?.displayName || 'Spotify'}`
    : 'Sin conectar (podés pegar un link igual)';
  $('btnSpotifySaved').style.display = connected ? 'inline-flex' : 'none';
  $('btnSpotifyLogout').style.display = connected ? 'inline-flex' : 'none';
  $('btnSpotifyLogin').textContent = connected ? 'Reconectar Spotify' : 'Iniciar Sesión Spotify';
  $('spotifyRedirectHint').textContent = `Redirect URI para Spotify Developer Dashboard: ${spotify.getRedirectUri()}`;
}

// ============================================================
// DRAWING STUDIO
// ============================================================
const drawCanvas = $<HTMLCanvasElement>('drawCanvas');
const drawCtx = drawCanvas.getContext('2d')!;

function getActiveCanvas(bp: LocalFighterBlueprint): HTMLCanvasElement {
  return editor.activeLayer === 'body' ? bp.bodyCanvas : editor.activeLayer === 'weapon' ? bp.weaponCanvas : bp.projCanvas;
}

function getActiveHistory(bp: LocalFighterBlueprint): ImageData[] {
  return editor.activeLayer === 'body' ? bp.bodyHistory : editor.activeLayer === 'weapon' ? bp.weaponHistory : bp.projHistory;
}

function renderEditorCanvas(): void {
  const bp = blueprints[editor.activeFighter];
  drawCtx.clearRect(0, 0, DRAW_SIZE, DRAW_SIZE);

  drawCtx.save();
  drawCtx.strokeStyle = 'rgba(148,163,184,0.18)';
  drawCtx.lineWidth = 1;
  drawCtx.beginPath();
  drawCtx.moveTo(DRAW_SIZE / 2, 0); drawCtx.lineTo(DRAW_SIZE / 2, DRAW_SIZE);
  drawCtx.moveTo(0, DRAW_SIZE / 2); drawCtx.lineTo(DRAW_SIZE, DRAW_SIZE / 2);
  drawCtx.stroke();
  drawCtx.restore();

  if (editor.activeLayer === 'body') {
    drawCtx.save(); drawCtx.globalAlpha = 0.28; drawCtx.drawImage(bp.weaponCanvas, 0, 0); drawCtx.restore();
    drawCtx.drawImage(bp.bodyCanvas, 0, 0);
  } else if (editor.activeLayer === 'weapon') {
    drawCtx.save(); drawCtx.globalAlpha = 0.35; drawCtx.drawImage(bp.bodyCanvas, 0, 0); drawCtx.restore();
    drawCtx.drawImage(bp.weaponCanvas, 0, 0);
  } else {
    drawCtx.save(); drawCtx.globalAlpha = 0.16; drawCtx.drawImage(bp.bodyCanvas, 0, 0); drawCtx.restore();
    drawCtx.drawImage(bp.projCanvas, 0, 0);
  }
}

function updateAnalyzerPanel(): void {
  const bp = blueprints[editor.activeFighter];
  const c = compileBlueprint(bp);

  const drawMini = (id: string, src: HTMLCanvasElement, tint: string) => {
    const cv = $<HTMLCanvasElement>(id);
    const ctx = cv.getContext('2d')!;
    ctx.clearRect(0, 0, 80, 80);
    ctx.drawImage(src, 0, 0, 80, 80);
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = tint;
    ctx.fillRect(0, 0, 80, 80);
    ctx.restore();
  };
  drawMini('hurtboxPreview', bp.bodyCanvas, 'rgba(34,197,94,0.35)');
  drawMini('hitboxPreview', bp.weaponCanvas, 'rgba(239,68,68,0.4)');
  drawMini('projPreview', bp.projCanvas, 'rgba(245,158,11,0.42)');

  const wPct = Math.round(25 + c.massNorm * 75);
  $('statWeightBar').style.width = `${wPct}%`;
  $('statWeightTxt').textContent = c.massNorm < 0.35 ? 'Liviano' : c.massNorm > 0.7 ? 'Pesado' : 'Medio';

  const rPct = Math.round(Math.min(100, (c.maxReachPx / 76) * 100));
  $('statReachBar').style.width = `${rPct}%`;
  $('statReachTxt').textContent = `${Math.round(c.maxReachPx)} px`;

  const sPct = Math.round(100 - c.weapNorm * 65);
  $('statSpeedBar').style.width = `${sPct}%`;
  $('statSpeedTxt').textContent = sPct > 72 ? 'Rápido' : sPct < 48 ? 'Pesado' : 'Equilibrado';

  const pPct = Math.round(Math.min(100, (c.attackDamage / 22) * 100));
  $('statPowerBar').style.width = `${pPct}%`;
  $('statPowerTxt').textContent = `${c.attackDamage} / ${c.projDamage}`;

  const vBox = $('validationBox');
  if (!c.validBody || !c.validWeapon) {
    vBox.className = 'validation-box warn';
    vBox.textContent = !c.validBody
      ? 'Dibujá un poco más el CUERPO para activar su hurtbox.'
      : 'Dibujá el ARMA en la capa 2 para poder golpear.';
  } else {
    vBox.className = 'validation-box';
    vBox.textContent = `Listo · Cuerpo ${c.bodyCount} px · Arma ${c.weaponCount} px · Proyectil ${c.projCount} px`;
  }
}

function pushHistory(): void {
  const bp = blueprints[editor.activeFighter];
  const hist = getActiveHistory(bp);
  const ctx = getActiveCanvas(bp).getContext('2d')!;
  hist.push(ctx.getImageData(0, 0, DRAW_SIZE, DRAW_SIZE));
  if (hist.length > 24) hist.shift();
}

function getCanvasPos(e: MouseEvent | TouchEvent): { x: number; y: number } {
  const rect = drawCanvas.getBoundingClientRect();
  const pt = 'touches' in e ? e.touches[0] : e;
  return {
    x: ((pt.clientX - rect.left) / rect.width) * DRAW_SIZE,
    y: ((pt.clientY - rect.top) / rect.height) * DRAW_SIZE
  };
}

function strokeOnActiveLayer(x0: number, y0: number, x1: number, y1: number): void {
  const ctx = getActiveCanvas(blueprints[editor.activeFighter]).getContext('2d')!;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = editor.brushSize;
  if (editor.tool === 'eraser') {
    ctx.globalCompositeOperation = 'destination-out';
    ctx.strokeStyle = 'rgba(0,0,0,1)';
  } else {
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = editor.color;
  }
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
  ctx.restore();
}

const startDraw = (e: MouseEvent | TouchEvent) => {
  e.preventDefault();
  const p = getCanvasPos(e);
  editor.drawing = true;
  editor.lastX = p.x;
  editor.lastY = p.y;
  strokeOnActiveLayer(p.x, p.y, p.x + 0.1, p.y + 0.1);
  renderEditorCanvas();
};
const moveDraw = (e: MouseEvent | TouchEvent) => {
  if (!editor.drawing) return;
  e.preventDefault();
  const p = getCanvasPos(e);
  strokeOnActiveLayer(editor.lastX, editor.lastY, p.x, p.y);
  editor.lastX = p.x;
  editor.lastY = p.y;
  renderEditorCanvas();
};
const endDraw = () => {
  if (!editor.drawing) return;
  editor.drawing = false;
  pushHistory();
  updateAnalyzerPanel();
  renderEditorCanvas();
};

drawCanvas.addEventListener('mousedown', startDraw);
window.addEventListener('mousemove', moveDraw);
window.addEventListener('mouseup', endDraw);
drawCanvas.addEventListener('touchstart', startDraw, { passive: false });
drawCanvas.addEventListener('touchmove', moveDraw, { passive: false });
window.addEventListener('touchend', endDraw);

function setActiveFighterTab(idx: 0 | 1): void {
  editor.activeFighter = idx;
  $('tabP1').classList.toggle('active-tab', idx === 0);
  $('tabP2').classList.toggle('active-tab', idx === 1);
  updateAnalyzerPanel();
  renderEditorCanvas();
}

function setActiveLayer(layer: DrawLayer): void {
  editor.activeLayer = layer;
  $('layerBodyBtn').className = 'layer-btn' + (layer === 'body' ? ' body-active' : '');
  $('layerWeaponBtn').className = 'layer-btn' + (layer === 'weapon' ? ' weapon-active' : '');
  $('layerProjBtn').className = 'layer-btn' + (layer === 'proj' ? ' proj-active' : '');
  $('drawHintBadge').textContent =
    layer === 'body'
      ? 'Dibujá el CUERPO mirando hacia la DERECHA →'
      : layer === 'weapon'
        ? 'Dibujá el ARMA a la derecha del cuerpo (mantener Click Izq = Cargado) →'
        : 'Dibujá el PROYECTIL en el centro (se tira con Click Der →)';
  renderEditorCanvas();
}

// ============================================================
// BATTLE RUNTIME (Offline Simulation OR Online Colyseus Server)
// ============================================================
const gameCanvas = $<HTMLCanvasElement>('gameCanvas');
const arenaContainer = $('arenaContainer');
const renderer = new ArenaRenderer(gameCanvas);

let battleActive = false;
let battlePaused = false;
let battleOver = false;
let localSim: BrawlSimulation | null = null;
let currentSnapshot: BattleSnapshot | null = null;
let targetSnapshot: BattleSnapshot | null = null;
let lastCountdownSeen = 3;
let rafId: number | null = null;
let lastFrameTime = performance.now();

function resizeGameCanvas(): void {
  const rect = arenaContainer.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  gameCanvas.width = Math.max(320, Math.floor(rect.width * dpr));
  gameCanvas.height = Math.max(240, Math.floor(rect.height * dpr));
}
window.addEventListener('resize', () => { if (battleActive) resizeGameCanvas(); });

function applyFxEvents(fxList: NetFxEvent[]): void {
  for (const fx of fxList) {
    if (fx.k === 'hit') {
      audio.hit(fx.h);
      renderer.shake = fx.h ? 12 : 5;
      renderer.spawnParticles(fx.x, fx.y, fx.h ? '#facc15' : '#fb7185', fx.h ? 20 : 12, 320);
      const label = fx.isHp ? `-${fx.d} PS${fx.tag ? ` · ${fx.tag}` : ''}` : `+${fx.d}%${fx.tag ? ` · ${fx.tag}` : ''}`;
      renderer.addFloatingText(fx.x, fx.y - 18, label, fx.h ? '#facc15' : '#fff', fx.h ? 22 : 17);
    } else if (fx.k === 'parry') {
      audio.parry();
      renderer.shake = 14;
      renderer.parryBursts.push({ x: fx.x, y: fx.y, life: 0.48, maxLife: 0.48 });
      renderer.spawnParticles(fx.x, fx.y, '#fef08a', 32, 460);
      renderer.addFloatingText(fx.x, fx.y - 36, 'PARRY · CONTRAATAQUE', '#fef08a', 30);
    } else if (fx.k === 'block') {
      audio.block();
      renderer.shake = 4;
      renderer.spawnParticles(fx.x, fx.y, '#38bdf8', 12, 200);
      renderer.addFloatingText(fx.x, fx.y - 20, fx.text || 'BLOQUEO', '#7dd3fc', 16);
    } else if (fx.k === 'shieldBreak') {
      audio.shieldBreak();
      renderer.spawnParticles(fx.x, fx.y, '#38bdf8', 22, 340);
      renderer.addFloatingText(fx.x, fx.y - 50, '¡ESCUDO ROTO!', '#38bdf8', 22);
    } else if (fx.k === 'roar') {
      audio.roar();
      renderer.shake = 18;
      renderer.roarWaves.push({ x: fx.x, y: fx.y, life: 0.7, maxLife: 0.7 });
      if (fx.title) renderer.addFloatingText(ARENA_W / 2, 160, fx.title, '#ef4444', 36);
    } else if (fx.k === 'rain') {
      audio.swing(true);
      renderer.addFloatingText(fx.x, fx.y - 115, '¡LLUVIA DEL CIELO!', '#f97316', 24);
    } else if (fx.k === 'shoot') {
      audio.shoot();
    } else if (fx.k === 'jump') {
      audio.jump(fx.isDouble);
      renderer.spawnParticles(fx.x, fx.y, '#e2e8f0', 8, 150);
    } else if (fx.k === 'dodge') {
      audio.dodge();
      renderer.spawnParticles(fx.x, fx.y, '#38bdf8', 10, 200);
    } else if (fx.k === 'swing') {
      audio.swing(fx.heavy);
    } else if (fx.k === 'shock') {
      audio.shock();
      renderer.spawnParticles(fx.x, fx.y, '#fde047', 10, 200);
      renderer.addFloatingText(fx.x, fx.y - 48, '⚡ ZAP!', '#fde047', 16);
    } else if (fx.k === 'statusTick') {
      const info = EFFECT_INFO[fx.effect];
      renderer.spawnParticles(fx.x, fx.y, info.color, 6, 120);
      renderer.addFloatingText(fx.x, fx.y - 44, `${info.icon} -${fx.dmg}`, info.color, 15);
    } else if (fx.k === 'heal') {
      audio.heal();
      renderer.spawnParticles(fx.x, fx.y, '#4ade80', 14, 180);
      renderer.addFloatingText(fx.x, fx.y - 42, `+${fx.amount} PS${fx.tag ? ` ${fx.tag}` : ''}`, '#4ade80', 18);
    } else if (fx.k === 'comboReaction') {
      audio.explosion();
      renderer.shake = 14;
      renderer.spawnParticles(fx.x, fx.y, fx.color, 26, 360);
      renderer.addFloatingText(fx.x, fx.y - 54, fx.label, fx.color, 22);
    } else if (fx.k === 'explosion') {
      audio.explosion();
      renderer.shake = 16;
      renderer.spawnParticles(fx.x, fx.y, fx.color, 34, 420);
    } else if (fx.k === 'eventBanner') {
      renderer.showEventBanner(fx.text, fx.color);
    } else if (fx.k === 'coinStart') {
      audio.coinSpin();
      renderer.shake = 10;
    } else if (fx.k === 'coinReveal') {
      if (fx.result === 'green') {
        audio.coinGreen();
        const f = currentSnapshot?.fighters[fx.fighterId];
        if (f) renderer.spawnParticles(f.x, f.y - 40, '#4ade80', 40, 380);
      } else {
        audio.coinRed();
        renderer.shake = 20;
        const f = currentSnapshot?.fighters[fx.fighterId];
        if (f) renderer.spawnParticles(f.x, f.y - 40, '#ef4444', 40, 420);
      }
    } else if (fx.k === 'ko') {
      audio.ko();
      renderer.shake = 18;
      renderer.ringOuts.push({ x: fx.x, y: fx.y, color: fx.col, life: 0.65, maxLife: 0.65 });
      renderer.spawnParticles(fx.x, fx.y, '#facc15', 30, 500);
      renderer.addFloatingText(ARENA_W / 2, 180, fx.text || '¡K.O.!', '#facc15', 52);
    } else if (fx.k === 'countdown') {
      audio.countdown(fx.go);
      if (fx.go) renderer.goBannerTimer = 0.75;
    }
  }
}

function damageColor(dmg: number): string {
  return dmg < 45 ? '#f8fafc' : dmg < 90 ? '#fde047' : dmg < 140 ? '#fb923c' : '#ef4444';
}

function hpColor(pct: number): string {
  return pct > 55 ? 'linear-gradient(90deg, #16a34a, #4ade80)' : pct > 25 ? 'linear-gradient(90deg, #d97706, #facc15)' : 'linear-gradient(90deg, #991b1b, #ef4444)';
}

function updateHUD(snap: BattleSnapshot): void {
  const isHpMode = snap.isBossMode || snap.ruleSet === 'hp';
  snap.fighters.forEach((f, idx) => {
    const n = idx + 1;
    const dmgEl = $('hudDmg' + n);
    if (isHpMode) {
      dmgEl.textContent = f.dead ? '0 PS' : `${Math.round(f.hp)} / ${f.maxHp} PS`;
      const pct = Math.max(0, (f.hp / Math.max(1, f.maxHp)) * 100);
      dmgEl.style.color = f.dead ? '#64748b' : pct > 50 ? '#4ade80' : pct > 22 ? '#fde047' : '#f87171';
      const hpBar = $('hudHp' + n);
      hpBar.style.width = `${pct}%`;
      hpBar.style.background = hpColor(pct);
    } else {
      dmgEl.textContent = `${Math.round(f.damage)}%`;
      dmgEl.style.color = damageColor(f.damage);
      let html = '';
      for (let s = 0; s < snap.stocks; s++) html += `<span class="stock-dot${s >= f.stocks ? ' lost' : ''}"></span>`;
      $('hudStocks' + n).innerHTML = html;
    }

    // Coin of Destiny indicator (only in Modo PS)
    const coinEl = $('hudCoin' + n);
    if (!snap.isBossMode && snap.ruleSet === 'hp') {
      coinEl.style.display = 'inline-flex';
      if (f.coinState === 'available') {
        coinEl.className = 'coin-pill';
        coinEl.textContent = '🪙 Moneda Lista';
      } else if (f.coinState === 'green') {
        coinEl.className = 'coin-pill green';
        coinEl.textContent = '🟢 2ª Oportunidad';
      } else {
        coinEl.className = 'coin-pill red';
        coinEl.textContent = '🔴 Eliminado';
      }
    } else {
      coinEl.style.display = 'none';
    }

    $('hudShield' + n).style.width = `${Math.max(0, Math.round(f.shield))}%`;

    const rageFill = $('hudRage' + n);
    rageFill.style.width = `${Math.max(0, Math.min(100, Math.round(f.rage)))}%`;
    rageFill.classList.toggle('ready', f.rage >= 100);

    const badges: string[] = [];
    if (f.rage >= 100) {
      badges.push(`<span class="hud-status-badge" style="background:rgba(250,204,21,0.28); color:#fde047; border:1px solid #facc15;">🔥 FURIA LISTA (${n === 1 ? 'Q' : 'U'})</span>`);
    }
    if (f.statusTimer > 0 && f.statusType !== 'none') {
      const info = EFFECT_INFO[f.statusType];
      badges.push(`<span class="hud-status-badge" style="background:${info.color}33; color:${info.color}; border:1px solid ${info.color};">${info.icon} ${info.label} ${f.statusTimer.toFixed(1)}s</span>`);
    }
    if (f.buffTimer > 0 && f.buffType !== 'none') {
      const bInfo = BUFF_INFO[f.buffType];
      badges.push(`<span class="hud-status-badge" style="background:${bInfo.color}33; color:${bInfo.color}; border:1px solid ${bInfo.color};">${bInfo.icon} ${bInfo.label} ${f.buffTimer.toFixed(0)}s</span>`);
    }
    $('hudStatus' + n).innerHTML = badges.join('');
  });

  if (snap.boss) {
    $('bossHpNum').textContent = `${Math.round(snap.boss.hp)} / ${snap.boss.maxHp} HP`;
    $('bossBarFill').style.width = `${Math.max(0, (snap.boss.hp / snap.boss.maxHp) * 100)}%`;
    $('bossAiTag').textContent = snap.boss.adapt.label;
    $('bossTitle').textContent = snap.boss.phase === 2 ? '🔥 SEÑOR ABISAL (FASE 2)' : '👑 SEÑOR ABISAL';
  }
  $('hudTimer').textContent = formatTime(snap.elapsed);
  const evEl = $('hudEventLabel');
  if (snap.activeEventLabel) {
    evEl.style.display = 'inline-block';
    evEl.textContent = snap.activeEventLabel;
  } else {
    evEl.style.display = 'none';
  }
}

function syncModalStats(snap: BattleSnapshot): void {
  const [f1, f2] = snap.fighters;
  if (!f1 || !f2) return;
  const isHp = snap.isBossMode || snap.ruleSet === 'hp';
  $('statKOs1').textContent = String(f1.kos);
  $('statKOs2').textContent = String(f2.kos);
  $('statDealt1').textContent = Math.round(f1.damageDealt) + (isHp ? ' PS' : '%');
  $('statDealt2').textContent = Math.round(f2.damageDealt) + (isHp ? ' PS' : '%');
}

function showVictoryModal(snap: BattleSnapshot, v: VictoryInfo): void {
  if (battleOver) return;
  battleOver = true;
  audio.victory();

  if (v.customTitle) {
    $('modalTitle').textContent = v.customTitle;
    $('modalTitle').style.color = v.customColor || '#facc15';
    $('modalSubtitle').textContent = v.customSub || '';
  } else {
    const winner = snap.fighters[v.winnerIndex] || snap.fighters[0];
    $('modalTitle').textContent = `¡${winner.name} GANA!`;
    $('modalTitle').style.color = winner.accent;
    $('modalSubtitle').textContent = `Victoria en ${formatTime(snap.elapsed)} en ${STAGES[snap.stage].name}.`;
  }
  $('btnModalResume').style.display = 'none';
  $('btnModalRematch').style.display = config.mode === 'online' && net.role === 'guest' ? 'none' : 'inline-flex';
  syncModalStats(snap);
  $('battleModal').classList.add('show');
}

function openBattleView(snap: BattleSnapshot): void {
  const isHpMode = snap.isBossMode || snap.ruleSet === 'hp';
  $('studioScreen').classList.remove('active');
  $('battleScreen').classList.add('active');
  $('btnBackToStudio').style.display = 'inline-flex';
  $('btnPause').style.display = config.mode === 'online' ? 'none' : 'inline-flex';
  $('battleModal').classList.remove('show');
  $('bossHud').classList.toggle('show', snap.isBossMode);
  $('hudCenterBox').style.display = snap.isBossMode ? 'none' : 'block';
  $('hudHpWrap1').style.display = isHpMode ? 'block' : 'none';
  $('hudHpWrap2').style.display = isHpMode ? 'block' : 'none';
  $('hudStocks1').style.display = isHpMode ? 'none' : 'flex';
  $('hudStocks2').style.display = isHpMode ? 'none' : 'flex';

  [0, 1].forEach((i) => {
    const av = $<HTMLCanvasElement>('hudAvatar' + (i + 1));
    const aCtx = av.getContext('2d')!;
    aCtx.clearRect(0, 0, 48, 48);
    aCtx.drawImage(blueprints[i].bodyCanvas, 0, 0, 48, 48);
    aCtx.drawImage(blueprints[i].weaponCanvas, 0, 0, 48, 48);
    $('hudName' + (i + 1)).textContent = blueprints[i].name;
  });

  const ruleTag = snap.ruleSet === 'hp' ? 'MODO PS' : 'CLÁSICO';
  $('hudModeLabel').textContent =
    config.mode === 'online'
      ? `ONLINE · ${ruleTag}`
      : config.mode === 'ai'
        ? `1P vs IA · ${ruleTag}`
        : `2P LOCAL · ${ruleTag}`;

  battleActive = true;
  battlePaused = false;
  battleOver = false;
  lastCountdownSeen = 3;
  renderer.resetEffects();
  currentSnapshot = snap;
  targetSnapshot = snap;

  resizeGameCanvas();
  updateHUD(snap);

  if (rafId !== null) cancelAnimationFrame(rafId);
  lastFrameTime = performance.now();
  if (config.bgm !== 'none' && config.bgm !== 'spotify' && !audio.isMuted()) audio.startBgm(config.bgm);
  else audio.stopBgm();
  rafId = requestAnimationFrame(gameLoop);
}

function exitToStudio(fromRemote = false): void {
  if (config.mode === 'online' && net.role === 'host' && !fromRemote) net.sendEditor();
  battleActive = false;
  battlePaused = false;
  localSim = null;
  audio.stopBgm();
  $('btnPreviewBgm').textContent = 'Probar Música';
  if (rafId !== null) { cancelAnimationFrame(rafId); rafId = null; }
  $('battleScreen').classList.remove('active');
  $('studioScreen').classList.add('active');
  $('btnBackToStudio').style.display = 'none';
  $('btnPause').style.display = 'none';
  $('battleModal').classList.remove('show');
  renderEditorCanvas();
}

function togglePause(): void {
  if (!battleActive || battleOver || config.mode === 'online' || !currentSnapshot) return;
  battlePaused = !battlePaused;
  const modal = $('battleModal');
  if (battlePaused) {
    $('modalTitle').textContent = 'PAUSA';
    $('modalTitle').style.color = '#f8fafc';
    $('modalSubtitle').textContent = 'Presioná Continuar o la tecla P.';
    $('btnModalResume').style.display = 'inline-flex';
    syncModalStats(currentSnapshot);
    modal.classList.add('show');
  } else {
    modal.classList.remove('show');
    lastFrameTime = performance.now();
  }
}

function toggleHitboxes(): void {
  showHitboxes = !showHitboxes;
  $('btnToggleHitboxes').textContent = `Ver Hitboxes: ${showHitboxes ? 'ON' : 'OFF'}`;
  $('btnToggleHitboxes').classList.toggle('btn-active', showHitboxes);
}

const inputMgr = new InputManager(
  gameCanvas,
  () => battleActive,
  () => battlePaused || battleOver,
  () => config.mode,
  toggleHitboxes,
  togglePause
);

// ============================================================
// COLYSEUS ONLINE CLIENT
// ============================================================
const serverUrlInput = $<HTMLInputElement>('serverUrlInput');
serverUrlInput.value = getDefaultServerUrl();
serverUrlInput.addEventListener('change', () => saveServerUrl(serverUrlInput.value));

function updateOnlineUI(state: 'disconnected' | 'waiting' | 'connected', text: string): void {
  const pill = $('onlineStatusPill');
  pill.className = `status-pill ${state === 'disconnected' ? '' : state}`;
  $('onlineStatusText').textContent = text;

  const inRoom = !!net.room;
  $('onlineRoomCodeBadge').style.display = inRoom ? 'inline-flex' : 'none';
  $('onlineRoomCodeBadge').textContent = net.roomCode || '------';
  $('btnCopyRoomCode').style.display = inRoom ? 'inline-flex' : 'none';
  $('btnCopyRoomLink').style.display = inRoom ? 'inline-flex' : 'none';
  $('onlineConnectControls').style.display = inRoom ? 'none' : 'flex';
  $('onlineConnectedActions').style.display = inRoom ? 'flex' : 'none';
  $('btnCoopBossToggle').style.display = net.role === 'host' ? 'inline-flex' : 'none';
}

const net = new ColyseusNetClient({
  onStatus: updateOnlineUI,
  onWelcome: (data) => {
    blueprints[0].name = 'HOST (J1)';
    blueprints[1].name = 'INVITADO (J2)';
    setActiveFighterTab(data.slot);
    net.sendBlueprint(serializeBlueprint(blueprints[data.slot]));

    if (data.role === 'guest') {
      applyConfigFromServer(data.config);
      if (data.customAudio) {
        audio.setCustomAudioRemoteUrl(data.customAudio.url, data.customAudio.name);
        const btn = $('btnCustomBgm');
        btn.style.display = 'inline-flex';
        btn.textContent = `♪ ${data.customAudio.name.slice(0, 14)}`;
      }
      if (data.spotifyTrack) {
        mountSpotifyTrack(data.spotifyTrack, true);
      }
    } else {
      if (audio.getCustomRemoteUrl()) {
        net.sendAudioTrack(audio.getCustomRemoteUrl()!, audio.getCustomName());
      }
      if (spotify.currentTrack) {
        net.sendSpotifyTrack(spotify.currentTrack);
      }
    }

    updateOnlineUI(
      data.playerCount >= 2 ? 'connected' : 'waiting',
      data.playerCount >= 2 ? `Conectado (${data.role.toUpperCase()})` : 'Sala creada · Esperando rival...'
    );
  },
  onLobby: (data) => {
    if (data.playerCount >= 2) {
      updateOnlineUI('connected', `Conectado (${(net.role || 'host').toUpperCase()})`);
      showToast('¡Ambos jugadores en sala! Sincronizando dibujos...');
      net.sendBlueprint(serializeBlueprint(blueprints[net.slot]));
      if (net.role === 'host') {
        if (audio.getCustomRemoteUrl()) net.sendAudioTrack(audio.getCustomRemoteUrl()!, audio.getCustomName());
        if (spotify.currentTrack) net.sendSpotifyTrack(spotify.currentTrack);
      }
    }
  },
  onBlueprint: (bp) => {
    applyBlueprintPayload(blueprints[bp.slot], bp, () => {
      updateAnalyzerPanel();
      renderEditorCanvas();
      showToast(`Dibujo recibido de ${bp.name}.`);
    });
  },
  onConfig: (cfg) => applyConfigFromServer(cfg),
  onAudioTrack: (data) => {
    audio.setCustomAudioRemoteUrl(data.url, data.name);
    const btn = $('btnCustomBgm');
    btn.style.display = 'inline-flex';
    btn.textContent = `♪ ${data.name.slice(0, 14)}`;
    selectBgmButton('custom');
    showToast(`🎵 Música del Host lista: ${data.name}`);
  },
  onSpotifyTrack: (track) => mountSpotifyTrack(track, true),
  onStart: (data) => {
    applyConfigFromServer(data.config);
    openBattleView(data.snapshot);
  },
  onState: (snap) => {
    if (!battleActive) return;
    if (lastCountdownSeen > 0 && snap.countdown <= 0) renderer.goBannerTimer = 0.75;
    lastCountdownSeen = snap.countdown;
    targetSnapshot = snap;
    if (!currentSnapshot) {
      currentSnapshot = snap;
    } else {
      const prevF = currentSnapshot.fighters;
      const prevB = currentSnapshot.boss;
      currentSnapshot = {
        ...snap,
        fighters: snap.fighters.map((f, i) => {
          const old = prevF[i];
          if (!old || f.dead || f.hitstun > 0 || snap.countdown > 0 || snap.coinEvent?.active || Math.hypot(old.x - f.x, old.y - f.y) > 135) {
            return { ...f };
          }
          if (i === net.slot) {
            return {
              ...f,
              x: old.x,
              y: old.y,
              vx: old.vx,
              vy: old.vy,
              facing: old.facing,
              grounded: old.grounded,
              jumpsLeft: old.jumpsLeft,
              jumpHeld: old.jumpHeld,
              walkCycle: old.walkCycle
            };
          }
          return { ...f, x: old.x, y: old.y };
        }),
        boss: snap.boss
          ? prevB && Math.hypot(prevB.x - snap.boss.x, prevB.y - snap.boss.y) <= 150
            ? { ...snap.boss, x: prevB.x, y: prevB.y }
            : { ...snap.boss }
          : null
      };
    }
    if (snap.over && snap.victory) showVictoryModal(snap, snap.victory);
  },
  onFx: (fx) => applyFxEvents(fx),
  onEditor: () => exitToStudio(true),
  onPeerLeft: () => {
    updateOnlineUI('waiting', 'El otro jugador salió · Esperando...');
    showToast('El otro jugador se desconectó.');
    if (battleActive) exitToStudio(true);
  },
  onToast: showToast
});

function startBattle(): void {
  if (config.mode === 'online') {
    if (!net.connected) { showToast('Conectate con tu amigo en una sala primero.'); return; }
    if (net.role !== 'host') { showToast('Esperá a que el Host inicie la pelea.'); return; }
    net.sendBlueprint(serializeBlueprint(blueprints[net.slot]));
    net.sendStart(config);
    return;
  }

  for (let i = 0; i < 2; i++) {
    const c = compileBlueprint(blueprints[i]);
    if (!c.validBody || !c.validWeapon) {
      setActiveFighterTab(i as 0 | 1);
      showToast(`Completá el cuerpo y arma de ${blueprints[i].name}.`);
      return;
    }
  }

  localSim = new BrawlSimulation(
    config,
    {
      id: 0,
      name: blueprints[0].name,
      accent: blueprints[0].accent,
      compiled: blueprints[0].compiled,
      isAI: false
    },
    {
      id: 1,
      name: blueprints[1].name,
      accent: blueprints[1].accent,
      compiled: blueprints[1].compiled,
      isAI: config.mode === 'ai' || config.mode === 'boss'
    }
  );
  openBattleView(localSim.getSnapshot());
  applyFxEvents(localSim.drainFx());
}

function gameLoop(now: number): void {
  rafId = requestAnimationFrame(gameLoop);
  const dt = Math.min(0.033, Math.max(0.001, (now - lastFrameTime) / 1000));
  lastFrameTime = now;
  if (!battleActive || !currentSnapshot) return;

  if (!battlePaused && !battleOver) {
    if (config.mode === 'online') {
      const localInput = inputMgr.consumeP1(true);
      net.sendInput(localInput, now);

      if (targetSnapshot) {
        const mySlot = net.slot;
        const stage = STAGES[currentSnapshot.stage];
        const canPredict =
          currentSnapshot.countdown <= 0 &&
          !currentSnapshot.coinEvent?.active &&
          !currentSnapshot.over;

        for (let i = 0; i < 2; i++) {
          const cf = currentSnapshot.fighters[i];
          const tf = targetSnapshot.fighters[i];
          if (i === mySlot && canPredict && !cf.dead && cf.hitstun <= 0 && cf.parryStunTimer <= 0 && cf.shieldBrokenTimer <= 0 && cf.shockStunTimer <= 0 && cf.statusType !== 'freeze' && cf.statusType !== 'petrify' && cf.statusType !== 'stun') {
            // Client-side prediction for instant 0ms local feel
            const c = blueprints[i].compiled;
            let moveDir = (localInput.right ? 1 : 0) - (localInput.left ? 1 : 0);
            if (cf.statusTimer > 0 && cf.statusType === 'confusion') moveDir = -moveDir;
            const hasteMult = cf.buffTimer > 0 && cf.buffType === 'haste' ? 1.35 : 1;
            const frostMult = cf.statusTimer > 0 && cf.statusType === 'frost' ? 0.5 : 1;
            const spd = c.moveSpeed * hasteMult * frostMult;
            const accel = (cf.grounded ? GROUND_ACCEL : AIR_ACCEL) * hasteMult * frostMult;
            if (!cf.blocking) {
              if (moveDir !== 0) {
                cf.facing = moveDir > 0 ? 1 : -1;
                const targetVx = moveDir * spd;
                const diff = targetVx - cf.vx;
                const step = accel * dt;
                cf.vx += Math.abs(diff) <= step ? diff : Math.sign(diff) * step;
                if (cf.grounded) cf.walkCycle += dt * 14;
              } else {
                const fric = (cf.grounded ? 2200 : 420) * dt;
                cf.vx = Math.abs(cf.vx) <= fric ? 0 : cf.vx - Math.sign(cf.vx) * fric;
              }
              if (localInput.jump && !cf.jumpHeld && cf.jumpsLeft > 0) {
                cf.vy = -c.jumpPower * (cf.jumpsLeft === 2 ? 1 : 0.92);
                cf.grounded = false;
                cf.jumpsLeft--;
                cf.jumpHeld = true;
              }
            }
            if (!localInput.jump) cf.jumpHeld = false;

            const prevY = cf.y;
            cf.vy += GRAVITY * (currentSnapshot.gravityScale || 1) * dt;
            cf.x += cf.vx * dt;
            cf.y += cf.vy * dt;
            cf.grounded = false;
            if (stage.enclosed) {
              cf.x = Math.max(46, Math.min(ARENA_W - 46, cf.x));
            }
            for (const p of stage.platforms) {
              const px = p.solid ? p.x : p.x + currentSnapshot.platformShiftX;
              if (!p.solid && localInput.down) continue;
              const prevFoot = prevY + c.feetOffsetY;
              const curFoot = cf.y + c.feetOffsetY;
              if (cf.vy >= 0 && cf.x + c.halfWidth > px && cf.x - c.halfWidth < px + p.w && prevFoot <= p.y + 10 && curFoot >= p.y) {
                cf.y = p.y - c.feetOffsetY;
                cf.vy = 0;
                cf.grounded = true;
                cf.jumpsLeft = 2;
              }
            }

            // Gentle authoritative reconciliation toward server state
            const errDist = Math.hypot(tf.x - cf.x, tf.y - cf.y);
            if (errDist > 120) {
              cf.x = tf.x;
              cf.y = tf.y;
              cf.vx = tf.vx;
              cf.vy = tf.vy;
            } else if (errDist > 3) {
              const recon = Math.min(1, dt * 10);
              cf.x += (tf.x - cf.x) * recon;
              cf.y += (tf.y - cf.y) * recon;
            }
          } else {
            // Crisp velocity-assisted interpolation for opponent (or local during hitstun)
            const lead = i === mySlot ? 0 : 0.025;
            const lerp = Math.min(1, dt * 30);
            cf.x += (tf.x + tf.vx * lead - cf.x) * lerp;
            cf.y += (tf.y + tf.vy * lead - cf.y) * lerp;
          }
        }
        if (currentSnapshot.boss && targetSnapshot.boss) {
          const lerp = Math.min(1, dt * 28);
          currentSnapshot.boss.x += (targetSnapshot.boss.x - currentSnapshot.boss.x) * lerp;
          currentSnapshot.boss.y += (targetSnapshot.boss.y - currentSnapshot.boss.y) * lerp;
        }
      }
    } else if (localSim) {
      const inp0 = inputMgr.consumeP1(false);
      const inp1 = config.mode === '2p' ? inputMgr.consumeP2Local() : createEmptyInput();
      localSim.step(dt, [inp0, inp1]);
      applyFxEvents(localSim.drainFx());
      currentSnapshot = localSim.getSnapshot();
      if (currentSnapshot.over && currentSnapshot.victory) {
        showVictoryModal(currentSnapshot, currentSnapshot.victory);
      }
    }

    renderer.stepVisuals(dt, currentSnapshot);
    updateHUD(currentSnapshot);
  }

  renderer.render(currentSnapshot, blueprints, showHitboxes);
}

// ============================================================
// UI WIRING
// ============================================================
function setSetupTab(tabId: 'match' | 'combat' | 'music'): void {
  document.querySelectorAll<HTMLButtonElement>('.setup-tab').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.setuptab === tabId);
  });
  document.querySelectorAll<HTMLElement>('.setup-pane').forEach((pane) => {
    pane.classList.toggle('active', pane.id === `pane-${tabId}`);
  });
}

document.querySelectorAll<HTMLButtonElement>('.setup-tab').forEach((btn) => {
  btn.addEventListener('click', () => {
    audio.ui();
    setSetupTab(btn.dataset.setuptab as 'match' | 'combat' | 'music');
  });
});
function syncRuleSetUI(): void {
  const isHp = config.ruleSet === 'hp';
  $('ruleClassic').classList.toggle('btn-active', !isHp);
  $('ruleHp').classList.toggle('btn-active-green', isHp);
  $('ruleHp').classList.toggle('btn-active', false);
  $('stocksGroup').style.display = isHp || config.mode === 'boss' ? 'none' : 'flex';
  $('initialHpGroup').style.display = isHp && config.mode !== 'boss' ? 'flex' : 'none';
}

function applyConfigFromServer(cfg: MatchConfig): void {
  config.ruleSet = cfg.ruleSet || 'classic';
  config.initialHp = cfg.initialHp || 100;
  config.dynamicEvents = cfg.dynamicEvents ?? true;
  config.stage = cfg.stage;
  config.stocks = cfg.stocks;
  config.effect = cfg.effect;
  config.buff = cfg.buff || 'none';
  config.bgm = cfg.bgm;
  config.coopBossOnline = cfg.coopBossOnline;
  config.aiDiff = cfg.aiDiff;

  syncRuleSetUI();
  document.querySelectorAll<HTMLButtonElement>('.hp-btn').forEach((b) => b.classList.toggle('btn-active', Number(b.dataset.hp) === config.initialHp));
  document.querySelectorAll<HTMLButtonElement>('.stage-btn').forEach((b) => b.classList.toggle('btn-active', b.dataset.stage === config.stage));
  document.querySelectorAll<HTMLButtonElement>('.stock-btn').forEach((b) => b.classList.toggle('btn-active', Number(b.dataset.stocks) === config.stocks));
  $<HTMLSelectElement>('effectSelect').value = config.effect;
  $('effectDescText').textContent = EFFECT_INFO[config.effect].desc;
  $<HTMLSelectElement>('buffSelect').value = config.buff;
  $('buffDescText').textContent = BUFF_INFO[config.buff].desc;
  $('btnDynamicEvents').textContent = `⚡ Eventos Dinámicos: ${config.dynamicEvents ? 'ON' : 'OFF'}`;
  $('btnDynamicEvents').classList.toggle('btn-active-amber', config.dynamicEvents);
  selectBgmButton(config.bgm);
  $('btnCoopBossToggle').textContent = `Co-op Jefe: ${config.coopBossOnline ? 'ON' : 'OFF'}`;
  $('btnCoopBossToggle').classList.toggle('btn-active-purple', config.coopBossOnline);
}

function selectBgmButton(track: BgmTrackId): void {
  config.bgm = track;
  document.querySelectorAll<HTMLButtonElement>('.bgm-btn').forEach((b) => b.classList.toggle('btn-active', b.dataset.bgm === track));
}

function setGameMode(mode: GameMode): void {
  config.mode = mode;
  $('modeAI').classList.toggle('btn-active', mode === 'ai');
  $('mode2P').classList.toggle('btn-active', mode === '2p');
  $('modeOnline').classList.toggle('btn-active', mode === 'online');
  $('modeBoss').classList.toggle('btn-active-purple', mode === 'boss');
  $('onlinePanel').classList.toggle('show', mode === 'online');
  $('aiDiffGroup').style.display = mode === '2p' ? 'none' : 'flex';
  $('ruleSetGroup').style.display = mode === 'boss' ? 'none' : 'flex';
  syncRuleSetUI();

  if (mode === 'boss') {
    config.stage = 'coliseum';
    document.querySelectorAll<HTMLButtonElement>('.stage-btn').forEach((b) => b.classList.toggle('btn-active', b.dataset.stage === 'coliseum'));
    blueprints[0].name = 'JUGADOR 1';
    blueprints[1].name = 'ALIADO IA';
  } else if (mode === '2p') {
    blueprints[0].name = 'JUGADOR 1';
    blueprints[1].name = 'JUGADOR 2';
  } else if (mode === 'ai') {
    blueprints[0].name = 'JUGADOR 1';
    blueprints[1].name = 'IA RIVAL';
  }
}

$('modeAI').addEventListener('click', () => { audio.ui(); setGameMode('ai'); });
$('mode2P').addEventListener('click', () => { audio.ui(); setGameMode('2p'); });
$('modeOnline').addEventListener('click', () => { audio.ui(); setGameMode('online'); });
$('modeBoss').addEventListener('click', () => { audio.ui(); setGameMode('boss'); });

document.querySelectorAll<HTMLButtonElement>('.rule-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    audio.ui();
    config.ruleSet = btn.dataset.rule as BattleRuleSet;
    syncRuleSetUI();
    net.sendConfig({ ruleSet: config.ruleSet });
  });
});

document.querySelectorAll<HTMLButtonElement>('.hp-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    audio.ui();
    config.initialHp = Number(btn.dataset.hp) as 100 | 150 | 200 | 300;
    document.querySelectorAll('.hp-btn').forEach((b) => b.classList.remove('btn-active'));
    btn.classList.add('btn-active');
    net.sendConfig({ initialHp: config.initialHp });
  });
});

$('btnDynamicEvents').addEventListener('click', () => {
  audio.ui();
  config.dynamicEvents = !config.dynamicEvents;
  $('btnDynamicEvents').textContent = `⚡ Eventos Dinámicos: ${config.dynamicEvents ? 'ON' : 'OFF'}`;
  $('btnDynamicEvents').classList.toggle('btn-active-amber', config.dynamicEvents);
  net.sendConfig({ dynamicEvents: config.dynamicEvents });
});

document.querySelectorAll<HTMLButtonElement>('.ai-diff-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    audio.ui();
    config.aiDiff = btn.dataset.diff as AiDifficulty;
    document.querySelectorAll('.ai-diff-btn').forEach((b) => b.classList.remove('btn-active'));
    btn.classList.add('btn-active');
    net.sendConfig({ aiDiff: config.aiDiff });
  });
});

document.querySelectorAll<HTMLButtonElement>('.stage-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    audio.ui();
    config.stage = btn.dataset.stage as StageId;
    document.querySelectorAll('.stage-btn').forEach((b) => b.classList.remove('btn-active'));
    btn.classList.add('btn-active');
    net.sendConfig({ stage: config.stage });
  });
});

document.querySelectorAll<HTMLButtonElement>('.stock-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    audio.ui();
    config.stocks = Number(btn.dataset.stocks);
    document.querySelectorAll('.stock-btn').forEach((b) => b.classList.remove('btn-active'));
    btn.classList.add('btn-active');
    net.sendConfig({ stocks: config.stocks });
  });
});

$<HTMLSelectElement>('effectSelect').addEventListener('change', (e) => {
  audio.ui();
  config.effect = (e.target as HTMLSelectElement).value as StatusEffectType;
  $('effectDescText').textContent = EFFECT_INFO[config.effect].desc;
  net.sendConfig({ effect: config.effect });
});

$<HTMLSelectElement>('buffSelect').addEventListener('change', (e) => {
  audio.ui();
  config.buff = (e.target as HTMLSelectElement).value as PositiveBuffType;
  $('buffDescText').textContent = BUFF_INFO[config.buff].desc;
  net.sendConfig({ buff: config.buff });
});

document.querySelectorAll<HTMLButtonElement>('.bgm-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    audio.ui();
    const tr = btn.dataset.bgm as BgmTrackId;
    selectBgmButton(tr);
    if (tr === 'spotify') {
      audio.stopBgm();
    } else if (audio.isBgmPlaying()) {
      audio.startBgm(tr);
    }
    net.sendConfig({ bgm: tr });
  });
});

$<HTMLInputElement>('bgmVolume').addEventListener('input', (e) => {
  audio.setBgmVolume(Number((e.target as HTMLInputElement).value) / 100);
});

$('btnPreviewBgm').addEventListener('click', () => {
  if (config.bgm === 'spotify') {
    showToast('Usá el botón ▶ del reproductor de Spotify abajo a la izquierda.');
    return;
  }
  if (audio.isBgmPlaying()) {
    audio.stopBgm();
    $('btnPreviewBgm').textContent = 'Probar Música';
  } else {
    audio.startBgm(config.bgm);
    $('btnPreviewBgm').textContent = 'Detener Música';
  }
});

// Spotify UI events
const spClientInput = $<HTMLInputElement>('spotifyClientIdInput');
spClientInput.value = spotify.getClientId();
spClientInput.addEventListener('change', () => spotify.setClientId(spClientInput.value));

$('btnToggleSpotifyPanel').addEventListener('click', () => {
  audio.ui();
  $('spotifyPanel').classList.toggle('show');
  refreshSpotifyAuthUI();
});

$('btnSpotifyLogin').addEventListener('click', async () => {
  spotify.setClientId(spClientInput.value);
  try {
    await spotify.loginWithSpotify();
  } catch (err) {
    showToast((err as Error).message);
  }
});

$('btnSpotifyLogout').addEventListener('click', () => {
  spotify.logout();
  refreshSpotifyAuthUI();
  showToast('Cuenta de Spotify desconectada.');
});

$('btnSpotifySaved').addEventListener('click', async () => {
  try {
    const tracks = await spotify.getSavedTracks();
    renderSpotifyResults(tracks);
  } catch (err) {
    showToast((err as Error).message);
  }
});

$('btnSpotifySearch').addEventListener('click', async () => {
  const q = $<HTMLInputElement>('spotifyQueryInput').value.trim();
  if (!q) return;
  try {
    if (spotify.extractTrackId(q)) {
      const track = await spotify.resolveTrackFromUrl(q);
      if (track) mountSpotifyTrack(track, false);
      return;
    }
    const tracks = await spotify.searchTracks(q);
    renderSpotifyResults(tracks);
  } catch (err) {
    showToast((err as Error).message);
  }
});

$('btnSpotifyDockToggle').addEventListener('click', () => {
  const dock = $('spotifyDock');
  const collapsed = dock.classList.toggle('collapsed');
  $('btnSpotifyDockToggle').textContent = collapsed ? 'Mostrar' : 'Ocultar';
});

$('btnUploadBgm').addEventListener('click', () => $('bgmFileInput').click());
$<HTMLInputElement>('bgmFileInput').addEventListener('change', async (e) => {
  const file = (e.target as HTMLInputElement).files?.[0];
  if (!file) return;
  audio.setCustomAudioLocalFile(file);
  const btn = $('btnCustomBgm');
  btn.style.display = 'inline-flex';
  btn.textContent = `♪ ${audio.getCustomName().slice(0, 14)}`;
  selectBgmButton('custom');

  if (config.mode === 'online' && net.room && net.role === 'host') {
    try {
      showToast('Subiendo música al servidor por HTTP...');
      const uploaded = await net.uploadCustomAudio(saveServerUrl(serverUrlInput.value), file);
      audio.setCustomAudioRemoteUrl(uploaded.url, uploaded.name);
      net.sendAudioTrack(uploaded.url, uploaded.name);
      net.sendConfig({ bgm: 'custom' });
      showToast(`🎵 Pista "${uploaded.name}" compartida con el Invitado.`);
    } catch {
      showToast('No se pudo subir al servidor; se reproducirá solo localmente.');
    }
  } else {
    showToast(`🎵 Pista cargada: ${audio.getCustomName()}`);
  }
});

// Online lobby buttons
$('btnCreateRoom').addEventListener('click', () => void net.createRoom(saveServerUrl(serverUrlInput.value)));
$('btnJoinRoom').addEventListener('click', () => void net.joinRoom(saveServerUrl(serverUrlInput.value), $<HTMLInputElement>('joinCodeInput').value));
$('btnDisconnect').addEventListener('click', () => void net.disconnect(false));
$('btnSyncDrawing').addEventListener('click', () => {
  net.sendBlueprint(serializeBlueprint(blueprints[net.slot]));
  showToast('Dibujo enviado al servidor.');
});
$('btnCoopBossToggle').addEventListener('click', () => {
  config.coopBossOnline = !config.coopBossOnline;
  $('btnCoopBossToggle').textContent = `Co-op Jefe: ${config.coopBossOnline ? 'ON' : 'OFF'}`;
  $('btnCoopBossToggle').classList.toggle('btn-active-purple', config.coopBossOnline);
  net.sendConfig({ coopBossOnline: config.coopBossOnline, stage: config.coopBossOnline ? 'coliseum' : config.stage });
});
$('btnCopyRoomCode').addEventListener('click', () => {
  navigator.clipboard?.writeText(net.roomCode).then(() => showToast(`Código ${net.roomCode} copiado.`)).catch(() => {});
});
$('btnCopyRoomLink').addEventListener('click', () => {
  const url = new URL(window.location.href);
  url.searchParams.set('room', net.roomCode);
  navigator.clipboard?.writeText(url.toString()).then(() => showToast('Link de invitación copiado.')).catch(() => {});
});

// Studio controls
$('tabP1').addEventListener('click', () => setActiveFighterTab(0));
$('tabP2').addEventListener('click', () => setActiveFighterTab(1));
$('layerBodyBtn').addEventListener('click', () => setActiveLayer('body'));
$('layerWeaponBtn').addEventListener('click', () => setActiveLayer('weapon'));
$('layerProjBtn').addEventListener('click', () => setActiveLayer('proj'));

$('toolBrush').addEventListener('click', () => {
  editor.tool = 'brush';
  $('toolBrush').classList.add('btn-active');
  $('toolEraser').classList.remove('btn-active');
});
$('toolEraser').addEventListener('click', () => {
  editor.tool = 'eraser';
  $('toolEraser').classList.add('btn-active');
  $('toolBrush').classList.remove('btn-active');
});
$('toolUndo').addEventListener('click', () => {
  const bp = blueprints[editor.activeFighter];
  const hist = getActiveHistory(bp);
  if (hist.length <= 1) return;
  hist.pop();
  getActiveCanvas(bp).getContext('2d')!.putImageData(hist[hist.length - 1], 0, 0);
  updateAnalyzerPanel();
  renderEditorCanvas();
});
$('toolClear').addEventListener('click', () => {
  const bp = blueprints[editor.activeFighter];
  getActiveCanvas(bp).getContext('2d')!.clearRect(0, 0, DRAW_SIZE, DRAW_SIZE);
  pushHistory();
  updateAnalyzerPanel();
  renderEditorCanvas();
});
$<HTMLInputElement>('brushSize').addEventListener('input', (e) => {
  editor.brushSize = Number((e.target as HTMLInputElement).value);
  $('brushSizeVal').textContent = String(editor.brushSize);
});

const paletteEl = $('colorPalette');
PALETTE.forEach((col, i) => {
  const sw = document.createElement('button');
  sw.className = 'swatch' + (i === 0 ? ' selected' : '');
  sw.style.background = col;
  sw.addEventListener('click', () => {
    editor.color = col;
    editor.tool = 'brush';
    $('toolBrush').classList.add('btn-active');
    $('toolEraser').classList.remove('btn-active');
    paletteEl.querySelectorAll('.swatch').forEach((s) => s.classList.remove('selected'));
    sw.classList.add('selected');
  });
  paletteEl.appendChild(sw);
});

document.querySelectorAll<HTMLButtonElement>('.preset-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const preset = btn.dataset.preset as PresetId;
    const bp = blueprints[editor.activeFighter];
    drawPresetOnBlueprint(bp, preset);
    updateAnalyzerPanel();
    renderEditorCanvas();
    audio.ui();
  });
});

// Topbar & Battle Modal buttons
$('btnToggleHitboxes').addEventListener('click', toggleHitboxes);
$('btnToggleTouch').addEventListener('click', () => {
  showTouch = !showTouch;
  $('btnToggleTouch').textContent = `Controles Táctiles: ${showTouch ? 'ON' : 'OFF'}`;
  $('btnToggleTouch').classList.toggle('btn-active', showTouch);
  $('touchControls').classList.toggle('visible', showTouch);
});
$('btnMute').addEventListener('click', () => {
  const next = !audio.isMuted();
  audio.setMuted(next);
  $('btnMute').textContent = `Sonido: ${next ? 'OFF' : 'ON'}`;
});
$('btnStartFight').addEventListener('click', startBattle);
$('btnBackToStudio').addEventListener('click', () => exitToStudio(false));
$('btnPause').addEventListener('click', togglePause);
$('btnModalResume').addEventListener('click', togglePause);
$('btnModalRematch').addEventListener('click', startBattle);
$('btnModalEditor').addEventListener('click', () => exitToStudio(false));

// Initial Boot
drawPresetOnBlueprint(blueprints[0], 'douma');
drawPresetOnBlueprint(blueprints[1], 'knight');
compileBlueprint(blueprints[0]);
compileBlueprint(blueprints[1]);
updateAnalyzerPanel();
renderEditorCanvas();
syncRuleSetUI();
refreshSpotifyAuthUI();

// Handle Spotify OAuth callback if returning from accounts.spotify.com
spotify.handleAuthCallbackIfPresent().then((justLoggedIn) => {
  refreshSpotifyAuthUI();
  if (justLoggedIn) {
    setSetupTab('music');
    $('spotifyPanel').classList.add('show');
    showToast(`🎵 ¡Spotify conectado como ${spotify.user?.displayName || 'Usuario'}!`);
  }
});

const roomParam = new URLSearchParams(window.location.search).get('room');
if (roomParam) {
  setGameMode('online');
  $<HTMLInputElement>('joinCodeInput').value = roomParam.toUpperCase().slice(0, 6);
  showToast('Código cargado desde el link. Tocá Unirse.');
}
