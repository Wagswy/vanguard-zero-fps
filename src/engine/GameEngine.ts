import * as THREE from 'three';
import {
  GameSettings,
  HudSnapshot,
  KillFeedEntry,
  Loadout,
  MapId,
  MatchConfig,
  MedalEvent,
  ModeId,
  PlayerState,
  WeaponId
} from '../types';
import { TextureFactory } from '../graphics/TextureFactory';
import { EnvironmentBuilder, EnvironmentRig } from '../graphics/EnvironmentBuilder';
import { PostProcessingPipeline } from '../graphics/PostProcessing';
import { buildWeaponModel, WeaponModelRig } from '../graphics/WeaponModels';
import { CharacterRig } from '../graphics/CharacterRig';
import { CombatVFX } from '../graphics/CombatVFX';
import { BuiltMap, buildMapScene, MAPS, PickupItem } from '../maps/MapRegistry';
import { ModeManager, MODES } from '../modes/ModeManager';
import { GUN_GAME_LADDER, loadSavedLoadout, PRIMARY_WEAPONS, saveLoadout, WEAPONS } from '../weapons/WeaponRegistry';
import { ActiveGrenade, CharacterBody, hasLineOfSight, moveCharacter, stepGrenade } from './Physics';
import { InputManager } from './InputManager';
import { BOT_NAMES, BotController } from '../ai/BotController';
import { SoundEngine } from '../audio/SoundEngine';
import { NetCombatEvent, NetTransformPacket, NetworkManager } from '../network/NetworkManager';

export interface EngineCallbacks {
  onHudUpdate: (snap: HudSnapshot) => void;
  onHitmarker: (headshot: boolean, kill: boolean) => void;
  onDamageTaken: (angleRad: number, amount: number) => void;
  onMedal: (medal: MedalEvent) => void;
  onPauseChanged: (paused: boolean) => void;
  onMatchEnded: (winnerLabel: string, players: PlayerState[], currentMap: MapId, currentMode: ModeId) => void;
  onQuickLoadoutToggle: () => void;
}

const SETTINGS_KEY = 'vanguard_zero_settings_v1';

export function loadSavedSettings(isTouch: boolean): GameSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      return {
        playerName: 'VANGUARD',
        quality: isTouch ? 'medium' : 'high',
        fov: 82,
        sensitivity: 1.0,
        adsSensitivity: 0.72,
        crosshair: 'dynamic',
        masterVolume: 0.65,
        showFps: true,
        autoFire: isTouch,
        aimAssist: isTouch,
        touchLayout: 'thumbs',
        buttonScale: 1.0,
        ...JSON.parse(raw)
      };
    }
  } catch {
    // ignore
  }
  return {
    playerName: `OP-${Math.floor(100 + Math.random() * 899)}`,
    quality: isTouch ? 'medium' : 'high',
    fov: 82,
    sensitivity: 1.0,
    adsSensitivity: 0.72,
    crosshair: 'dynamic',
    masterVolume: 0.65,
    showFps: true,
    autoFire: isTouch,
    aimAssist: isTouch,
    touchLayout: 'thumbs',
    buttonScale: 1.0
  };
}

export function saveSettings(s: GameSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  } catch {
    // ignore
  }
}

export class GameEngine {
  public readonly renderer: THREE.WebGLRenderer;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly sound = new SoundEngine();
  public readonly input: InputManager;
  public readonly network: NetworkManager;

  public settings: GameSettings;
  public loadout: Loadout;
  public currentMapId: MapId = 'foundry';
  public inMatch = false;
  public paused = false;

  private textures = new TextureFactory();
  private envBuilder: EnvironmentBuilder;
  private post: PostProcessingPipeline;
  private vfx: CombatVFX;
  private bots = new BotController();

  private envRig: EnvironmentRig | null = null;
  private builtMap: (BuiltMap & { pickups: PickupItem[] }) | null = null;
  private modeManager: ModeManager | null = null;
  private callbacks: EngineCallbacks;

  private viewmodelAnchor = new THREE.Group();
  private viewmodelRig: WeaponModelRig | null = null;
  private viewmodelWeaponId: WeaponId | null = null;
  private viewmodelCamoId: Loadout['camo'] | null = null;
  private muzzleFlash3DTimer = 0;

  public readonly localPlayerId = `p_${Math.random().toString(36).slice(2, 10)}`;
  private players = new Map<string, PlayerState>();
  private remoteRigs = new Map<string, CharacterRig>();
  private remoteTargets = new Map<string, { x: number; y: number; z: number; yaw: number; pitch: number }>();

  private localBody: CharacterBody = { x: 0, y: 0.2, z: 0, vx: 0, vy: 0, vz: 0, onGround: true };
  private slotIndex = 0;
  private ammoMap = new Map<WeaponId, { mag: number; reserve: number }>();
  private reloading = false;
  private reloadTimer = 0;
  private reloadDuration = 1.8;
  private fireCooldown = 0;
  private triggerWasDown = false;
  private adsBlend = 0;
  private recoilOffset = 0;
  private recoilPitch = 0;
  private recoilYaw = 0;
  private swayX = 0;
  private swayY = 0;
  private walkBobPhase = 0;
  private footstepAccum = 0;
  private grenadesLeft = 2;
  private screenShake = 0;
  private cameraRoll = 0;
  private landingDip = 0;
  private timeSinceDamaged = 10;
  private firstBloodAwarded = false;
  private multiKillCount = 0;
  private multiKillTimer = 0;

  private activeGrenades: ActiveGrenade[] = [];
  private grenadeIdSeq = 1;
  private killFeed: KillFeedEntry[] = [];
  private killFeedSeq = 1;

  private lastTime = performance.now();
  private menuOrbitAngle = 0;
  private fpsFrames = 0;
  private fpsAccum = 0;
  private currentFps = 60;
  private lowFpsStreak = 0;
  private adaptiveScale = 1.0;
  private hudEmitAccum = 0;
  private raycaster = new THREE.Raycaster();

