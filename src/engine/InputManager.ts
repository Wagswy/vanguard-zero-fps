export interface InputState {
  moveForward: number; // -1 to 1
  moveRight: number;   // -1 to 1
  lookDeltaX: number;
  lookDeltaY: number;
  jump: boolean;
  sprint: boolean;
  crouch: boolean;
  fire: boolean;
  ads: boolean;
  reload: boolean;
  grenade: boolean;
  scoreboard: boolean;
  weaponSlotRequest: number | null;
  loadoutToggle: boolean;
}

export class InputManager {
  public readonly isTouchDevice: boolean;
  public pointerLocked = false;
  private keys = new Set<string>();
  private mouseFire = false;
  private mouseAds = false;
  private lookX = 0;
  private lookY = 0;
  private jumpQueued = false;
  private reloadQueued = false;
  private grenadeQueued = false;
  private loadoutQueued = false;
  private slotRequest: number | null = null;

  // Touch state
  private touchMoveX = 0;
  private touchMoveY = 0;
  private touchFire = false;
  private touchAds = false;
  private touchCrouch = false;
  private touchScoreboard = false;
  private activeMoveTouchId: number | null = null;
  private activeAimTouchId: number | null = null;
  private activeFireTouchId: number | null = null;
  private aimLastX = 0;
  private aimLastY = 0;
  private fireLastX = 0;
  private fireLastY = 0;
  private joyOriginX = 0;
  private joyOriginY = 0;

  private canvas: HTMLCanvasElement;
  private touchLayer: HTMLElement;
  private onPauseToggle: () => void;
  private active = false;

  constructor(canvas: HTMLCanvasElement, touchLayer: HTMLElement, onPauseToggle: () => void) {
    this.canvas = canvas;
    this.touchLayer = touchLayer;
    this.onPauseToggle = onPauseToggle;
    this.isTouchDevice =
      'ontouchstart' in window || navigator.maxTouchPoints > 0 || window.matchMedia('(pointer: coarse)').matches;

    if (this.isTouchDevice) {
      document.body.classList.add('touch-device');
      this.buildTouchControls();
    }
    this.bindDesktop();
  }

  public setMatchActive(active: boolean): void {
    this.active = active;
    this.touchLayer.style.display = active && this.isTouchDevice ? 'block' : 'none';
    if (!active) {
      this.keys.clear();
      this.mouseFire = false;
      this.mouseAds = false;
      this.touchFire = false;
      this.touchAds = false;
      this.touchCrouch = false;
      this.touchScoreboard = false;
      this.touchMoveX = 0;
      this.touchMoveY = 0;
    }
  }

  public requestPointerLock(): void {
    if (this.isTouchDevice) return;
    try {
      this.canvas.requestPointerLock?.();
    } catch {
      // ignore
    }
  }

  public exitPointerLock(): void {
    if (document.pointerLockElement) {
      document.exitPointerLock?.();
    }
  }

  public isScoreboardHeld(): boolean {
    return this.keys.has('Tab') || this.touchScoreboard;
  }

