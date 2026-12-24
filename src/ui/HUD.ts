import { CrosshairStyle, HudSnapshot, MedalEvent } from '../types';
import { MODES } from '../modes/ModeManager';
import { MAPS } from '../maps/MapRegistry';

export class HUD {
  private root: HTMLElement;
  private radarCanvas!: HTMLCanvasElement;
  private radarCtx!: CanvasRenderingContext2D;
  private hitTimer: number | null = null;
  private dmgTimer: number | null = null;
  private medalTimer: number | null = null;
  private crosshairStyle: CrosshairStyle = 'dynamic';
  public onLoadoutClick: (() => void) | null = null;

  constructor(container: HTMLElement) {
    this.root = container;
    this.root.style.display = 'none';
    this.root.innerHTML = `
      <div class="damage-vignette" id="hud-vignette"></div>
      <div class="damage-arc" id="hud-dmg-arc"></div>
      <div class="sniper-scope" id="hud-scope"></div>

      <div class="hud-radar"><canvas id="hud-radar-canvas" width="136" height="136"></canvas></div>
      <div class="hud-meta-top" id="hud-meta"></div>

      <div class="hud-top-bar">
        <span class="score-alpha" id="hud-alpha">0</span>
        <span class="match-timer" id="hud-timer">07:00</span>
        <span class="score-bravo" id="hud-bravo">0</span>
      </div>

      <div class="dom-zones" id="hud-zones"></div>
      <div class="dom-cap-bar" id="hud-cap-bar" style="display:none;">
        <div class="dom-cap-label" id="hud-cap-label">CAPTURING ZONE A</div>
        <div class="dom-cap-track"><div class="dom-cap-fill" id="hud-cap-fill"></div></div>
      </div>

      <div class="hud-killfeed" id="hud-killfeed"></div>

      <div class="medal-banner" id="hud-medal">
        <div class="medal-title" id="hud-medal-title"></div>
        <div class="medal-sub" id="hud-medal-sub"></div>
      </div>

      <div class="crosshair" id="hud-crosshair">
        <div class="ch-line" id="ch-top"></div>
        <div class="ch-line" id="ch-bot"></div>
        <div class="ch-line" id="ch-left"></div>
        <div class="ch-line" id="ch-right"></div>
        <div class="ch-dot" id="ch-dot"></div>
      </div>

      <div class="hitmarker" id="hud-hitmarker"></div>

      <div class="respawn-banner" id="hud-lock-hint" style="display:none;border-color:var(--cyan);top:68%;">
        <div style="font-size:13px;font-weight:900;color:var(--cyan);letter-spacing:0.12em;">CLICK ANYWHERE TO LOCK MOUSE & ENGAGE</div>
        <div style="font-size:11px;color:var(--text-dim);margin-top:4px;">SHIFT+C TO SLIDE · G FRAG · R RELOAD · TAB SCOREBOARD</div>
      </div>

      <div class="respawn-banner" id="hud-respawn" style="display:none;">
        <div style="font-size:15px;font-weight:900;color:var(--red);">ELIMINATED</div>
        <div id="hud-respawn-sub" style="font-size:12px;margin-top:4px;"></div>
        <button type="button" class="btn primary" id="hud-respawn-loadout" style="margin-top:10px;pointer-events:auto;">CHANGE LOADOUT</button>
      </div>

      <div class="hud-bottom-left">
        <div class="hud-label-sm">HP</div>
        <div class="hp-num" id="hud-hp">100</div>
        <div class="hp-bar"><div class="hp-fill" id="hud-hp-fill" style="width:100%"></div></div>
      </div>

      <div class="hud-bottom-right">
        <div class="weapon-name-hud" id="hud-weapon">VX-47 CARBINE</div>
        <div class="ammo-readout"><span id="hud-mag">30</span> <span class="ammo-reserve">/ <span id="hud-res">150</span></span></div>
        <div class="frag-row" id="hud-frag">[G] FRAG x2 &nbsp;|&nbsp; [B] LOADOUT</div>
      </div>

      <div class="scoreboard-overlay" id="hud-scoreboard" style="display:none"></div>
    `;

    this.radarCanvas = this.root.querySelector('#hud-radar-canvas') as HTMLCanvasElement;
    this.radarCtx = this.radarCanvas.getContext('2d')!;

    this.root.querySelector('#hud-respawn-loadout')!.addEventListener('click', () => {
      this.onLoadoutClick?.();
    });
  }

