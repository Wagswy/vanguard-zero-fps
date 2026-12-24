import * as THREE from 'three';
import { CaptureZoneState, MatchConfig, ModeId, PlayerState, TeamId } from '../types';
import { ZoneAnchor } from '../maps/MapTypes';
import { GUN_GAME_LADDER } from '../weapons/WeaponRegistry';

export interface ModeMeta {
  id: ModeId;
  name: string;
  shortName: string;
  description: string;
  defaultScoreLimit: number;
  defaultTimeLimitSec: number;
  teamBased: boolean;
}

export const MODES: Record<ModeId, ModeMeta> = {
  tdm: {
    id: 'tdm',
    name: 'Team Deathmatch',
    shortName: 'TDM',
    description: 'Alpha vs. Bravo squads. First team to reach the kill target wins.',
    defaultScoreLimit: 40,
    defaultTimeLimitSec: 420,
    teamBased: true
  },
  ffa: {
    id: 'ffa',
    name: 'Free-For-All',
    shortName: 'FFA',
    description: 'Every operator for themselves. Race to 25 eliminations.',
    defaultScoreLimit: 25,
    defaultTimeLimitSec: 360,
    teamBased: false
  },
  domination: {
    id: 'domination',
    name: 'Domination',
    shortName: 'DOM',
    description: 'Capture and hold zones A, B, and C to rack up control points.',
    defaultScoreLimit: 150,
    defaultTimeLimitSec: 480,
    teamBased: true
  },
  gungame: {
    id: 'gungame',
    name: 'Gun Game',
    shortName: 'GUN',
    description: 'Advance through all 8 weapons with every kill. First to finish wins.',
    defaultScoreLimit: GUN_GAME_LADDER.length,
    defaultTimeLimitSec: 420,
    teamBased: false
  }
};

export const MODE_LIST: ModeMeta[] = [MODES.tdm, MODES.ffa, MODES.domination, MODES.gungame];

interface ZoneVisual {
  group: THREE.Group;
  ringMat: THREE.MeshBasicMaterial;
  beamMat: THREE.MeshBasicMaterial;
}

export class ModeManager {
  public config: MatchConfig;
  public alphaScore = 0;
  public bravoScore = 0;
  public timeRemaining = 420;
  public zones: CaptureZoneState[] = [];
  public finished = false;
  public winnerLabel = '';

  private zoneVisuals = new Map<string, ZoneVisual>();
  private scoreTickAccum = 0;
  private zoneGroup = new THREE.Group();

  constructor(config: MatchConfig) {
    this.config = config;
    this.timeRemaining = config.timeLimitSec;
    this.zoneGroup.name = 'domination_zones';
  }

  public initZones(scene: THREE.Scene, anchors: ZoneAnchor[]): void {
    this.dispose(scene);
    this.zones = [];
    this.zoneVisuals.clear();

    if (this.config.modeId !== 'domination') return;

    this.zoneGroup = new THREE.Group();
    scene.add(this.zoneGroup);

    for (const a of anchors) {
      this.zones.push({
        id: a.id,
        x: a.x,
        y: a.y,
        z: a.z,
        radius: a.radius,
        owner: 'neutral',
        progress: 0,
        contested: false
      });

      const grp = new THREE.Group();
      grp.position.set(a.x, a.y + 0.08, a.z);

      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xdbeafe,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.78
      });
      const ring = new THREE.Mesh(new THREE.RingGeometry(a.radius - 0.35, a.radius, 36), ringMat);
      ring.rotation.x = -Math.PI / 2;
      grp.add(ring);

