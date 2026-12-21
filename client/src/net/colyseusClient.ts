import { Client, type Room } from 'colyseus.js';
import type {
  BattleSnapshot,
  FighterBlueprintPayload,
  InputState,
  MatchConfig,
  NetFxEvent,
  SpotifyTrackPayload
} from '@sketch-brawl/shared';

export interface OnlineCallbacks {
  onStatus: (state: 'disconnected' | 'waiting' | 'connected', text: string) => void;
  onWelcome: (data: {
    roomCode: string;
    slot: 0 | 1;
    role: 'host' | 'guest';
    config: MatchConfig;
    customAudio: { url: string; name: string } | null;
    spotifyTrack: SpotifyTrackPayload | null;
    playerCount: number;
  }) => void;
  onLobby: (data: { playerCount: number; roomCode: string }) => void;
  onBlueprint: (bp: FighterBlueprintPayload) => void;
  onConfig: (cfg: MatchConfig) => void;
  onAudioTrack: (data: { url: string; name: string }) => void;
  onSpotifyTrack: (track: SpotifyTrackPayload) => void;
  onStart: (data: { config: MatchConfig; snapshot: BattleSnapshot }) => void;
  onState: (snapshot: BattleSnapshot) => void;
  onFx: (fx: NetFxEvent[]) => void;
  onEditor: () => void;
  onPeerLeft: (data: { slot: number; playerCount: number }) => void;
  onToast: (msg: string) => void;
}

const STORAGE_KEY = 'sketch_brawl_server_url';

export function getDefaultServerUrl(): string {
  const saved = localStorage.getItem(STORAGE_KEY)?.trim();
  if (saved) return saved;
  const envUrl = (import.meta.env.VITE_SERVER_URL as string | undefined)?.trim();
  if (envUrl) return envUrl;
  return 'ws://localhost:2567';
}

export function saveServerUrl(url: string): string {
  const clean = url.trim().replace(/\/$/, '');
  if (clean) localStorage.setItem(STORAGE_KEY, clean);
  return clean || getDefaultServerUrl();
}

export function wsToHttpUrl(wsUrl: string): string {
  return wsUrl.replace(/^wss:/i, 'https:').replace(/^ws:/i, 'http:').replace(/\/$/, '');
}

export class ColyseusNetClient {
  public room: Room | null = null;
  public role: 'host' | 'guest' | null = null;
  public slot: 0 | 1 = 0;
  public roomCode = '';
  public connected = false;
  public playerCount = 0;

  private lastInputSend = 0;
  private lastInputSig = '';

  constructor(private cb: OnlineCallbacks) {}

  private async wakeServerIfNeeded(wsUrl: string): Promise<void> {
    const httpUrl = wsToHttpUrl(wsUrl);
    try {
      const controller = new AbortController();
      const t = window.setTimeout(() => controller.abort(), 3500);
      await fetch(`${httpUrl}/health`, { signal: controller.signal });
      window.clearTimeout(t);
    } catch {
      this.cb.onToast('Despertando servidor en Render (puede tardar hasta 40s la primera vez)...');
    }
  }

  private wireRoom(room: Room): void {
    this.room = room;
    this.roomCode = room.id;

    room.onMessage('welcome', (data) => {
      this.role = data.role;
      this.slot = data.slot;
      this.roomCode = data.roomCode;
      this.playerCount = data.playerCount;
      this.connected = data.playerCount >= 2;
      this.cb.onWelcome(data);
    });

    room.onMessage('lobby', (data) => {
      this.playerCount = data.playerCount;
      this.connected = data.playerCount >= 2;
      this.cb.onLobby(data);
    });

    room.onMessage('blueprint', (bp: FighterBlueprintPayload) => this.cb.onBlueprint(bp));
    room.onMessage('config', (cfg: MatchConfig) => this.cb.onConfig(cfg));
    room.onMessage('audio_track', (data: { url: string; name: string }) => this.cb.onAudioTrack(data));
    room.onMessage('spotify_track', (track: SpotifyTrackPayload) => this.cb.onSpotifyTrack(track));
    room.onMessage('start', (data: { config: MatchConfig; snapshot: BattleSnapshot }) => this.cb.onStart(data));
    room.onMessage('state', (snap: BattleSnapshot) => this.cb.onState(snap));
    room.onMessage('fx', (fx: NetFxEvent[]) => this.cb.onFx(fx));
    room.onMessage('editor', () => this.cb.onEditor());
    room.onMessage('toast', (msg: string) => this.cb.onToast(msg));

    room.onMessage('peer_left', (data) => {
      this.playerCount = data.playerCount;
      this.connected = false;
      this.cb.onPeerLeft(data);
    });

    room.onLeave(() => {
      this.room = null;
      this.role = null;
      this.roomCode = '';
      this.connected = false;
      this.playerCount = 0;
      this.cb.onStatus('disconnected', 'Desconectado');
    });
  }