  constructor(canvas: HTMLCanvasElement, touchLayer: HTMLElement, callbacks: EngineCallbacks) {
    this.callbacks = callbacks;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance'
    });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(82, window.innerWidth / window.innerHeight, 0.08, 420);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);

    this.camera.add(this.viewmodelAnchor);
    this.viewmodelAnchor.visible = false;

    this.input = new InputManager(canvas, touchLayer, () => {
      if (this.inMatch && !this.modeManager?.finished) {
        this.setPaused(!this.paused);
      }
    });

    // Clicking canvas during unpaused match immediately re-engages pointer lock
    canvas.addEventListener('click', () => {
      if (this.inMatch && !this.paused && !this.input.pointerLocked && !this.input.isTouchDevice) {
        this.sound.unlock();
        this.input.requestPointerLock();
      }
    });

    this.settings = loadSavedSettings(this.input.isTouchDevice);
    this.loadout = loadSavedLoadout();
    this.sound.setVolume(this.settings.masterVolume);

    this.envBuilder = new EnvironmentBuilder(this.renderer);
    this.post = new PostProcessingPipeline(this.renderer, this.scene, this.camera);
    this.vfx = new CombatVFX(this.scene);
    this.network = new NetworkManager(this.localPlayerId);
    this.wireNetworkCallbacks();

    this.applySettings(this.settings);
    this.loadMap('foundry');

    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.post.resize(window.innerWidth, window.innerHeight);
    });

    requestAnimationFrame((t) => this.loop(t));
  }

  private wireNetworkCallbacks(): void {
    this.network.onPlayerJoined = (id, name, team) => {
      if (this.players.has(id)) return;
      const p: PlayerState = {
        id,
        name,
        team,
        isBot: false,
        isLocal: false,
        x: 0,
        y: 0.2,
        z: 0,
        yaw: 0,
        pitch: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        crouching: false,
        sprinting: false,
        alive: true,
        hp: 100,
        maxHp: 100,
        weaponId: 'ar_vx47',
        camoId: 'matte_tactical',
        kills: 0,
        deaths: 0,
        assists: 0,
        score: 0,
        streak: 0,
        gunGameLevel: 0,
        respawnTimer: 0,
        lastFireTime: 0,
        shotsFired: 0,
        shotsHit: 0
      };
      this.players.set(id, p);
      const rig = new CharacterRig(id, name, team, p.weaponId, p.camoId);
      this.scene.add(rig.root);
      this.remoteRigs.set(id, rig);
    };

    this.network.onPlayerLeft = (id) => {
      this.players.delete(id);
      const rig = this.remoteRigs.get(id);
      if (rig) {
        this.scene.remove(rig.root);
        this.remoteRigs.delete(id);
      }
      this.remoteTargets.delete(id);
    };

    this.network.onRemoteTransform = (pkt: NetTransformPacket) => {
      const p = this.players.get(pkt.id);
      if (!p || p.isLocal) return;
      this.remoteTargets.set(pkt.id, {
        x: pkt.x,
        y: pkt.y,
        z: pkt.z,
        yaw: pkt.yaw,
        pitch: pkt.pitch
      });
      p.crouching = pkt.c;
      p.sprinting = pkt.s;
      p.alive = pkt.a;
      p.hp = pkt.hp;
      p.weaponId = pkt.w;
      p.kills = pkt.k;
      p.deaths = pkt.d;
      p.score = pkt.sc;
    };

    this.network.onCombatEvent = (ev: NetCombatEvent) => {
      if (ev.t === 'shot' && ev.ox !== undefined && ev.dx !== undefined) {
        const start = new THREE.Vector3(ev.ox, ev.oy!, ev.oz!);
        const end = start.clone().add(new THREE.Vector3(ev.dx, ev.dy!, ev.dz!).multiplyScalar(45));
        this.vfx.spawnTracer(start, end);
        const dist = start.distanceTo(this.camera.position);
        this.sound.playGunshot(WEAPONS[ev.weaponId || 'ar_vx47'].soundType, dist);
      } else if (ev.t === 'hit' && ev.targetId === this.localPlayerId && ev.damage) {
        const attacker = this.players.get(ev.fromId);
        const local = this.players.get(this.localPlayerId);
        if (attacker && local) {
          this.applyDamage(attacker, local, ev.damage, !!ev.headshot, ev.weaponId || 'ar_vx47');
        }
      }
    };
  }

  public applySettings(next: GameSettings): void {
    this.settings = { ...next };
    saveSettings(this.settings);
    this.sound.setVolume(this.settings.masterVolume);
    this.camera.fov = this.settings.fov;
    this.camera.updateProjectionMatrix();
    this.post.setQuality(this.settings.quality, this.currentMapId === 'neon_district');
    this.vfx.setQuality(this.settings.quality);
    this.input.applyTouchConfig(this.settings.touchLayout, this.settings.buttonScale);

    if (this.envRig) {
      this.envRig.dispose();
      this.envRig = this.envBuilder.build(this.scene, this.currentMapId, this.settings.quality);
    }
  }

  public setLoadout(next: Loadout): void {
    this.loadout = { ...next };
    saveLoadout(this.loadout);
    const local = this.players.get(this.localPlayerId);
    if (local && this.modeManager?.config.modeId !== 'gungame') {
      local.camoId = this.loadout.camo;
      if (this.slotIndex === 0) local.weaponId = this.loadout.primary;
      else if (this.slotIndex === 1) local.weaponId = this.loadout.secondary;
      this.initAmmoForWeapon(local.weaponId);
      this.refreshViewmodel(local.weaponId, local.camoId);
    }
  }

  public loadMap(mapId: MapId): void {
    this.currentMapId = mapId;
    if (this.builtMap) {
      this.scene.remove(this.builtMap.group);
      this.builtMap = null;
    }
    if (this.envRig) {
      this.envRig.dispose();
      this.envRig = null;
    }
    this.vfx.clearAll();

    this.envRig = this.envBuilder.build(this.scene, mapId, this.settings.quality);
    this.builtMap = buildMapScene(mapId, this.textures, this.settings.quality);
    this.scene.add(this.builtMap.group);
    this.post.setQuality(this.settings.quality, mapId === 'neon_district');
  }

  public async startMatch(config: MatchConfig): Promise<void> {
    this.sound.unlock();
    this.cleanupMatchEntities();
    this.loadMap(config.mapId);

    this.modeManager = new ModeManager(config);
    this.modeManager.initZones(this.scene, this.builtMap!.definition.zones);
    this.bots.setDifficulty(config.botDifficulty);
    this.bots.reset();

    this.inMatch = true;
    this.paused = false;
    this.firstBloodAwarded = false;
    this.multiKillCount = 0;
    this.multiKillTimer = 0;
    this.killFeed = [];

    const localTeam = MODES[config.modeId].teamBased ? 'alpha' : 'ffa';
    const startWeapon: WeaponId =
      config.modeId === 'gungame' ? GUN_GAME_LADDER[0] : this.loadout.primary;

    const local: PlayerState = {
      id: this.localPlayerId,
      name: this.settings.playerName || 'VANGUARD',
      team: localTeam,
      isBot: false,
      isLocal: true,
      x: 0,
      y: 0.2,
      z: 0,
      yaw: 0,
      pitch: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      crouching: false,
      sprinting: false,
      alive: true,
      hp: 100,
      maxHp: 100,
      weaponId: startWeapon,
      camoId: this.loadout.camo,
      kills: 0,
      deaths: 0,
      assists: 0,
      score: 0,
      streak: 0,
      gunGameLevel: 0,
      respawnTimer: 0,
      lastFireTime: 0,
      shotsFired: 0,
      shotsHit: 0
    };
    this.players.set(local.id, local);
    this.spawnPlayer(local);
    this.resetLocalInventory();

    if (!config.isOfflineSolo && this.network.isConfigured() && config.hostId === this.localPlayerId) {
      await this.network.createRoom(config, local).catch(() => {});
    }

    if (config.botAutoFill) {
      const targetBots = Math.max(2, Math.min(config.maxPlayers - 1, 7));
      for (let i = 0; i < targetBots; i++) {
        const botId = `bot_${i + 1}`;
        const team = this.modeManager.assignTeam(Array.from(this.players.values()));
        const botWeapon: WeaponId =
          config.modeId === 'gungame'
            ? GUN_GAME_LADDER[0]
            : PRIMARY_WEAPONS[i % PRIMARY_WEAPONS.length];
        const botName = BOT_NAMES[i % BOT_NAMES.length];
        const bot: PlayerState = {
          id: botId,
          name: botName,
          team,
          isBot: true,
          isLocal: false,
          x: 0,
          y: 0.2,
          z: 0,
          yaw: 0,
          pitch: 0,
          vx: 0,
          vy: 0,
          vz: 0,
          crouching: false,
          sprinting: false,
          alive: true,
          hp: 100,
          maxHp: 100,
          weaponId: botWeapon,
          camoId: i % 2 === 0 ? 'matte_tactical' : 'desert_tan',
          kills: 0,
          deaths: 0,
          assists: 0,
          score: 0,
          streak: 0,
          gunGameLevel: 0,
          respawnTimer: 0,
          lastFireTime: 0,
          shotsFired: 0,
          shotsHit: 0
        };
        this.players.set(botId, bot);
        this.spawnPlayer(bot);
        const rig = new CharacterRig(botId, botName, team, botWeapon, bot.camoId);
        this.scene.add(rig.root);
        this.remoteRigs.set(botId, rig);
      }
    }

    this.viewmodelAnchor.visible = true;
    this.input.setMatchActive(true);
    this.input.requestPointerLock();
    this.callbacks.onPauseChanged(false);
  }

  public leaveMatch(): void {
    this.inMatch = false;
    this.paused = false;
    this.viewmodelAnchor.visible = false;
    this.input.setMatchActive(false);
    this.input.exitPointerLock();
    this.network.leaveRoom();
    this.cleanupMatchEntities();
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    this.input.setPaused(paused);
    if (paused) {
      this.input.exitPointerLock();
    } else if (this.inMatch) {
      this.input.requestPointerLock();
    }
    this.callbacks.onPauseChanged(paused);
  }

  private cleanupMatchEntities(): void {
    for (const rig of this.remoteRigs.values()) {
      this.scene.remove(rig.root);
    }
    this.remoteRigs.clear();
    this.remoteTargets.clear();
    this.players.clear();
    for (const g of this.activeGrenades) {
      this.scene.remove(g.mesh);
    }
    this.activeGrenades = [];
    if (this.modeManager) {
      this.modeManager.dispose(this.scene);
      this.modeManager = null;
    }
    this.vfx.clearAll();
  }

  private resetLocalInventory(): void {
    const local = this.players.get(this.localPlayerId);
    if (!local) return;
    this.slotIndex = 0;
    this.ammoMap.clear();
    this.initAmmoForWeapon(this.loadout.primary);
    this.initAmmoForWeapon(this.loadout.secondary);
    this.initAmmoForWeapon('knife_karambit');
    if (this.modeManager?.config.modeId === 'gungame') {
      const ggW = GUN_GAME_LADDER[Math.min(local.gunGameLevel, GUN_GAME_LADDER.length - 1)];
      local.weaponId = ggW;
      this.initAmmoForWeapon(ggW);
    } else {
      local.weaponId = this.loadout.primary;
    }
    this.reloading = false;
    this.reloadTimer = 0;
    this.grenadesLeft = 2;
    this.refreshViewmodel(local.weaponId, local.camoId);
  }

  private initAmmoForWeapon(wId: WeaponId): void {
    const def = WEAPONS[wId];
    this.ammoMap.set(wId, { mag: def.magSize, reserve: def.reserveAmmo });
  }

  private refreshViewmodel(wId: WeaponId, camoId: Loadout['camo']): void {
    if (this.viewmodelWeaponId === wId && this.viewmodelCamoId === camoId && this.viewmodelRig) {
      return;
    }
    if (this.viewmodelRig) {
      this.viewmodelAnchor.remove(this.viewmodelRig.root);
    }
    this.viewmodelRig = buildWeaponModel(wId, camoId, true);
    this.viewmodelAnchor.add(this.viewmodelRig.root);
    this.viewmodelWeaponId = wId;
    this.viewmodelCamoId = camoId;
  }

  private spawnPlayer(p: PlayerState): void {
    const spawns = this.builtMap!.definition.spawns;
    const teamSpawns = spawns.filter((s) => !s.team || s.team === p.team);
    const pool = teamSpawns.length > 0 ? teamSpawns : spawns;
    const chosen = pool[Math.floor(Math.random() * pool.length)];

    p.x = chosen.x + (Math.random() - 0.5) * 1.5;
    p.y = chosen.y;
    p.z = chosen.z + (Math.random() - 0.5) * 1.5;
    p.yaw = chosen.yaw;
    p.pitch = 0;
    p.vx = 0;
    p.vy = 0;
    p.vz = 0;
    p.hp = p.maxHp;
    p.alive = true;
    p.respawnTimer = 0;

    if (p.isLocal) {
      this.localBody = { x: p.x, y: p.y, z: p.z, vx: 0, vy: 0, vz: 0, onGround: true };
      this.timeSinceDamaged = 10;
      this.recoilPitch = 0;
      this.recoilYaw = 0;
      this.resetLocalInventory();
    } else if (p.isBot) {
      this.bots.syncSpawn(p);
    }
  }

  private loop(now: number): void {
    requestAnimationFrame((t) => this.loop(t));
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;

    this.fpsFrames++;
    this.fpsAccum += dt;
    if (this.fpsAccum >= 0.5) {
      this.currentFps = Math.round(this.fpsFrames / this.fpsAccum);
      this.fpsFrames = 0;
      this.fpsAccum = 0;
      // Adaptive FPS governor prevents frame drops on lower-end tablets/phones
      if (this.inMatch && this.currentFps < 44) {
        this.lowFpsStreak++;
        if (this.lowFpsStreak >= 3 && this.adaptiveScale > 0.72) {
          this.adaptiveScale = Math.max(0.72, this.adaptiveScale - 0.12);
          this.post.setAdaptiveScale(this.adaptiveScale);
          this.lowFpsStreak = 0;
        }
      } else if (this.currentFps >= 57 && this.adaptiveScale < 1.0) {
        this.lowFpsStreak = 0;
        this.adaptiveScale = Math.min(1.0, this.adaptiveScale + 0.05);
        this.post.setAdaptiveScale(this.adaptiveScale);
      } else {
        this.lowFpsStreak = 0;
      }
    }

    this.envRig?.update(dt);

    if (!this.inMatch) {
      this.updateMenuCamera(dt);
    } else if (this.modeManager && !this.modeManager.finished) {
      this.updateMatch(dt);
    }

    this.vfx.update(dt);
    this.post.render(this.scene, this.camera);
  }

  private updateMenuCamera(dt: number): void {
    const def = MAPS[this.currentMapId];
    this.menuOrbitAngle += dt * 0.14;
    const r = def.menuCamera.radius;
    this.camera.position.set(
      Math.cos(this.menuOrbitAngle) * r,
      def.menuCamera.height + Math.sin(this.menuOrbitAngle * 1.5) * 2.2,
      Math.sin(this.menuOrbitAngle) * r
    );
    this.camera.lookAt(0, def.menuCamera.lookY, 0);
  }

  private updateMatch(dt: number): void {
    const local = this.players.get(this.localPlayerId)!;
    const allPlayers = Array.from(this.players.values());

    for (const p of allPlayers) {
      if (!p.alive) {
        p.respawnTimer -= dt;
        if (p.respawnTimer <= 0) {
          this.spawnPlayer(p);
        }
      }
    }

    if (this.multiKillTimer > 0) {
      this.multiKillTimer -= dt;
      if (this.multiKillTimer <= 0) this.multiKillCount = 0;
    }

    // Out-of-combat health regeneration for local player
    if (local.alive) {
      this.timeSinceDamaged += dt;
      if (this.timeSinceDamaged > 5.0 && local.hp < local.maxHp) {
        local.hp = Math.min(local.maxHp, local.hp + dt * 16);
      }
    }

    // Update Medkit & Ammo pickups
    this.updatePickups(dt, local);

    const inp = this.input.poll();
    if (inp.loadoutToggle && !this.paused) {
      this.callbacks.onQuickLoadoutToggle();
    }

    if (!this.paused && local.alive) {
      this.stepLocalPlayer(local, inp, dt);
    } else if (!local.alive) {
      this.camera.position.set(local.x, local.y + 1.05, local.z);
      this.camera.rotation.set(-0.25, local.yaw, 0.22);
      this.viewmodelAnchor.visible = false;
    }

    // Update 3D Muzzle Flash mesh timer
    if (this.muzzleFlash3DTimer > 0) {
      this.muzzleFlash3DTimer -= dt;
      if (this.viewmodelRig) {
        this.viewmodelRig.muzzleFlashMesh.visible = this.muzzleFlash3DTimer > 0;
        this.viewmodelRig.muzzleFlashMesh.rotation.z += dt * 42;
      }
    }

    const botActions = this.bots.update(
      dt,
      allPlayers,
      this.builtMap!.definition,
      this.builtMap!.colliders,
      this.modeManager!.zones,
      (a, b) => this.modeManager!.isEnemy(a, b)
    );
    for (const act of botActions) {
      this.executeBotShot(act.bot, act.target, act.hitChance, act.headshotChance);
    }

    for (const p of allPlayers) {
      if (p.isLocal) continue;
      const target = this.remoteTargets.get(p.id);
      if (target && !p.isBot) {
        p.x += (target.x - p.x) * Math.min(1, dt * 14);
        p.y += (target.y - p.y) * Math.min(1, dt * 14);
        p.z += (target.z - p.z) * Math.min(1, dt * 14);
        p.yaw = target.yaw;
        p.pitch = target.pitch;
      }
      const rig = this.remoteRigs.get(p.id);
      if (rig) {
        rig.setWeapon(p.weaponId, p.camoId);
        const horizSpeed = Math.hypot(p.vx, p.vz);
        rig.update(dt, p.x, p.y, p.z, p.yaw, p.pitch, horizSpeed, p.crouching, p.alive, p.hp, p.maxHp);
      }
    }

    for (let i = this.activeGrenades.length - 1; i >= 0; i--) {
      const g = this.activeGrenades[i];
      const detonated = stepGrenade(g, dt, this.builtMap!.colliders, (pos) => {
        this.sound.playGrenadeBounce(pos.distanceTo(this.camera.position));
      });
      if (detonated) {
        this.detonateGrenade(g);
        this.scene.remove(g.mesh);
        this.activeGrenades.splice(i, 1);
      }
    }

    this.modeManager!.update(dt, allPlayers);
    if (this.modeManager!.finished) {
      this.input.exitPointerLock();
      this.input.setMatchActive(false);
      this.viewmodelAnchor.visible = false;
      this.callbacks.onMatchEnded(
        this.modeManager!.winnerLabel,
        allPlayers,
        this.modeManager!.config.mapId,
        this.modeManager!.config.modeId
      );
      return;
    }

    this.network.sendTransform(local);

    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.033) {
      this.hudEmitAccum = 0;
      const wDef = WEAPONS[local.weaponId];
      const ammo = this.ammoMap.get(local.weaponId) || { mag: wDef.magSize, reserve: wDef.reserveAmmo };
      const speed = Math.hypot(local.vx, local.vz);
      const spread =
        (this.adsBlend > 0.6 ? wDef.adsSpread : wDef.hipSpread) +
        (speed / 9) * 0.015 +
        this.recoilOffset * 0.25;

      this.callbacks.onHudUpdate({
        hp: Math.max(0, Math.ceil(local.hp)),
        maxHp: local.maxHp,
        ammo: ammo.mag,
        reserve: ammo.reserve,
        reloading: this.reloading,
        reloadProgress: this.reloading ? 1 - this.reloadTimer / this.reloadDuration : 0,
        weapon: wDef,
        grenades: this.grenadesLeft,
        isAds: this.adsBlend > 0.65,
        spread,
        alive: local.alive,
        respawnTimer: Math.max(0, local.respawnTimer),
        alphaScore: this.modeManager!.alphaScore,
        bravoScore: this.modeManager!.bravoScore,
        scoreLimit: this.modeManager!.config.scoreLimit,
        timeRemaining: this.modeManager!.timeRemaining,
        modeId: this.modeManager!.config.modeId,
        mapId: this.modeManager!.config.mapId,
        zones: this.modeManager!.zones,
        players: allPlayers,
        localPlayer: local,
        killFeed: this.killFeed.filter((k) => performance.now() - k.timestamp < 5500),
        fps: this.currentFps,
        roomCode: this.modeManager!.config.roomCode,
        networkStatus: this.network.getStatusLabel(),
        gunGameProgress:
          this.modeManager!.config.modeId === 'gungame'
            ? `TIER ${local.gunGameLevel + 1}/${GUN_GAME_LADDER.length}`
            : ''
      });
    }
  }

  private updatePickups(dt: number, local: PlayerState): void {
    if (!this.builtMap) return;
    const t = performance.now() * 0.0025;
    for (const pk of this.builtMap.pickups) {
      if (!pk.available) {
        pk.respawnTimer -= dt;
        if (pk.respawnTimer <= 0) {
          pk.available = true;
          pk.mesh.visible = true;
        }
        continue;
      }

      pk.mesh.rotation.y += dt * 1.8;
      pk.mesh.position.y = pk.y + 0.55 + Math.sin(t + pk.x) * 0.1;

      if (local.alive) {
        const dist = Math.hypot(local.x - pk.x, local.z - pk.z);
        if (dist < 1.65 && Math.abs(local.y - pk.y) < 1.8) {
          if (pk.kind === 'medkit' && local.hp < local.maxHp) {
            local.hp = Math.min(local.maxHp, local.hp + 45);
            pk.available = false;
            pk.mesh.visible = false;
            pk.respawnTimer = 16;
            this.sound.playUiClick();
            this.callbacks.onMedal({ title: '+45 HP MEDKIT', subtitle: 'VITALS RESTORED', color: '#22c55e' });
          } else if (pk.kind === 'ammo') {
            const wDef = WEAPONS[local.weaponId];
            const ammo = this.ammoMap.get(local.weaponId);
            if (ammo) ammo.reserve = Math.min(wDef.reserveAmmo, ammo.reserve + wDef.magSize * 2);
            this.grenadesLeft = Math.min(3, this.grenadesLeft + 1);
            pk.available = false;
            pk.mesh.visible = false;
            pk.respawnTimer = 18;
            this.sound.playReload();
            this.callbacks.onMedal({ title: 'AMMO & FRAG RESUPPLY', subtitle: '+1 FRAG GRENADE', color: '#f59e0b' });
          }
        }
      }
    }
  }

  private stepLocalPlayer(local: PlayerState, inp: ReturnType<InputManager['poll']>, dt: number): void {
    const wDef = WEAPONS[local.weaponId];

    const adsMult =
      this.adsBlend > 0.6 && wDef.isScoped
        ? 0.36 * (this.settings.adsSensitivity || 0.72)
        : this.adsBlend > 0.6
          ? this.settings.adsSensitivity || 0.72
          : 1.0;
    const sensScale = 0.0022 * this.settings.sensitivity * adsMult;
    local.yaw -= inp.lookDeltaX * sensScale;
    const pitchDelta = -inp.lookDeltaY * sensScale;
    // Pulling down while firing smoothly compensates active recoil first
    if (pitchDelta < 0 && this.recoilPitch > 0) {
      const cancel = Math.min(this.recoilPitch, -pitchDelta);
      this.recoilPitch -= cancel;
      const rem = pitchDelta + cancel;
      local.pitch = Math.max(-1.46, Math.min(1.46, local.pitch + rem));
    } else {
      local.pitch = Math.max(-1.46, Math.min(1.46, local.pitch + pitchDelta));
    }

    if (inp.weaponSlotRequest !== null && this.modeManager?.config.modeId !== 'gungame') {
      let nextSlot = this.slotIndex;
      if (inp.weaponSlotRequest === 99) nextSlot = (this.slotIndex + 1) % 3;
      else if (inp.weaponSlotRequest === -99) nextSlot = (this.slotIndex + 2) % 3;
      else nextSlot = inp.weaponSlotRequest;

      if (nextSlot !== this.slotIndex) {
        this.slotIndex = nextSlot;
        local.weaponId =
          this.slotIndex === 0
            ? this.loadout.primary
            : this.slotIndex === 1
              ? this.loadout.secondary
              : 'knife_karambit';
        if (!this.ammoMap.has(local.weaponId)) this.initAmmoForWeapon(local.weaponId);
        this.reloading = false;
        this.refreshViewmodel(local.weaponId, local.camoId);
      }
    }

    const fwdX = -Math.sin(local.yaw);
    const fwdZ = -Math.cos(local.yaw);
    const rightX = Math.cos(local.yaw);
    const rightZ = -Math.sin(local.yaw);

    const sprinting = inp.sprint && inp.moveForward > 0.3 && !inp.ads && !inp.crouch && !this.reloading;
    local.sprinting = sprinting;
    local.crouching = inp.crouch || (this.localBody.slideTimer ?? 0) > 0;

    const baseSpeed = 6.8 * wDef.moveSpeedMult;
    const speed = inp.crouch
      ? baseSpeed * 0.56
      : sprinting
        ? baseSpeed * 1.46
        : inp.ads
          ? baseSpeed * 0.72
          : baseSpeed;

    let wishX = fwdX * inp.moveForward + rightX * inp.moveRight;
    let wishZ = fwdZ * inp.moveForward + rightZ * inp.moveRight;
    const wishLen = Math.hypot(wishX, wishZ);
    if (wishLen > 1) {
      wishX /= wishLen;
      wishZ /= wishLen;
    }
    wishX *= speed;
    wishZ *= speed;

    moveCharacter(
      this.localBody,
      wishX,
      wishZ,
      inp.jump,
      inp.crouch,
      dt,
      this.builtMap!.colliders,
      this.builtMap!.definition.bounds,
      sprinting
    );

    if ((this.localBody.lastLandingSpeed ?? 0) > 4.0) {
      this.landingDip = Math.min(0.22, (this.localBody.lastLandingSpeed! - 3.5) * 0.025);
      this.sound.playFootstep(true);
    }
    this.landingDip *= Math.pow(0.002, dt);

    local.x = this.localBody.x;
    local.y = this.localBody.y;
    local.z = this.localBody.z;
    local.vx = this.localBody.vx;
    local.vy = this.localBody.vy;
    local.vz = this.localBody.vz;

    const isSliding = (this.localBody.slideTimer ?? 0) > 0;
    const targetEyeH = isSliding ? 0.88 : inp.crouch ? 1.08 : 1.62;
    this.screenShake = Math.max(0, this.screenShake - dt * 4.5);
    const shakeX = (Math.random() - 0.5) * this.screenShake * 0.14;
    const shakeY = (Math.random() - 0.5) * this.screenShake * 0.14;

    // Smooth camera strafe tilt & slide roll
    const targetRoll = isSliding ? -0.09 : -inp.moveRight * 0.026 * (1 - this.adsBlend * 0.7);
    this.cameraRoll += (targetRoll - this.cameraRoll) * Math.min(1, dt * 12);

    this.camera.position.set(local.x + shakeX, local.y + targetEyeH - this.landingDip + shakeY, local.z);
    this.camera.rotation.set(Math.max(-1.48, Math.min(1.48, local.pitch + this.recoilPitch)), local.yaw + this.recoilYaw, this.cameraRoll);

    const horizSpeed = Math.hypot(local.vx, local.vz);
    if (this.localBody.onGround && horizSpeed > 1.2 && !isSliding) {
      this.footstepAccum += dt * (sprinting ? 3.2 : 2.1);
      if (this.footstepAccum >= 1) {
        this.footstepAccum = 0;
        this.sound.playFootstep(sprinting);
      }
    }

    // ADS interpolation & Sprint/Slide dynamic FOV boost
    const wantAds = inp.ads && !sprinting && !this.reloading && wDef.slot !== 'melee';
    this.adsBlend += ((wantAds ? 1 : 0) - this.adsBlend) * Math.min(1, dt * 21);
    const sprintFovBonus = isSliding ? 8 : sprinting ? 5 : 0;
    const targetFov =
      this.settings.fov + sprintFovBonus + (wDef.adsFov - this.settings.fov) * this.adsBlend;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 12);
      this.camera.updateProjectionMatrix();
    }

    const ammo = this.ammoMap.get(local.weaponId) || { mag: wDef.magSize, reserve: wDef.reserveAmmo };
    if (inp.reload && !this.reloading && wDef.slot !== 'melee' && ammo.mag < wDef.magSize && ammo.reserve > 0) {
      this.startReload(wDef.reloadTime);
    }
    if (this.reloading) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        this.reloading = false;
        const needed = wDef.magSize - ammo.mag;
        const load = Math.min(needed, ammo.reserve);
        ammo.mag += load;
        ammo.reserve -= load;
      }
    }

    // Mobile Touch Aim Assist (gentle magnetism when enemy is inside 6-degree cone) & Auto-Fire
    let autoFireActive = false;
    if (this.input.isTouchDevice && (this.settings.aimAssist || this.settings.autoFire)) {
      const aimDir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
      let bestAngle = 0.11; // ~6.3 degrees
      let bestTarget: PlayerState | null = null;
      for (const p of this.players.values()) {
        if (!p.alive || p.isLocal || !this.modeManager!.isEnemy(local, p)) continue;
        const toEnemy = new THREE.Vector3(p.x - local.x, (p.y + 1.25) - this.camera.position.y, p.z - local.z);
        const dist = toEnemy.length();
        if (dist > wDef.range || dist < 0.8) continue;
        toEnemy.divideScalar(dist);
        const ang = Math.acos(Math.max(-1, Math.min(1, aimDir.dot(toEnemy))));
        if (ang < bestAngle) {
          bestAngle = ang;
          bestTarget = p;
        }
      }
      if (bestTarget) {
        const userLookMag = Math.hypot(inp.lookDeltaX, inp.lookDeltaY);
        if (this.settings.aimAssist && userLookMag < 24) {
          // Gentle horizontal tracking only when not flicking away — never locks or fights thumb control
          const dx = bestTarget.x - local.x;
          const dz = bestTarget.z - local.z;
          const desiredYaw = Math.atan2(-dx, -dz);
          const yawDiff = ((desiredYaw - local.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
          const strength = userLookMag > 2 ? 1.8 : 2.6;
          local.yaw += yawDiff * Math.min(0.14, dt * strength);
        }
        if (this.settings.autoFire && bestAngle < 0.052) {
          // Analytical AABB line-of-sight check (microseconds, zero per-frame lag!)
          const targetChest = new THREE.Vector3(bestTarget.x, bestTarget.y + 1.25, bestTarget.z);
          if (hasLineOfSight(this.camera.position, targetChest, this.builtMap!.colliders)) {
            autoFireActive = true;
          }
        }
      }
    }

    const effectiveFire = inp.fire || autoFireActive;
    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    const canPull = wDef.automatic || autoFireActive ? effectiveFire : effectiveFire && !this.triggerWasDown;
    this.triggerWasDown = effectiveFire;

    if (canPull && this.fireCooldown <= 0 && !this.reloading) {
      if (wDef.slot === 'melee') {
        this.fireLocalWeapon(local, wDef);
      } else if (ammo.mag > 0) {
        ammo.mag--;
        this.fireLocalWeapon(local, wDef);
        if (ammo.mag === 0 && ammo.reserve > 0) {
          this.startReload(wDef.reloadTime);
        }
      } else if (ammo.reserve > 0) {
        this.startReload(wDef.reloadTime);
      }
    }

    if (inp.grenade && this.grenadesLeft > 0) {
      this.grenadesLeft--;
      this.throwGrenade(local);
    }

    this.recoilOffset = Math.max(0, this.recoilOffset - dt * 0.55);
    const recoilRecover = effectiveFire ? 5.5 : 10.5;
    this.recoilPitch = Math.max(0, this.recoilPitch - this.recoilPitch * Math.min(1, dt * recoilRecover));
    this.recoilYaw *= Math.max(0, 1 - dt * 11.0);
    this.swayX += (Math.max(-0.04, Math.min(0.04, -inp.lookDeltaX * 0.0004)) - this.swayX) * Math.min(1, dt * 10);
    this.swayY += (Math.max(-0.03, Math.min(0.03, inp.lookDeltaY * 0.0004)) - this.swayY) * Math.min(1, dt * 10);

    if (horizSpeed > 0.8 && this.localBody.onGround && !isSliding) {
      this.walkBobPhase += dt * (sprinting ? 12.5 : 8.5);
    }
    const bobScale = (1 - this.adsBlend * 0.85) * Math.min(1, horizSpeed / 6);
    const bobX = Math.cos(this.walkBobPhase) * 0.013 * bobScale;
    const bobY = Math.abs(Math.sin(this.walkBobPhase)) * 0.015 * bobScale;

    const hipX = 0.22;
    const hipY = -0.21;
    const hipZ = -0.42;
    const adsX = 0.0;
    const adsY = -0.105;
    const adsZ = -0.32;

    const px = hipX + (adsX - hipX) * this.adsBlend + this.swayX * (1 - this.adsBlend * 0.8) + bobX;
    const py =
      hipY +
      (adsY - hipY) * this.adsBlend +
      this.swayY * (1 - this.adsBlend * 0.8) -
      bobY -
      this.landingDip * 0.25;
    const pz = hipZ + (adsZ - hipZ) * this.adsBlend + this.recoilOffset * 0.85;

    this.viewmodelAnchor.visible = !(wDef.isScoped && this.adsBlend > 0.72);
    this.viewmodelAnchor.position.set(px, py, pz);

    let rotX = this.recoilOffset * 2.2;
    let rotY = 0;
    let rotZ = isSliding ? -0.24 : 0;

    if (sprinting) {
      rotX -= 0.22;
      rotY += 0.42;
      rotZ -= 0.14;
    }
    if (this.reloading && this.viewmodelRig) {
      const p = 1 - this.reloadTimer / this.reloadDuration;
      rotX -= Math.sin(p * Math.PI) * 0.45;
      rotZ += Math.sin(p * Math.PI) * 0.32;
      this.viewmodelRig.magazine.position.y = -Math.sin(p * Math.PI) * 0.16;
    } else if (this.viewmodelRig) {
      this.viewmodelRig.magazine.position.y = 0;
    }

    this.viewmodelAnchor.rotation.set(rotX, rotY, rotZ);
  }

  private startReload(duration: number): void {
    this.reloading = true;
    this.reloadDuration = duration;
    this.reloadTimer = duration;
    this.sound.playReload();
  }

  private fireLocalWeapon(local: PlayerState, wDef: (typeof WEAPONS)[WeaponId]): void {
    this.fireCooldown = 60 / wDef.rpm;
    this.recoilOffset = Math.min(0.12, this.recoilOffset + wDef.recoilKick * 0.85);
    const touchMult = this.input.isTouchDevice ? 0.55 : 0.85;
    const adsRecMult = this.adsBlend > 0.6 ? 0.72 : 1.0;
    this.recoilPitch = Math.min(0.11, this.recoilPitch + wDef.recoilClimb * touchMult * adsRecMult);
    this.recoilYaw = Math.max(-0.025, Math.min(0.025, this.recoilYaw + (Math.random() - 0.5) * wDef.recoilClimb * 0.45));
    local.shotsFired++;

    this.sound.playGunshot(wDef.soundType, 0);

    const muzzleWorld = new THREE.Vector3();
    if (this.viewmodelRig) {
      this.viewmodelRig.muzzlePoint.getWorldPosition(muzzleWorld);
      if (wDef.slot !== 'melee') {
        this.vfx.spawnMuzzleFlash(muzzleWorld, wDef.muzzleColor);
        this.viewmodelRig.muzzleFlashMesh.visible = true;
        this.muzzleFlash3DTimer = 0.045;
        const ejectWorld = new THREE.Vector3();
        this.viewmodelRig.ejectPoint.getWorldPosition(ejectWorld);
        const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion);
        this.vfx.spawnShellCasing(ejectWorld, right);
      }
    } else {
      muzzleWorld.copy(this.camera.position);
    }

    const spread = this.adsBlend > 0.6 ? wDef.adsSpread : wDef.hipSpread;

    const enemyTargets: THREE.Object3D[] = [];
    for (const [id, rig] of this.remoteRigs.entries()) {
      const p = this.players.get(id);
      if (p && p.alive && this.modeManager!.isEnemy(local, p)) {
        enemyTargets.push(rig.bodyGroup);
      }
    }
    const allTargets = [...enemyTargets, ...this.builtMap!.worldMeshes];

    let anyHit = false;
    let anyHeadshot = false;
    let anyKill = false;

    for (let i = 0; i < wDef.pellets; i++) {
      const dir = new THREE.Vector3(
        (Math.random() - 0.5) * spread * 2,
        (Math.random() - 0.5) * spread * 2,
        -1
      )
        .normalize()
        .applyQuaternion(this.camera.quaternion);

      this.raycaster.set(this.camera.position, dir);
      this.raycaster.far = wDef.range;
      const hits = this.raycaster.intersectObjects(allTargets, true);

      let endPoint = this.camera.position.clone().addScaledVector(dir, Math.min(wDef.range, 90));
      if (hits.length > 0) {
        const hit = hits[0];
        endPoint = hit.point;
        const pId = hit.object.userData?.playerId as string | undefined;
        const hitZone = hit.object.userData?.hitZone as 'head' | 'body' | undefined;
        const normal = hit.face
          ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld)
          : new THREE.Vector3(0, 1, 0);

        if (pId) {
          const victim = this.players.get(pId);
          if (victim && victim.alive && this.modeManager!.isEnemy(local, victim)) {
            const isHead = hitZone === 'head';
            const dmg = Math.round(wDef.damage * (isHead ? wDef.headshotMultiplier : 1));
            anyHit = true;
            if (isHead) anyHeadshot = true;
            const killed = this.applyDamage(local, victim, dmg, isHead, wDef.id);
            if (killed) anyKill = true;
            this.vfx.spawnImpactSparks(hit.point, normal, true);
            this.vfx.spawnDamageNumber(hit.point, dmg, isHead);
            this.remoteRigs.get(pId)?.triggerHitFlash();
            if (!victim.isBot) {
              this.network.sendCombatEvent({
                t: 'hit',
                fromId: local.id,
                targetId: victim.id,
                damage: dmg,
                headshot: isHead,
                weaponId: wDef.id
              });
            }
          }
        } else if (wDef.slot !== 'melee') {
          this.vfx.spawnBulletHole(hit.point, normal);
          this.vfx.spawnImpactSparks(hit.point, normal, false);
        }
      }

      if (wDef.slot !== 'melee') {
        this.vfx.spawnTracer(muzzleWorld, endPoint, wDef.muzzleColor);
      }

      if (i === 0) {
        this.network.sendCombatEvent({
          t: 'shot',
          fromId: local.id,
          weaponId: wDef.id,
          ox: muzzleWorld.x,
          oy: muzzleWorld.y,
          oz: muzzleWorld.z,
          dx: dir.x,
          dy: dir.y,
          dz: dir.z
        });
      }
    }

    if (anyHit) {
      local.shotsHit++;
      this.sound.playHitmarker(anyHeadshot, anyKill);
      this.callbacks.onHitmarker(anyHeadshot, anyKill);
      if (this.input.isTouchDevice && navigator.vibrate) { navigator.vibrate(anyKill ? 28 : 12); }
    }
  }

  private executeBotShot(
    bot: PlayerState,
    target: PlayerState,
    hitChance: number,
    headshotChance: number
  ): void {
    const wDef = WEAPONS[bot.weaponId];
    const start = new THREE.Vector3(bot.x, bot.y + 1.45, bot.z);
    const targetPos = new THREE.Vector3(
      target.x + (Math.random() - 0.5) * 0.8,
      target.y + 1.25,
      target.z + (Math.random() - 0.5) * 0.8
    );

    if (wDef.slot !== 'melee') {
      this.vfx.spawnTracer(start, targetPos, wDef.muzzleColor);
    }
    const distToLocal = start.distanceTo(this.camera.position);
    this.sound.playGunshot(wDef.soundType, distToLocal);

    if (Math.random() < hitChance) {
      const isHead = Math.random() < headshotChance;
      const dmg = Math.round(
        wDef.damage * (wDef.pellets > 1 ? 2.5 : 1) * (isHead ? wDef.headshotMultiplier : 1) * 0.65
      );
      this.applyDamage(bot, target, dmg, isHead, bot.weaponId);
      if (!target.isLocal) {
        this.remoteRigs.get(target.id)?.triggerHitFlash();
      }
    }
  }

  private applyDamage(
    attacker: PlayerState,
    victim: PlayerState,
    damage: number,
    headshot: boolean,
    weaponId: WeaponId | 'frag_grenade'
  ): boolean {
    if (!victim.alive) return false;
    victim.hp -= damage;

    if (victim.isLocal) {
      this.timeSinceDamaged = 0;
      this.screenShake = Math.min(1.0, this.screenShake + 0.45);
      const dx = attacker.x - victim.x;
      const dz = attacker.z - victim.z;
      const worldAngle = Math.atan2(dx, dz);
      const relAngle = worldAngle - victim.yaw;
      this.callbacks.onDamageTaken(relAngle, damage);
    }

    if (victim.hp <= 0) {
      victim.hp = 0;
      victim.alive = false;
      victim.deaths++;
      victim.streak = 0;
      victim.respawnTimer = 2.6;

      if (attacker.id !== victim.id) {
        attacker.kills++;
        attacker.streak++;
        const prevWeapon = attacker.weaponId;
        this.modeManager!.onKill(attacker, victim);

        if (attacker.isLocal && attacker.weaponId !== prevWeapon) {
          this.initAmmoForWeapon(attacker.weaponId);
          this.reloading = false;
          this.refreshViewmodel(attacker.weaponId, attacker.camoId);
        }

        this.killFeed.unshift({
          id: this.killFeedSeq++,
          killerName: attacker.name,
          killerTeam: attacker.team,
          victimName: victim.name,
          victimTeam: victim.team,
          weaponName: weaponId === 'frag_grenade' ? 'Frag Grenade' : WEAPONS[weaponId]?.name || 'Frag Grenade',
          headshot,
          timestamp: performance.now()
        });
        if (this.killFeed.length > 6) this.killFeed.pop();

        if (attacker.isLocal) {
          if (attacker.alive) {
            attacker.hp = Math.min(attacker.maxHp, attacker.hp + 25);
          }
          this.evaluateMedals(attacker, headshot);
        }
      }
      return true;
    }
    return false;
  }

  private evaluateMedals(local: PlayerState, headshot: boolean): void {
    if (!this.firstBloodAwarded) {
      this.firstBloodAwarded = true;
      this.sound.playMedal();
      this.callbacks.onMedal({ title: 'FIRST BLOOD', subtitle: '+50 BONUS', color: '#ff4655' });
      local.score += 50;
      return;
    }

    this.multiKillCount++;
    this.multiKillTimer = 4.2;

    if (this.multiKillCount === 2) {
      this.sound.playMedal();
      this.callbacks.onMedal({ title: 'DOUBLE KILL', subtitle: 'RAPID ELIMINATION', color: '#f59e0b' });
    } else if (this.multiKillCount === 3) {
      this.sound.playMedal();
      this.callbacks.onMedal({ title: 'TRIPLE KILL', subtitle: 'UNSTOPPABLE MOMENTUM', color: '#f97316' });
    } else if (local.streak === 5) {
      this.sound.playMedal();
      this.callbacks.onMedal({ title: 'KILLING SPREE', subtitle: '5 ELIMINATIONS IN A ROW', color: '#00e5ff' });
    } else if (headshot) {
      this.callbacks.onMedal({ title: 'HEADSHOT', subtitle: 'PRECISION STRIKE', color: '#ef4444' });
    }
  }

  private throwGrenade(owner: PlayerState): void {
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
    const startPos = this.camera.position.clone().addScaledVector(dir, 0.7);
    const vel = dir.multiplyScalar(18.5).add(new THREE.Vector3(0, 4.5, 0));

    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 10, 8),
      new THREE.MeshStandardMaterial({
        color: 0x3b4d3b,
        emissive: 0xff3b30,
        emissiveIntensity: 1.0,
        metalness: 0.6,
        roughness: 0.4
      })
    );
    mesh.position.copy(startPos);
    this.scene.add(mesh);

    this.activeGrenades.push({
      id: this.grenadeIdSeq++,
      ownerId: owner.id,
      mesh,
      pos: startPos,
      vel,
      fuse: 2.2
    });
  }

  private detonateGrenade(g: ActiveGrenade): void {
    this.vfx.spawnExplosion(g.pos);
    this.sound.playExplosion(g.pos.distanceTo(this.camera.position));

    const owner = this.players.get(g.ownerId);
    const blastRadius = 9.5;
    for (const p of this.players.values()) {
      if (!p.alive) continue;
      const dx = p.x - g.pos.x;
      const dz = p.z - g.pos.z;
      const dist = Math.hypot(dx, p.y + 1.0 - g.pos.y, dz);
      if (dist < blastRadius) {
        if (owner && (p.id === owner.id || this.modeManager!.isEnemy(owner, p))) {
          const falloff = 1 - dist / blastRadius;
          const dmg = Math.round(120 * falloff);
          this.applyDamage(owner, p, dmg, false, 'frag_grenade');
          // Physical blast knockback impulse on local player
          if (p.isLocal && dist > 0.1) {
            this.localBody.vx += (dx / dist) * 11 * falloff;
            this.localBody.vz += (dz / dist) * 11 * falloff;
            this.localBody.vy += 5.5 * falloff;
            this.localBody.onGround = false;
          }
        }
      }
    }
    if (g.pos.distanceTo(this.camera.position) < 16) {
      this.screenShake = Math.min(1.2, this.screenShake + 0.75);
    }
  }
}
