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
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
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
      cloned.anisotropy = 4;
      if (isColor) cloned.colorSpace = THREE.SRGBColorSpace;
      return cloned;
    };

    const map = cloneTex(baseBundle.map, true);
    const bumpMap = cloneTex(baseBundle.bumpMap, false);
    const roughnessMap = cloneTex(baseBundle.roughnessMap, false);

    let metalness = 0.15;
    let roughness = 0.85;
    let bumpScale = 0.08;
    let emissive = 0x000000;
    let emissiveIntensity = 0;
    let transparent = false;
    let opacity = 1;

    switch (kind) {
      case 'concrete':
        metalness = 0.05; roughness = 0.9; bumpScale = 0.12; break;
      case 'wet_asphalt':
        metalness = 0.28; roughness = 0.42; bumpScale = 0.09; break;
      case 'corrugated_steel':
      case 'container_red':
      case 'container_blue':
      case 'container_amber':
        metalness = 0.52; roughness = 0.5; bumpScale = 0.18; break;
      case 'sandstone':
        metalness = 0.04; roughness = 0.92; bumpScale = 0.16; break;
      case 'sand_ground':
        metalness = 0.02; roughness = 0.96; bumpScale = 0.1; break;
      case 'crate_tactical':
        metalness = 0.22; roughness = 0.68; bumpScale = 0.14; break;
      case 'gunmetal':
        metalness = 0.82; roughness = 0.34; bumpScale = 0.05; break;
      case 'carbon_fiber':
        metalness = 0.55; roughness = 0.36; bumpScale = 0.07; break;
      case 'hazard':
        metalness = 0.3; roughness = 0.55; bumpScale = 0.08; break;
      case 'neon_panel_cyan':
        metalness = 0.5; roughness = 0.25; bumpScale = 0.06;
        emissive = 0x00d8ff; emissiveIntensity = 1.65; break;
      case 'neon_panel_magenta':
        metalness = 0.5; roughness = 0.25; bumpScale = 0.06;
        emissive = 0xff2496; emissiveIntensity = 1.65; break;
      case 'glass_bridge':
        metalness = 0.35; roughness = 0.15; bumpScale = 0.03;
        emissive = 0x0ea5e9; emissiveIntensity = 0.28;
        transparent = true; opacity = 0.62; break;
      case 'metal_catwalk':
        metalness = 0.72; roughness = 0.45; bumpScale = 0.15; break;
      case 'dark_panel':
        metalness = 0.62; roughness = 0.38; bumpScale = 0.1; break;
    }

    const mat = new THREE.MeshStandardMaterial({
      map,
      bumpMap,
      bumpScale,
      roughnessMap,
      roughness,
      metalness,
      emissive,
      emissiveIntensity,
      transparent,
      opacity
    });

    this.materialCache.set(key, mat);
    return mat;
  }

  private getOrCreateBundle(kind: MaterialKind): PBRTextureBundle {
    const cached = this.bundleCache.get(kind);
    if (cached) return cached;

    const s = this.size;
    const albedoCanvas = document.createElement('canvas');
    const bumpCanvas = document.createElement('canvas');
    const roughCanvas = document.createElement('canvas');
    albedoCanvas.width = bumpCanvas.width = roughCanvas.width = s;
    albedoCanvas.height = bumpCanvas.height = roughCanvas.height = s;

    const aCtx = albedoCanvas.getContext('2d')!;
    const bCtx = bumpCanvas.getContext('2d')!;
    const rCtx = roughCanvas.getContext('2d')!;

    this.paintMaterial(kind, aCtx, bCtx, rCtx, s);

    const makeTex = (canvas: HTMLCanvasElement, isColor: boolean): THREE.CanvasTexture => {
      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.anisotropy = 4;
      if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
      return tex;
    };

    const bundle: PBRTextureBundle = {
      map: makeTex(albedoCanvas, true),
      bumpMap: makeTex(bumpCanvas, false),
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

    // Base fill
    b.fillStyle = '#808080';
    b.fillRect(0, 0, s, s);
    r.fillStyle = '#b0b0b0';
    r.fillRect(0, 0, s, s);

    if (kind === 'concrete') {
      a.fillStyle = '#7c8086';
      a.fillRect(0, 0, s, s);
      // Weathered patches
      for (let i = 0; i < 65; i++) {
        const x = rand() * s;
        const y = rand() * s;
        const rad = 18 + rand() * 58;
        const shade = 105 + Math.floor(rand() * 40);
        const grad = a.createRadialGradient(x, y, 2, x, y, rad);
        grad.addColorStop(0, `rgba(${shade},${shade},${shade + 3},0.22)`);
        grad.addColorStop(1, 'rgba(120,120,120,0)');
        a.fillStyle = grad;
        a.fillRect(x - rad, y - rad, rad * 2, rad * 2);
      }
      // Formwork seams & tie holes
      a.strokeStyle = 'rgba(42,45,50,0.42)';
      a.lineWidth = 3;
      b.strokeStyle = '#383838';
      b.lineWidth = 4;
      for (let y = 128; y < s; y += 128) {
        a.beginPath(); a.moveTo(0, y); a.lineTo(s, y); a.stroke();
        b.beginPath(); b.moveTo(0, y); b.lineTo(s, y); b.stroke();
      }
      for (let x = 256; x < s; x += 256) {
        a.beginPath(); a.moveTo(x, 0); a.lineTo(x, s); a.stroke();
        b.beginPath(); b.moveTo(x, 0); b.lineTo(x, s); b.stroke();
      }
      // Subtle grime at bottom
      const grime = a.createLinearGradient(0, s * 0.65, 0, s);
      grime.addColorStop(0, 'rgba(30,28,26,0)');
      grime.addColorStop(1, 'rgba(30,28,26,0.34)');
      a.fillStyle = grime;
      a.fillRect(0, 0, s, s);
      this.addSpeckle(a, s, rand, 1800, 0.14, 3);
      this.addSpeckle(b, s, rand, 1500, 0.28, 3);
      this.addSpeckle(r, s, rand, 1200, 0.22, 4);
      return;
    }

    if (kind === 'wet_asphalt') {
      a.fillStyle = '#20242c';
      a.fillRect(0, 0, s, s);
      r.fillStyle = '#a0a0a0';
      r.fillRect(0, 0, s, s);
      // Wet glossy puddles (dark in roughness map = glossy)
      for (let i = 0; i < 24; i++) {
        const x = rand() * s;
        const y = rand() * s;
        const rx = 35 + rand() * 85;
        const ry = 25 + rand() * 65;
        const gR = r.createRadialGradient(x, y, 4, x, y, rx);
        gR.addColorStop(0, 'rgba(20,20,20,0.88)');
        gR.addColorStop(1, 'rgba(160,160,160,0)');
        r.fillStyle = gR;
        r.fillRect(x - rx, y - ry, rx * 2, ry * 2);

        const gA = a.createRadialGradient(x, y, 4, x, y, rx);
        gA.addColorStop(0, 'rgba(12,16,24,0.45)');
        gA.addColorStop(1, 'rgba(32,36,44,0)');
        a.fillStyle = gA;
        a.fillRect(x - rx, y - ry, rx * 2, ry * 2);
      }
      // Road lane dash hints
      a.fillStyle = 'rgba(230, 185, 70, 0.25)';
      a.fillRect(s * 0.48, 24, s * 0.04, s * 0.35);
      this.addSpeckle(a, s, rand, 2400, 0.16, 2);
      this.addSpeckle(b, s, rand, 2200, 0.32, 2);
      return;
    }

    if (
      kind === 'corrugated_steel' ||
      kind === 'container_red' ||
      kind === 'container_blue' ||
      kind === 'container_amber'
    ) {
      const baseColors: Record<string, string> = {
        corrugated_steel: '#4e5662',
        container_red: '#9a312c',
        container_blue: '#264d78',
        container_amber: '#b57424'
      };
      a.fillStyle = baseColors[kind];
      a.fillRect(0, 0, s, s);
      // Vertical corrugated ribs
      const ribW = 32;
      for (let x = 0; x < s; x += ribW) {
        const gA = a.createLinearGradient(x, 0, x + ribW, 0);
        gA.addColorStop(0, 'rgba(0,0,0,0.34)');
        gA.addColorStop(0.28, 'rgba(255,255,255,0.14)');
        gA.addColorStop(0.6, 'rgba(0,0,0,0.06)');
        gA.addColorStop(1, 'rgba(0,0,0,0.36)');
        a.fillStyle = gA;
        a.fillRect(x, 0, ribW, s);

        const gB = b.createLinearGradient(x, 0, x + ribW, 0);
        gB.addColorStop(0, '#303030');
        gB.addColorStop(0.35, '#e8e8e8');
        gB.addColorStop(0.7, '#d0d0d0');
        gB.addColorStop(1, '#303030');
        b.fillStyle = gB;
        b.fillRect(x, 0, ribW, s);
      }
      // Top & bottom container steel frame rails
      a.fillStyle = 'rgba(0,0,0,0.28)';
      a.fillRect(0, 0, s, 26);
      a.fillRect(0, s - 26, s, 26);
      // Rust/weathering scratches
      for (let i = 0; i < 45; i++) {
        a.fillStyle = `rgba(92,52,28,${0.18 + rand() * 0.22})`;
        a.fillRect(rand() * s, rand() * s, 6 + rand() * 24, 3 + rand() * 14);
      }
      // Stencil markings on containers
      if (kind !== 'corrugated_steel') {
        a.fillStyle = 'rgba(240,242,245,0.55)';
        a.font = 'bold 28px monospace';
        a.fillText('VNG-04', 44, 88);
        a.fillRect(44, 98, 92, 5);
      }
      this.addSpeckle(r, s, rand, 1200, 0.25, 4);
      return;
    }

    if (kind === 'sandstone') {
      a.fillStyle = '#c5a476';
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
          const tint = Math.floor((rand() - 0.5) * 26);
          a.fillStyle = `rgb(${198 + tint},${164 + tint},${116 + tint})`;
          a.fillRect(x + 3, y + 3, colW - 6, rowH - 6);

          b.fillStyle = '#c8c8c8';
          b.fillRect(x + 4, y + 4, colW - 8, rowH - 8);
          b.strokeStyle = '#303030';
          b.lineWidth = 4;
          b.strokeRect(x + 2, y + 2, colW - 4, rowH - 4);
        }
      }
      this.addSpeckle(a, s, rand, 2400, 0.16, 3);
      this.addSpeckle(b, s, rand, 1600, 0.25, 3);
      return;
    }

    if (kind === 'sand_ground') {
      a.fillStyle = '#c9ab7e';
      a.fillRect(0, 0, s, s);
      // Wind ripples
      for (let y = 0; y < s; y += 22) {
        a.strokeStyle = 'rgba(148,116,74,0.25)';
        a.lineWidth = 6;
        a.beginPath();
        for (let x = 0; x <= s; x += 32) {
          const wy = y + Math.sin((x / s) * Math.PI * 4) * 5;
          if (x === 0) a.moveTo(x, wy);
          else a.lineTo(x, wy);
        }
        a.stroke();
      }
      this.addSpeckle(a, s, rand, 3200, 0.15, 2);
      this.addSpeckle(b, s, rand, 2400, 0.22, 2);
      return;
    }

    if (kind === 'crate_tactical') {
      a.fillStyle = '#475243';
      a.fillRect(0, 0, s, s);
      // Heavy bevel border + cross brace
      a.strokeStyle = '#2a3228';
      a.lineWidth = 28;
      a.strokeRect(14, 14, s - 28, s - 28);
      a.lineWidth = 18;
      a.beginPath();
      a.moveTo(28, 28); a.lineTo(s - 28, s - 28);
      a.moveTo(s - 28, 28); a.lineTo(28, s - 28);
      a.stroke();

      // Corner metal brackets
      a.fillStyle = '#252a30';
      const br = 48;
      a.fillRect(0, 0, br, br);
      a.fillRect(s - br, 0, br, br);
      a.fillRect(0, s - br, br, br);
      a.fillRect(s - br, s - br, br, br);

      // Amber hazard stripe strip
      a.fillStyle = '#d49a2a';
      a.fillRect(64, s * 0.45, s - 128, 36);
      a.fillStyle = '#1d2126';
      a.font = 'bold 24px monospace';
      a.fillText('ARMORY // 5.56', 135, s * 0.45 + 26);

      b.strokeStyle = '#e0e0e0';
      b.lineWidth = 26;
      b.strokeRect(14, 14, s - 28, s - 28);
      this.addSpeckle(a, s, rand, 1200, 0.14, 3);
      return;
    }

    if (kind === 'gunmetal' || kind === 'dark_panel') {
      a.fillStyle = kind === 'gunmetal' ? '#2c323c' : '#1b202b';
      a.fillRect(0, 0, s, s);
      // Brushed metal streaks
      for (let i = 0; i < 420; i++) {
        const y = rand() * s;
        a.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.08)';
        a.fillRect(0, y, s, 1 + rand() * 2);
      }
      if (kind === 'dark_panel') {
        a.strokeStyle = '#0e121a';
        a.lineWidth = 6;
        a.strokeRect(8, 8, s - 16, s - 16);
        a.beginPath();
        a.moveTo(0, s / 2); a.lineTo(s, s / 2);
        a.moveTo(s / 2, 0); a.lineTo(s / 2, s);
        a.stroke();
        // Rivets
        a.fillStyle = '#3c4658';
        [28, s - 28].forEach((rx) => {
          [28, s - 28].forEach((ry) => {
            a.beginPath(); a.arc(rx, ry, 6, 0, Math.PI * 2); a.fill();
          });
        });
      }
      r.fillStyle = '#606060';
      r.fillRect(0, 0, s, s);
      this.addSpeckle(r, s, rand, 1000, 0.2, 3);
      return;
    }

    if (kind === 'carbon_fiber') {
      a.fillStyle = '#16191f';
      a.fillRect(0, 0, s, s);
      const cell = 16;
      for (let y = 0; y < s; y += cell) {
        for (let x = 0; x < s; x += cell) {
          const even = ((x / cell) + (y / cell)) % 2 === 0;
          a.fillStyle = even ? '#262b35' : '#13161c';
          a.fillRect(x, y, cell - 1, cell - 1);
          b.fillStyle = even ? '#b5b5b5' : '#555555';
          b.fillRect(x, y, cell - 1, cell - 1);
        }
      }
      r.fillStyle = '#585858';
      r.fillRect(0, 0, s, s);
      return;
    }

    if (kind === 'hazard') {
      a.fillStyle = '#d99b1e';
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
      r.fillStyle = '#404040';
      r.fillRect(0, 0, s, s);
      return;
    }

    if (kind === 'glass_bridge') {
      a.fillStyle = '#204868';
      a.fillRect(0, 0, s, s);
      a.strokeStyle = '#68d5ff';
      a.lineWidth = 8;
      a.strokeRect(4, 4, s - 8, s - 8);
      a.strokeStyle = 'rgba(130, 225, 255, 0.35)';
      a.lineWidth = 3;
      for (let i = 64; i < s; i += 64) {
        a.beginPath(); a.moveTo(i, 0); a.lineTo(i, s); a.stroke();
        a.beginPath(); a.moveTo(0, i); a.lineTo(s, i); a.stroke();
      }
      r.fillStyle = '#252525';
      r.fillRect(0, 0, s, s);
      return;
    }

    if (kind === 'metal_catwalk') {
      a.fillStyle = '#383f4a';
      a.fillRect(0, 0, s, s);
      const step = 32;
      a.strokeStyle = '#1c2026';
      a.lineWidth = 5;
      b.strokeStyle = '#e0e0e0';
      b.lineWidth = 5;
      for (let i = -s; i < s * 2; i += step) {
        a.beginPath(); a.moveTo(i, 0); a.lineTo(i + s, s); a.stroke();
        a.beginPath(); a.moveTo(i, s); a.lineTo(i + s, 0); a.stroke();
        b.beginPath(); b.moveTo(i, 0); b.lineTo(i + s, s); b.stroke();
      }
      r.fillStyle = '#757575';
      r.fillRect(0, 0, s, s);
    }
  }
}
