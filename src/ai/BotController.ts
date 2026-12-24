import * as THREE from 'three';
import { BotDifficulty, CaptureZoneState, PlayerState } from '../types';
import { MapDefinition } from '../maps/MapTypes';
import { CharacterBody, hasLineOfSight, moveCharacter } from '../engine/Physics';
import { WEAPONS } from '../weapons/WeaponRegistry';

export interface BotFireAction {
  bot: PlayerState;
  target: PlayerState;
  hitChance: number;
  headshotChance: number;
}

interface BotBrain {
  waypointIdx: number;
  strafeDir: number;
  strafeTimer: number;
  fireCooldown: number;
  reactionTimer: number;
  body: CharacterBody;
  stuckTimer: number;
  lastPos: THREE.Vector3;
}

export const BOT_NAMES = [
  'VIPER-01',
  'GHOST-7',
  'KESTREL',
  'REAPER',
  'SPECTRE',
  'NOMAD',
  'FALCON',
  'WARDEN',
  'CIPHER',
  'VALKYRIE'
];

export class BotController {
  private brains = new Map<string, BotBrain>();
  private difficulty: BotDifficulty = 'medium';

  public setDifficulty(diff: BotDifficulty): void {
    this.difficulty = diff;
  }

  public reset(): void {
    this.brains.clear();
  }

  public syncSpawn(p: PlayerState): void {
    const existing = this.brains.get(p.id);
    if (existing) {
      existing.body.x = p.x;
      existing.body.y = p.y;
      existing.body.z = p.z;
      existing.body.vx = 0;
      existing.body.vy = 0;
      existing.body.vz = 0;
      existing.body.onGround = true;
      existing.fireCooldown = 0.6;
      existing.lastPos.set(p.x, p.y, p.z);
    }
  }

  private getOrCreateBrain(p: PlayerState, map: MapDefinition): BotBrain {
    let b = this.brains.get(p.id);
    if (!b) {
      b = {
        waypointIdx: Math.floor(Math.random() * map.waypoints.length),
        strafeDir: Math.random() > 0.5 ? 1 : -1,
        strafeTimer: 1.2 + Math.random() * 1.5,
        fireCooldown: 0.4 + Math.random() * 0.4,
        reactionTimer: 0,
        body: { x: p.x, y: p.y, z: p.z, vx: 0, vy: 0, vz: 0, onGround: true },
        stuckTimer: 0,
        lastPos: new THREE.Vector3(p.x, p.y, p.z)
      };
      this.brains.set(p.id, b);
    }
    return b;
  }

