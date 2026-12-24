import * as THREE from 'three';
import { QualityPreset } from '../types';

interface PooledSpark {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  active: boolean;
}

interface PooledTracer {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
  active: boolean;
}

interface PooledShell {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  life: number;
  active: boolean;
}

interface PooledExplosion {
  ring: THREE.Mesh;
  core: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  coreMat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
  active: boolean;
}

interface DamagePopup {
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  velY: number;
  life: number;
  maxLife: number;
  active: boolean;
}

const UP_AXIS = new THREE.Vector3(0, 1, 0);
const TMP_DIR = new THREE.Vector3();
const TMP_MID = new THREE.Vector3();
const TMP_LOOK = new THREE.Vector3();

export class CombatVFX {
  private scene: THREE.Scene;
  private sparks: PooledSpark[] = [];
  private tracers: PooledTracer[] = [];
  private shells: PooledShell[] = [];
  private decals: THREE.Mesh[] = [];
  private decalCursor = 0;
  private explosions: PooledExplosion[] = [];
  private dmgPopups: DamagePopup[] = [];
  private dmgTexCache = new Map<string, THREE.CanvasTexture>();

  private muzzleLight: THREE.PointLight;
  private muzzleFlashTimer = 0;

  private maxDecals = 48;
  private maxSparks = 48;

