import * as THREE from 'three';
import { MapId } from '../types';
import { TextureFactory } from '../graphics/TextureFactory';
import { BuiltMap, MapDefinition } from './MapTypes';
export type { BuiltMap, MapDefinition };
import { FOUNDRY_MAP } from './FoundryMap';
import { NEON_DISTRICT_MAP } from './NeonDistrictMap';
import { DESERT_OUTPOST_MAP } from './DesertOutpostMap';

export const MAPS: Record<MapId, MapDefinition> = {
  foundry: FOUNDRY_MAP,
  neon_district: NEON_DISTRICT_MAP,
  desert_outpost: DESERT_OUTPOST_MAP
};

export const MAP_LIST: MapDefinition[] = [FOUNDRY_MAP, NEON_DISTRICT_MAP, DESERT_OUTPOST_MAP];

export function buildMapScene(mapId: MapId, textures: TextureFactory): BuiltMap {
  const def = MAPS[mapId];
  const group = new THREE.Group();
  group.name = `map_${mapId}`;

  const colliders: THREE.Box3[] = [];
  const worldMeshes: THREE.Object3D[] = [];

  // Floor plane
  const width = def.bounds.maxX - def.bounds.minX + 12;
  const depth = def.bounds.maxZ - def.bounds.minZ + 12;
  const floorMat = textures.getMaterial(def.floorMat, def.floorRepeat, def.floorRepeat);
  const floor = new THREE.Mesh(new THREE.BoxGeometry(width, 1, depth), floorMat);
  floor.position.set(0, -0.5, 0);
  floor.receiveShadow = true;
  group.add(floor);
  worldMeshes.push(floor);
  colliders.push(new THREE.Box3().setFromObject(floor));

  // Blocks
  for (const b of def.blocks) {
    const rx = b.repeatX ?? Math.max(1, Math.round(Math.max(b.w, b.d) / 4));
    const ry = b.repeatY ?? Math.max(1, Math.round(b.h / 4));
    const mat = textures.getMaterial(b.mat, rx, ry);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), mat);
    mesh.position.set(b.x, b.y + b.h * 0.5, b.z);
    mesh.castShadow = b.castShadow !== false;
    mesh.receiveShadow = true;
    group.add(mesh);
    worldMeshes.push(mesh);

    if (b.collidable !== false) {
      colliders.push(
        new THREE.Box3(
          new THREE.Vector3(b.x - b.w * 0.5, b.y, b.z - b.d * 0.5),
          new THREE.Vector3(b.x + b.w * 0.5, b.y + b.h, b.z + b.d * 0.5)
        )
      );
    }
  }

  // Strategic local point lights + emissive fixture bulbs
  const fixtureMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  for (const l of def.lights) {
    const pl = new THREE.PointLight(l.color, l.intensity, l.distance, 1.5);
    pl.position.set(l.x, l.y, l.z);
    group.add(pl);

    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.25, 0.9), fixtureMat.clone());
    (bulb.material as THREE.MeshBasicMaterial).color.setHex(l.color);
    bulb.position.set(l.x, l.y + 0.35, l.z);
    group.add(bulb);
  }

  return { definition: def, group, colliders, worldMeshes };
}
