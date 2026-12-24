import {
  BotDifficulty,
  CrosshairStyle,
  GameSettings,
  MapId,
  MatchConfig,
  ModeId,
  PlayerState,
  QualityPreset,
  TouchLayoutPreset
} from '../types';
import { GameEngine } from '../engine/GameEngine';
import { MAP_LIST, MAPS } from '../maps/MapRegistry';
import { MODE_LIST, MODES } from '../modes/ModeManager';
import { ArmoryModal } from './ArmoryModal';
import { clearFirebaseConfig, getFirebaseConfig, saveFirebaseConfig } from '../network/firebaseConfig';

export class MenuUI {
  private root: HTMLElement;
  private engine: GameEngine;
  private armory = new ArmoryModal();
  private selectedMap: MapId = 'foundry';
  private selectedMode: ModeId = 'tdm';
  private pauseOverlay: HTMLElement | null = null;
  private voteTimerId: number | null = null;

  constructor(container: HTMLElement, engine: GameEngine) {
    this.root = container;
    this.engine = engine;
    this.renderMainMenu();
  }

  public renderMainMenu(): void {
    this.clearVoteTimer();
    this.root.innerHTML = '';

    const fbConfigured = this.engine.network.isConfigured();
    const isTouch = this.engine.input.isTouchDevice;
    const isTablet = this.engine.input.isTabletDevice;
    const deviceLabel = isTablet ? 'TABLET HUD' : isTouch ? 'MOBILE TOUCH' : 'DESKTOP';
    const layoutLabel = this.engine.settings.touchLayout === 'claw' ? '4-FINGER CLAW' : '2-THUMB';
    const screen = document.createElement('div');
    screen.className = 'menu-screen';
    screen.innerHTML = `
      <div class="menu-topbar">
        <div class="brand-lockup">
          <div class="brand-badge">V0</div>
          <div>
            <div class="brand-title">VANGUARD ZERO</div>
            <div class="brand-sub">TACTICAL 3D FPS // ${deviceLabel}</div>
          </div>
        </div>
        <div class="topbar-pills">
          <div class="status-pill"><strong>${this.engine.settings.playerName}</strong></div>
          ${isTouch ? `<button type="button" class="status-pill pill-btn" id="btn-layout-pill">HUD <strong>${layoutLabel}</strong></button>` : ''}
          ${isTouch ? `<button type="button" class="status-pill pill-btn" id="btn-fs-pill"><strong>FULLSCREEN</strong></button>` : ''}
          <div class="status-pill">GFX <strong>${this.engine.settings.quality.toUpperCase()}</strong></div>
          <div class="status-pill ${fbConfigured ? 'online' : ''}" id="btn-fb-pill" style="cursor:pointer;">
            <strong>${fbConfigured ? 'ONLINE LIVE' : 'CONNECT FIREBASE'}</strong>
          </div>
        </div>
      </div>

      <div class="menu-body">
        <div class="menu-left">
          <button class="nav-btn primary" id="btn-quickplay">
            <span>QUICK PLAY</span>
            <span class="sub">${MAPS[this.selectedMap].name.toUpperCase()} · ${MODES[this.selectedMode].shortName}</span>
          </button>

          <div class="menu-action-grid">
            <button class="nav-btn" id="btn-solo">
              <span>SOLO BOTS</span>
              <span class="sub">INSTANT MATCH</span>
            </button>
            <button class="nav-btn" id="btn-armory">
              <span>ARMORY</span>
              <span class="sub">3D LOADOUT</span>
            </button>
            <button class="nav-btn" id="btn-custom">
              <span>CUSTOM ROOM</span>
              <span class="sub">HOST / CODE</span>
            </button>
            <button class="nav-btn" id="btn-browser">
              <span>JOIN ROOM</span>
              <span class="sub">LOBBY BROWSER</span>
            </button>
          </div>

          <button class="nav-btn" id="btn-settings">
            <span>SETTINGS</span>
            <span class="sub">GFX · CONTROLS · AUDIO</span>
          </button>
        </div>

        <div class="menu-right">
          <div class="section-label">GAME MODE</div>
          <div class="mode-pills">
            ${MODE_LIST.map(
              (m) => `<button class="mode-pill ${m.id === this.selectedMode ? 'active' : ''}" data-mode="${m.id}">${m.shortName}</button>`
            ).join('')}
          </div>

          <div class="section-label" style="margin-top:4px;">ARENA</div>
          <div class="map-preview-cards">
            ${MAP_LIST.map(
              (m) => `
              <div class="map-chip ${m.id === this.selectedMap ? 'active' : ''}" data-map="${m.id}">
                <div class="map-chip-top">
                  <span>${m.name.toUpperCase()}</span>
                  <span class="map-chip-tag" style="color:${m.accentHex};">${m.themeTag}</span>
                </div>
                <div class="map-chip-sub">${m.subtitle}</div>
              </div>`
            ).join('')}
          </div>
        </div>
      </div>

      <div class="menu-footer">
        <div>${
          isTouch
            ? 'DRAG RIGHT FIRE TO AIM WHILE SHOOTING · LEFT STICK AUTO-SPRINT · SWITCH 2-THUMB / 4-FINGER CLAW'
            : 'WASD MOVE · SHIFT+C SLIDE · RMB ADS · G FRAG · 1-3 SWAP · TAB SCOREBOARD'
        }</div>
        <div>PROCEDURAL PBR · WEBRTC + FIREBASE</div>
      </div>
    `;

    this.root.appendChild(screen);

    screen.querySelectorAll('.mode-pill').forEach((el) => {
      el.addEventListener('click', () => {
        this.engine.sound.unlock();
        this.engine.sound.playUiClick();
        this.selectedMode = (el as HTMLElement).dataset.mode as ModeId;
        this.renderMainMenu();
      });
    });

    screen.querySelectorAll('.map-chip').forEach((el) => {
      el.addEventListener('click', () => {
        this.engine.sound.unlock();
        this.engine.sound.playUiClick();
        const mid = (el as HTMLElement).dataset.map as MapId;
        this.selectedMap = mid;
        this.engine.loadMap(mid);
        this.renderMainMenu();
      });
    });

    screen.querySelector('#btn-quickplay')!.addEventListener('click', () => this.launchQuickMatch(false));
    screen.querySelector('#btn-solo')!.addEventListener('click', () => this.launchQuickMatch(true));
    screen.querySelector('#btn-custom')!.addEventListener('click', () => this.openCustomRoomModal());
    screen.querySelector('#btn-browser')!.addEventListener('click', () => this.openRoomBrowserModal());
    screen.querySelector('#btn-armory')!.addEventListener('click', () => {
      this.armory.open(this.root, this.engine.loadout, (l) => this.engine.setLoadout(l), () => {});
    });
    screen.querySelector('#btn-settings')!.addEventListener('click', () => this.openSettingsModal());
    screen.querySelector('#btn-fb-pill')!.addEventListener('click', () => this.openFirebaseModal());
    screen.querySelector('#btn-layout-pill')?.addEventListener('click', () => {
      this.engine.sound.unlock();
      this.engine.sound.playUiClick();
      const nextLayout: TouchLayoutPreset = this.engine.settings.touchLayout === 'claw' ? 'thumbs' : 'claw';
      this.engine.applySettings({ ...this.engine.settings, touchLayout: nextLayout });
      this.renderMainMenu();
    });
    screen.querySelector('#btn-fs-pill')?.addEventListener('click', () => {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen?.().catch(() => {});
      } else {
        document.exitFullscreen?.().catch(() => {});
      }
    });
  }

  private launchQuickMatch(offlineSolo: boolean): void {
    const mode = MODES[this.selectedMode];
    const cfg: MatchConfig = {
      roomCode: this.engine.network.generateRoomCode(),
      roomName: `${this.engine.settings.playerName}'s Match`,
      mapId: this.selectedMap,
      modeId: this.selectedMode,
      scoreLimit: mode.defaultScoreLimit,
      timeLimitSec: mode.defaultTimeLimitSec,
      maxPlayers: 8,
      botAutoFill: true,
      botDifficulty: 'medium',
      isPublic: !offlineSolo,
      isOfflineSolo: offlineSolo,
      hostId: this.engine.localPlayerId
    };
    this.root.innerHTML = '';
    this.engine.startMatch(cfg);
  }

  private openCustomRoomModal(): void {
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    const roomCode = this.engine.network.generateRoomCode();

    backdrop.innerHTML = `
      <div class="modal-card">
        <div class="modal-header">
          <div class="modal-title">CREATE CUSTOM MATCH</div>
          <button class="btn" id="cm-close">CLOSE</button>
        </div>
        <div class="form-grid">
          <div class="field">
            <label>Room Name</label>
            <input id="cm-name" value="${this.engine.settings.playerName}'s Lobby" />
          </div>
          <div class="field">
            <label>5-Char Join Code</label>
            <input id="cm-code" value="${roomCode}" readonly />
          </div>
          <div class="field">
            <label>Arena Map</label>
            <select id="cm-map">
              ${MAP_LIST.map((m) => `<option value="${m.id}" ${m.id === this.selectedMap ? 'selected' : ''}>${m.name} (${m.themeTag})</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label>Game Mode</label>
            <select id="cm-mode">
              ${MODE_LIST.map((m) => `<option value="${m.id}" ${m.id === this.selectedMode ? 'selected' : ''}>${m.name}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label>Score Limit</label>
            <input id="cm-score" type="number" min="5" max="300" value="${MODES[this.selectedMode].defaultScoreLimit}" />
          </div>
          <div class="field">
            <label>Time Limit (Minutes)</label>
            <input id="cm-time" type="number" min="2" max="20" value="7" />
          </div>
          <div class="field">
            <label>Max Players</label>
            <select id="cm-max">
              <option value="4">4 Players</option>
              <option value="6">6 Players</option>
              <option value="8" selected>8 Players</option>
              <option value="12">12 Players</option>
            </select>
          </div>
          <div class="field">
            <label>Bot Auto-Fill</label>
            <select id="cm-bots">
              <option value="yes" selected>Enabled (Fill Empty Slots)</option>
              <option value="no">Disabled</option>
            </select>
          </div>
          <div class="field">
            <label>Bot Difficulty</label>
            <select id="cm-diff">
              <option value="easy">Easy</option>
              <option value="medium" selected>Medium</option>
              <option value="hard">Hard</option>
            </select>
          </div>
          <div class="field">
            <label>Lobby Visibility</label>
            <select id="cm-pub">
              <option value="public" selected>Public (Listed in Browser)</option>
              <option value="private">Private (Join by Code Only)</option>
            </select>
          </div>
        </div>
        <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:18px;">
          <button class="btn primary" id="cm-launch">DEPLOY TO ARENA</button>
        </div>
      </div>
    `;
    this.root.appendChild(backdrop);

    const modeSelect = backdrop.querySelector('#cm-mode') as HTMLSelectElement;
    const scoreInput = backdrop.querySelector('#cm-score') as HTMLInputElement;
    modeSelect.addEventListener('change', () => {
      const m = MODES[modeSelect.value as ModeId];
      scoreInput.value = String(m.defaultScoreLimit);
    });

    backdrop.querySelector('#cm-close')!.addEventListener('click', () => backdrop.remove());
    backdrop.querySelector('#cm-launch')!.addEventListener('click', () => {
      const mapId = (backdrop.querySelector('#cm-map') as HTMLSelectElement).value as MapId;
      const modeId = modeSelect.value as ModeId;
      this.selectedMap = mapId;
      this.selectedMode = modeId;

      const cfg: MatchConfig = {
        roomCode,
        roomName: (backdrop.querySelector('#cm-name') as HTMLInputElement).value || `Room ${roomCode}`,
        mapId,
        modeId,
        scoreLimit: Math.max(5, Number(scoreInput.value) || 40),
        timeLimitSec: Math.max(120, (Number((backdrop.querySelector('#cm-time') as HTMLInputElement).value) || 7) * 60),
        maxPlayers: Number((backdrop.querySelector('#cm-max') as HTMLSelectElement).value) || 8,
        botAutoFill: (backdrop.querySelector('#cm-bots') as HTMLSelectElement).value === 'yes',
        botDifficulty: (backdrop.querySelector('#cm-diff') as HTMLSelectElement).value as BotDifficulty,
        isPublic: (backdrop.querySelector('#cm-pub') as HTMLSelectElement).value === 'public',
        isOfflineSolo: false,
        hostId: this.engine.localPlayerId
      };
      this.root.innerHTML = '';
      this.engine.startMatch(cfg);
    });
  }

  private async openRoomBrowserModal(): Promise<void> {
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    const configured = this.engine.network.isConfigured();

    backdrop.innerHTML = `
      <div class="modal-card">
        <div class="modal-header">
          <div class="modal-title">ONLINE ROOM BROWSER</div>
          <div style="display:flex;gap:8px;">
            <button class="btn" id="rb-fb">FIREBASE</button>
            <button class="btn" id="rb-close">CLOSE</button>
          </div>
        </div>

        <div style="display:flex;gap:10px;margin-bottom:14px;">
          <input id="rb-code-input" placeholder="5-Char Room Code (e.g. K7M2P)" maxlength="5"
            style="flex:1;background:rgba(5,9,18,0.85);border:1px solid var(--panel-border);border-radius:9px;padding:10px 12px;color:#fff;font-family:var(--font-mono);text-transform:uppercase;" />
          <button class="btn primary" id="rb-join-code">JOIN</button>
        </div>

        <div id="rb-list" style="font-family:var(--font-mono);font-size:12px;color:var(--text-dim);">
          ${configured ? 'Scanning live Firebase lobbies...' : 'Connect Firebase to unlock live cross-browser lobbies.'}
        </div>
      </div>
    `;
    this.root.appendChild(backdrop);

    backdrop.querySelector('#rb-close')!.addEventListener('click', () => backdrop.remove());
    backdrop.querySelector('#rb-fb')!.addEventListener('click', () => {
      backdrop.remove();
      this.openFirebaseModal();
    });

    const joinByCode = async (code: string) => {
      if (!configured) {
        this.openFirebaseModal();
        return;
      }
      const dummyLocal: PlayerState = {
        id: this.engine.localPlayerId,
        name: this.engine.settings.playerName,
        team: 'alpha',
        isBot: false,
        isLocal: true,
        x: 0, y: 0, z: 0, yaw: 0, pitch: 0, vx: 0, vy: 0, vz: 0,
        crouching: false, sprinting: false, alive: true, hp: 100, maxHp: 100,
        weaponId: this.engine.loadout.primary, camoId: this.engine.loadout.camo,
        kills: 0, deaths: 0, assists: 0, score: 0, streak: 0, gunGameLevel: 0,
        respawnTimer: 0, lastFireTime: 0, shotsFired: 0, shotsHit: 0
      };
      const cfg = await this.engine.network.joinRoom(code, dummyLocal);
      if (cfg) {
        this.root.innerHTML = '';
        this.engine.startMatch(cfg);
      } else {
        (backdrop.querySelector('#rb-list') as HTMLElement).textContent = `Room "${code.toUpperCase()}" not found.`;
      }
    };

    backdrop.querySelector('#rb-join-code')!.addEventListener('click', () => {
      const code = (backdrop.querySelector('#rb-code-input') as HTMLInputElement).value.trim();
      if (code.length >= 4) joinByCode(code);
    });

    if (configured) {
      const rooms = await this.engine.network.listPublicRooms();
      const listEl = backdrop.querySelector('#rb-list') as HTMLElement;
      if (rooms.length === 0) {
        listEl.textContent = 'No active public rooms yet. Create a Custom Room to host!';
      } else {
        listEl.innerHTML = rooms
          .map(
            (r) => `<div class="weapon-item" data-code="${r.code}" style="margin-bottom:8px;">
              <div>
                <strong style="color:#fff;">${r.name}</strong>
                <div style="font-size:11px;color:var(--text-dim);">${MAPS[r.mapId].name} · ${MODES[r.modeId].name} · ${r.code}</div>
              </div>
              <button class="btn primary">JOIN (${r.playerCount}/${r.maxPlayers})</button>
            </div>`
          )
          .join('');
        listEl.querySelectorAll('.weapon-item').forEach((el) => {
          el.addEventListener('click', () => joinByCode((el as HTMLElement).dataset.code!));
        });
      }
    }
  }

  private openSettingsModal(): void {
    const s: GameSettings = { ...this.engine.settings };
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    backdrop.innerHTML = `
      <div class="modal-card">
        <div class="modal-header">
          <div class="modal-title">SETTINGS</div>
          <button class="btn" id="set-close">CLOSE</button>
        </div>
        <div class="form-grid">
          <div class="field">
            <label>Operator Callsign</label>
            <input id="set-name" maxlength="16" value="${s.playerName}" />
          </div>
          <div class="field">
            <label>Graphics Quality</label>
            <select id="set-quality">
              <option value="low" ${s.quality === 'low' ? 'selected' : ''}>Low (Max FPS)</option>
              <option value="medium" ${s.quality === 'medium' ? 'selected' : ''}>Medium (Mobile/Balanced)</option>
              <option value="high" ${s.quality === 'high' ? 'selected' : ''}>High (2K Shadows + Bloom)</option>
            </select>
          </div>
          <div class="field">
            <label>Field of View: <span id="fov-val">${s.fov}°</span></label>
            <input id="set-fov" type="range" min="65" max="110" value="${s.fov}" />
          </div>
          <div class="field">
            <label>Look Sensitivity: <span id="sens-val">${s.sensitivity.toFixed(1)}</span></label>
            <input id="set-sens" type="range" min="0.3" max="2.5" step="0.1" value="${s.sensitivity}" />
          </div>
          <div class="field">
            <label>ADS Aim Sensitivity: <span id="adssens-val">${(s.adsSensitivity || 0.72).toFixed(2)}</span></label>
            <input id="set-adssens" type="range" min="0.3" max="1.4" step="0.05" value="${s.adsSensitivity || 0.72}" />
          </div>
          <div class="field">
            <label>Tablet / Mobile Control Layout</label>
            <select id="set-layout">
              <option value="thumbs" ${s.touchLayout === 'thumbs' ? 'selected' : ''}>2-Thumb Standard (Drag-to-Aim Fire)</option>
              <option value="claw" ${s.touchLayout === 'claw' ? 'selected' : ''}>4-Finger Claw (Tablet Pro)</option>
            </select>
          </div>
          <div class="field">
            <label>Touch Button Size: <span id="bscale-val">${Math.round((s.buttonScale || 1) * 100)}%</span></label>
            <input id="set-bscale" type="range" min="0.8" max="1.3" step="0.05" value="${s.buttonScale || 1.0}" />
          </div>
          <div class="field">
            <label>Crosshair Style</label>
            <select id="set-ch">
              <option value="dynamic" ${s.crosshair === 'dynamic' ? 'selected' : ''}>Dynamic Spread</option>
              <option value="tactical" ${s.crosshair === 'tactical' ? 'selected' : ''}>Tactical Wide</option>
              <option value="cross" ${s.crosshair === 'cross' ? 'selected' : ''}>Static Cross</option>
              <option value="dot" ${s.crosshair === 'dot' ? 'selected' : ''}>Precision Dot</option>
            </select>
          </div>
          <div class="field">
            <label>Master Volume: <span id="vol-val">${Math.round(s.masterVolume * 100)}%</span></label>
            <input id="set-vol" type="range" min="0" max="1" step="0.05" value="${s.masterVolume}" />
          </div>
          <div class="field">
            <label>Mobile Auto-Fire (On Target)</label>
            <select id="set-autofire">
              <option value="on" ${s.autoFire ? 'selected' : ''}>Enabled (COD Mobile Style)</option>
              <option value="off" ${!s.autoFire ? 'selected' : ''}>Manual Fire Only</option>
            </select>
          </div>
          <div class="field">
            <label>Touch Aim Assist</label>
            <select id="set-aimassist">
              <option value="on" ${s.aimAssist ? 'selected' : ''}>Enabled (Recommended)</option>
              <option value="off" ${!s.aimAssist ? 'selected' : ''}>Off</option>
            </select>
          </div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-top:18px;">
          <button class="btn" id="set-fb">FIREBASE CONFIG</button>
          <button class="btn primary" id="set-save">APPLY SETTINGS</button>
        </div>
      </div>
    `;
    this.root.appendChild(backdrop);

    const fovIn = backdrop.querySelector('#set-fov') as HTMLInputElement;
    const sensIn = backdrop.querySelector('#set-sens') as HTMLInputElement;
    const adsSensIn = backdrop.querySelector('#set-adssens') as HTMLInputElement;
    const bscaleIn = backdrop.querySelector('#set-bscale') as HTMLInputElement;
    const volIn = backdrop.querySelector('#set-vol') as HTMLInputElement;
    fovIn.addEventListener('input', () => ((backdrop.querySelector('#fov-val') as HTMLElement).textContent = `${fovIn.value}°`));
    sensIn.addEventListener('input', () => ((backdrop.querySelector('#sens-val') as HTMLElement).textContent = Number(sensIn.value).toFixed(1)));
    adsSensIn.addEventListener('input', () => ((backdrop.querySelector('#adssens-val') as HTMLElement).textContent = Number(adsSensIn.value).toFixed(2)));
    bscaleIn.addEventListener('input', () => ((backdrop.querySelector('#bscale-val') as HTMLElement).textContent = `${Math.round(Number(bscaleIn.value) * 100)}%`));
    volIn.addEventListener('input', () => ((backdrop.querySelector('#vol-val') as HTMLElement).textContent = `${Math.round(Number(volIn.value) * 100)}%`));

    backdrop.querySelector('#set-close')!.addEventListener('click', () => backdrop.remove());
    backdrop.querySelector('#set-fb')!.addEventListener('click', () => {
      backdrop.remove();
      this.openFirebaseModal();
    });
    backdrop.querySelector('#set-save')!.addEventListener('click', () => {
      this.engine.applySettings({
        ...s,
        playerName: ((backdrop.querySelector('#set-name') as HTMLInputElement).value.trim() || 'VANGUARD').toUpperCase(),
        quality: (backdrop.querySelector('#set-quality') as HTMLSelectElement).value as QualityPreset,
        fov: Number(fovIn.value),
        sensitivity: Number(sensIn.value),
        adsSensitivity: Number(adsSensIn.value),
        crosshair: (backdrop.querySelector('#set-ch') as HTMLSelectElement).value as CrosshairStyle,
        masterVolume: Number(volIn.value),
        autoFire: (backdrop.querySelector('#set-autofire') as HTMLSelectElement).value === 'on',
        aimAssist: (backdrop.querySelector('#set-aimassist') as HTMLSelectElement).value === 'on',
        touchLayout: (backdrop.querySelector('#set-layout') as HTMLSelectElement).value as TouchLayoutPreset,
        buttonScale: Number(bscaleIn.value)
      });
      backdrop.remove();
      if (!this.engine.inMatch) this.renderMainMenu();
    });
  }

  private openFirebaseModal(): void {
    const existing = getFirebaseConfig();
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    backdrop.innerHTML = `
      <div class="modal-card">
        <div class="modal-header">
          <div class="modal-title">CONNECT FIREBASE MULTIPLAYER</div>
          <button class="btn" id="fb-close">CLOSE</button>
        </div>
        <p style="font-size:12px;color:var(--text-dim);margin-bottom:12px;line-height:1.5;">
          Firebase Realtime Database is pre-wired. You can override it below with another project's config JSON at any time without rebuilding.
        </p>
        <div class="field">
          <label>Firebase Config JSON</label>
          <textarea id="fb-json" rows="7">${existing ? JSON.stringify(existing, null, 2) : ''}</textarea>
        </div>
        <div id="fb-msg" style="font-size:11px;font-family:var(--font-mono);color:var(--amber);margin-top:8px;"></div>
        <div style="display:flex;justify-content:space-between;margin-top:14px;">
          <button class="btn danger" id="fb-clear">RESET TO DEFAULT</button>
          <button class="btn primary" id="fb-save">SAVE & CONNECT</button>
        </div>
      </div>
    `;
    this.root.appendChild(backdrop);

    backdrop.querySelector('#fb-close')!.addEventListener('click', () => backdrop.remove());
    backdrop.querySelector('#fb-clear')!.addEventListener('click', () => {
      clearFirebaseConfig();
      this.engine.network.initFromSavedConfig();
      backdrop.remove();
      if (!this.engine.inMatch) this.renderMainMenu();
    });
    backdrop.querySelector('#fb-save')!.addEventListener('click', () => {
      const raw = (backdrop.querySelector('#fb-json') as HTMLTextAreaElement).value.trim();
      const msg = backdrop.querySelector('#fb-msg') as HTMLElement;
      try {
        const parsed = JSON.parse(raw);
        if (!parsed.apiKey || !parsed.databaseURL || !parsed.projectId) {
          msg.textContent = 'Missing apiKey, databaseURL, or projectId.';
          return;
        }
        saveFirebaseConfig(parsed);
        if (this.engine.network.connectFirebase(parsed)) {
          backdrop.remove();
          if (!this.engine.inMatch) this.renderMainMenu();
        } else {
          msg.textContent = 'Could not initialize Firebase with those values.';
        }
      } catch {
        msg.textContent = 'Invalid JSON format.';
      }
    });
  }

  public showPauseOverlay(show: boolean): void {
    if (this.pauseOverlay) {
      this.pauseOverlay.remove();
      this.pauseOverlay = null;
    }
    if (!show) return;

    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    backdrop.innerHTML = `
      <div class="modal-card" style="width:min(420px,92vw);text-align:center;">
        <div class="modal-title" style="margin-bottom:16px;">MATCH PAUSED</div>
        <div style="display:flex;flex-direction:column;gap:10px;">
          <button class="btn primary" id="p-resume">RESUME MATCH</button>
          <button class="btn" id="p-loadout">CHANGE LOADOUT / CAMO</button>
          ${this.engine.input.isTouchDevice ? `<button class="btn" id="p-layout">TOUCH HUD: ${this.engine.settings.touchLayout === 'claw' ? '4-FINGER CLAW' : '2-THUMB'}</button>` : ''}
          <button class="btn" id="p-settings">SETTINGS</button>
          <button class="btn danger" id="p-leave">EXIT TO MAIN MENU</button>
        </div>
      </div>
    `;
    this.root.appendChild(backdrop);
    this.pauseOverlay = backdrop;

    backdrop.querySelector('#p-resume')!.addEventListener('click', () => this.engine.setPaused(false));
    backdrop.querySelector('#p-loadout')!.addEventListener('click', () => {
      this.armory.open(this.root, this.engine.loadout, (l) => this.engine.setLoadout(l), () => {});
    });
    backdrop.querySelector('#p-layout')?.addEventListener('click', () => {
      const nextLayout: TouchLayoutPreset = this.engine.settings.touchLayout === 'claw' ? 'thumbs' : 'claw';
      this.engine.applySettings({ ...this.engine.settings, touchLayout: nextLayout });
      this.showPauseOverlay(true);
    });
    backdrop.querySelector('#p-settings')!.addEventListener('click', () => this.openSettingsModal());
    backdrop.querySelector('#p-leave')!.addEventListener('click', () => {
      this.engine.leaveMatch();
      this.renderMainMenu();
    });
  }

  public openQuickLoadout(): void {
    this.engine.setPaused(true);
    this.armory.open(
      this.root,
      this.engine.loadout,
      (l) => this.engine.setLoadout(l),
      () => this.engine.setPaused(false)
    );
  }

  public showPostMatch(
    winnerLabel: string,
    players: PlayerState[],
    currentMap: MapId,
    currentMode: ModeId
  ): void {
    this.clearVoteTimer();
    const sorted = [...players].sort((a, b) => b.score - a.score || b.kills - a.kills);
    const mvp = sorted[0];
    const mvpAcc = mvp && mvp.shotsFired > 0 ? Math.round((mvp.shotsHit / mvp.shotsFired) * 100) : 42;

    const options: Array<{ mapId: MapId; modeId: ModeId; votes: number }> = [
      { mapId: 'foundry', modeId: currentMode === 'tdm' ? 'domination' : 'tdm', votes: 1 },
      { mapId: 'neon_district', modeId: currentMode === 'ffa' ? 'gungame' : 'ffa', votes: 1 },
      { mapId: 'desert_outpost', modeId: currentMode === 'domination' ? 'tdm' : 'domination', votes: 0 }
    ];
    let votedIdx = -1;
    let countdown = 14;

    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    this.root.innerHTML = '';
    this.root.appendChild(backdrop);

    const render = () => {
      backdrop.innerHTML = `
        <div class="modal-card">
          <div style="text-align:center;margin-bottom:16px;">
            <div style="font-size:11px;font-family:var(--font-mono);color:var(--cyan);letter-spacing:0.2em;">MATCH COMPLETE</div>
            <div style="font-size:26px;font-weight:900;letter-spacing:0.1em;margin-top:4px;">${winnerLabel}</div>
            ${mvp ? `<div style="margin-top:6px;font-size:12px;color:var(--amber);font-family:var(--font-mono);">MVP: ${mvp.name} · ${mvp.kills}K / ${mvp.deaths}D · ${mvpAcc}% ACC · ${mvp.score} PTS</div>` : ''}
          </div>

          <table class="sb-table" style="margin-bottom:16px;">
            <thead><tr><th>OPERATOR</th><th>TEAM</th><th>K</th><th>D</th><th>K/D</th><th>SCORE</th></tr></thead>
            <tbody>
              ${sorted
                .slice(0, 8)
                .map((p) => {
                  const kd = p.deaths === 0 ? p.kills.toFixed(1) : (p.kills / p.deaths).toFixed(2);
                  return `<tr class="${p.isLocal ? 'local-row' : ''}">
                    <td>${p.name}</td>
                    <td style="text-transform:uppercase;">${p.team}</td>
                    <td>${p.kills}</td>
                    <td>${p.deaths}</td>
                    <td>${kd}</td>
                    <td>${p.score}</td>
                  </tr>`;
                })
                .join('')}
            </tbody>
          </table>

          <div style="font-size:10px;font-family:var(--font-mono);color:var(--text-dim);letter-spacing:0.12em;margin-bottom:8px;">
            VOTE NEXT ARENA & MODE · NEXT ROUND IN <strong id="vote-cd" style="color:var(--cyan);">${countdown}s</strong>
          </div>
          <div class="form-grid" style="margin-bottom:14px;">
            ${options
              .map(
                (o, idx) => `<div class="map-chip ${votedIdx === idx ? 'active' : ''}" data-vidx="${idx}">
                  <div class="map-chip-top">
                    <span>${MAPS[o.mapId].name.toUpperCase()}</span>
                    <span class="map-chip-tag">${o.votes} VOTES</span>
                  </div>
                  <div class="map-chip-sub">${MODES[o.modeId].name}</div>
                </div>`
              )
              .join('')}
          </div>

          <div style="display:flex;justify-content:space-between;gap:10px;">
            <button class="btn" id="pm-menu">MENU</button>
            <button class="btn primary" id="pm-next">NEXT ROUND NOW</button>
          </div>
        </div>
      `;

      backdrop.querySelectorAll('[data-vidx]').forEach((el) => {
        el.addEventListener('click', () => {
          const idx = Number((el as HTMLElement).dataset.vidx);
          if (votedIdx !== -1) options[votedIdx].votes--;
          votedIdx = idx;
          options[idx].votes++;
          render();
        });
      });

      const launchNext = () => {
        this.clearVoteTimer();
        const winnerOpt = [...options].sort((a, b) => b.votes - a.votes)[0] || { mapId: currentMap, modeId: currentMode };
        this.selectedMap = winnerOpt.mapId;
        this.selectedMode = winnerOpt.modeId;
        this.launchQuickMatch(false);
      };

      backdrop.querySelector('#pm-next')!.addEventListener('click', launchNext);
      backdrop.querySelector('#pm-menu')!.addEventListener('click', () => {
        this.clearVoteTimer();
        this.engine.leaveMatch();
        this.renderMainMenu();
      });
    };

    render();
    this.voteTimerId = window.setInterval(() => {
      countdown--;
      const cdEl = backdrop.querySelector('#vote-cd');
      if (cdEl) cdEl.textContent = `${countdown}s`;
      if (countdown <= 0) {
        this.clearVoteTimer();
        const winnerOpt = [...options].sort((a, b) => b.votes - a.votes)[0];
        this.selectedMap = winnerOpt.mapId;
        this.selectedMode = winnerOpt.modeId;
        this.launchQuickMatch(false);
      }
    }, 1000);
  }

  private clearVoteTimer(): void {
    if (this.voteTimerId !== null) {
      window.clearInterval(this.voteTimerId);
      this.voteTimerId = null;
    }
  }
}