  private bindDesktop(): void {
    document.addEventListener('pointerlockchange', () => {
      const wasLocked = this.pointerLocked;
      this.pointerLocked = document.pointerLockElement === this.canvas;
      if (wasLocked && !this.pointerLocked && this.active) {
        this.onPauseToggle();
      }
    });

    window.addEventListener('keydown', (e) => {
      if (!this.active) return;
      if (e.code === 'Tab') e.preventDefault();
      this.keys.add(e.code);
      if (e.code === 'Space') this.jumpQueued = true;
      if (e.code === 'KeyR') this.reloadQueued = true;
      if (e.code === 'KeyG') this.grenadeQueued = true;
      if (e.code === 'KeyB') this.loadoutQueued = true;
      if (e.code === 'Digit1') this.slotRequest = 0;
      if (e.code === 'Digit2') this.slotRequest = 1;
      if (e.code === 'Digit3') this.slotRequest = 2;
      if (e.code === 'Escape' && !this.pointerLocked) {
        this.onPauseToggle();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener('mousemove', (e) => {
      if (!this.active || !this.pointerLocked) return;
      this.lookX += e.movementX;
      this.lookY += e.movementY;
    });

    window.addEventListener('mousedown', (e) => {
      if (!this.active || !this.pointerLocked) return;
      if (e.button === 0) this.mouseFire = true;
      if (e.button === 2) this.mouseAds = true;
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.mouseFire = false;
      if (e.button === 2) this.mouseAds = false;
    });

    window.addEventListener('wheel', (e) => {
      if (!this.active || !this.pointerLocked) return;
      this.slotRequest = e.deltaY > 0 ? 99 : -99;
    });

    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  private buildTouchControls(): void {
    this.touchLayer.innerHTML = `
      <div class="touch-left-zone" id="touch-move-zone">
        <div class="touch-joystick-base" id="touch-joy-base">
          <div class="touch-sprint-tag" id="touch-sprint-tag">SPRINT</div>
          <div class="touch-joystick-knob" id="touch-joy-knob"></div>
        </div>
      </div>
      <div class="touch-right-zone" id="touch-aim-zone"></div>
      <div class="touch-buttons">
        <button class="tbtn tbtn-fire" id="tbtn-fire" aria-label="Fire">
          <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="12" cy="12" r="7"/><line x1="12" y1="2" x2="12" y2="6"/><line x1="12" y1="18" x2="12" y2="22"/><line x1="2" y1="12" x2="6" y2="12"/><line x1="18" y1="12" x2="22" y2="12"/>
          </svg>
        </button>
        <button class="tbtn tbtn-fire-left" id="tbtn-fire-left" aria-label="Left Fire">FIRE</button>
        <button class="tbtn tbtn-ads" id="tbtn-ads" aria-label="Aim Down Sights">ADS</button>
        <button class="tbtn tbtn-jump" id="tbtn-jump" aria-label="Jump">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 19V5M5 12l7-7 7 7"/></svg>
        </button>
        <button class="tbtn tbtn-crouch" id="tbtn-crouch" aria-label="Crouch or Slide">SLIDE</button>
        <button class="tbtn tbtn-reload" id="tbtn-reload" aria-label="Reload">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M21 12a9 9 0 1 1-2.64-6.36L21 8"/><path d="M21 3v5h-5"/></svg>
        </button>
        <button class="tbtn tbtn-grenade" id="tbtn-grenade" aria-label="Frag Grenade">FRAG</button>
        <button class="tbtn tbtn-swap" id="tbtn-swap" aria-label="Swap Weapon">SWAP</button>

        <button class="tbtn tbtn-util tbtn-sb" id="tbtn-sb" aria-label="Scoreboard">TAB</button>
        <button class="tbtn tbtn-util tbtn-fs" id="tbtn-fs" aria-label="Fullscreen">FS</button>
        <button class="tbtn tbtn-util tbtn-menu" id="tbtn-menu" aria-label="Pause Menu">II</button>
      </div>
    `;

    const moveZone = this.touchLayer.querySelector('#touch-move-zone') as HTMLElement;
    const joyBase = this.touchLayer.querySelector('#touch-joy-base') as HTMLElement;
    const joyKnob = this.touchLayer.querySelector('#touch-joy-knob') as HTMLElement;
    const sprintTag = this.touchLayer.querySelector('#touch-sprint-tag') as HTMLElement;
    const aimZone = this.touchLayer.querySelector('#touch-aim-zone') as HTMLElement;

    // Floating Left Virtual Joystick with Auto-Sprint ring
    moveZone.addEventListener('touchstart', (e) => {
      e.preventDefault();
      if (this.activeMoveTouchId !== null) return;
      const t = e.changedTouches[0];
      this.activeMoveTouchId = t.identifier;
      this.joyOriginX = t.clientX;
      this.joyOriginY = t.clientY;
      joyBase.style.left = `${t.clientX - 56}px`;
      joyBase.style.top = `${t.clientY - 56}px`;
      joyBase.style.opacity = '0.95';
    }, { passive: false });

    moveZone.addEventListener('touchmove', (e) => {
      e.preventDefault();
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === this.activeMoveTouchId) {
          const maxR = 48;
          const dx = t.clientX - this.joyOriginX;
          const dy = t.clientY - this.joyOriginY;
          const dist = Math.hypot(dx, dy);
          const clamped = Math.min(maxR, dist);
          const ang = Math.atan2(dy, dx);
          const kx = Math.cos(ang) * clamped;
          const ky = Math.sin(ang) * clamped;
          joyKnob.style.transform = `translate(${kx}px, ${ky}px)`;
          this.touchMoveX = kx / maxR;
          this.touchMoveY = -ky / maxR;
          const sprinting = this.touchMoveY > 0.82;
          joyBase.classList.toggle('sprinting', sprinting);
          sprintTag.style.opacity = sprinting ? '1' : '0';
        }
      }
    }, { passive: false });

    const endMove = (e: TouchEvent) => {
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === this.activeMoveTouchId) {
          this.activeMoveTouchId = null;
          this.touchMoveX = 0;
          this.touchMoveY = 0;
          joyKnob.style.transform = 'translate(0px, 0px)';
          joyBase.style.opacity = '0.4';
          joyBase.classList.remove('sprinting');
          sprintTag.style.opacity = '0';
        }
      }
    };
    moveZone.addEventListener('touchend', endMove);
    moveZone.addEventListener('touchcancel', endMove);

    // Right-half smooth touch-drag aim zone
    aimZone.addEventListener('touchstart', (e) => {
      e.preventDefault();
      if (this.activeAimTouchId !== null) return;
      const t = e.changedTouches[0];
      this.activeAimTouchId = t.identifier;
      this.aimLastX = t.clientX;
      this.aimLastY = t.clientY;
    }, { passive: false });

    aimZone.addEventListener('touchmove', (e) => {
      e.preventDefault();
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === this.activeAimTouchId) {
          this.lookX += (t.clientX - this.aimLastX) * 2.25;
          this.lookY += (t.clientY - this.aimLastY) * 2.25;
          this.aimLastX = t.clientX;
          this.aimLastY = t.clientY;
        }
      }
    }, { passive: false });

    const endAim = (e: TouchEvent) => {
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === this.activeAimTouchId) {
          this.activeAimTouchId = null;
        }
      }
    };
    aimZone.addEventListener('touchend', endAim);
    aimZone.addEventListener('touchcancel', endAim);

    // Right Fire Button — supports DRAG-TO-AIM while holding fire (COD Mobile style!)
    const fireBtn = this.touchLayer.querySelector('#tbtn-fire') as HTMLElement;
    fireBtn.addEventListener('touchstart', (e) => {
      e.preventDefault();
      const t = e.changedTouches[0];
      this.activeFireTouchId = t.identifier;
      this.fireLastX = t.clientX;
      this.fireLastY = t.clientY;
      this.touchFire = true;
      fireBtn.classList.add('active');
    }, { passive: false });

    fireBtn.addEventListener('touchmove', (e) => {
      e.preventDefault();
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === this.activeFireTouchId) {
          this.lookX += (t.clientX - this.fireLastX) * 2.1;
          this.lookY += (t.clientY - this.fireLastY) * 2.1;
          this.fireLastX = t.clientX;
          this.fireLastY = t.clientY;
        }
      }
    }, { passive: false });

    const endFire = (e: TouchEvent) => {
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === this.activeFireTouchId) {
          this.activeFireTouchId = null;
          this.touchFire = false;
          fireBtn.classList.remove('active');
        }
      }
    };
    fireBtn.addEventListener('touchend', endFire);
    fireBtn.addEventListener('touchcancel', endFire);

    // Left secondary fire button (for players aiming with right thumb & firing with left)
    const leftFire = this.touchLayer.querySelector('#tbtn-fire-left') as HTMLElement;
    leftFire.addEventListener('touchstart', (e) => {
      e.preventDefault();
      this.touchFire = true;
      leftFire.classList.add('active');
    }, { passive: false });
    const endLeftFire = () => {
      this.touchFire = false;
      leftFire.classList.remove('active');
    };
    leftFire.addEventListener('touchend', endLeftFire);
    leftFire.addEventListener('touchcancel', endLeftFire);

    // ADS toggle button with visual active state
    const adsBtn = this.touchLayer.querySelector('#tbtn-ads') as HTMLElement;
    adsBtn.addEventListener('touchstart', (e) => {
      e.preventDefault();
      this.touchAds = !this.touchAds;
      adsBtn.classList.toggle('active', this.touchAds);
    }, { passive: false });

    // Crouch / Slide toggle button with visual active state
    const crouchBtn = this.touchLayer.querySelector('#tbtn-crouch') as HTMLElement;
    crouchBtn.addEventListener('touchstart', (e) => {
      e.preventDefault();
      this.touchCrouch = !this.touchCrouch;
      crouchBtn.classList.toggle('active', this.touchCrouch);
    }, { passive: false });

    this.touchLayer.querySelector('#tbtn-jump')!.addEventListener('touchstart', (e) => {
      e.preventDefault();
      this.jumpQueued = true;
      this.touchCrouch = false;
      crouchBtn.classList.remove('active');
    }, { passive: false });

    this.touchLayer.querySelector('#tbtn-reload')!.addEventListener('touchstart', (e) => {
      e.preventDefault();
      this.reloadQueued = true;
    }, { passive: false });

    this.touchLayer.querySelector('#tbtn-grenade')!.addEventListener('touchstart', (e) => {
      e.preventDefault();
      this.grenadeQueued = true;
    }, { passive: false });

    this.touchLayer.querySelector('#tbtn-swap')!.addEventListener('touchstart', (e) => {
      e.preventDefault();
      this.slotRequest = 99;
    }, { passive: false });

    const sbBtn = this.touchLayer.querySelector('#tbtn-sb') as HTMLElement;
    sbBtn.addEventListener('touchstart', (e) => {
      e.preventDefault();
      this.touchScoreboard = !this.touchScoreboard;
      sbBtn.classList.toggle('active', this.touchScoreboard);
    }, { passive: false });

    this.touchLayer.querySelector('#tbtn-menu')!.addEventListener('touchstart', (e) => {
      e.preventDefault();
      this.onPauseToggle();
    }, { passive: false });

    this.touchLayer.querySelector('#tbtn-fs')!.addEventListener('touchstart', (e) => {
      e.preventDefault();
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen?.().catch(() => {});
      } else {
        document.exitFullscreen?.().catch(() => {});
      }
    }, { passive: false });
  }

  public poll(): InputState {
    const kFwd =
      (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
      (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
    const kRight =
      (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) -
      (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);

    const moveForward = Math.max(-1, Math.min(1, kFwd + this.touchMoveY));
    const moveRight = Math.max(-1, Math.min(1, kRight + this.touchMoveX));
    const autoTouchSprint = this.touchMoveY > 0.82;

    const state: InputState = {
      moveForward,
      moveRight,
      lookDeltaX: this.lookX,
      lookDeltaY: this.lookY,
      jump: this.jumpQueued,
      sprint: this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || autoTouchSprint,
      crouch: this.keys.has('KeyC') || this.keys.has('ControlLeft') || this.touchCrouch,
      fire: this.mouseFire || this.touchFire,
      ads: this.mouseAds || this.touchAds,
      reload: this.reloadQueued,
      grenade: this.grenadeQueued,
      scoreboard: this.keys.has('Tab') || this.touchScoreboard,
      weaponSlotRequest: this.slotRequest,
      loadoutToggle: this.loadoutQueued
    };

    this.lookX = 0;
    this.lookY = 0;
    this.jumpQueued = false;
    this.reloadQueued = false;
    this.grenadeQueued = false;
    this.loadoutQueued = false;
    this.slotRequest = null;

    return state;
  }
}
