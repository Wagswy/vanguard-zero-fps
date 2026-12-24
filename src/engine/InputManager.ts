import { TouchLayoutPreset } from '../types';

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
  public isTabletDevice = false;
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

  // Touch state — tracked independently by touch.identifier so multi-touch NEVER conflicts
  private touchMoveX = 0;
  private touchMoveY = 0;
  private touchFireRight = false;
  private touchFireLeft = false;
  private touchAds = false;
  private touchCrouch = false;
  private touchScoreboard = false;

  private activeMoveTouchId: number | null = null;
  private activeAimTouchId: number | null = null;
  private activeFireTouchId: number | null = null;
  private activeLeftFireTouchId: number | null = null;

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
  private paused = false;

  // Cached touch UI elements for clean reset
  private joyBaseEl: HTMLElement | null = null;
  private joyKnobEl: HTMLElement | null = null;
  private sprintTagEl: HTMLElement | null = null;
  private fireBtnEl: HTMLElement | null = null;
  private leftFireBtnEl: HTMLElement | null = null;
  private adsBtnEl: HTMLElement | null = null;
  private crouchBtnEl: HTMLElement | null = null;
  private sbBtnEl: HTMLElement | null = null;

  constructor(canvas: HTMLCanvasElement, touchLayer: HTMLElement, onPauseToggle: () => void) {
    this.canvas = canvas;
    this.touchLayer = touchLayer;
    this.onPauseToggle = onPauseToggle;
    this.isTouchDevice =
      'ontouchstart' in window || navigator.maxTouchPoints > 0 || window.matchMedia('(pointer: coarse)').matches;

    this.updateDeviceClasses();
    window.addEventListener('resize', () => this.updateDeviceClasses());
    window.addEventListener('orientationchange', () => this.updateDeviceClasses());

    if (this.isTouchDevice) {
      this.buildTouchControls();
    }
    this.bindDesktop();
  }

  private updateDeviceClasses(): void {
    const shortSide = Math.min(window.innerWidth, window.innerHeight);
    const longSide = Math.max(window.innerWidth, window.innerHeight);
    this.isTabletDevice = this.isTouchDevice && (shortSide >= 560 || longSide >= 920);
    document.body.classList.toggle('touch-device', this.isTouchDevice);
    document.body.classList.toggle('tablet-device', this.isTabletDevice);
    document.body.classList.toggle('phone-device', this.isTouchDevice && !this.isTabletDevice);
    document.body.classList.toggle('portrait-mode', this.isTouchDevice && window.innerHeight > window.innerWidth);
  }

  public applyTouchConfig(layout: TouchLayoutPreset, buttonScale: number): void {
    this.touchLayer.classList.remove('layout-thumbs', 'layout-claw');
    this.touchLayer.classList.add(layout === 'claw' ? 'layout-claw' : 'layout-thumbs');
    const clamped = Math.max(0.8, Math.min(1.3, buttonScale || 1.0));
    this.touchLayer.style.setProperty('--tbtn-scale', clamped.toFixed(2));
  }

  public setMatchActive(active: boolean): void {
    this.active = active;
    if (!active) {
      this.paused = false;
      this.resetAllInputs();
    }
    this.syncTouchVisibility();
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.resetAllInputs();
    }
    this.syncTouchVisibility();
  }

  private syncTouchVisibility(): void {
    this.touchLayer.style.display = this.active && !this.paused && this.isTouchDevice ? 'block' : 'none';
  }

  public resetAllInputs(): void {
    this.keys.clear();
    this.mouseFire = false;
    this.mouseAds = false;
    this.lookX = 0;
    this.lookY = 0;
    this.jumpQueued = false;
    this.reloadQueued = false;
    this.grenadeQueued = false;
    this.loadoutQueued = false;
    this.slotRequest = null;

    this.touchMoveX = 0;
    this.touchMoveY = 0;
    this.touchFireRight = false;
    this.touchFireLeft = false;
    this.touchAds = false;
    this.touchCrouch = false;
    this.touchScoreboard = false;
    this.activeMoveTouchId = null;
    this.activeAimTouchId = null;
    this.activeFireTouchId = null;
    this.activeLeftFireTouchId = null;

    this.resetJoystickVisual();
    this.fireBtnEl?.classList.remove('active');
    this.leftFireBtnEl?.classList.remove('active');
    this.adsBtnEl?.classList.remove('active');
    this.crouchBtnEl?.classList.remove('active');
    this.sbBtnEl?.classList.remove('active');
  }

  private resetJoystickVisual(): void {
    if (!this.joyBaseEl || !this.joyKnobEl || !this.sprintTagEl) return;
    this.joyKnobEl.style.transform = 'translate(0px, 0px)';
    this.joyBaseEl.style.left = '';
    this.joyBaseEl.style.top = '';
    this.joyBaseEl.style.bottom = '';
    this.joyBaseEl.style.opacity = '0.45';
    this.joyBaseEl.classList.remove('sprinting');
    this.sprintTagEl.style.opacity = '0';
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

  public requestLoadoutToggle(): void {
    this.loadoutQueued = true;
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

  private getTouchLookGain(): number {
    // Normalize touch drag responsiveness across phones and wide tablets
    const refWidth = Math.max(480, Math.min(1280, window.innerWidth));
    return (1680 / refWidth);
  }

  private buildTouchControls(): void {
    this.touchLayer.classList.add('layout-thumbs');
    this.touchLayer.innerHTML = `
      <div class="touch-left-zone" id="touch-move-zone">
        <div class="touch-joystick-base" id="touch-joy-base">
          <div class="touch-sprint-tag" id="touch-sprint-tag">SPRINT</div>
          <div class="touch-joystick-knob" id="touch-joy-knob"></div>
        </div>
      </div>
      <div class="touch-right-zone" id="touch-aim-zone"></div>
      <div class="touch-buttons">
        <button type="button" class="tbtn tbtn-fire" id="tbtn-fire" aria-label="Fire and Aim">
          <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2" fill="currentColor"/>
            <line x1="12" y1="2" x2="12" y2="6"/><line x1="12" y1="18" x2="12" y2="22"/>
            <line x1="2" y1="12" x2="6" y2="12"/><line x1="18" y1="12" x2="22" y2="12"/>
          </svg>
          <span class="tbtn-sub">DRAG</span>
        </button>

        <button type="button" class="tbtn tbtn-fire-left" id="tbtn-fire-left" aria-label="Left Fire">
          <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.2" fill="currentColor"/>
          </svg>
        </button>

        <button type="button" class="tbtn tbtn-ads" id="tbtn-ads" aria-label="Aim Down Sights">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="12" cy="12" r="8"/><line x1="12" y1="4" x2="12" y2="8"/><line x1="12" y1="16" x2="12" y2="20"/>
            <line x1="4" y1="12" x2="8" y2="12"/><line x1="16" y1="12" x2="20" y2="12"/>
          </svg>
          <span class="tbtn-sub">ADS</span>
        </button>

        <button type="button" class="tbtn tbtn-jump" id="tbtn-jump" aria-label="Jump">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 19V5M5 12l7-7 7 7"/></svg>
        </button>

        <button type="button" class="tbtn tbtn-crouch" id="tbtn-crouch" aria-label="Crouch or Slide">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M4 17h16M7 13l5-5 5 5"/></svg>
          <span class="tbtn-sub">SLIDE</span>
        </button>

        <button type="button" class="tbtn tbtn-reload" id="tbtn-reload" aria-label="Reload">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M21 12a9 9 0 1 1-2.64-6.36L21 8"/><path d="M21 3v5h-5"/></svg>
        </button>

        <button type="button" class="tbtn tbtn-grenade" id="tbtn-grenade" aria-label="Frag Grenade">
          <span class="tbtn-txt">FRAG</span>
        </button>

        <button type="button" class="tbtn tbtn-swap" id="tbtn-swap" aria-label="Swap Weapon">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M7 16l-4-4 4-4M17 8l4 4-4 4M3 12h18"/></svg>
        </button>

        <button type="button" class="tbtn tbtn-util tbtn-sb" id="tbtn-sb" aria-label="Scoreboard">TAB</button>
        <button type="button" class="tbtn tbtn-util tbtn-fs" id="tbtn-fs" aria-label="Fullscreen">FS</button>
        <button type="button" class="tbtn tbtn-util tbtn-menu" id="tbtn-menu" aria-label="Pause Menu">II</button>
      </div>
    `;

    const moveZone = this.touchLayer.querySelector('#touch-move-zone') as HTMLElement;
    const aimZone = this.touchLayer.querySelector('#touch-aim-zone') as HTMLElement;
    this.joyBaseEl = this.touchLayer.querySelector('#touch-joy-base') as HTMLElement;
    this.joyKnobEl = this.touchLayer.querySelector('#touch-joy-knob') as HTMLElement;
    this.sprintTagEl = this.touchLayer.querySelector('#touch-sprint-tag') as HTMLElement;
    this.fireBtnEl = this.touchLayer.querySelector('#tbtn-fire') as HTMLElement;
    this.leftFireBtnEl = this.touchLayer.querySelector('#tbtn-fire-left') as HTMLElement;
    this.adsBtnEl = this.touchLayer.querySelector('#tbtn-ads') as HTMLElement;
    this.crouchBtnEl = this.touchLayer.querySelector('#tbtn-crouch') as HTMLElement;
    this.sbBtnEl = this.touchLayer.querySelector('#tbtn-sb') as HTMLElement;

    // 1. Floating Left Virtual Joystick (touchstart on moveZone)
    moveZone.addEventListener('touchstart', (e) => {
      e.preventDefault();
      if (this.activeMoveTouchId !== null) return;
      const t = e.changedTouches[0];
      this.activeMoveTouchId = t.identifier;
      this.joyOriginX = t.clientX;
      this.joyOriginY = t.clientY;
      if (this.joyBaseEl) {
        const half = this.joyBaseEl.offsetWidth / 2 || 58;
        this.joyBaseEl.style.bottom = 'auto';
        this.joyBaseEl.style.left = `${t.clientX - half}px`;
        this.joyBaseEl.style.top = `${t.clientY - half}px`;
        this.joyBaseEl.style.opacity = '0.95';
      }
    }, { passive: false });

    // 2. Right-half smooth touch-drag aim zone (touchstart on aimZone)
    aimZone.addEventListener('touchstart', (e) => {
      e.preventDefault();
      if (this.activeAimTouchId !== null) return;
      const t = e.changedTouches[0];
      this.activeAimTouchId = t.identifier;
      this.aimLastX = t.clientX;
      this.aimLastY = t.clientY;
    }, { passive: false });

    // 3. Primary Right Fire Button — seamless DRAG-TO-AIM while firing!
    this.fireBtnEl.addEventListener('touchstart', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const t = e.changedTouches[0];
      this.activeFireTouchId = t.identifier;
      this.fireLastX = t.clientX;
      this.fireLastY = t.clientY;
      this.touchFireRight = true;
      this.fireBtnEl?.classList.add('active');
    }, { passive: false });

    // 4. Secondary Left Fire Button — independent identifier for Claw / Left-Fire + Right-Aim!
    this.leftFireBtnEl.addEventListener('touchstart', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const t = e.changedTouches[0];
      this.activeLeftFireTouchId = t.identifier;
      this.touchFireLeft = true;
      this.leftFireBtnEl?.classList.add('active');
    }, { passive: false });

    // GLOBAL touchmove/touchend/touchcancel on window so dragging off ANY button NEVER breaks aiming or sticks firing!
    window.addEventListener('touchmove', (e) => {
      if (!this.active || this.paused) return;
      let handled = false;
      const gain = this.getTouchLookGain();

      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === this.activeMoveTouchId) {
          handled = true;
          const maxR = this.isTabletDevice ? 58 : 48;
          const dx = t.clientX - this.joyOriginX;
          const dy = t.clientY - this.joyOriginY;
          const dist = Math.hypot(dx, dy);
          const clamped = Math.min(maxR, dist);
          const ang = Math.atan2(dy, dx);
          const kx = Math.cos(ang) * clamped;
          const ky = Math.sin(ang) * clamped;
          if (this.joyKnobEl) {
            this.joyKnobEl.style.transform = `translate(${kx}px, ${ky}px)`;
          }
          this.touchMoveX = kx / maxR;
          this.touchMoveY = -ky / maxR;
          const sprinting = this.touchMoveY > 0.80;
          this.joyBaseEl?.classList.toggle('sprinting', sprinting);
          if (this.sprintTagEl) this.sprintTagEl.style.opacity = sprinting ? '1' : '0';
        } else if (t.identifier === this.activeAimTouchId) {
          handled = true;
          const dx = t.clientX - this.aimLastX;
          const dy = t.clientY - this.aimLastY;
          // Ignore extreme single-frame pointer jumps (palm rejection)
          if (Math.abs(dx) < 180 && Math.abs(dy) < 180) {
            this.lookX += dx * gain;
            this.lookY += dy * gain;
          }
          this.aimLastX = t.clientX;
          this.aimLastY = t.clientY;
        } else if (t.identifier === this.activeFireTouchId) {
          handled = true;
          const dx = t.clientX - this.fireLastX;
          const dy = t.clientY - this.fireLastY;
          // Dragging the Right Fire button smoothly steers the gun while shooting!
          if (Math.abs(dx) < 180 && Math.abs(dy) < 180) {
            this.lookX += dx * gain;
            this.lookY += dy * gain;
          }
          this.fireLastX = t.clientX;
          this.fireLastY = t.clientY;
        }
      }
      if (handled) e.preventDefault();
    }, { passive: false });

    const endTouch = (e: TouchEvent) => {
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === this.activeMoveTouchId) {
          this.activeMoveTouchId = null;
          this.touchMoveX = 0;
          this.touchMoveY = 0;
          this.resetJoystickVisual();
        }
        if (t.identifier === this.activeAimTouchId) {
          this.activeAimTouchId = null;
        }
        if (t.identifier === this.activeFireTouchId) {
          this.activeFireTouchId = null;
          this.touchFireRight = false;
          this.fireBtnEl?.classList.remove('active');
        }
        if (t.identifier === this.activeLeftFireTouchId) {
          this.activeLeftFireTouchId = null;
          this.touchFireLeft = false;
          this.leftFireBtnEl?.classList.remove('active');
        }
      }
    };
    window.addEventListener('touchend', endTouch, { passive: true });
    window.addEventListener('touchcancel', endTouch, { passive: true });

    // Action buttons (all stopPropagation so they never trigger aimZone)
    this.adsBtnEl.addEventListener('touchstart', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.touchAds = !this.touchAds;
      this.adsBtnEl?.classList.toggle('active', this.touchAds);
    }, { passive: false });

    this.crouchBtnEl.addEventListener('touchstart', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.touchCrouch = !this.touchCrouch;
      this.crouchBtnEl?.classList.toggle('active', this.touchCrouch);
    }, { passive: false });

    this.touchLayer.querySelector('#tbtn-jump')!.addEventListener('touchstart', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.jumpQueued = true;
      this.touchCrouch = false;
      this.crouchBtnEl?.classList.remove('active');
    }, { passive: false });

    this.touchLayer.querySelector('#tbtn-reload')!.addEventListener('touchstart', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.reloadQueued = true;
    }, { passive: false });

    this.touchLayer.querySelector('#tbtn-grenade')!.addEventListener('touchstart', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.grenadeQueued = true;
    }, { passive: false });

    this.touchLayer.querySelector('#tbtn-swap')!.addEventListener('touchstart', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.slotRequest = 99;
    }, { passive: false });

    this.sbBtnEl.addEventListener('touchstart', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.touchScoreboard = !this.touchScoreboard;
      this.sbBtnEl?.classList.toggle('active', this.touchScoreboard);
    }, { passive: false });

    this.touchLayer.querySelector('#tbtn-menu')!.addEventListener('touchstart', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.onPauseToggle();
    }, { passive: false });

    this.touchLayer.querySelector('#tbtn-fs')!.addEventListener('touchstart', (e) => {
      e.preventDefault();
      e.stopPropagation();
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
    const autoTouchSprint = this.touchMoveY > 0.80;

    const state: InputState = {
      moveForward,
      moveRight,
      lookDeltaX: this.lookX,
      lookDeltaY: this.lookY,
      jump: this.jumpQueued,
      sprint: this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || autoTouchSprint,
      crouch: this.keys.has('KeyC') || this.keys.has('ControlLeft') || this.touchCrouch,
      fire: this.mouseFire || this.touchFireRight || this.touchFireLeft,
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
