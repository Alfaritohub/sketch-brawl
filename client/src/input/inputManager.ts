import type { GameMode, InputState } from '@sketch-brawl/shared';

export class InputManager {
  public keys: Record<string, boolean> = {};
  public touch = { left: false, right: false, up: false, down: false, attack: false, proj: false, block: false, dodge: false, special: false };

  private p1AttackQueued = false;
  private p1AttackMouseHeld = false;
  private p1ProjQueued = false;
  private p1DodgeQueued = false;
  private p1SpecialQueued = false;

  private p2AttackQueued = false;
  private p2ProjQueued = false;
  private p2DodgeQueued = false;
  private p2SpecialQueued = false;

  constructor(
    private gameCanvas: HTMLCanvasElement,
    private isBattleActive: () => boolean,
    private isPausedOrOver: () => boolean,
    private getMode: () => GameMode,
    private onToggleHitboxes: () => void,
    private onTogglePause: () => void
  ) {
    this.bindEvents();
  }

  private bindEvents(): void {
    window.addEventListener('keydown', (e) => {
      const code = e.code;
      const inInput = ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName ?? '');
      if (this.isBattleActive() && !inInput && ['Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
        e.preventDefault();
      }
      if (code === 'KeyH' && !e.repeat && !inInput) {
        this.onToggleHitboxes();
      }
      if ((code === 'KeyP' || code === 'Escape') && !e.repeat && this.isBattleActive() && !this.isPausedOrOver()) {
        this.onTogglePause();
      }
      if (!this.keys[code] && !inInput) {
        if (code === 'ShiftLeft') this.p1DodgeQueued = true;
        if (code === 'KeyQ') this.p1SpecialQueued = true;
        if (this.getMode() === '2p') {
          if (code === 'KeyJ' || code === 'Enter' || code === 'Numpad1') this.p2AttackQueued = true;
          if (code === 'KeyL' || code === 'KeyO' || code === 'Numpad3') this.p2ProjQueued = true;
          if (code === 'KeyM' || code === 'Numpad0') this.p2DodgeQueued = true;
          if (code === 'KeyU' || code === 'Numpad4') this.p2SpecialQueued = true;
        }
      }
      this.keys[code] = true;
    });

    window.addEventListener('keyup', (e) => {
      this.keys[e.code] = false;
    });

    this.gameCanvas.addEventListener('mousedown', (e) => {
      if (!this.isBattleActive() || this.isPausedOrOver()) return;
      e.preventDefault();
      if (e.button === 0) {
        this.p1AttackQueued = true;
        this.p1AttackMouseHeld = true;
      } else if (e.button === 2) {
        this.p1ProjQueued = true;
      }
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.p1AttackMouseHeld = false;
    });
    window.addEventListener('blur', () => {
      this.p1AttackMouseHeld = false;
      this.keys = {};
    });
    this.gameCanvas.addEventListener('contextmenu', (e) => e.preventDefault());

    document.querySelectorAll<HTMLButtonElement>('.tbtn').forEach((btn) => {
      const act = btn.dataset.touch as keyof typeof this.touch | undefined;
      if (!act) return;
      const onStart = (e: Event) => {
        e.preventDefault();
        this.touch[act] = true;
        if (act === 'attack') this.p1AttackQueued = true;
        if (act === 'proj') this.p1ProjQueued = true;
        if (act === 'dodge') this.p1DodgeQueued = true;
        if (act === 'special') this.p1SpecialQueued = true;
      };
      const onEnd = (e: Event) => {
        e.preventDefault();
        this.touch[act] = false;
      };
      btn.addEventListener('touchstart', onStart, { passive: false });
      btn.addEventListener('touchend', onEnd, { passive: false });
      btn.addEventListener('mousedown', onStart);
      btn.addEventListener('mouseup', onEnd);
      btn.addEventListener('mouseleave', onEnd);
    });
  }

  public consumeP1(includeArrows = false): InputState {
    const inp: InputState = {
      left: !!(this.keys['KeyA'] || (includeArrows && this.keys['ArrowLeft']) || this.touch.left),
      right: !!(this.keys['KeyD'] || (includeArrows && this.keys['ArrowRight']) || this.touch.right),
      jump: !!(this.keys['KeyW'] || (includeArrows && this.keys['ArrowUp']) || this.touch.up),
      down: !!(this.keys['KeyS'] || (includeArrows && this.keys['ArrowDown']) || this.touch.down),
      attack: this.p1AttackQueued,
      attackHeld: !!(this.p1AttackMouseHeld || this.touch.attack),
      proj: this.p1ProjQueued,
      block: !!(this.keys['Tab'] || this.touch.block),
      dodge: this.p1DodgeQueued,
      special: this.p1SpecialQueued
    };
    this.p1AttackQueued = false;
    this.p1ProjQueued = false;
    this.p1DodgeQueued = false;
    this.p1SpecialQueued = false;
    return inp;
  }

  public consumeP2Local(): InputState {
    const inp: InputState = {
      left: !!this.keys['ArrowLeft'],
      right: !!this.keys['ArrowRight'],
      jump: !!this.keys['ArrowUp'],
      down: !!this.keys['ArrowDown'],
      attack: this.p2AttackQueued,
      attackHeld: !!(this.keys['KeyJ'] || this.keys['Enter'] || this.keys['Numpad1']),
      proj: this.p2ProjQueued,
      block: !!(this.keys['KeyK'] || this.keys['ShiftRight'] || this.keys['Numpad2']),
      dodge: this.p2DodgeQueued,
      special: this.p2SpecialQueued
    };
    this.p2AttackQueued = false;
    this.p2ProjQueued = false;
    this.p2DodgeQueued = false;
    this.p2SpecialQueued = false;
    return inp;
  }
}
