import * as THREE from 'three';
import { QualityPreset } from '../types';

interface Spark {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

interface Tracer {
  line: THREE.Line;
  life: number;
  maxLife: number;
}

interface ShellCasing {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  life: number;
}

interface ExplosionWave {
  ring: THREE.Mesh;
  core: THREE.Mesh;
  life: number;
  maxLife: number;
}

export class CombatVFX {
  private scene: THREE.Scene;
  private sparks: Spark[] = [];
  private tracers: Tracer[] = [];
  private shells: ShellCasing[] = [];
  private decals: THREE.Mesh[] = [];
  private explosions: ExplosionWave[] = [];
  private muzzleLight: THREE.PointLight;
  private muzzleFlashTimer = 0;

  private maxDecals = 70;
  private maxSparks = 80;
  private decalGeo = new THREE.CircleGeometry(0.065, 8);
  private decalMat: THREE.MeshBasicMaterial;
  private sparkGeo = new THREE.BoxGeometry(0.045, 0.045, 0.045);
  private shellGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.032, 6);
  private shellMat = new THREE.MeshStandardMaterial({
    color: 0xd9a74a,
    metalness: 0.9,
    roughness: 0.25
  });

  constructor(scene: THREE.Scene) {
    this.scene = scene;

    // Procedural bullet hole decal texture
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 28);
    g.addColorStop(0, 'rgba(8,8,10,0.95)');
    g.addColorStop(0.45, 'rgba(28,26,24,0.85)');
    g.addColorStop(0.7, 'rgba(70,65,60,0.35)');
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