  public setVisible(visible: boolean): void {
    this.root.style.display = visible ? 'block' : 'none';
  }

  public setCrosshairStyle(style: CrosshairStyle): void {
    this.crosshairStyle = style;
  }

  public triggerHitmarker(headshot: boolean, kill: boolean): void {
    const el = this.root.querySelector('#hud-hitmarker') as HTMLElement;
    el.className = `hitmarker show ${headshot || kill ? 'head' : ''}`;
    if (this.hitTimer) window.clearTimeout(this.hitTimer);
    this.hitTimer = window.setTimeout(() => {
      el.classList.remove('show');
    }, kill ? 220 : 120);
  }

  public triggerDamage(angleRad: number): void {
    const vig = this.root.querySelector('#hud-vignette') as HTMLElement;
    const arc = this.root.querySelector('#hud-dmg-arc') as HTMLElement;
    vig.classList.add('hit');
    arc.style.transform = `rotate(${angleRad}rad)`;
    arc.style.opacity = '0.95';
    if (this.dmgTimer) window.clearTimeout(this.dmgTimer);
    this.dmgTimer = window.setTimeout(() => {
      vig.classList.remove('hit');
      arc.style.opacity = '0';
    }, 320);
  }

  public showMedal(medal: MedalEvent): void {
    const box = this.root.querySelector('#hud-medal') as HTMLElement;
    const title = this.root.querySelector('#hud-medal-title') as HTMLElement;
    const sub = this.root.querySelector('#hud-medal-sub') as HTMLElement;
    title.textContent = medal.title;
    title.style.color = medal.color;
    sub.textContent = medal.subtitle;
    box.classList.add('show');
    if (this.medalTimer) window.clearTimeout(this.medalTimer);
    this.medalTimer = window.setTimeout(() => {
      box.classList.remove('show');
    }, 2200);
  }

