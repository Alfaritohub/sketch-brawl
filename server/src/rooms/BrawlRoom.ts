import colyseus, { type Client } from 'colyseus';
import {
  BrawlSimulation,
  type FighterBlueprintPayload,
  type InputState,
  type MatchConfig,
  type SpotifyTrackPayload
} from '@sketch-brawl/shared';
import { SERVER_CONFIG } from '../config.js';
import {
  applyPlayerInput,
  consumePlayerTickInput,
  createDefaultMatchConfig,
  createRoomPlayer,
  generateRoomCode,
  type RoomPlayer
} from './roomHelpers.js';

const { Room } = colyseus;

export class BrawlRoom extends Room {
  public maxClients = 2;

  private players = new Map<string, RoomPlayer>();
  private sim: BrawlSimulation | null = null;
  private matchConfig: MatchConfig = createDefaultMatchConfig();
  private customAudio: { url: string; name: string } | null = null;
  private spotifyTrack: SpotifyTrackPayload | null = null;

  public onCreate(options: { roomCode?: string } = {}): void {
    this.roomId = generateRoomCode(options.roomCode);
    this.autoDispose = true;
    this.registerHandlers();
    this.setSimulationInterval((deltaMs) => this.tick(deltaMs), 1000 / SERVER_CONFIG.tickRateHz);
  }

  private registerHandlers(): void {
    this.onMessage('blueprint', (client, payload: FighterBlueprintPayload) => {
      const player = this.players.get(client.sessionId);
      if (!player || !payload?.compiled) return;
      const normalized: FighterBlueprintPayload = { ...payload, slot: player.slot };
      player.blueprint = normalized;
      this.broadcast('blueprint', normalized, { except: client });
    });

    this.onMessage('config', (client, cfg: Partial<MatchConfig>) => {
      if (!this.isHost(client)) return;
      this.matchConfig = { ...this.matchConfig, ...cfg, mode: 'online' };
      this.broadcast('config', this.matchConfig, { except: client });
    });

    this.onMessage('audio_track', (client, data: { url: string; name: string }) => {
      if (!this.isHost(client) || !data?.url) return;
      this.customAudio = { url: data.url, name: data.name || 'Música Host' };
      this.broadcast('audio_track', this.customAudio, { except: client });
    });

    this.onMessage('spotify_track', (client, track: SpotifyTrackPayload) => {
      if (!this.isHost(client) || !track?.trackId) return;
      this.spotifyTrack = track;
      this.broadcast('spotify_track', this.spotifyTrack, { except: client });
    });

    this.onMessage('input', (client, inp: Partial<InputState>) => {
      const player = this.players.get(client.sessionId);
      if (player && inp) applyPlayerInput(player, inp);
    });

    this.onMessage('start', (client, cfg?: Partial<MatchConfig>) => {
      if (!this.isHost(client)) return;
      if (cfg) this.matchConfig = { ...this.matchConfig, ...cfg, mode: 'online' };
      this.startMatch(client);
    });

    this.onMessage('editor', (client) => {
      if (!this.isHost(client)) return;
      this.sim = null;
      this.broadcast('editor', {});
    });
  }

  private isHost(client: Client): boolean {
    return this.players.get(client.sessionId)?.slot === 0;
  }

  private getPlayerBySlot(slot: 0 | 1): RoomPlayer | undefined {
    for (const p of this.players.values()) {
      if (p.slot === slot) return p;
    }
    return undefined;
  }

  private startMatch(hostClient: Client): void {
    const slot0 = this.getPlayerBySlot(0);
    const slot1 = this.getPlayerBySlot(1);
    if (!slot0?.blueprint || !slot1?.blueprint) {
      hostClient.send('toast', 'Esperando a que ambos jugadores tengan sus dibujos sincronizados.');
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
  }

  public onJoin(client: Client): void {
    const slot: 0 | 1 = this.getPlayerBySlot(0) ? 1 : 0;
    this.players.set(client.sessionId, createRoomPlayer(client.sessionId, slot));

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

  private tick(deltaMs: number): void {
    if (!this.sim) return;
    const dt = Math.min(0.033, Math.max(0.001, deltaMs / 1000));
    const inp0 = consumePlayerTickInput(this.getPlayerBySlot(0));
    const inp1 = consumePlayerTickInput(this.getPlayerBySlot(1));

    try {
      this.sim.step(dt, [inp0, inp1]);
      const fx = this.sim.drainFx();
      if (fx.length > 0) this.broadcast('fx', fx);
      this.broadcast('state', this.sim.getSnapshot());
    } catch (err) {
      console.error(`[BrawlRoom ${this.roomId}] tick error:`, err);
    }
  }
}
