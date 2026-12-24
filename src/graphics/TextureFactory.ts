import * as THREE from 'three';

export type MaterialKind =
  | 'concrete'
  | 'wet_asphalt'
  | 'corrugated_steel'
  | 'container_red'
  | 'container_blue'
  | 'container_amber'
  | 'sandstone'
  | 'sand_ground'
  | 'crate_tactical'
  | 'gunmetal'
  | 'carbon_fiber'
  | 'hazard'
  | 'neon_panel_cyan'
  | 'neon_panel_magenta'
  | 'glass_bridge'
  | 'metal_catwalk'
  | 'dark_panel';

interface PBRTextureBundle {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Converts a grayscale height canvas into a true tangent-space RGB normal map via Sobel gradients.
 */
function heightCanvasToNormalCanvas(heightCanvas: HTMLCanvasElement, strength = 2.4): HTMLCanvasElement {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const srcCtx = heightCanvas.getContext('2d')!;
  const srcData = srcCtx.getImageData(0, 0, w, h).data;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const outCtx = outCanvas.getContext('2d')!;
  const outImg = outCtx.createImageData(w, h);
  const dst = outImg.data;

  const sample = (x: number, y: number): number => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return srcData[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dX = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dY = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dZ = 1.0;
      const invLen = 1 / Math.sqrt(dX * dX + dY * dY + dZ * dZ);

      const idx = (y * w + x) * 4;
      dst[idx] = Math.round(((-dX * invLen) * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round(((-dY * invLen) * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round(((dZ * invLen) * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }

  outCtx.putImageData(outImg, 0, 0);
  return outCanvas;
}

export class TextureFactory {
  private materialCache = new Map<string, THREE.MeshStandardMaterial>();
  private bundleCache = new Map<MaterialKind, PBRTextureBundle>();
  private size = 512;

  public getMaterial(kind: MaterialKind, repeatX = 1, repeatY = 1): THREE.MeshStandardMaterial {
    const key = `${kind}_${repeatX}_${repeatY}`;
    const existing = this.materialCache.get(key);
    if (existing) return existing;

    const baseBundle = this.getOrCreateBundle(kind);

    const cloneTex = (tex: THREE.CanvasTexture, isColor: boolean): THREE.CanvasTexture => {
      const cloned = tex.clone();
      cloned.needsUpdate = true;
      cloned.wrapS = THREE.RepeatWrapping;
      cloned.wrapT = THREE.RepeatWrapping;
      cloned.repeat.set(repeatX, repeatY);
      cloned.anisotropy = 8;
      if (isColor) cloned.colorSpace = THREE.SRGBColorSpace;
      return cloned;
    };

    const map = cloneTex(baseBundle.map, true);
    const normalMap = cloneTex(baseBundle.normalMap, false);
    const roughnessMap = cloneTex(baseBundle.roughnessMap, false);

    let metalness = 0.15;
    let roughness = 0.85;
    let normalScale = 0.85;
    let emissive = 0x000000;
    let emissiveIntensity = 0;
    let transparent = false;
    let opacity = 1;

    switch (kind) {
      case 'concrete':
        metalness = 0.08; roughness = 0.88; normalScale = 0.9; break;
      case 'wet_asphalt':
        metalness = 0.36; roughness = 0.36; normalScale = 0.75; break;
      case 'corrugated_steel':
      case 'container_red':
      case 'container_blue':
      case 'container_amber':
        metalness = 0.58; roughness = 0.44; normalScale = 1.25; break;
      case 'sandstone':
        metalness = 0.05; roughness = 0.9; normalScale = 1.2; break;
      case 'sand_ground':
        metalness = 0.02; roughness = 0.95; normalScale = 0.7; break;
      case 'crate_tactical':
        metalness = 0.28; roughness = 0.62; normalScale = 1.1; break;
      case 'gunmetal':
        metalness = 0.86; roughness = 0.28; normalScale = 0.55; break;
      case 'carbon_fiber':
        metalness = 0.62; roughness = 0.32; normalScale = 0.85; break;
      case 'hazard':
        metalness = 0.35; roughness = 0.5; normalScale = 0.65; break;
      case 'neon_panel_cyan':
        metalness = 0.55; roughness = 0.22; normalScale = 0.6;
        emissive = 0x00d8ff; emissiveIntensity = 1.85; break;
      case 'neon_panel_magenta':
        metalness = 0.55; roughness = 0.22; normalScale = 0.6;
        emissive = 0xff2496; emissiveIntensity = 1.85; break;
      case 'glass_bridge':
        metalness = 0.42; roughness = 0.12; normalScale = 0.35;
        emissive = 0x0ea5e9; emissiveIntensity = 0.35;
        transparent = true; opacity = 0.64; break;
      case 'metal_catwalk':
        metalness = 0.78; roughness = 0.38; normalScale = 1.15; break;
      case 'dark_panel':
        metalness = 0.68; roughness = 0.34; normalScale = 0.9; break;
    }

    const mat = new THREE.MeshStandardMaterial({
      map,
      normalMap,
      normalScale: new THREE.Vector2(normalScale, normalScale),
      roughnessMap,
      roughness,
      metalness,
      emissive,
      emissiveIntensity,
      transparent,
      opacity,
      envMapIntensity: kind === 'wet_asphalt' || kind === 'dark_panel' ? 1.35 : 1.0
    });

    this.materialCache.set(key, mat);
    return mat;
  }

  private getOrCreateBundle(kind: MaterialKind): PBRTextureBundle {
    const cached = this.bundleCache.get(kind);
    if (cached) return cached;

    const s = this.size;
    const albedoCanvas = document.createElement('canvas');
    const heightCanvas = document.createElement('canvas');
    const roughCanvas = document.createElement('canvas');
    albedoCanvas.width = heightCanvas.width = roughCanvas.width = s;
    albedoCanvas.height = heightCanvas.height = roughCanvas.height = s;

    const aCtx = albedoCanvas.getContext('2d')!;
    const hCtx = heightCanvas.getContext('2d')!;
    const rCtx = roughCanvas.getContext('2d')!;

    this.paintMaterial(kind, aCtx, hCtx, rCtx, s);
    const normalCanvas = heightCanvasToNormalCanvas(heightCanvas, 2.5);

    const makeTex = (canvas: HTMLCanvasElement, isColor: boolean): THREE.CanvasTexture => {
      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.anisotropy = 8;
      if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
      return tex;
    };

    const bundle: PBRTextureBundle = {
      map: makeTex(albedoCanvas, true),
      normalMap: makeTex(normalCanvas, false),
      roughnessMap: makeTex(roughCanvas, false)
    };
    this.bundleCache.set(kind, bundle);
    return bundle;
  }

  private addSpeckle(
    ctx: CanvasRenderingContext2D,
    s: number,
    rand: () => number,
    count: number,
    alpha: number,
    sizeMax = 4
  ): void {
    for (let i = 0; i < count; i++) {
      const x = rand() * s;
      const y = rand() * s;
      const v = rand() > 0.5 ? 255 : 0;
      const sz = 1 + rand() * sizeMax;
      ctx.fillStyle = `rgba(${v},${v},${v},${alpha * rand()})`;
      ctx.fillRect(x, y, sz, sz);
    }
  }

  private paintMaterial(
    kind: MaterialKind,
    a: CanvasRenderingContext2D,
    b: CanvasRenderingContext2D,
    r: CanvasRenderingContext2D,
    s: number
  ): void {
    const rand = seededRandom(kind.split('').reduce((acc, c) => acc * 31 + c.charCodeAt(0), 7));

    b.fillStyle = '#808080';
    b.fillRect(0, 0, s, s);
    r.fillStyle = '#b0b0b0';
    r.fillRect(0, 0, s, s);

    if (kind === 'concrete') {
      a.fillStyle = '#7e838a';
      a.fillRect(0, 0, s, s);
      for (let i = 0; i < 70; i++) {
        const x = rand() * s;
        const y = rand() * s;
        const rad = 18 + rand() * 58;
        const shade = 102 + Math.floor(rand() * 44);
        const grad = a.createRadialGradient(x, y, 2, x, y, rad);
        grad.addColorStop(0, `rgba(${shade},${shade},${shade + 4},0.25)`);
        grad.addColorStop(1, 'rgba(120,120,120,0)');
        a.fillStyle = grad;
        a.fillRect(x - rad, y - rad, rad * 2, rad * 2);
      }
      a.strokeStyle = 'rgba(35,38,44,0.48)';
      a.lineWidth = 3;
      b.strokeStyle = '#242424';
      b.lineWidth = 5;
      for (let y = 128; y < s; y += 128) {
        a.beginPath(); a.moveTo(0, y); a.lineTo(s, y); a.stroke();
        b.beginPath(); b.moveTo(0, y); b.lineTo(s, y); b.stroke();
      }
      for (let x = 256; x < s; x += 256) {
        a.beginPath(); a.moveTo(x, 0); a.lineTo(x, s); a.stroke();
        b.beginPath(); b.moveTo(x, 0); b.lineTo(x, s); b.stroke();
      }
      // Formwork tie holes
      for (let y = 64; y < s; y += 128) {
        for (let x = 64; x < s; x += 128) {
          a.fillStyle = 'rgba(30,32,36,0.5)';
          a.beginPath(); a.arc(x, y, 4.5, 0, Math.PI * 2); a.fill();
          b.fillStyle = '#181818';
          b.beginPath(); b.arc(x, y, 5, 0, Math.PI * 2); b.fill();
        }
      }
      const grime = a.createLinearGradient(0, s * 0.65, 0, s);
      grime.addColorStop(0, 'rgba(28,25,22,0)');
      grime.addColorStop(1, 'rgba(28,25,22,0.36)');
      a.fillStyle = grime;
      a.fillRect(0, 0, s, s);
      this.addSpeckle(a, s, rand, 2000, 0.14, 3);
      this.addSpeckle(b, s, rand, 1800, 0.3, 3);
      this.addSpeckle(r, s, rand, 1200, 0.24, 4);
      return;
    }

    if (kind === 'wet_asphalt') {
      a.fillStyle = '#1e222b';
      a.fillRect(0, 0, s, s);
      r.fillStyle = '#a8a8a8';
      r.fillRect(0, 0, s, s);
      for (let i = 0; i < 28; i++) {
        const x = rand() * s;
        const y = rand() * s;
        const rx = 35 + rand() * 90;
        const ry = 25 + rand() * 70;
        const gR = r.createRadialGradient(x, y, 4, x, y, rx);
        gR.addColorStop(0, 'rgba(14,14,14,0.94)');
        gR.addColorStop(1, 'rgba(168,168,168,0)');
        r.fillStyle = gR;
        r.fillRect(x - rx, y - ry, rx * 2, ry * 2);

        const gA = a.createRadialGradient(x, y, 4, x, y, rx);
        gA.addColorStop(0, 'rgba(10,16,26,0.5)');
        gA.addColorStop(1, 'rgba(30,34,43,0)');
        a.fillStyle = gA;
        a.fillRect(x - rx, y - ry, rx * 2, ry * 2);
      }
      a.fillStyle = 'rgba(0, 229, 255, 0.22)';
      a.fillRect(s * 0.48, 24, s * 0.04, s * 0.35);
      this.addSpeckle(a, s, rand, 2400, 0.16, 2);
      this.addSpeckle(b, s, rand, 2400, 0.34, 2);
      return;
    }

    if (
      kind === 'corrugated_steel' ||
      kind === 'container_red' ||
      kind === 'container_blue' ||
      kind === 'container_amber'
    ) {
      const baseColors: Record<string, string> = {
        corrugated_steel: '#515a66',
        container_red: '#a3332d',
        container_blue: '#265282',
        container_amber: '#bd7924'
      };
      a.fillStyle = baseColors[kind];
      a.fillRect(0, 0, s, s);
      const ribW = 32;
      for (let x = 0; x < s; x += ribW) {
        const gA = a.createLinearGradient(x, 0, x + ribW, 0);
        gA.addColorStop(0, 'rgba(0,0,0,0.36)');
        gA.addColorStop(0.28, 'rgba(255,255,255,0.16)');
        gA.addColorStop(0.6, 'rgba(0,0,0,0.06)');
        gA.addColorStop(1, 'rgba(0,0,0,0.38)');
        a.fillStyle = gA;
        a.fillRect(x, 0, ribW, s);

        const gB = b.createLinearGradient(x, 0, x + ribW, 0);
        gB.addColorStop(0, '#222222');
        gB.addColorStop(0.32, '#f0f0f0');
        gB.addColorStop(0.68, '#dcdcdc');
        gB.addColorStop(1, '#222222');
        b.fillStyle = gB;
        b.fillRect(x, 0, ribW, s);
      }
      a.fillStyle = 'rgba(0,0,0,0.3)';
      a.fillRect(0, 0, s, 26);
      a.fillRect(0, s - 26, s, 26);
      for (let i = 0; i < 48; i++) {
        a.fillStyle = `rgba(92,50,24,${0.18 + rand() * 0.24})`;
        a.fillRect(rand() * s, rand() * s, 6 + rand() * 26, 3 + rand() * 14);
      }
      if (kind !== 'corrugated_steel') {
        a.fillStyle = 'rgba(245,248,252,0.62)';
        a.font = 'bold 28px monospace';
        a.fillText('VNG-04', 44, 88);
        a.fillRect(44, 98, 92, 5);
      }
      this.addSpeckle(r, s, rand, 1400, 0.28, 4);
      return;
    }

    if (kind === 'sandstone') {
      a.fillStyle = '#c9a777';
      a.fillRect(0, 0, s, s);
      const rows = 8;
      const rowH = s / rows;
      for (let row = 0; row < rows; row++) {
        const y = row * rowH;
        const offset = (row % 2) * 64;
        const cols = 4;
        const colW = s / cols;
        for (let col = -1; col <= cols; col++) {
          const x = col * colW + offset;
          const tint = Math.floor((rand() - 0.5) * 28);
          a.fillStyle = `rgb(${202 + tint},${167 + tint},${118 + tint})`;
          a.fillRect(x + 3, y + 3, colW - 6, rowH - 6);

          b.fillStyle = '#d4d4d4';
          b.fillRect(x + 4, y + 4, colW - 8, rowH - 8);
          b.strokeStyle = '#242424';
          b.lineWidth = 5;
          b.strokeRect(x + 2, y + 2, colW - 4, rowH - 4);
        }
      }
      this.addSpeckle(a, s, rand, 2400, 0.16, 3);
      this.addSpeckle(b, s, rand, 1800, 0.28, 3);
      return;
    }

    if (kind === 'sand_ground') {
      a.fillStyle = '#ccae80';
      a.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 22) {
        a.strokeStyle = 'rgba(148,116,74,0.28)';
        a.lineWidth = 6;
        b.strokeStyle = '#a8a8a8';
        b.lineWidth = 7;
        a.beginPath();
        b.beginPath();
        for (let x = 0; x <= s; x += 32) {
          const wy = y + Math.sin((x / s) * Math.PI * 4) * 5;
          if (x === 0) { a.moveTo(x, wy); b.moveTo(x, wy); }
          else { a.lineTo(x, wy); b.lineTo(x, wy); }
        }
        a.stroke();
        b.stroke();
      }
      this.addSpeckle(a, s, rand, 3200, 0.15, 2);
      this.addSpeckle(b, s, rand, 2400, 0.22, 2);
      return;
    }

    if (kind === 'crate_tactical') {
      a.fillStyle = '#485444';
      a.fillRect(0, 0, s, s);
      a.strokeStyle = '#283026';
      a.lineWidth = 28;
      a.strokeRect(14, 14, s - 28, s - 28);
      a.lineWidth = 18;
      a.beginPath();
      a.moveTo(28, 28); a.lineTo(s - 28, s - 28);
      a.moveTo(s - 28, 28); a.lineTo(28, s - 28);
      a.stroke();

      a.fillStyle = '#252a30';
      const br = 48;
      a.fillRect(0, 0, br, br);
      a.fillRect(s - br, 0, br, br);
      a.fillRect(0, s - br, br, br);
      a.fillRect(s - br, s - br, br, br);

      a.fillStyle = '#d99e26';
      a.fillRect(64, s * 0.45, s - 128, 36);
      a.fillStyle = '#1b1f24';
      a.font = 'bold 24px monospace';
      a.fillText('ARMORY // 5.56', 135, s * 0.45 + 26);

      b.strokeStyle = '#ececec';
      b.lineWidth = 28;
      b.strokeRect(14, 14, s - 28, s - 28);
      this.addSpeckle(a, s, rand, 1200, 0.14, 3);
      return;
    }

    if (kind === 'gunmetal' || kind === 'dark_panel') {
      a.fillStyle = kind === 'gunmetal' ? '#2e3440' : '#1c222e';
      a.fillRect(0, 0, s, s);
      for (let i = 0; i < 420; i++) {
        const y = rand() * s;
        a.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.08)';
        a.fillRect(0, y, s, 1 + rand() * 2);
      }
      if (kind === 'dark_panel') {
        a.strokeStyle = '#0d1118';
        a.lineWidth = 6;
        a.strokeRect(8, 8, s - 16, s - 16);
        a.beginPath();
        a.moveTo(0, s / 2); a.lineTo(s, s / 2);
        a.moveTo(s / 2, 0); a.lineTo(s / 2, s);
        a.stroke();
        b.strokeStyle = '#252525';
        b.lineWidth = 8;
        b.strokeRect(8, 8, s - 16, s - 16);
        a.fillStyle = '#404c60';
        [28, s - 28].forEach((rx) => {
          [28, s - 28].forEach((ry) => {
            a.beginPath(); a.arc(rx, ry, 6, 0, Math.PI * 2); a.fill();
            b.fillStyle = '#e8e8e8';
            b.beginPath(); b.arc(rx, ry, 6, 0, Math.PI * 2); b.fill();
          });
        });
      }
      r.fillStyle = '#585858';
      r.fillRect(0, 0, s, s);
      this.addSpeckle(r, s, rand, 1000, 0.2, 3);
      return;
    }

    if (kind === 'carbon_fiber') {
      a.fillStyle = '#161a21';
      a.fillRect(0, 0, s, s);
      const cell = 16;
      for (let y = 0; y < s; y += cell) {
        for (let x = 0; x < s; x += cell) {
          const even = ((x / cell) + (y / cell)) % 2 === 0;
          a.fillStyle = even ? '#282e39' : '#13161c';
          a.fillRect(x, y, cell - 1, cell - 1);
          b.fillStyle = even ? '#c8c8c8' : '#4a4a4a';
          b.fillRect(x, y, cell - 1, cell - 1);
        }
      }
      r.fillStyle = '#545454';
      r.fillRect(0, 0, s, s);
      return;
    }

    if (kind === 'hazard') {
      a.fillStyle = '#dea01e';
      a.fillRect(0, 0, s, s);
      a.fillStyle = '#1b1d21';
      for (let i = -s; i < s * 2; i += 64) {
        a.beginPath();
        a.moveTo(i, 0);
        a.lineTo(i + 32, 0);
        a.lineTo(i - s + 32, s);
        a.lineTo(i - s, s);
        a.closePath();
        a.fill();
      }
      this.addSpeckle(a, s, rand, 900, 0.14, 3);
      return;
    }

    if (kind === 'neon_panel_cyan' || kind === 'neon_panel_magenta') {
      const col = kind === 'neon_panel_cyan' ? '#00e5ff' : '#ff2a9d';
      a.fillStyle = '#0e1320';
      a.fillRect(0, 0, s, s);
      a.strokeStyle = col;
      a.lineWidth = 14;
      a.strokeRect(24, 24, s - 48, s - 48);
      a.fillStyle = col;
      a.fillRect(54, s * 0.42, s - 108, 22);
      a.fillRect(54, s * 0.56, (s - 108) * 0.65, 14);
      r.fillStyle = '#383838';
      r.fillRect(0, 0, s, s);
      return;
    }

    if (kind === 'glass_bridge') {
      a.fillStyle = '#204c70';
      a.fillRect(0, 0, s, s);
      a.strokeStyle = '#70dbff';
      a.lineWidth = 8;
      a.strokeRect(4, 4, s - 8, s - 8);
      a.strokeStyle = 'rgba(130, 225, 255, 0.35)';
      a.lineWidth = 3;
      for (let i = 64; i < s; i += 64) {
        a.beginPath(); a.moveTo(i, 0); a.lineTo(i, s); a.stroke();
        a.beginPath(); a.moveTo(0, i); a.lineTo(s, i); a.stroke();
      }
      r.fillStyle = '#222222';
      r.fillRect(0, 0, s, s);
      return;
    }

    if (kind === 'metal_catwalk') {
      a.fillStyle = '#3a424e';
      a.fillRect(0, 0, s, s);
      const step = 32;
      a.strokeStyle = '#1b2028';
      a.lineWidth = 5;
      b.strokeStyle = '#ececec';
      b.lineWidth = 6;
      for (let i = -s; i < s * 2; i += step) {
        a.beginPath(); a.moveTo(i, 0); a.lineTo(i + s, s); a.stroke();
        a.beginPath(); a.moveTo(i, s); a.lineTo(i + s, 0); a.stroke();
        b.beginPath(); b.moveTo(i, 0); b.lineTo(i + s, s); b.stroke();
      }
      r.fillStyle = '#707070';
      r.fillRect(0, 0, s, s);
    }
  }
}