  public async createRoom(wsUrl: string): Promise<void> {
    await this.disconnect(true);
    this.cb.onStatus('waiting', 'Conectando al servidor...');
    await this.wakeServerIfNeeded(wsUrl);
    try {
      const client = new Client(wsUrl);
      const room = await client.create('brawl');
      this.wireRoom(room);
      this.cb.onStatus('waiting', 'Sala creada · Esperando rival...');
      this.cb.onToast(`Sala ${room.id} lista. Compartí el código o link.`);
    } catch (err) {
      console.error('[Colyseus Create Error]', err);
      this.cb.onStatus('disconnected', 'Error de conexión');
      this.cb.onToast('No se pudo conectar al servidor. Verificá la URL.');
    }
  }

  public async joinRoom(wsUrl: string, code: string): Promise<void> {
    const clean = code.trim().toUpperCase();
    if (clean.length < 4) {
      this.cb.onToast('Ingresá un código de sala válido.');
      return;
    }
    await this.disconnect(true);
    this.cb.onStatus('waiting', `Uniéndose a ${clean}...`);
    await this.wakeServerIfNeeded(wsUrl);
    try {
      const client = new Client(wsUrl);
      const room = await client.joinById(clean);
      this.wireRoom(room);
      this.cb.onToast(`Conectado a la sala ${clean}.`);
    } catch (err) {
      console.error('[Colyseus Join Error]', err);
      this.cb.onStatus('disconnected', 'No se encontró la sala');
      this.cb.onToast('Sala no encontrada o llena.');
    }
  }

  public async disconnect(silent = false): Promise<void> {
    if (this.room) {
      try { await this.room.leave(); } catch { /* ignore */ }
    }
    this.room = null;
    this.role = null;
    this.roomCode = '';
    this.connected = false;
    this.playerCount = 0;
    this.cb.onStatus('disconnected', 'Desconectado');
    if (!silent) this.cb.onToast('Saliste de la sala.');
  }

  public sendBlueprint(bp: FighterBlueprintPayload): void {
    this.room?.send('blueprint', bp);
  }

  public sendConfig(cfg: Partial<MatchConfig>): void {
    if (this.role === 'host') this.room?.send('config', cfg);
  }

  public sendAudioTrack(url: string, name: string): void {
    if (this.role === 'host') this.room?.send('audio_track', { url, name });
  }

  public sendSpotifyTrack(track: SpotifyTrackPayload): void {
    if (this.role === 'host') this.room?.send('spotify_track', track);
  }

  public sendStart(cfg: MatchConfig): void {
    if (this.role === 'host') this.room?.send('start', cfg);
  }

  public sendEditor(): void {
    if (this.role === 'host') this.room?.send('editor', {});
  }

  public sendInput(inp: InputState, now: number): void {
    if (!this.room) return;
    const sig = `${inp.left}${inp.right}${inp.jump}${inp.down}${inp.block}${inp.attackHeld}`;
    if (inp.attack || inp.proj || inp.dodge || inp.special || sig !== this.lastInputSig || now - this.lastInputSend >= 33) {
      this.room.send('input', inp);
      this.lastInputSig = sig;
      this.lastInputSend = now;
    }
  }

  public async uploadCustomAudio(wsUrl: string, file: File): Promise<{ url: string; name: string }> {
    const httpUrl = wsToHttpUrl(wsUrl);
    const form = new FormData();
    form.append('audio', file);
    const res = await fetch(`${httpUrl}/api/audio`, { method: 'POST', body: form });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as { url: string; name: string };
    return data;
  }
}
