import * as THREE from 'three';

export interface CharacterBody {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  onGround: boolean;
  coyoteTimer?: number;
  jumpBufferTimer?: number;
  slideTimer?: number;
  slideCooldown?: number;
  slideDirX?: number;
  slideDirZ?: number;
  lastLandingSpeed?: number;
}

const PLAYER_RADIUS = 0.44;
const PLAYER_HEIGHT_STAND = 1.82;
const PLAYER_HEIGHT_CROUCH = 1.2;
const STEP_HEIGHT = 0.68;
const GRAVITY = 27.5;

export function moveCharacter(
  body: CharacterBody,
  wishX: number,
  wishZ: number,
  jumpRequested: boolean,
  crouching: boolean,
  dt: number,
  colliders: THREE.Box3[],
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number },
  sprinting = false
): void {
  body.coyoteTimer = body.coyoteTimer ?? 0;
  body.jumpBufferTimer = body.jumpBufferTimer ?? 0;
  body.slideTimer = body.slideTimer ?? 0;
  body.slideCooldown = Math.max(0, (body.slideCooldown ?? 0) - dt);
  body.lastLandingSpeed = 0;

  // Coyote time & jump buffer for crisp, forgiving platforming off stairs/catwalks
  if (body.onGround) {
    body.coyoteTimer = 0.13;
  } else {
    body.coyoteTimer = Math.max(0, body.coyoteTimer - dt);
  }

  if (jumpRequested) {
    body.jumpBufferTimer = 0.13;
  } else {
    body.jumpBufferTimer = Math.max(0, body.jumpBufferTimer - dt);
  }

  // Trigger tactical crouch-slide when pressing crouch while moving fast on ground
  const horizSpeed = Math.hypot(body.vx, body.vz);
  if (
    crouching &&
    body.onGround &&
    body.slideTimer <= 0 &&
    body.slideCooldown <= 0 &&
    (sprinting || horizSpeed > 7.4)
  ) {
    const dirLen = Math.max(0.01, horizSpeed);
    body.slideDirX = body.vx / dirLen;
    body.slideDirZ = body.vz / dirLen;
    body.slideTimer = 0.58;
    body.slideCooldown = 1.15;
    body.vx = body.slideDirX * 12.6;
    body.vz = body.slideDirZ * 12.6;
  }

  if (body.slideTimer > 0) {
    body.slideTimer = Math.max(0, body.slideTimer - dt);
    const decay = Math.pow(0.18, dt);
    body.vx *= decay;
    body.vz *= decay;
    // Allow slight steering during slide
    body.vx += wishX * dt * 1.2;
    body.vz += wishZ * dt * 1.2;
    if (!crouching && body.slideTimer < 0.35) {
      body.slideTimer = 0;
    }
  } else {
    const accel = body.onGround ? 16.5 : 4.8;
    body.vx += (wishX - body.vx) * Math.min(1, accel * dt);
    body.vz += (wishZ - body.vz) * Math.min(1, accel * dt);
  }

  // Execute buffered jump with coyote time + Deadshot.io-style Slide-Jump momentum launch!
  if (body.jumpBufferTimer > 0 && body.coyoteTimer > 0) {
    const wasSliding = body.slideTimer > 0.05;
    body.vy = wasSliding ? 10.2 : 9.6;
    if (wasSliding) {
      body.vx *= 1.18;
      body.vz *= 1.18;
    }
    body.onGround = false;
    body.coyoteTimer = 0;
    body.jumpBufferTimer = 0;
    body.slideTimer = 0;
  }

  body.vy -= GRAVITY * dt;

  const height = crouching || body.slideTimer > 0 ? PLAYER_HEIGHT_CROUCH : PLAYER_HEIGHT_STAND;

  // Sub-step horizontal movement to prevent tunneling at slide/sprint speeds
  const subSteps = Math.hypot(body.vx * dt, body.vz * dt) > 0.32 ? 2 : 1;
  const subDt = dt / subSteps;

  for (let s = 0; s < subSteps; s++) {
    const nextX = Math.max(bounds.minX, Math.min(bounds.maxX, body.x + body.vx * subDt));
    if (!collides(nextX, body.y, body.z, height, colliders)) {
      body.x = nextX;
    } else if (body.onGround && !collides(nextX, body.y + STEP_HEIGHT, body.z, height, colliders)) {
      body.x = nextX;
      body.y += STEP_HEIGHT;
    } else {
      body.vx = 0;
    }

    const nextZ = Math.max(bounds.minZ, Math.min(bounds.maxZ, body.z + body.vz * subDt));
    if (!collides(body.x, body.y, nextZ, height, colliders)) {
      body.z = nextZ;
    } else if (body.onGround && !collides(body.x, body.y + STEP_HEIGHT, nextZ, height, colliders)) {
      body.z = nextZ;
      body.y += STEP_HEIGHT;
    } else {
      body.vz = 0;
    }
  }

  // Vertical Y movement
  const wasAirborne = !body.onGround;
  const fallSpeed = -body.vy;
  const nextY = body.y + body.vy * dt;

  if (body.vy <= 0) {
    const floorY = findHighestFloor(body.x, body.y, nextY, body.z, colliders);
    if (floorY !== null) {
      body.y = floorY;
      body.vy = 0;
      body.onGround = true;
      if (wasAirborne && fallSpeed > 3.5) {
        body.lastLandingSpeed = fallSpeed;
      }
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

  if (body.y < 0) {
    body.y = 0;
    if (wasAirborne && fallSpeed > 3.5) body.lastLandingSpeed = fallSpeed;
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
      if (b.max.y <= oldY + 0.24 && b.max.y >= newY - 0.06) {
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
  g.vel.y -= 20.5 * dt;

  const nextPos = g.pos.clone().addScaledVector(g.vel, dt);
  const rad = 0.14;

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
        g.vel.y = Math.abs(g.vel.y) * 0.48;
        g.vel.x *= 0.74;
        g.vel.z *= 0.74;
      } else if (g.pos.x <= b.min.x || g.pos.x >= b.max.x) {
        g.vel.x = -g.vel.x * 0.58;
        nextPos.x = g.pos.x;
      } else {
        g.vel.z = -g.vel.z * 0.58;
        nextPos.z = g.pos.z;
      }
      if (g.vel.length() > 1.6) onBounce(nextPos);
      break;
    }
  }

  if (nextPos.y < rad) {
    nextPos.y = rad;
    g.vel.y = Math.abs(g.vel.y) * 0.45;
    g.vel.x *= 0.72;
    g.vel.z *= 0.72;
    if (g.vel.length() > 1.6) onBounce(nextPos);
  }

  g.pos.copy(nextPos);
  g.mesh.position.copy(g.pos);
  g.mesh.rotation.x += dt * 7.5;
  g.mesh.rotation.z += dt * 5.2;

  // Blinking red fuse LED intensity
  const mat = g.mesh.material as THREE.MeshStandardMaterial;
  const blink = Math.sin(g.fuse * (g.fuse < 0.8 ? 28 : 12)) > 0 ? 2.2 : 0.4;
  mat.emissiveIntensity = blink;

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
