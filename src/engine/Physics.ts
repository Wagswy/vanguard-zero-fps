import * as THREE from 'three';

export interface CharacterBody {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  onGround: boolean;
}

const PLAYER_RADIUS = 0.44;
const PLAYER_HEIGHT_STAND = 1.82;
const PLAYER_HEIGHT_CROUCH = 1.25;
const STEP_HEIGHT = 0.65;
const GRAVITY = 26.0;

export function moveCharacter(
  body: CharacterBody,
  wishX: number,
  wishZ: number,
  jumpRequested: boolean,
  crouching: boolean,
  dt: number,
  colliders: THREE.Box3[],
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number }
): void {
  const height = crouching ? PLAYER_HEIGHT_CROUCH : PLAYER_HEIGHT_STAND;
  const accel = body.onGround ? 15.0 : 4.2;

  body.vx += (wishX - body.vx) * Math.min(1, accel * dt);
  body.vz += (wishZ - body.vz) * Math.min(1, accel * dt);

  if (jumpRequested && body.onGround) {
    body.vy = 9.2;
    body.onGround = false;
  }

  body.vy -= GRAVITY * dt;

  // Horizontal X movement + step-up
  const nextX = Math.max(bounds.minX, Math.min(bounds.maxX, body.x + body.vx * dt));
  if (!collides(nextX, body.y, body.z, height, colliders)) {
    body.x = nextX;
  } else if (body.onGround && !collides(nextX, body.y + STEP_HEIGHT, body.z, height, colliders)) {
    body.x = nextX;
    body.y += STEP_HEIGHT;
  } else {
    body.vx = 0;
  }

  // Horizontal Z movement + step-up
  const nextZ = Math.max(bounds.minZ, Math.min(bounds.maxZ, body.z + body.vz * dt));
  if (!collides(body.x, body.y, nextZ, height, colliders)) {
    body.z = nextZ;
  } else if (body.onGround && !collides(body.x, body.y + STEP_HEIGHT, nextZ, height, colliders)) {
    body.z = nextZ;
    body.y += STEP_HEIGHT;
  } else {
    body.vz = 0;
  }

  // Vertical Y movement
  const nextY = body.y + body.vy * dt;
  if (body.vy <= 0) {
    const floorY = findHighestFloor(body.x, body.y, nextY, body.z, colliders);
    if (floorY !== null) {
      body.y = floorY;
      body.vy = 0;
      body.onGround = true;
    } else {
      body.y = nextY;
      body.onGround = false;
    }
  } else {
    if (collides(body.x, nextY, body.z, height, colliders)) {
      body.vy = 0;
    } else {
      body.y = nextY;
      body.onGround = false;
    }
  }

  // Safety floor clamp
  if (body.y < 0) {
    body.y = 0;
    body.vy = 0;
    body.onGround = true;
  }
}

function collides(
  x: number,
  y: number,
  z: number,
  height: number,
  colliders: THREE.Box3[]
): boolean {
  const minX = x - PLAYER_RADIUS;
  const maxX = x + PLAYER_RADIUS;
  const minY = y + 0.08;
  const maxY = y + height;
  const minZ = z - PLAYER_RADIUS;
  const maxZ = z + PLAYER_RADIUS;

  for (let i = 0; i < colliders.length; i++) {
    const b = colliders[i];
    if (
      maxX > b.min.x &&
      minX < b.max.x &&
      maxY > b.min.y &&
      minY < b.max.y &&
      maxZ > b.min.z &&
      minZ < b.max.z
    ) {
      return true;
    }
  }
  return false;
}

function findHighestFloor(
  x: number,
  oldY: number,
  newY: number,
  z: number,
  colliders: THREE.Box3[]
): number | null {
  const minX = x - PLAYER_RADIUS;
  const maxX = x + PLAYER_RADIUS;
  const minZ = z - PLAYER_RADIUS;
  const maxZ = z + PLAYER_RADIUS;
  let bestY: number | null = null;

  for (let i = 0; i < colliders.length; i++) {
    const b = colliders[i];
    if (maxX > b.min.x && minX < b.max.x && maxZ > b.min.z && minZ < b.max.z) {
      if (b.max.y <= oldY + 0.2 && b.max.y >= newY - 0.05) {
        if (bestY === null || b.max.y > bestY) {
          bestY = b.max.y;
        }
      }
    }
  }
  return bestY;
}

export interface ActiveGrenade {
  id: number;
  ownerId: string;
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  fuse: number;
}

export function stepGrenade(
  g: ActiveGrenade,
  dt: number,
  colliders: THREE.Box3[],
  onBounce: (pos: THREE.Vector3) => void
): boolean {
  g.fuse -= dt;
  g.vel.y -= 19.5 * dt;

  const nextPos = g.pos.clone().addScaledVector(g.vel, dt);
  const rad = 0.14;

  // Simple AABB bounce checks
  for (let i = 0; i < colliders.length; i++) {
    const b = colliders[i];
    if (
      nextPos.x + rad > b.min.x &&
      nextPos.x - rad < b.max.x &&
      nextPos.y + rad > b.min.y &&
      nextPos.y - rad < b.max.y &&
      nextPos.z + rad > b.min.z &&
      nextPos.z - rad < b.max.z
    ) {
      if (g.pos.y >= b.max.y) {
        nextPos.y = b.max.y + rad;
        g.vel.y = Math.abs(g.vel.y) * 0.45;
        g.vel.x *= 0.72;
        g.vel.z *= 0.72;
      } else if (g.pos.x <= b.min.x || g.pos.x >= b.max.x) {
        g.vel.x = -g.vel.x * 0.55;
        nextPos.x = g.pos.x;
      } else {
        g.vel.z = -g.vel.z * 0.55;
        nextPos.z = g.pos.z;
      }
      if (g.vel.length() > 1.8) onBounce(nextPos);
      break;
    }
  }

  if (nextPos.y < rad) {
    nextPos.y = rad;
    g.vel.y = Math.abs(g.vel.y) * 0.42;
    g.vel.x *= 0.7;
    g.vel.z *= 0.7;
    if (g.vel.length() > 1.8) onBounce(nextPos);
  }

  g.pos.copy(nextPos);
  g.mesh.position.copy(g.pos);
  g.mesh.rotation.x += dt * 7;
  g.mesh.rotation.z += dt * 5;

  return g.fuse <= 0;
}

export function hasLineOfSight(
  from: THREE.Vector3,
  to: THREE.Vector3,
  colliders: THREE.Box3[]
): boolean {
  const dir = to.clone().sub(from);
  const dist = dir.length();
  if (dist < 0.1) return true;
  dir.divideScalar(dist);

  const ray = new THREE.Ray(from, dir);
  const hit = new THREE.Vector3();
  for (let i = 0; i < colliders.length; i++) {
    if (ray.intersectBox(colliders[i], hit)) {
      if (hit.distanceTo(from) < dist - 0.35) {
        return false;
      }
    }
  }
  return true;
}