      const beamMat = new THREE.MeshBasicMaterial({
        color: 0xdbeafe,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(a.radius * 0.96, a.radius * 0.96, 3.2, 24, 1, true),
        beamMat
      );
      beam.position.y = 1.6;
      grp.add(beam);

      // Floating pillar beacon
      const beacon = new THREE.Mesh(new THREE.BoxGeometry(0.45, 5.5, 0.45), ringMat);
      beacon.position.y = 2.75;
      grp.add(beacon);

      this.zoneGroup.add(grp);
      this.zoneVisuals.set(a.id, { group: grp, ringMat, beamMat });
    }
  }

  public dispose(scene: THREE.Scene): void {
    if (this.zoneGroup.parent === scene) {
      scene.remove(this.zoneGroup);
    }
  }

  public isEnemy(a: PlayerState, b: PlayerState): boolean {
    if (a.id === b.id) return false;
    if (!MODES[this.config.modeId].teamBased) return true;
    return a.team !== b.team;
  }

  public onKill(killer: PlayerState, _victim: PlayerState): void {
    if (this.finished) return;

    if (this.config.modeId === 'tdm') {
      if (killer.team === 'alpha') this.alphaScore++;
      else if (killer.team === 'bravo') this.bravoScore++;
      killer.score += 100;
      if (this.alphaScore >= this.config.scoreLimit) {
        this.finishMatch('ALPHA SQUAD WINS');
      } else if (this.bravoScore >= this.config.scoreLimit) {
        this.finishMatch('BRAVO SQUAD WINS');
      }
    } else if (this.config.modeId === 'ffa') {
      killer.score += 100;
      if (killer.kills >= this.config.scoreLimit) {
        this.finishMatch(`${killer.name.toUpperCase()} WINS`);
      }
    } else if (this.config.modeId === 'domination') {
      killer.score += 100;
    } else if (this.config.modeId === 'gungame') {
      killer.gunGameLevel++;
      killer.score += 150;
      if (killer.gunGameLevel >= GUN_GAME_LADDER.length) {
        this.finishMatch(`${killer.name.toUpperCase()} WINS ARMS RACE`);
      } else {
        killer.weaponId = GUN_GAME_LADDER[killer.gunGameLevel];
      }
    }
  }

  public update(dt: number, players: PlayerState[]): void {
    if (this.finished) return;

    this.timeRemaining = Math.max(0, this.timeRemaining - dt);
    if (this.timeRemaining <= 0) {
      this.resolveTimeout(players);
      return;
    }

    if (this.config.modeId !== 'domination') return;

    // Update capture zones
    for (const z of this.zones) {
      let alphaCount = 0;
      let bravoCount = 0;

      for (const p of players) {
        if (!p.alive) continue;
        const dx = p.x - z.x;
        const dz = p.z - z.z;
        const dy = Math.abs(p.y - z.y);
        if (dx * dx + dz * dz <= z.radius * z.radius && dy < 3.5) {
          if (p.team === 'alpha') alphaCount++;
          else if (p.team === 'bravo') bravoCount++;
        }
      }

      z.contested = alphaCount > 0 && bravoCount > 0;
      if (!z.contested) {
        if (alphaCount > 0) {
          z.progress = Math.min(100, z.progress + dt * (22 + alphaCount * 8));
        } else if (bravoCount > 0) {
          z.progress = Math.max(-100, z.progress - dt * (22 + bravoCount * 8));
        }
      }

      const prevOwner = z.owner;
      if (z.progress >= 100) z.owner = 'alpha';
      else if (z.progress <= -100) z.owner = 'bravo';
      else if (Math.abs(z.progress) < 15 && prevOwner !== 'neutral') {
        z.owner = 'neutral';
      }

      // Award capture score
      if (prevOwner !== z.owner && z.owner !== 'neutral') {
        for (const p of players) {
          if (!p.alive || p.team !== z.owner) continue;
          const dx = p.x - z.x;
          const dz = p.z - z.z;
          if (dx * dx + dz * dz <= z.radius * z.radius) {
            p.score += 150;
          }
        }
      }

      // Update 3D holographic ring color
      const vis = this.zoneVisuals.get(z.id);
      if (vis) {
        const col =
          z.contested
            ? 0xfbbf24
            : z.owner === 'alpha'
              ? 0x00d8ff
              : z.owner === 'bravo'
                ? 0xff4655
                : 0xdbeafe;
        vis.ringMat.color.setHex(col);
        vis.beamMat.color.setHex(col);
        vis.group.rotation.y += dt * 0.6;
      }
    }

    // Generate Domination points every 1.25s per held zone
    this.scoreTickAccum += dt;
    if (this.scoreTickAccum >= 1.25) {
      this.scoreTickAccum -= 1.25;
      for (const z of this.zones) {
        if (z.owner === 'alpha') this.alphaScore += 1;
        else if (z.owner === 'bravo') this.bravoScore += 1;
      }
      if (this.alphaScore >= this.config.scoreLimit) {
        this.finishMatch('ALPHA DOMINATES');
      } else if (this.bravoScore >= this.config.scoreLimit) {
        this.finishMatch('BRAVO DOMINATES');
      }
    }
  }

  private resolveTimeout(players: PlayerState[]): void {
    if (MODES[this.config.modeId].teamBased) {
      if (this.alphaScore > this.bravoScore) this.finishMatch('ALPHA SQUAD WINS');
      else if (this.bravoScore > this.alphaScore) this.finishMatch('BRAVO SQUAD WINS');
      else this.finishMatch('DRAW MATCH');
    } else {
      const sorted = [...players].sort((a, b) => b.kills - a.kills || b.score - a.score);
      const top = sorted[0];
      this.finishMatch(top ? `${top.name.toUpperCase()} WINS` : 'MATCH COMPLETE');
    }
  }

  private finishMatch(label: string): void {
    this.finished = true;
    this.winnerLabel = label;
  }

  public assignTeam(players: PlayerState[]): TeamId {
    if (!MODES[this.config.modeId].teamBased) return 'ffa';
    const alpha = players.filter((p) => p.team === 'alpha').length;
    const bravo = players.filter((p) => p.team === 'bravo').length;
    return alpha <= bravo ? 'alpha' : 'bravo';
  }
}
