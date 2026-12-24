import * as THREE from 'three';
import { MapId } from '../types';
import { MaterialKind } from '../graphics/TextureFactory';

export interface BoxBlock {
  x: number;
  y: number; // bottom Y
  z: number;
  w: number;
  h: number;
  d: number;
  mat: MaterialKind;
  repeatX?: number;
  repeatY?: number;
  collidable?: boolean; // default true
  castShadow?: boolean;
}

export interface PointLightDesc {
  x: number;
  y: number;
  z: number;
  color: number;
  intensity: number;
  distance: number;
}

export interface SpawnPoint {
  x: number;
  y: number;
  z: number;
  yaw: number;
  team?: 'alpha' | 'bravo';
}

export interface ZoneAnchor {
  id: 'A' | 'B' | 'C';
  x: number;
  y: number;
  z: number;
  radius: number;
}

export interface MapDefinition {
  id: MapId;
  name: string;
  subtitle: string;
  themeTag: string;
  accentHex: string;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  floorMat: MaterialKind;
  floorRepeat: number;
  blocks: BoxBlock[];
  lights: PointLightDesc[];
  spawns: SpawnPoint[];
  zones: ZoneAnchor[];
  waypoints: Array<{ x: number; y: number; z: number }>;
  menuCamera: { radius: number; height: number; lookY: number };
}

export interface BuiltMap {
  definition: MapDefinition;
  group: THREE.Group;
  colliders: THREE.Box3[];
  worldMeshes: THREE.Object3D[];
}