    this.muzzleLight = new THREE.PointLight(0xffb74d, 0, 11, 2);
    this.scene.add(this.muzzleLight);
  }

  public setQuality(quality: QualityPreset): void {
    this.maxDecals = quality === 'high' ? 80 : quality === 'medium' ? 45 : 18;
    this.maxSparks = quality === 'high' ? 90 : quality === 'medium' ? 50 : 20;
  }

  public clearAll(): void {
    this.decals.forEach((d) => this.scene.remove(d));
    this.decals = [];
    this.sparks.forEach((s) => this.scene.remove(s.mesh));
    this.sparks = [];
    this.tracers.forEach((t) => this.scene.remove(t.line));
    this.tracers = [];
    this.shells.forEach((s) => this.scene.remove(s.mesh));
    this.shells = [];
    this.explosions.forEach((e) => {
      this.scene.remove(e.ring);
      this.scene.remove(e.core);
    });
    this.explosions = [];
  }

  public spawnMuzzleFlash(pos: THREE.Vector3, colorHex: number): void {
    this.muzzleLight.position.copy(pos);
    this.muzzleLight.color.setHex(colorHex);
    this.muzzleLight.intensity = 6.5;
    this.muzzleFlashTimer = 0.055;
  }

  public spawnTracer(start: THREE.Vector3, end: THREE.Vector3, colorHex = 0xffd580): void {
    const geo = new THREE.BufferGeometry().setFromPoints([start.clone(), end.clone()]);
    const mat = new THREE.LineBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.85
    });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.tracers.push({ line, life: 0.085, maxLife: 0.085 });
  }

  public spawnBulletHole(point: THREE.Vector3, normal: THREE.Vector3): void {
    const decal = new THREE.Mesh(this.decalGeo, this.decalMat);
    decal.position.copy(point).addScaledVector(normal, 0.015);
    decal.lookAt(point.clone().add(normal));
    this.scene.add(decal);
    this.decals.push(decal);
    if (this.decals.length > this.maxDecals) {
      const oldest = this.decals.shift()!;
      this.scene.remove(oldest);
    }
  }

  public spawnImpactSparks(point: THREE.Vector3, normal: THREE.Vector3, isPlayerHit: boolean): void {
    const count = isPlayerHit ? 8 : 6;
    const color = isPlayerHit ? 0xff4655 : 0xffca62;
    for (let i = 0; i < count; i++) {
      if (this.sparks.length >= this.maxSparks) break;
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1 });
      const mesh = new THREE.Mesh(this.sparkGeo, mat);
      mesh.position.copy(point);
      const vel = normal
        .clone()
        .multiplyScalar(2.5 + Math.random() * 4.5)
        .add(
          new THREE.Vector3(
            (Math.random() - 0.5) * 5,
            Math.random() * 3.5,
            (Math.random() - 0.5) * 5
          )
        );
      this.scene.add(mesh);
      this.sparks.push({ mesh, vel, life: 0.25 + Math.random() * 0.2, maxLife: 0.45 });
    }
  }

  public spawnShellCasing(origin: THREE.Vector3, rightDir: THREE.Vector3): void {
    if (this.shells.length > 24) return;
    const mesh = new THREE.Mesh(this.shellGeo, this.shellMat);
    mesh.position.copy(origin);
    const vel = rightDir
      .clone()
      .multiplyScalar(1.8 + Math.random() * 0.9)
      .add(new THREE.Vector3(0, 1.4 + Math.random() * 0.6, 0));
    const rotVel = new THREE.Vector3(
      Math.random() * 14,
      Math.random() * 14,
      Math.random() * 14
    );
    this.scene.add(mesh);
    this.shells.push({ mesh, vel, rotVel, life: 0.85 });
  }

  public spawnExplosion(pos: THREE.Vector3): void {
    const ringGeo = new THREE.RingGeometry(0.4, 1.1, 24);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffa726,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.copy(pos);
    ring.position.y += 0.25;
    ring.rotation.x = -Math.PI / 2;

    const coreGeo = new THREE.SphereGeometry(0.8, 14, 12);
    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xff6d00,
      transparent: true,
      opacity: 0.92
    });
    const core = new THREE.Mesh(coreGeo, coreMat);
    core.position.copy(pos);

    this.scene.add(ring, core);
    this.explosions.push({ ring, core, life: 0.55, maxLife: 0.55 });

    // Burst sparks
    this.spawnImpactSparks(pos, new THREE.Vector3(0, 1, 0), false);
    this.spawnImpactSparks(pos, new THREE.Vector3(0.5, 0.8, 0.5), false);
    this.spawnMuzzleFlash(pos, 0xff6d00);
  }

  public update(dt: number): void {
    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer -= dt;
      if (this.muzzleFlashTimer <= 0) {
        this.muzzleLight.intensity = 0;
      }
    }

    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.life -= dt;
      if (t.life <= 0) {
        this.scene.remove(t.line);
        t.line.geometry.dispose();
        (t.line.material as THREE.Material).dispose();
        this.tracers.splice(i, 1);
      } else {
        (t.line.material as THREE.LineBasicMaterial).opacity = t.life / t.maxLife;
      }
    }

    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.life -= dt;
      if (s.life <= 0) {
        this.scene.remove(s.mesh);
        (s.mesh.material as THREE.Material).dispose();
        this.sparks.splice(i, 1);
      } else {
        s.vel.y -= 14 * dt;
        s.mesh.position.addScaledVector(s.vel, dt);
        (s.mesh.material as THREE.MeshBasicMaterial).opacity = s.life / s.maxLife;
      }
    }

    for (let i = this.shells.length - 1; i >= 0; i--) {
      const sh = this.shells[i];
      sh.life -= dt;
      if (sh.life <= 0) {
        this.scene.remove(sh.mesh);
        this.shells.splice(i, 1);
      } else {
        sh.vel.y -= 12 * dt;
        sh.mesh.position.addScaledVector(sh.vel, dt);
        sh.mesh.rotation.x += sh.rotVel.x * dt;
        sh.mesh.rotation.y += sh.rotVel.y * dt;
      }
    }

    for (let i = this.explosions.length - 1; i >= 0; i--) {
      const ex = this.explosions[i];
      ex.life -= dt;
      if (ex.life <= 0) {
        this.scene.remove(ex.ring);
        this.scene.remove(ex.core);
        ex.ring.geometry.dispose();
        ex.core.geometry.dispose();
        (ex.ring.material as THREE.Material).dispose();
        (ex.core.material as THREE.Material).dispose();
        this.explosions.splice(i, 1);
      } else {
        const progress = 1 - ex.life / ex.maxLife;
        const scale = 1 + progress * 7.5;
        ex.ring.scale.setScalar(scale);
        ex.core.scale.setScalar(1 + progress * 3.8);
        (ex.ring.material as THREE.MeshBasicMaterial).opacity = (1 - progress) * 0.85;
        (ex.core.material as THREE.MeshBasicMaterial).opacity = (1 - progress) * 0.9;
      }
    }
  }
}