  public update(
    dt: number,
    players: PlayerState[],
    map: MapDefinition,
    colliders: THREE.Box3[],
    zones: CaptureZoneState[],
    isEnemyFn: (a: PlayerState, b: PlayerState) => boolean
  ): BotFireAction[] {
    const actions: BotFireAction[] = [];

    const tuning =
      this.difficulty === 'easy'
        ? { speed: 5.2, reaction: 0.42, hit: 0.24, head: 0.08, fireRateMult: 0.58 }
        : this.difficulty === 'hard'
          ? { speed: 7.4, reaction: 0.12, hit: 0.54, head: 0.24, fireRateMult: 0.92 }
          : { speed: 6.4, reaction: 0.25, hit: 0.38, head: 0.14, fireRateMult: 0.76 };

    for (const bot of players) {
      if (!bot.isBot || !bot.alive) continue;
      const brain = this.getOrCreateBrain(bot, map);

      brain.body.x = bot.x;
      brain.body.y = bot.y;
      brain.body.z = bot.z;

      // Find nearest visible enemy
      let bestTarget: PlayerState | null = null;
      let bestDist = 64;
      const botEye = new THREE.Vector3(bot.x, bot.y + 1.55, bot.z);

      for (const other of players) {
        if (!other.alive || !isEnemyFn(bot, other)) continue;
        const d = Math.hypot(other.x - bot.x, other.z - bot.z);
        if (d < bestDist) {
          const otherEye = new THREE.Vector3(other.x, other.y + 1.45, other.z);
          if (hasLineOfSight(botEye, otherEye, colliders)) {
            bestDist = d;
            bestTarget = other;
          }
        }
      }

      let wishX = 0;
      let wishZ = 0;
      let jump = false;

      if (bestTarget) {
        // Aim at enemy
        const dx = bestTarget.x - bot.x;
        const dz = bestTarget.z - bot.z;
        const dy = bestTarget.y - bot.y;
        const desiredYaw = Math.atan2(-dx, -dz);
        const horiz = Math.max(0.1, Math.hypot(dx, dz));
        const desiredPitch = Math.atan2(dy, horiz);

        bot.yaw = lerpAngle(bot.yaw, desiredYaw, Math.min(1, dt * 10));
        bot.pitch = bot.pitch + (desiredPitch - bot.pitch) * Math.min(1, dt * 10);

        // Tactical strafe during gunfight
        brain.strafeTimer -= dt;
        if (brain.strafeTimer <= 0) {
          brain.strafeDir = -brain.strafeDir;
          brain.strafeTimer = 0.7 + Math.random() * 1.1;
        }
        const rightX = Math.cos(bot.yaw);
        const rightZ = -Math.sin(bot.yaw);
        const fwdX = -Math.sin(bot.yaw);
        const fwdZ = -Math.cos(bot.yaw);

        const weapon = WEAPONS[bot.weaponId];
        const idealDist =
          weapon.slot === 'melee' ? 2.0 : weapon.id === 'shotgun_m870' ? 9.0 : weapon.isScoped ? 28 : 16;
        const push = bestDist > idealDist + 4 ? 0.65 : bestDist < idealDist - 4 ? -0.45 : 0;

        wishX = (rightX * brain.strafeDir * 0.75 + fwdX * push) * tuning.speed;
        wishZ = (rightZ * brain.strafeDir * 0.75 + fwdZ * push) * tuning.speed;
        bot.sprinting = false;

        // Fire decision
        brain.reactionTimer += dt;
        brain.fireCooldown -= dt;
        if (brain.reactionTimer >= tuning.reaction && brain.fireCooldown <= 0 && bestDist <= weapon.range) {
          const baseInterval = 60 / weapon.rpm;
          brain.fireCooldown = Math.max(0.12, baseInterval / tuning.fireRateMult);
          const distPenalty = Math.max(0.35, 1 - bestDist / 80);
          actions.push({
            bot,
            target: bestTarget,
            hitChance: tuning.hit * distPenalty,
            headshotChance: tuning.head
          });
        }
      } else {
        brain.reactionTimer = 0;
        // Navigate toward Domination objective or waypoint
        let goalX = map.waypoints[brain.waypointIdx].x;
        let goalZ = map.waypoints[brain.waypointIdx].z;

        if (zones.length > 0) {
          const uncapped = zones.filter((z) => z.owner !== bot.team);
          if (uncapped.length > 0 && Math.random() < 0.75) {
            const targetZone = uncapped[brain.waypointIdx % uncapped.length];
            goalX = targetZone.x;
            goalZ = targetZone.z;
          }
        }

        const dx = goalX - bot.x;
        const dz = goalZ - bot.z;
        const dist = Math.hypot(dx, dz);

        if (dist < 2.8) {
          brain.waypointIdx = Math.floor(Math.random() * map.waypoints.length);
        } else {
          const desiredYaw = Math.atan2(-dx, -dz);
          bot.yaw = lerpAngle(bot.yaw, desiredYaw, Math.min(1, dt * 6.5));
          bot.pitch *= 0.9;
          wishX = (dx / dist) * tuning.speed * 1.12;
          wishZ = (dz / dist) * tuning.speed * 1.12;
          bot.sprinting = true;
        }

        // Unstick detection
        brain.stuckTimer += dt;
        if (brain.stuckTimer > 1.2) {
          brain.stuckTimer = 0;
          const moved = brain.lastPos.distanceTo(new THREE.Vector3(bot.x, bot.y, bot.z));
          if (moved < 0.65) {
            brain.waypointIdx = Math.floor(Math.random() * map.waypoints.length);
            jump = true;
          }
          brain.lastPos.set(bot.x, bot.y, bot.z);
        }
      }

      moveCharacter(brain.body, wishX, wishZ, jump, false, dt, colliders, map.bounds);
      bot.x = brain.body.x;
      bot.y = brain.body.y;
      bot.z = brain.body.z;
      bot.vx = brain.body.vx;
      bot.vy = brain.body.vy;
      bot.vz = brain.body.vz;
    }

    return actions;
  }
}

function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  return a + diff * t;
}
