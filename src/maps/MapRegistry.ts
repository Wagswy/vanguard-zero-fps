import * as THREE from 'three';
import { MapId, QualityPreset } from '../types';
import { TextureFactory } from '../graphics/TextureFactory';
import { BuiltMap, MapDefinition } from './MapTypes';
import { FOUNDRY_MAP } from './FoundryMap';
import { NEON_DISTRICT_MAP } from './NeonDistrictMap';
import { DESERT_OUTPOST_MAP } from './DesertOutpostMap';

export type { BuiltMap, MapDefinition };

export interface PickupItem {
  id: string;
  kind: 'medkit' | 'ammo';
  x: number;
  y: number;
  z: number;
  mesh: THREE.Group;
  available: boolean;
  respawnTimer: number;
}

export const MAPS: Record<MapId, MapDefinition> = {
  foundry: FOUNDRY_MAP,
  neon_district: NEON_DISTRICT_MAP,
  desert_outpost: DESERT_OUTPOST_MAP
};

export const MAP_LIST: MapDefinition[] = [FOUNDRY_MAP, NEON_DISTRICT_MAP, DESERT_OUTPOST_MAP];

export function buildMapScene(
  mapId: MapId,
  textures: TextureFactory,
  quality: QualityPreset = 'medium'
): BuiltMap & { pickups: PickupItem[] } {
  const def = MAPS[mapId];
  const group = new THREE.Group();
  group.name = `map_${mapId}`;

  const colliders: THREE.Box3[] = [];
  const worldMeshes: THREE.Object3D[] = [];

  const width = def.bounds.maxX - def.bounds.minX + 12;
  const depth = def.bounds.maxZ - def.bounds.minZ + 12;
  const floorMat = textures.getMaterial(def.floorMat, def.floorRepeat, def.floorRepeat);
  const floor = new THREE.Mesh(new THREE.BoxGeometry(width, 1, depth), floorMat);
  floor.position.set(0, -0.5, 0);
  floor.receiveShadow = true;
  floor.matrixAutoUpdate = false;
  floor.updateMatrix();
  group.add(floor);
  worldMeshes.push(floor);
  colliders.push(new THREE.Box3().setFromObject(floor));

  // Subtle Deadshot.io-style crisp edge accents on cover & architectural blocks
  const edgeColor =
    mapId === 'neon_district' ? 0x22d3ee : mapId === 'foundry' ? 0x64748b : 0x927858;
  const edgeMat = new THREE.LineBasicMaterial({
    color: edgeColor,
    transparent: true,
    opacity: mapId === 'neon_district' ? 0.36 : 0.22
  });

  for (const b of def.blocks) {
    const rx = b.repeatX ?? Math.max(1, Math.round(Math.max(b.w, b.d) / 4));
    const ry = b.repeatY ?? Math.max(1, Math.round(b.h / 4));
    const mat = textures.getMaterial(b.mat, rx, ry);
    const geo = new THREE.BoxGeometry(b.w, b.h, b.d);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(b.x, b.y + b.h * 0.5, b.z);
    // Only larger structures cast shadows on medium/high — keeps shadow pass ultra fast & crisp
    mesh.castShadow = quality !== 'low' && b.castShadow !== false && (b.h >= 1.2 || b.w >= 2.5);
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    group.add(mesh);
    worldMeshes.push(mesh);

    // Add crisp architectural edge outlines on key medium/tall structures (Deadshot.io visual pop)
    if (quality !== 'low' && b.h >= 1.0 && b.w <= 22 && b.d <= 22) {
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo), edgeMat);
      edges.position.copy(mesh.position);
      edges.matrixAutoUpdate = false;
      edges.updateMatrix();
      group.add(edges);
    }

    if (b.collidable !== false) {
      colliders.push(
        new THREE.Box3(
          new THREE.Vector3(b.x - b.w * 0.5, b.y, b.z - b.d * 0.5),
          new THREE.Vector3(b.x + b.w * 0.5, b.y + b.h, b.z + b.d * 0.5)
        )
      );
    }
  }

  // Cap real dynamic PointLights per quality tier to eliminate mobile fragment-shader lag
  const maxPointLights = quality === 'high' ? 4 : quality === 'medium' ? 2 : 0;
  const fixtureGeo = new THREE.BoxGeometry(0.95, 0.22, 0.95);
  def.lights.forEach((l, idx) => {
    if (idx < maxPointLights) {
      const pl = new THREE.PointLight(l.color, l.intensity * 1.15, l.distance, 1.5);
      pl.position.set(l.x, l.y, l.z);
      pl.matrixAutoUpdate = false;
      pl.updateMatrix();
      group.add(pl);
    }

    const bulbMat = new THREE.MeshBasicMaterial({ color: l.color });
    const bulb = new THREE.Mesh(fixtureGeo, bulbMat);
    bulb.position.set(l.x, l.y + 0.35, l.z);
    bulb.matrixAutoUpdate = false;
    bulb.updateMatrix();
    group.add(bulb);
  });

  // Interactive Tactical Pickups (Medkits & Ammo/Frag Crates) at key arena flanks
  const pickups: PickupItem[] = [];
  const spots: Array<{ kind: 'medkit' | 'ammo'; x: number; y: number; z: number }> = [
    { kind: 'medkit', x: -16, y: 0.1, z: 0 },
    { kind: 'medkit', x: 16, y: 0.1, z: 0 },
    { kind: 'ammo', x: 0, y: 0.1, z: -18 },
    { kind: 'ammo', x: 0, y: 0.1, z: 18 }
  ];

  spots.forEach((sp, idx) => {
    const pGroup = new THREE.Group();
    pGroup.position.set(sp.x, sp.y + 0.55, sp.z);

    const isMed = sp.kind === 'medkit';
    const glowCol = isMed ? 0x22c55e : 0xf59e0b;

    const baseRing = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.65, 18),
      new THREE.MeshBasicMaterial({ color: glowCol, side: THREE.DoubleSide, transparent: true, opacity: 0.78 })
    );
    baseRing.rotation.x = -Math.PI / 2;
    baseRing.position.y = -0.5;
    pGroup.add(baseRing);

    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.52, 0.34, 0.36),
      new THREE.MeshStandardMaterial({
        color: isMed ? 0xf8fafc : 0x2a3328,
        emissive: glowCol,
        emissiveIntensity: 0.5,
        metalness: 0.4,
        roughness: 0.35
      })
    );
    pGroup.add(box);

    if (isMed) {
      const crossMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });
      const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.38), crossMat);
      const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 0.38), crossMat);
      pGroup.add(c1, c2);
    } else {
      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(0.54, 0.08, 0.38),
        new THREE.MeshBasicMaterial({ color: 0xf59e0b })
      );
      pGroup.add(stripe);
    }

    group.add(pGroup);
    pickups.push({
      id: `pickup_${idx}`,
      kind: sp.kind,
      x: sp.x,
      y: sp.y,
      z: sp.z,
      mesh: pGroup,
      available: true,
      respawnTimer: 0
    });
  });

  return { definition: def, group, colliders, worldMeshes, pickups };
}
