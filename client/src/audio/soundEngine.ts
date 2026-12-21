import type { BgmTrackId } from '@sketch-brawl/shared';

const NOTE_FREQ: Record<string, number> = {
  C2: 65.41, D2: 73.42, Eb2: 77.78, E2: 82.41, F2: 87.31, G2: 98, Ab2: 103.83, A2: 110, Bb2: 116.54, B2: 123.47,
  C3: 130.81, D3: 146.83, Eb3: 155.56, E3: 164.81, F3: 174.61, G3: 196, A3: 220, Bb3: 233.08, B3: 246.94,
  C4: 261.63, D4: 293.66, Eb4: 311.13, E4: 329.63, F4: 349.23, G4: 392, Ab4: 415.3, A4: 440, Bb4: 466.16, B4: 493.88,
  C5: 523.25, D5: 587.33, Eb5: 622.25, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880
};

interface ChiptuneTrack {
  bpm: number;
  leadWave: OscillatorType;
  bassWave: OscillatorType;
  lead: (string | null)[];
  bass: string[];
}

const BGM_TRACKS: Record<'asgore' | 'infinity' | 'neon', ChiptuneTrack> = {
  asgore: {
    bpm: 152,
    leadWave: 'square',
    bassWave: 'triangle',
    lead: [
      'D4', null, 'F4', 'G4', 'A4', null, 'A4', 'Bb4', 'A4', 'G4', 'F4', 'E4', 'D4', null, 'A3', null,
      'Bb3', null, 'D4', 'F4', 'G4', null, 'F4', 'E4', 'F4', 'G4', 'A4', 'E4', 'D4', null, null, null,
      'A4', null, 'D5', 'C5', 'Bb4', null, 'A4', 'G4', 'A4', 'Bb4', 'C5', 'A4', 'G4', null, 'F4', 'E4',
      'F4', null, 'G4', 'A4', 'Bb4', 'A4', 'G4', 'F4', 'E4', 'F4', 'G4', 'E4', 'D4', null, null, null,
    ],
    bass: [
      'D2', 'D3', 'D2', 'D3', 'D2', 'D3', 'D2', 'D3', 'C2', 'C3', 'C2', 'C3', 'D2', 'D3', 'A2', 'A2',
      'Bb2', 'Bb2', 'Bb2', 'Bb2', 'C2', 'C3', 'C2', 'C3', 'F2', 'F3', 'A2', 'A2', 'D2', 'D3', 'D2', 'A2',
      'D2', 'D3', 'F2', 'F3', 'G2', 'G3', 'G2', 'G3', 'F2', 'F3', 'A2', 'A2', 'C2', 'C3', 'C2', 'C3',
      'Bb2', 'Bb2', 'G2', 'G3', 'Bb2', 'Bb2', 'C2', 'C3', 'A2', 'A2', 'A2', 'A2', 'D2', 'D3', 'D2', 'A2'
    ]
  },
  infinity: {
    bpm: 164,
    leadWave: 'sawtooth',
    bassWave: 'triangle',
    lead: ['E4', 'F4', 'A4', null, 'B4', 'A4', 'F4', 'E4', 'E4', null, 'B3', 'E4', 'F4', 'A4', 'B4', null, 'C5', 'B4', 'A4', 'F4', 'E4', 'F4', 'A4', null, 'B4', 'C5', 'B4', 'A4', 'E4', null, null, null],
    bass: ['E2', 'E3', 'E2', 'E3', 'F2', 'F3', 'E2', 'E3', 'A2', 'A2', 'B2', 'B2', 'E2', 'E3', 'E2', 'B2', 'C2', 'C3', 'A2', 'A2', 'F2', 'F3', 'E2', 'E3', 'B2', 'B2', 'B2', 'B2', 'E2', 'E3', 'E2', 'B2']
  },
  neon: {
    bpm: 138,
    leadWave: 'sawtooth',
    bassWave: 'square',
    lead: ['C4', null, 'Eb4', 'G4', 'C5', null, 'Bb4', 'G4', 'Ab4', null, 'G4', 'Eb4', 'F4', null, 'G4', null, 'C4', 'Eb4', 'G4', 'C5', 'D5', null, 'C5', 'Bb4', 'G4', 'F4', 'Eb4', 'D4', 'C4', null, null, null],
    bass: ['C2', 'C2', 'C3', 'C2', 'C2', 'C2', 'C3', 'C2', 'Ab2', 'Ab2', 'Ab2', 'Ab2', 'Bb2', 'Bb2', 'G2', 'G2', 'C2', 'C2', 'C3', 'C2', 'F2', 'F2', 'F3', 'F2', 'Ab2', 'Ab2', 'G2', 'G2', 'C2', 'C2', 'G2', 'G2']
  }
};

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private bgmTimer: number | null = null;
  private bgmStep = 0;
  private bgmVolume = 0.45;
  private bgmPlaying = false;
  private bgmCurrentTrack: BgmTrackId = 'asgore';

  private customAudio: HTMLAudioElement | null = null;
  private customObjectUrl: string | null = null;
  private customRemoteUrl: string | null = null;
  private customAudioName = '';

  private ensure(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    return this.ctx;
  }

  private tone(freq: number, endFreq: number, dur: number, type: OscillatorType = 'square', gainVal = 0.14, delay = 0): void {
    const c = this.ensure();
    if (!c) return;
    const now = c.currentTime + delay;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== freq) osc.frequency.exponentialRampToValueAtTime(Math.max(25, endFreq), now + dur);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gainVal, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g);
    g.connect(c.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  private noise(dur: number, gainVal = 0.16, filterFreq = 900): void {
    const c = this.ensure();
    if (!c) return;
    const bufferSize = Math.floor(c.sampleRate * dur);
    const buffer = c.createBuffer(1, bufferSize, c.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource();
    src.buffer = buffer;
    const filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    const g = c.createGain();
    const now = c.currentTime;
    g.gain.setValueAtTime(gainVal, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(c.destination);
    src.start(now);
  }

  private playBgmStep(): void {
    if (this.muted || !this.bgmPlaying || this.bgmVolume <= 0.01) return;
    if (this.bgmCurrentTrack !== 'asgore' && this.bgmCurrentTrack !== 'infinity' && this.bgmCurrentTrack !== 'neon') return;
    const tr = BGM_TRACKS[this.bgmCurrentTrack];
    const stepDur = (60 / tr.bpm) / 2;
    const i = this.bgmStep % tr.lead.length;
    const leadNote = tr.lead[i];
    const bassNote = tr.bass[i % tr.bass.length];
    if (leadNote && NOTE_FREQ[leadNote]) this.tone(NOTE_FREQ[leadNote], NOTE_FREQ[leadNote], stepDur * 0.85, tr.leadWave, 0.095 * this.bgmVolume);
    if (bassNote && NOTE_FREQ[bassNote]) this.tone(NOTE_FREQ[bassNote], NOTE_FREQ[bassNote], stepDur * 0.78, tr.bassWave, 0.12 * this.bgmVolume);
    if (i % 4 === 0) this.tone(110, 42, 0.08, 'sine', 0.14 * this.bgmVolume);
    else if (i % 4 === 2) this.noise(0.055, 0.065 * this.bgmVolume, 1800);
    this.bgmStep++;
  }

  public stopBgm(): void {
    this.bgmPlaying = false;
    if (this.bgmTimer !== null) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
    if (this.customAudio) {
      try {
        this.customAudio.pause();
        this.customAudio.currentTime = 0;
      } catch {
        // ignore
      }
    }
  }

  public setCustomAudioLocalFile(file: File): void {
    if (this.customObjectUrl) {
      URL.revokeObjectURL(this.customObjectUrl);
      this.customObjectUrl = null;
    }
    if (this.customAudio) this.customAudio.pause();
    this.customObjectUrl = URL.createObjectURL(file);
    this.customRemoteUrl = null;
    this.customAudioName = file.name.replace(/\.[^/.]+$/, '');
    this.customAudio = new Audio(this.customObjectUrl);
    this.customAudio.loop = true;
    this.customAudio.volume = Math.max(0, Math.min(1, this.bgmVolume));
  }

  public setCustomAudioRemoteUrl(url: string, name: string): void {
    if (this.customObjectUrl) {
      URL.revokeObjectURL(this.customObjectUrl);
      this.customObjectUrl = null;
    }
    if (this.customAudio) this.customAudio.pause();
    this.customRemoteUrl = url;
    this.customAudioName = name || 'Música Host';
    this.customAudio = new Audio(url);
    this.customAudio.crossOrigin = 'anonymous';
    this.customAudio.loop = true;
    this.customAudio.volume = Math.max(0, Math.min(1, this.bgmVolume));
  }

  public startBgm(trackName: BgmTrackId): void {
    this.stopBgm();
    this.bgmCurrentTrack = trackName;
    if (this.muted || trackName === 'none' || trackName === 'spotify') return;
    if (trackName === 'custom') {
      if (!this.customAudio) return;
      this.customAudio.volume = Math.max(0, Math.min(1, this.bgmVolume));
      this.customAudio.currentTime = 0;
      this.bgmPlaying = true;
      this.customAudio.play().catch(() => { this.bgmPlaying = false; });
      return;
    }
    const tr = BGM_TRACKS[trackName];
    if (!tr) return;
    this.bgmPlaying = true;
    this.bgmStep = 0;
    this.playBgmStep();
    this.bgmTimer = window.setInterval(() => this.playBgmStep(), Math.round(((60 / tr.bpm) / 2) * 1000));
  }

  public setMuted(v: boolean): void {
    this.muted = v;
    if (v) this.stopBgm();
  }

  public isMuted(): boolean { return this.muted; }
  public setBgmVolume(v: number): void {
    this.bgmVolume = Math.max(0, Math.min(1, v));
    if (this.customAudio) this.customAudio.volume = this.bgmVolume;
  }
  public getCustomRemoteUrl(): string | null { return this.customRemoteUrl; }
  public getCustomName(): string { return this.customAudioName; }
  public hasCustomAudio(): boolean { return !!this.customAudio; }
  public isBgmPlaying(): boolean { return this.bgmPlaying; }

  public jump(isDouble: boolean): void { this.tone(isDouble ? 360 : 220, isDouble ? 680 : 450, 0.12, 'triangle', 0.13); }
  public dodge(): void { this.noise(0.09, 0.12, 2200); this.tone(540, 260, 0.09, 'sine', 0.1); }
  public swing(heavy: boolean): void { this.noise(heavy ? 0.16 : 0.1, heavy ? 0.15 : 0.1, heavy ? 420 : 950); this.tone(heavy ? 180 : 320, 90, heavy ? 0.14 : 0.09, 'sawtooth', 0.08); }
  public shoot(): void { this.tone(520, 260, 0.12, 'triangle', 0.14); this.noise(0.08, 0.1, 1400); }
  public hit(heavy: boolean): void { this.noise(heavy ? 0.2 : 0.12, heavy ? 0.26 : 0.18, heavy ? 340 : 750); this.tone(heavy ? 160 : 260, 42, heavy ? 0.22 : 0.13, 'square', heavy ? 0.22 : 0.16); }
  public block(): void { this.tone(920, 620, 0.1, 'triangle', 0.16); this.tone(1380, 1100, 0.08, 'sine', 0.12, 0.01); }
  public parry(): void { this.tone(1046, 1568, 0.18, 'triangle', 0.24); this.tone(1568, 2093, 0.22, 'sine', 0.2, 0.03); this.noise(0.14, 0.18, 2200); }
  public shieldBreak(): void { this.noise(0.32, 0.24, 1500); this.tone(540, 110, 0.35, 'sawtooth', 0.2); }
  public roar(): void { this.noise(0.65, 0.34, 240); this.tone(150, 48, 0.65, 'sawtooth', 0.28); this.tone(95, 36, 0.7, 'square', 0.2, 0.05); }
  public shock(): void { this.noise(0.08, 0.16, 3000); this.tone(780, 220, 0.09, 'sawtooth', 0.12); }
  public explosion(): void { this.noise(0.45, 0.32, 220); this.tone(140, 32, 0.45, 'sawtooth', 0.26); }
  public heal(): void { this.tone(523, 659, 0.14, 'sine', 0.14); this.tone(659, 880, 0.18, 'triangle', 0.14, 0.08); }
  public coinSpin(): void {
    // Suspenseful rising metallic chimes while the Coin of Destiny spins
    for (let i = 0; i < 12; i++) {
      const f = 520 + i * 55;
      this.tone(f, f * 1.12, 0.12, 'triangle', 0.12, i * 0.18);
    }
    this.tone(98, 196, 2.2, 'sine', 0.16, 0);
  }
  public coinGreen(): void {
    [523, 659, 784, 1046, 1318].forEach((n, i) => this.tone(n, n * 1.02, 0.22, 'triangle', 0.18, i * 0.07));
  }
  public coinRed(): void {
    this.tone(330, 196, 0.25, 'sawtooth', 0.22, 0);
    this.tone(246, 110, 0.42, 'sawtooth', 0.24, 0.18);
    this.noise(0.35, 0.24, 320);
  }
  public ko(): void { this.noise(0.42, 0.3, 280); this.tone(220, 45, 0.45, 'sawtooth', 0.24); this.tone(110, 35, 0.5, 'square', 0.18, 0.04); }
  public countdown(go: boolean): void { this.tone(go ? 880 : 440, go ? 1175 : 440, go ? 0.28 : 0.14, 'square', 0.13); }
  public victory(): void { [523, 659, 784, 1046].forEach((n, i) => this.tone(n, n, 0.18, 'triangle', 0.15, i * 0.11)); }
  public ui(): void { this.tone(600, 760, 0.05, 'sine', 0.07); }
}
