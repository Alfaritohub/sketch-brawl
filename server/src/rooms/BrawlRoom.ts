import colyseus, { type Client } from 'colyseus';
import {
  BrawlSimulation,
  createEmptyInput,
  type FighterBlueprintPayload,
  type InputState,
  type MatchConfig,
  type SpotifyTrackPayload
} from '@sketch-brawl/shared';

const { Room } = colyseus;

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

interface RoomPlayer {
  sessionId: string;
  slot: 0 | 1;
  blueprint: FighterBlueprintPayload | null;
  input: InputState;
  queuedAttack: boolean;
  queuedProj: boolean;
  queuedDodge: boolean;
  queuedSpecial: boolean;
}

export class BrawlRoom extends Room {
  public maxClients = 2;

  private players = new Map<string, RoomPlayer>();
  private sim: BrawlSimulation | null = null;
  private matchConfig: MatchConfig = {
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
  private customAudio: { url: string; name: string } | null = null;
  private spotifyTrack: SpotifyTrackPayload | null = null;
  private snapshotAccum = 0;

  public onCreate(options: { roomCode?: string } = {}): void {
    const requested = typeof options.roomCode === 'string' ? options.roomCode.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6) : '';
    this.roomId = requested.length === 6 ? requested : generateRoomCode();
    this.autoDispose = true;

    this.onMessage('blueprint', (client, payload: FighterBlueprintPayload) => {
      const p = this.players.get(client.sessionId);
      if (!p || !payload || !payload.compiled) return;
      const fixed: FighterBlueprintPayload = { ...payload, slot: p.slot };
      p.blueprint = fixed;
      this.broadcast('blueprint', fixed, { except: client });
    });

    this.onMessage('config', (client, cfg: Partial<MatchConfig>) => {
      const p = this.players.get(client.sessionId);
      if (!p || p.slot !== 0) return;
      this.matchConfig = { ...this.matchConfig, ...cfg, mode: 'online' };
      this.broadcast('config', this.matchConfig, { except: client });
    });

    this.onMessage('audio_track', (client, data: { url: string; name: string }) => {
      const p = this.players.get(client.sessionId);
      if (!p || p.slot !== 0 || !data?.url) return;
      this.customAudio = { url: data.url, name: data.name || 'Música Host' };
      this.broadcast('audio_track', this.customAudio, { except: client });
    });

    this.onMessage('spotify_track', (client, track: SpotifyTrackPayload) => {
      const p = this.players.get(client.sessionId);
      if (!p || p.slot !== 0 || !track?.trackId) return;
      this.spotifyTrack = track;
      this.broadcast('spotify_track', this.spotifyTrack, { except: client });
    });

    this.onMessage('input', (client, inp: InputState) => {
      const p = this.players.get(client.sessionId);
      if (!p || !inp) return;
      p.input.left = !!inp.left;
      p.input.right = !!inp.right;
      p.input.jump = !!inp.jump;
      p.input.down = !!inp.down;
      p.input.block = !!inp.block;
      p.input.attackHeld = !!inp.attackHeld;
      if (inp.attack) p.queuedAttack = true;
      if (inp.proj) p.queuedProj = true;
      if (inp.dodge) p.queuedDodge = true;
      if (inp.special) p.queuedSpecial = true;
    });

    this.onMessage('start', (client, cfg?: Partial<MatchConfig>) => {
      const p = this.players.get(client.sessionId);
      if (!p || p.slot !== 0) return;
      if (cfg) this.matchConfig = { ...this.matchConfig, ...cfg, mode: 'online' };

      const slot0 = this.getPlayerBySlot(0);
      const slot1 = this.getPlayerBySlot(1);
      if (!slot0 || !slot1 || !slot0.blueprint || !slot1.blueprint) {
        client.send('toast', 'Esperando a que ambos jugadores tengan sus dibujos sincronizados.');
        return;
      }

      this.sim = new BrawlSimulation(
        this.matchConfig,
        {
          id: 0,
          name: slot0.blueprint.name || 'HOST (J1)',
          accent: '#38bdf8',
          compiled: slot0.blueprint.compiled,
          isAI: false
        },
        {
          id: 1,
          name: slot1.blueprint.name || 'INVITADO (J2)',
          accent: '#fb7185',
          compiled: slot1.blueprint.compiled,
          isAI: false
        }
      );

      this.broadcast('start', {
        config: this.sim.config,
        snapshot: this.sim.getSnapshot()
      });
    });

    this.onMessage('editor', (client) => {
      const p = this.players.get(client.sessionId);
      if (!p || p.slot !== 0) return;
      this.sim = null;
      this.broadcast('editor', {});
    });

    this.setSimulationInterval((deltaMs) => this.tick(deltaMs), 1000 / 60);
  }

  public onJoin(client: Client): void {
    const usedSlots = new Set([...this.players.values()].map((p) => p.slot));
    const slot: 0 | 1 = usedSlots.has(0) ? 1 : 0;

    this.players.set(client.sessionId, {
      sessionId: client.sessionId,
      slot,
      blueprint: null,
      input: createEmptyInput(),
      queuedAttack: false,
      queuedProj: false,
      queuedDodge: false,
      queuedSpecial: false
    });

    client.send('welcome', {
      roomCode: this.roomId,
      slot,
      role: slot === 0 ? 'host' : 'guest',
      config: this.matchConfig,
      customAudio: this.customAudio,
      spotifyTrack: this.spotifyTrack,
      playerCount: this.players.size
    });

    for (const other of this.players.values()) {
      if (other.sessionId !== client.sessionId && other.blueprint) {
        client.send('blueprint', other.blueprint);
      }
    }

    this.broadcast('lobby', { playerCount: this.players.size, roomCode: this.roomId });
  }

  public onLeave(client: Client): void {
    const leaving = this.players.get(client.sessionId);
    this.players.delete(client.sessionId);
    this.sim = null;

    if (leaving) {
      this.broadcast('peer_left', { slot: leaving.slot, playerCount: this.players.size });
    }
  }

  private getPlayerBySlot(slot: 0 | 1): RoomPlayer | undefined {
    for (const p of this.players.values()) {
      if (p.slot === slot) return p;
    }
    return undefined;
  }

  private tick(deltaMs: number): void {
    if (!this.sim) return;
    const dt = Math.min(0.033, Math.max(0.001, deltaMs / 1000));

    const p0 = this.getPlayerBySlot(0);
    const p1 = this.getPlayerBySlot(1);

    const inp0: InputState = p0
      ? {
          ...p0.input,
          attack: p0.queuedAttack,
          proj: p0.queuedProj,
          dodge: p0.queuedDodge,
          special: p0.queuedSpecial
        }
      : createEmptyInput();
    const inp1: InputState = p1
      ? {
          ...p1.input,
          attack: p1.queuedAttack,
          proj: p1.queuedProj,
          dodge: p1.queuedDodge,
          special: p1.queuedSpecial
        }
      : createEmptyInput();

    if (p0) { p0.queuedAttack = false; p0.queuedProj = false; p0.queuedDodge = false; p0.queuedSpecial = false; }
    if (p1) { p1.queuedAttack = false; p1.queuedProj = false; p1.queuedDodge = false; p1.queuedSpecial = false; }

    try {
      this.sim.step(dt, [inp0, inp1]);
      const fx = this.sim.drainFx();
      if (fx.length > 0) {
        this.broadcast('fx', fx);
      }
      // 60 Hz authoritative snapshots for low-latency online feel
      this.snapshotAccum = 0;
      this.broadcast('state', this.sim.getSnapshot());
    } catch (err) {
      console.error('[BrawlRoom tick error]', err);
    }
  }
}