  public update(
    snap: HudSnapshot,
    showScoreboard: boolean,
    showFps: boolean,
    needsPointerLock = false,
    isTouch = false
  ): void {
    const mode = MODES[snap.modeId];

    const lockHint = this.root.querySelector('#hud-lock-hint') as HTMLElement;
    lockHint.style.display = needsPointerLock && snap.alive ? 'block' : 'none';

    const alphaEl = this.root.querySelector('#hud-alpha') as HTMLElement;
    const bravoEl = this.root.querySelector('#hud-bravo') as HTMLElement;
    const timerEl = this.root.querySelector('#hud-timer') as HTMLElement;

    if (mode.teamBased) {
      alphaEl.textContent = `${snap.alphaScore}`;
      bravoEl.textContent = `${snap.bravoScore}`;
    } else {
      alphaEl.textContent = snap.gunGameProgress || `${snap.localPlayer.kills}K`;
      bravoEl.textContent = `GOAL ${snap.scoreLimit}`;
    }

    const mins = Math.floor(snap.timeRemaining / 60);
    const secs = Math.floor(snap.timeRemaining % 60);
    timerEl.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

    const metaEl = this.root.querySelector('#hud-meta') as HTMLElement;
    metaEl.textContent = `${MAPS[snap.mapId].name.toUpperCase()} · ${mode.shortName}${showFps ? ` · ${snap.fps} FPS` : ''}`;

    const zonesEl = this.root.querySelector('#hud-zones') as HTMLElement;
    const capBar = this.root.querySelector('#hud-cap-bar') as HTMLElement;
    if (snap.zones.length > 0) {
      zonesEl.innerHTML = snap.zones
        .map((z) => {
          const cls = z.contested ? 'contested' : z.owner === 'alpha' ? 'alpha' : z.owner === 'bravo' ? 'bravo' : '';
          return `<div class="dom-badge ${cls}">${z.id}</div>`;
        })
        .join('');

      const lp = snap.localPlayer;
      const activeZone = snap.alive
        ? snap.zones.find(
            (z) =>
              Math.hypot(lp.x - z.x, lp.z - z.z) <= z.radius &&
              Math.abs(lp.y - z.y) < 3.5 &&
              (z.contested || z.owner !== lp.team)
          )
        : undefined;

      if (activeZone) {
        capBar.style.display = 'block';
        const capLabel = this.root.querySelector('#hud-cap-label') as HTMLElement;
        const capFill = this.root.querySelector('#hud-cap-fill') as HTMLElement;
        const pct = Math.min(100, Math.abs(activeZone.progress));
        capLabel.textContent = activeZone.contested
          ? `ZONE ${activeZone.id} CONTESTED`
          : `CAPTURING ZONE ${activeZone.id} (${Math.round(pct)}%)`;
        capFill.style.width = `${pct}%`;
        capFill.style.background = activeZone.contested
          ? 'var(--amber)'
          : activeZone.progress >= 0
            ? 'var(--cyan)'
            : 'var(--red)';
      } else {
        capBar.style.display = 'none';
      }
    } else {
      zonesEl.innerHTML = '';
      capBar.style.display = 'none';
    }

    const hpEl = this.root.querySelector('#hud-hp') as HTMLElement;
    const hpFill = this.root.querySelector('#hud-hp-fill') as HTMLElement;
    hpEl.textContent = `${snap.hp}`;
    const hpPct = Math.max(0, Math.min(100, (snap.hp / snap.maxHp) * 100));
    hpFill.style.width = `${hpPct}%`;
    hpFill.classList.toggle('low', hpPct <= 30);

    (this.root.querySelector('#hud-weapon') as HTMLElement).textContent =
      snap.reloading ? `RELOAD ${Math.round(snap.reloadProgress * 100)}%` : snap.weapon.name.toUpperCase();
    (this.root.querySelector('#hud-mag') as HTMLElement).textContent =
      snap.weapon.slot === 'melee' ? '∞' : `${snap.ammo}`;
    (this.root.querySelector('#hud-res') as HTMLElement).textContent =
      snap.weapon.slot === 'melee' ? 'MELEE' : `${snap.reserve}`;
    (this.root.querySelector('#hud-frag') as HTMLElement).textContent = isTouch
      ? `FRAG x${snap.grenades}`
      : `[G] FRAG x${snap.grenades}  |  [SHIFT+C] SLIDE  |  [B] LOADOUT`;

    const scopeEl = this.root.querySelector('#hud-scope') as HTMLElement;
    const chEl = this.root.querySelector('#hud-crosshair') as HTMLElement;
    const scoped = snap.isAds && snap.weapon.isScoped;
    scopeEl.classList.toggle('active', scoped);
    chEl.style.display = scoped || !snap.alive ? 'none' : 'block';

    const gap = Math.round(
      this.crosshairStyle === 'cross' ? 5 : Math.min(34, 6 + snap.spread * 360)
    );
    const len = this.crosshairStyle === 'dot' ? 0 : this.crosshairStyle === 'tactical' ? 12 : 8;
    const thick = 2;

    const top = this.root.querySelector('#ch-top') as HTMLElement;
    const bot = this.root.querySelector('#ch-bot') as HTMLElement;
    const left = this.root.querySelector('#ch-left') as HTMLElement;
    const right = this.root.querySelector('#ch-right') as HTMLElement;
    const dot = this.root.querySelector('#ch-dot') as HTMLElement;

    top.style.cssText = `width:${thick}px;height:${len}px;left:${-thick / 2}px;top:${-gap - len}px;`;
    bot.style.cssText = `width:${thick}px;height:${len}px;left:${-thick / 2}px;top:${gap}px;`;
    left.style.cssText = `width:${len}px;height:${thick}px;left:${-gap - len}px;top:${-thick / 2}px;`;
    right.style.cssText = `width:${len}px;height:${thick}px;left:${gap}px;top:${-thick / 2}px;`;
    dot.style.display = this.crosshairStyle === 'cross' ? 'none' : 'block';

    const respEl = this.root.querySelector('#hud-respawn') as HTMLElement;
    const respSub = this.root.querySelector('#hud-respawn-sub') as HTMLElement;
    const respBtn = this.root.querySelector('#hud-respawn-loadout') as HTMLElement;
    if (!snap.alive) {
      respEl.style.display = 'block';
      respSub.textContent = isTouch
        ? `RESPAWNING IN ${snap.respawnTimer.toFixed(1)}s`
        : `RESPAWNING IN ${snap.respawnTimer.toFixed(1)}s · PRESS [B] FOR LOADOUT`;
      respBtn.style.display = isTouch && snap.modeId !== 'gungame' ? 'inline-block' : 'none';
    } else {
      respEl.style.display = 'none';
    }

    const kfEl = this.root.querySelector('#hud-killfeed') as HTMLElement;
    kfEl.innerHTML = snap.killFeed
      .slice(0, isTouch ? 3 : 5)
      .map((k) => {
        const kCls = k.killerTeam === 'alpha' ? 'kf-alpha' : k.killerTeam === 'bravo' ? 'kf-bravo' : 'kf-ffa';
        const vCls = k.victimTeam === 'alpha' ? 'kf-alpha' : k.victimTeam === 'bravo' ? 'kf-bravo' : 'kf-ffa';
        return `<div class="kf-item"><span class="${kCls}">${k.killerName}</span><span class="kf-wpn">[${k.weaponName}${k.headshot ? ' HS' : ''}]</span><span class="${vCls}">${k.victimName}</span></div>`;
      })
      .join('');

    this.drawRadar(snap);

    const sbEl = this.root.querySelector('#hud-scoreboard') as HTMLElement;
    if (showScoreboard) {
      sbEl.style.display = 'block';
      const sorted = [...snap.players].sort((a, b) => b.score - a.score || b.kills - a.kills);
      sbEl.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;gap:8px;flex-wrap:wrap;">
          <strong style="letter-spacing:0.08em;font-size:13px;">${MAPS[snap.mapId].name.toUpperCase()} — ${mode.name.toUpperCase()}</strong>
          <span style="font-size:11px;font-family:var(--font-mono);color:var(--cyan);">ROOM: ${snap.roomCode}</span>
        </div>
        <table class="sb-table">
          <thead><tr><th>OPERATOR</th><th>TEAM</th><th>K</th><th>D</th><th>K/D</th><th>SCORE</th></tr></thead>
          <tbody>
            ${sorted
              .map((p) => {
                const kd = p.deaths === 0 ? p.kills.toFixed(1) : (p.kills / p.deaths).toFixed(2);
                const tColor = p.team === 'alpha' ? 'var(--cyan)' : p.team === 'bravo' ? 'var(--red)' : 'var(--amber)';
                return `<tr class="${p.isLocal ? 'local-row' : ''}">
                  <td>${p.name}${p.isBot ? ' <span style="opacity:0.55;font-size:10px;">[AI]</span>' : ''}</td>
                  <td style="color:${tColor};text-transform:uppercase;">${p.team}</td>
                  <td>${p.kills}</td>
                  <td>${p.deaths}</td>
                  <td>${kd}</td>
                  <td>${p.score}</td>
                </tr>`;
              })
              .join('')}
          </tbody>
        </table>
      `;
    } else {
      sbEl.style.display = 'none';
    }
  }

  private drawRadar(snap: HudSnapshot): void {
    const ctx = this.radarCtx;
    const w = this.radarCanvas.width;
    const h = this.radarCanvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const scale = 1.65;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(8, 14, 26, 0.9)';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(148, 179, 214, 0.16)';
    ctx.lineWidth = 1;
    [22, 44, 62].forEach((r) => {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    });

    const lp = snap.localPlayer;
    const cosY = Math.cos(lp.yaw);
    const sinY = Math.sin(lp.yaw);

    const toRadar = (wx: number, wz: number): [number, number] => {
      const dx = wx - lp.x;
      const dz = wz - lp.z;
      const rx = dx * cosY - dz * sinY;
      const rz = dx * sinY + dz * cosY;
      return [cx + rx * scale, cy + rz * scale];
    };

    for (const z of snap.zones) {
      const [rx, ry] = toRadar(z.x, z.z);
      ctx.fillStyle = z.owner === 'alpha' ? '#00e5ff' : z.owner === 'bravo' ? '#ff4655' : '#f8fafc';
      ctx.font = 'bold 10px monospace';
      ctx.fillText(z.id, rx - 3, ry + 3);
    }

    for (const p of snap.players) {
      if (p.isLocal || !p.alive) continue;
      const [rx, ry] = toRadar(p.x, p.z);
      if (rx < 4 || rx > w - 4 || ry < 4 || ry > h - 4) continue;
      const sameTeam = MODES[snap.modeId].teamBased && p.team === lp.team;
      ctx.fillStyle = sameTeam ? '#00e5ff' : '#ff4655';
      ctx.beginPath();
      ctx.arc(rx, ry, sameTeam ? 3.5 : 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 6);
    ctx.lineTo(cx - 4.5, cy + 5);
    ctx.lineTo(cx + 4.5, cy + 5);
    ctx.closePath();
    ctx.fill();
  }
}