  private sparkGeo = new THREE.BoxGeometry(0.042, 0.042, 0.042);
  private sparkMatHit = new THREE.MeshBasicMaterial({ color: 0xff4655 });
  private sparkMatWorld = new THREE.MeshBasicMaterial({ color: 0xffd166 });
  private tracerGeo = new THREE.CylinderGeometry(0.012, 0.012, 1, 5, 1, true);
  private shellGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.03, 5);
  private shellMat = new THREE.MeshStandardMaterial({ color: 0xe2b14c, metalness: 0.85, roughness: 0.25 });
  private decalGeo = new THREE.CircleGeometry(0.062, 8);
  private decalMat: THREE.MeshBasicMaterial;

  constructor(scene: THREE.Scene) {
    this.scene = scene;

    // Procedural bullet hole decal texture
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 28);
    g.addColorStop(0, 'rgba(8,8,10,0.95)');
    g.addColorStop(0.45, 'rgba(28,26,24,0.82)');
    g.addColorStop(0.75, 'rgba(70,65,60,0.28)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);

    const tex = new THREE.CanvasTexture(c);
    this.decalMat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2
    });

    this.muzzleLight = new THREE.PointLight(0xffb74d, 0, 10, 2);
    this.scene.add(this.muzzleLight);

    // Pre-allocate ZERO-GC pools up front
    for (let i = 0; i < 64; i++) {
      const mesh = new THREE.Mesh(this.sparkGeo, this.sparkMatWorld);
      mesh.visible = false;
      this.scene.add(mesh);
      this.sparks.push({ mesh, vel: new THREE.Vector3(), life: 0, maxLife: 0.3, active: false });
    }

    for (let i = 0; i < 28; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffd580, transparent: true, opacity: 0.9, depthWrite: false });
      const mesh = new THREE.Mesh(this.tracerGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.tracers.push({ mesh, mat, life: 0, maxLife: 0.08, active: false });
    }

    for (let i = 0; i < 18; i++) {
      const mesh = new THREE.Mesh(this.shellGeo, this.shellMat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.shells.push({ mesh, vel: new THREE.Vector3(), rotVel: new THREE.Vector3(), life: 0, active: false });
    }

    for (let i = 0; i < 64; i++) {
      const d = new THREE.Mesh(this.decalGeo, this.decalMat);
      d.visible = false;
      d.matrixAutoUpdate = false;
      this.scene.add(d);
      this.decals.push(d);
    }

    const ringGeo = new THREE.RingGeometry(0.4, 1.15, 22);
    const coreGeo = new THREE.SphereGeometry(0.8, 12, 10);
    for (let i = 0; i < 6; i++) {
      const ringMat = new THREE.MeshBasicMaterial({ color: 0xffa726, side: THREE.DoubleSide, transparent: true, opacity: 0.9, depthWrite: false });
      const coreMat = new THREE.MeshBasicMaterial({ color: 0xff6d00, transparent: true, opacity: 0.9, depthWrite: false });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.visible = false;
      const core = new THREE.Mesh(coreGeo, coreMat);
      core.visible = false;
      this.scene.add(ring, core);
      this.explosions.push({ ring, core, ringMat, coreMat, life: 0, maxLife: 0.5, active: false });
    }

    for (let i = 0; i < 14; i++) {
      const mat = new THREE.SpriteMaterial({ transparent: true, depthTest: false, depthWrite: false });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      sprite.renderOrder = 999;
      this.scene.add(sprite);
      this.dmgPopups.push({ sprite, mat, velY: 0, life: 0, maxLife: 0.65, active: false });
    }
  }

  public setQuality(quality: QualityPreset): void {
    this.maxDecals = quality === 'high' ? 64 : quality === 'medium' ? 36 : 16;
    this.maxSparks = quality === 'high' ? 64 : quality === 'medium' ? 36 : 16;
  }

  public clearAll(): void {
    for (const d of this.decals) d.visible = false;
    this.decalCursor = 0;
    for (const s of this.sparks) {
      s.active = false;
      s.mesh.visible = false;
    }
    for (const t of this.tracers) {
      t.active = false;
      t.mesh.visible = false;
    }
    for (const sh of this.shells) {
      sh.active = false;
      sh.mesh.visible = false;
    }
    for (const ex of this.explosions) {
      ex.active = false;
      ex.ring.visible = false;
      ex.core.visible = false;
    }
    for (const dp of this.dmgPopups) {
      dp.active = false;
      dp.sprite.visible = false;
    }
    this.muzzleLight.intensity = 0;
    this.muzzleFlashTimer = 0;
  }

  public spawnMuzzleFlash(pos: THREE.Vector3, colorHex: number): void {
    this.muzzleLight.position.copy(pos);
    this.muzzleLight.color.setHex(colorHex);
    this.muzzleLight.intensity = 6.0;
    this.muzzleFlashTimer = 0.048;
  }

  // Deadshot.io-style crisp glowing 3D bullet streak (pooled, zero allocation)
  public spawnTracer(start: THREE.Vector3, end: THREE.Vector3, colorHex = 0xffe082): void {
    const slot = this.tracers.find((t) => !t.active);
    if (!slot) return;
    TMP_DIR.subVectors(end, start);
    const len = TMP_DIR.length();
    if (len < 0.2) return;
    TMP_MID.addVectors(start, end).multiplyScalar(0.5);

    slot.mesh.position.copy(TMP_MID);
    slot.mesh.scale.set(1, Math.min(len, 65), 1);
    TMP_DIR.divideScalar(len);
    slot.mesh.quaternion.setFromUnitVectors(UP_AXIS, TMP_DIR);
    slot.mat.color.setHex(colorHex);
    slot.mat.opacity = 0.92;
    slot.mesh.visible = true;
    slot.life = 0.068;
    slot.maxLife = 0.068;
    slot.active = true;
  }

  public spawnBulletHole(point: THREE.Vector3, normal: THREE.Vector3): void {
    const d = this.decals[this.decalCursor % this.maxDecals];
    this.decalCursor = (this.decalCursor + 1) % this.maxDecals;
    d.position.copy(point).addScaledVector(normal, 0.015);
    TMP_LOOK.copy(point).add(normal);
    d.lookAt(TMP_LOOK);
    d.updateMatrix();
    d.visible = true;
  }

  public spawnImpactSparks(point: THREE.Vector3, normal: THREE.Vector3, isPlayerHit: boolean): void {
    const count = isPlayerHit ? 6 : 4;
    const mat = isPlayerHit ? this.sparkMatHit : this.sparkMatWorld;
    let spawned = 0;
    for (let i = 0; i < this.maxSparks && spawned < count; i++) {
      const s = this.sparks[i];
      if (s.active) continue;
      s.active = true;
      s.mesh.material = mat;
      s.mesh.position.copy(point);
      s.mesh.scale.setScalar(isPlayerHit ? 1.2 : 0.9);
      s.mesh.visible = true;
      s.vel.set(
        normal.x * (2.5 + Math.random() * 4.2) + (Math.random() - 0.5) * 4.5,
        normal.y * (2.5 + Math.random() * 4.2) + Math.random() * 3.2,
        normal.z * (2.5 + Math.random() * 4.2) + (Math.random() - 0.5) * 4.5
      );
      s.life = 0.22 + Math.random() * 0.14;
      s.maxLife = s.life;
      spawned++;
    }
  }

  // Deadshot.io-style crisp floating damage numbers
  public spawnDamageNumber(point: THREE.Vector3, amount: number, headshot: boolean): void {
    const slot = this.dmgPopups.find((p) => !p.active);
    if (!slot) return;
    const key = `${amount}_${headshot ? 'H' : 'B'}`;
    let tex = this.dmgTexCache.get(key);
    if (!tex) {
      const c = document.createElement('canvas');
      c.width = 128;
      c.height = 64;
      const ctx = c.getContext('2d')!;
      ctx.font = headshot ? '900 40px Inter, sans-serif' : '800 32px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 6;
      ctx.strokeStyle = 'rgba(6, 10, 18, 0.92)';
      const txt = headshot ? `${amount}!` : `${amount}`;
      ctx.strokeText(txt, 64, 34);
      ctx.fillStyle = headshot ? '#fbbf24' : '#ffffff';
      ctx.fillText(txt, 64, 34);
      tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      this.dmgTexCache.set(key, tex);
    }
    slot.mat.map = tex;
    slot.mat.opacity = 1;
    slot.mat.needsUpdate = true;
    slot.sprite.position.set(
      point.x + (Math.random() - 0.5) * 0.28,
      point.y + 0.25,
      point.z + (Math.random() - 0.5) * 0.28
    );
    slot.sprite.scale.set(headshot ? 1.15 : 0.88, headshot ? 0.58 : 0.44, 1);
    slot.sprite.visible = true;
    slot.velY = headshot ? 2.1 : 1.5;
    slot.life = 0.65;
    slot.maxLife = 0.65;
    slot.active = true;
  }

  public spawnShellCasing(origin: THREE.Vector3, rightDir: THREE.Vector3): void {
    const sh = this.shells.find((s) => !s.active);
    if (!sh) return;
    sh.active = true;
    sh.mesh.position.copy(origin);
    sh.mesh.visible = true;
    sh.vel.set(
      rightDir.x * (1.7 + Math.random() * 0.8),
      1.3 + Math.random() * 0.55,
      rightDir.z * (1.7 + Math.random() * 0.8)
    );
    sh.rotVel.set(Math.random() * 14, Math.random() * 14, Math.random() * 14);
    sh.life = 0.72;
  }

  public spawnExplosion(pos: THREE.Vector3): void {
    const ex = this.explosions.find((e) => !e.active);
    if (ex) {
      ex.active = true;
      ex.ring.position.set(pos.x, pos.y + 0.25, pos.z);
      ex.ring.scale.setScalar(1);
      ex.ring.visible = true;
      ex.core.position.copy(pos);
      ex.core.scale.setScalar(1);
      ex.core.visible = true;
      ex.ringMat.opacity = 0.9;
      ex.coreMat.opacity = 0.92;
      ex.life = 0.52;
      ex.maxLife = 0.52;
    }
    this.spawnImpactSparks(pos, UP_AXIS, false);
    this.spawnMuzzleFlash(pos, 0xff6d00);
  }

  public update(dt: number): void {
    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer -= dt;
      if (this.muzzleFlashTimer <= 0) this.muzzleLight.intensity = 0;
    }

    for (let i = 0; i < this.tracers.length; i++) {
      const t = this.tracers[i];
      if (!t.active) continue;
      t.life -= dt;
      if (t.life <= 0) {
        t.active = false;
        t.mesh.visible = false;
      } else {
        t.mat.opacity = t.life / t.maxLife;
      }
    }

    for (let i = 0; i < this.sparks.length; i++) {
      const s = this.sparks[i];
      if (!s.active) continue;
      s.life -= dt;
      if (s.life <= 0) {
        s.active = false;
        s.mesh.visible = false;
      } else {
        s.vel.y -= 15 * dt;
        s.mesh.position.addScaledVector(s.vel, dt);
        s.mesh.scale.setScalar(Math.max(0.15, s.life / s.maxLife));
      }
    }

    for (let i = 0; i < this.shells.length; i++) {
      const sh = this.shells[i];
      if (!sh.active) continue;
      sh.life -= dt;
      if (sh.life <= 0) {
        sh.active = false;
        sh.mesh.visible = false;
      } else {
        sh.vel.y -= 12 * dt;
        sh.mesh.position.addScaledVector(sh.vel, dt);
        sh.mesh.rotation.x += sh.rotVel.x * dt;
        sh.mesh.rotation.y += sh.rotVel.y * dt;
      }
    }

    for (let i = 0; i < this.explosions.length; i++) {
      const ex = this.explosions[i];
      if (!ex.active) continue;
      ex.life -= dt;
      if (ex.life <= 0) {
        ex.active = false;
        ex.ring.visible = false;
        ex.core.visible = false;
      } else {
        const progress = 1 - ex.life / ex.maxLife;
        ex.ring.scale.setScalar(1 + progress * 7.5);
        ex.core.scale.setScalar(1 + progress * 3.8);
        ex.ringMat.opacity = (1 - progress) * 0.85;
        ex.coreMat.opacity = (1 - progress) * 0.9;
      }
    }

    for (let i = 0; i < this.dmgPopups.length; i++) {
      const dp = this.dmgPopups[i];
      if (!dp.active) continue;
      dp.life -= dt;
      if (dp.life <= 0) {
        dp.active = false;
        dp.sprite.visible = false;
      } else {
        dp.sprite.position.y += dp.velY * dt;
        dp.velY *= Math.max(0, 1 - dt * 3.2);
        dp.mat.opacity = Math.min(1, (dp.life / dp.maxLife) * 1.6);
      }
    }
  }
}
