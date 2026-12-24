import * as THREE from 'three';
import { MapId, QualityPreset } from '../types';

export interface EnvironmentRig {
  group: THREE.Group;
  sunLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  envRenderTarget: THREE.WebGLRenderTarget;
  update: (dt: number) => void;
  dispose: () => void;
}

export class EnvironmentBuilder {
  private pmrem: THREE.PMREMGenerator;

  constructor(renderer: THREE.WebGLRenderer) {
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.pmrem.compileEquirectangularShader();
  }

  public build(scene: THREE.Scene, mapId: MapId, quality: QualityPreset): EnvironmentRig {
    const group = new THREE.Group();
    group.name = 'environment_rig';

    const shadowRes = quality === 'high' ? 2048 : quality === 'medium' ? 1024 : 512;

    const skyCanvas = this.createSkyCanvas(mapId);
    const skyTex = new THREE.CanvasTexture(skyCanvas);
    skyTex.mapping = THREE.EquirectangularReflectionMapping;
    skyTex.colorSpace = THREE.SRGBColorSpace;
    skyTex.needsUpdate = true;

    const envRenderTarget = this.pmrem.fromEquirectangular(skyTex);
    scene.environment = envRenderTarget.texture;
    scene.background = skyTex;

    const skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(260, 32, 20),
      new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, depthWrite: false })
    );
    group.add(skyDome);

    const silhouette = this.createSilhouetteRing(mapId);
    group.add(silhouette);

    let sunColor = 0xffd2a1;
    let sunIntensity = 3.35;
    let sunPos = new THREE.Vector3(65, 58, -45);
    let hemiSky = 0xffc99e;
    let hemiGround = 0x3b3532;
    let hemiIntensity = 1.0;
    let fogColor = 0xc98b63;
    let fogNear = 62;
    let fogFar = 205;

    if (mapId === 'neon_district') {
      sunColor = 0x76b2ff;
      sunIntensity = 1.85;
      sunPos = new THREE.Vector3(-45, 72, 55);
      hemiSky = 0x2c568c;
      hemiGround = 0x1a122e;
      hemiIntensity = 1.05;
      fogColor = 0x0b1021;
      fogNear = 44;
      fogFar = 165;
    } else if (mapId === 'desert_outpost') {
      sunColor = 0xfff3d6;
      sunIntensity = 3.35;
      sunPos = new THREE.Vector3(35, 95, 25);
      hemiSky = 0x9cd1ff;
      hemiGround = 0xb58d58;
      hemiIntensity = 1.1;
      fogColor = 0xdac19c;
      fogNear = 68;
      fogFar = 220;
    }

    scene.fog = new THREE.Fog(fogColor, fogNear, fogFar);

    const hemiLight = new THREE.HemisphereLight(hemiSky, hemiGround, hemiIntensity);
    group.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(sunColor, sunIntensity);
    sunLight.position.copy(sunPos);
    sunLight.castShadow = quality !== 'low';
    sunLight.shadow.mapSize.width = shadowRes;
    sunLight.shadow.mapSize.height = shadowRes;
    sunLight.shadow.camera.near = 10;
    sunLight.shadow.camera.far = 220;
    const d = 48;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.03;
    group.add(sunLight);

    const fillLight = new THREE.DirectionalLight(
      mapId === 'neon_district' ? 0xe040fb : 0x89b4fa,
      mapId === 'neon_district' ? 0.65 : 0.5
    );
    fillLight.position.set(-sunPos.x, 28, -sunPos.z);
    group.add(fillLight);

    // Atmospheric weather / ambient particles (embers, rain, desert dust)
    const particleCount = quality === 'high' ? 280 : quality === 'medium' ? 110 : 0;
    let particles: THREE.Points | null = null;
    if (particleCount > 0) {
      const positions = new Float32Array(particleCount * 3);
      for (let i = 0; i < particleCount; i++) {
        positions[i * 3] = (Math.random() - 0.5) * 84;
        positions[i * 3 + 1] = Math.random() * 24;
        positions[i * 3 + 2] = (Math.random() - 0.5) * 84;
      }
      const pGeo = new THREE.BufferGeometry();
      pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const pMat = new THREE.PointsMaterial({
        color: mapId === 'neon_district' ? 0x7dd3fc : mapId === 'foundry' ? 0xffb74d : 0xfde68a,
        size: mapId === 'neon_district' ? 0.14 : 0.18,
        transparent: true,
        opacity: mapId === 'neon_district' ? 0.55 : 0.65,
        depthWrite: false
      });
      particles = new THREE.Points(pGeo, pMat);
      group.add(particles);
    }

    scene.add(group);

    return {
      group,
      sunLight,
      hemiLight,
      envRenderTarget,
      update: (dt: number) => {
        if (!particles) return;
        const pos = particles.geometry.getAttribute('position') as THREE.BufferAttribute;
        for (let i = 0; i < pos.count; i++) {
          let x = pos.getX(i);
          let y = pos.getY(i);
          let z = pos.getZ(i);
          if (mapId === 'neon_district') {
            // Falling cyberpunk rain
            y -= dt * 19.0;
            if (y < 0.2) y = 24;
          } else if (mapId === 'foundry') {
            // Rising warm embers
            y += dt * 1.4;
            x += Math.sin(y + i) * dt * 0.6;
            if (y > 22) y = 0.5;
          } else {
            // Drifting sunlit sand/dust motes
            x += dt * 1.8;
            z += Math.cos(i + x * 0.1) * dt * 0.5;
            if (x > 42) x = -42;
          }
          pos.setXYZ(i, x, y, z);
        }
        pos.needsUpdate = true;
      },
      dispose: () => {
        scene.remove(group);
        skyTex.dispose();
        envRenderTarget.dispose();
      }
    };
  }

  private createSkyCanvas(mapId: MapId): HTMLCanvasElement {
    const w = 1024;
    const h = 512;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;

    const grad = ctx.createLinearGradient(0, 0, 0, h);
    if (mapId === 'foundry') {
      grad.addColorStop(0.0, '#1e2c4a');
      grad.addColorStop(0.32, '#5b4b6b');
      grad.addColorStop(0.49, '#de824c');
      grad.addColorStop(0.56, '#f6b873');
      grad.addColorStop(0.65, '#463732');
      grad.addColorStop(1.0, '#1c1816');
    } else if (mapId === 'neon_district') {
      grad.addColorStop(0.0, '#04060e');
      grad.addColorStop(0.35, '#0b142c');
      grad.addColorStop(0.5, '#191438');
      grad.addColorStop(0.58, '#26143f');
      grad.addColorStop(0.7, '#090b14');
      grad.addColorStop(1.0, '#04050a');
    } else {
      grad.addColorStop(0.0, '#1d6ec9');
      grad.addColorStop(0.34, '#5fa9e6');
      grad.addColorStop(0.5, '#e8d7b7');
      grad.addColorStop(0.58, '#d4b483');
      grad.addColorStop(1.0, '#785e3c');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    if (mapId === 'neon_district') {
      for (let i = 0; i < 360; i++) {
        const sx = (i * 197.3) % w;
        const sy = (i * 89.7) % (h * 0.48);
        const alpha = 0.25 + ((i * 31) % 75) / 100;
        const r = i % 11 === 0 ? 2 : 1;
        ctx.fillStyle = `rgba(210, 235, 255, ${alpha})`;
        ctx.fillRect(sx, sy, r, r);
      }
      const glow = ctx.createRadialGradient(w * 0.35, h * 0.5, 10, w * 0.35, h * 0.5, 220);
      glow.addColorStop(0, 'rgba(0, 229, 255, 0.38)');
      glow.addColorStop(1, 'rgba(0, 229, 255, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);

      const glow2 = ctx.createRadialGradient(w * 0.72, h * 0.5, 10, w * 0.72, h * 0.5, 200);
      glow2.addColorStop(0, 'rgba(255, 42, 157, 0.34)');
      glow2.addColorStop(1, 'rgba(255, 42, 157, 0)');
      ctx.fillStyle = glow2;
      ctx.fillRect(0, 0, w, h);
    } else {
      const sunX = mapId === 'foundry' ? w * 0.72 : w * 0.6;
      const sunY = mapId === 'foundry' ? h * 0.43 : h * 0.22;
      const sunRad = mapId === 'foundry' ? 120 : 90;
      const sunGlow = ctx.createRadialGradient(sunX, sunY, 6, sunX, sunY, sunRad);
      sunGlow.addColorStop(0, 'rgba(255, 252, 235, 1)');
      sunGlow.addColorStop(0.22, mapId === 'foundry' ? 'rgba(255, 200, 120, 0.78)' : 'rgba(255, 245, 210, 0.68)');
      sunGlow.addColorStop(1, 'rgba(255, 180, 90, 0)');
      ctx.fillStyle = sunGlow;
      ctx.beginPath();
      ctx.arc(sunX, sunY, sunRad, 0, Math.PI * 2);
      ctx.fill();

      for (let i = 0; i < 42; i++) {
        const cx = ((i * 239) % w);
        const cy = h * (0.15 + ((i * 47) % 28) / 100);
        const cw = 90 + (i % 5) * 42;
        const ch = 12 + (i % 3) * 10;
        const cGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, cw * 0.55);
        cGrad.addColorStop(
          0,
          mapId === 'foundry' ? 'rgba(255, 204, 156, 0.38)' : 'rgba(255, 255, 255, 0.35)'
        );
        cGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = cGrad;
        ctx.fillRect(cx - cw, cy - ch, cw * 2, ch * 2);
      }
    }

    return canvas;
  }

  private createSilhouetteRing(mapId: MapId): THREE.Group {
    const ring = new THREE.Group();
    const count = 26;
    const radius = 148;
    const col =
      mapId === 'neon_district' ? 0x0a0f1f : mapId === 'foundry' ? 0x3a2e33 : 0xb5956b;
    const mat = new THREE.MeshStandardMaterial({
      color: col,
      roughness: 0.9,
      metalness: mapId === 'neon_district' ? 0.5 : 0.1
    });

    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2;
      const w = 14 + ((i * 7) % 16);
      const h =
        mapId === 'neon_district'
          ? 34 + ((i * 19) % 58)
          : mapId === 'foundry'
            ? 18 + ((i * 13) % 28)
            : 12 + ((i * 11) % 22);
      const d = 14 + ((i * 5) % 12);
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      mesh.position.set(Math.cos(ang) * radius, h * 0.5 - 6, Math.sin(ang) * radius);
      mesh.lookAt(0, mesh.position.y, 0);
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      ring.add(mesh);

      if (mapId === 'neon_district' && i % 2 === 0) {
        const beacon = new THREE.Mesh(
          new THREE.BoxGeometry(w * 0.72, 1.2, 1.2),
          new THREE.MeshBasicMaterial({ color: i % 4 === 0 ? 0x00e5ff : 0xff2a9d })
        );
        beacon.position.set(0, h * 0.44, d * 0.52);
        mesh.add(beacon);
      }
    }
    return ring;
  }
}
