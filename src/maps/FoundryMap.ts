import { BoxBlock, MapDefinition } from './MapTypes';

function buildStairs(
  x: number,
  y0: number,
  z: number,
  w: number,
  totalH: number,
  totalLen: number,
  dir: 'x+' | 'x-' | 'z+' | 'z-',
  steps = 8
): BoxBlock[] {
  const out: BoxBlock[] = [];
  const stepH = totalH / steps;
  const stepL = totalLen / steps;
  for (let i = 0; i < steps; i++) {
    const h = stepH * (i + 1);
    if (dir === 'x+') {
      out.push({ x: x + stepL * (i + 0.5), y: y0, z, w: stepL + 0.05, h, d: w, mat: 'metal_catwalk' });
    } else if (dir === 'x-') {
      out.push({ x: x - stepL * (i + 0.5), y: y0, z, w: stepL + 0.05, h, d: w, mat: 'metal_catwalk' });
    } else if (dir === 'z+') {
      out.push({ x, y: y0, z: z + stepL * (i + 0.5), w, h, d: stepL + 0.05, mat: 'metal_catwalk' });
    } else {
      out.push({ x, y: y0, z: z - stepL * (i + 0.5), w, h, d: stepL + 0.05, mat: 'metal_catwalk' });
    }
  }
  return out;
}

const blocks: BoxBlock[] = [
  // Perimeter industrial retaining walls
  { x: 0, y: 0, z: -42, w: 86, h: 9, d: 2, mat: 'concrete', repeatX: 12, repeatY: 2 },
  { x: 0, y: 0, z: 42, w: 86, h: 9, d: 2, mat: 'concrete', repeatX: 12, repeatY: 2 },
  { x: -42, y: 0, z: 0, w: 2, h: 9, d: 86, mat: 'concrete', repeatX: 12, repeatY: 2 },
  { x: 42, y: 0, z: 0, w: 2, h: 9, d: 86, mat: 'concrete', repeatX: 12, repeatY: 2 },

  // Central Warehouse Pillars & Overhead Roof Canopy (open sides for intense mid-lane fights)
  { x: -11, y: 0, z: -9, w: 2.2, h: 9.5, d: 2.2, mat: 'corrugated_steel' },
  { x: 11, y: 0, z: -9, w: 2.2, h: 9.5, d: 2.2, mat: 'corrugated_steel' },
  { x: -11, y: 0, z: 9, w: 2.2, h: 9.5, d: 2.2, mat: 'corrugated_steel' },
  { x: 11, y: 0, z: 9, w: 2.2, h: 9.5, d: 2.2, mat: 'corrugated_steel' },
  { x: 0, y: 9.2, z: 0, w: 26, h: 1.0, d: 22, mat: 'corrugated_steel', repeatX: 4, repeatY: 3 },
  // Central Warehouse Cover Crates & Hazard Barrier
  { x: 0, y: 0, z: 0, w: 4.5, h: 1.5, d: 4.5, mat: 'hazard', repeatX: 2, repeatY: 1 },
  { x: -5.5, y: 0, z: 3.5, w: 2.4, h: 2.2, d: 2.4, mat: 'crate_tactical' },
  { x: 5.5, y: 0, z: -3.5, w: 2.4, h: 2.2, d: 2.4, mat: 'crate_tactical' },

  // Shipping Containers (Red, Blue, Amber) creating flanking lanes
  { x: -24, y: 0, z: -18, w: 12, h: 4.2, d: 4.4, mat: 'container_red', repeatX: 2, repeatY: 1 },
  { x: -24, y: 4.2, z: -18, w: 12, h: 4.2, d: 4.4, mat: 'container_amber', repeatX: 2, repeatY: 1 },
  { x: 24, y: 0, z: 18, w: 12, h: 4.2, d: 4.4, mat: 'container_blue', repeatX: 2, repeatY: 1 },
  { x: 24, y: 4.2, z: 18, w: 12, h: 4.2, d: 4.4, mat: 'container_red', repeatX: 2, repeatY: 1 },
  { x: -25, y: 0, z: 16, w: 4.4, h: 4.2, d: 12, mat: 'container_blue', repeatX: 2, repeatY: 1 },
  { x: 25, y: 0, z: -16, w: 4.4, h: 4.2, d: 12, mat: 'container_amber', repeatX: 2, repeatY: 1 },
  { x: 0, y: 0, z: -26, w: 13, h: 4.2, d: 4.4, mat: 'container_blue', repeatX: 2, repeatY: 1 },
  { x: 0, y: 0, z: 26, w: 13, h: 4.2, d: 4.4, mat: 'container_red', repeatX: 2, repeatY: 1 },

  // High Sniper Catwalks (West & East)
  { x: -34, y: 4.0, z: 0, w: 5.5, h: 0.5, d: 34, mat: 'metal_catwalk', repeatX: 2, repeatY: 8 },
  { x: -31.5, y: 4.5, z: -8, w: 0.4, h: 1.2, d: 10, mat: 'hazard', repeatX: 3, repeatY: 1 },
  { x: -31.5, y: 4.5, z: 8, w: 0.4, h: 1.2, d: 10, mat: 'hazard', repeatX: 3, repeatY: 1 },
  { x: 34, y: 4.0, z: 0, w: 5.5, h: 0.5, d: 34, mat: 'metal_catwalk', repeatX: 2, repeatY: 8 },
  { x: 31.5, y: 4.5, z: -8, w: 0.4, h: 1.2, d: 10, mat: 'hazard', repeatX: 3, repeatY: 1 },
  { x: 31.5, y: 4.5, z: 8, w: 0.4, h: 1.2, d: 10, mat: 'hazard', repeatX: 3, repeatY: 1 },

  // Stairs leading up to West & East Sniper Catwalks
  ...buildStairs(-34, 0, -25, 4.4, 4.0, 8, 'z+', 8),
  ...buildStairs(-34, 0, 25, 4.4, 4.0, 8, 'z-', 8),
  ...buildStairs(34, 0, -25, 4.4, 4.0, 8, 'z+', 8),
  ...buildStairs(34, 0, 25, 4.4, 4.0, 8, 'z-', 8),

  // Tactical cover crates around lanes
  { x: -15, y: 0, z: -26, w: 2.6, h: 2.0, d: 2.6, mat: 'crate_tactical' },
  { x: 15, y: 0, z: 26, w: 2.6, h: 2.0, d: 2.6, mat: 'crate_tactical' },
  { x: -16, y: 0, z: 6, w: 2.4, h: 1.8, d: 3.6, mat: 'crate_tactical' },
  { x: 16, y: 0, z: -6, w: 2.4, h: 1.8, d: 3.6, mat: 'crate_tactical' }
];

export const FOUNDRY_MAP: MapDefinition = {
  id: 'foundry',
  name: 'Iron Foundry',
  subtitle: 'Industrial Cargo Yard — Golden Hour',
  themeTag: 'GOLDEN HOUR',
  accentHex: '#f59e0b',
  bounds: { minX: -40, maxX: 40, minZ: -40, maxZ: 40 },
  floorMat: 'concrete',
  floorRepeat: 18,
  blocks,
  lights: [
    { x: 0, y: 8.2, z: 0, color: 0xffb74d, intensity: 28, distance: 34 },
    { x: -33, y: 7.5, z: 0, color: 0xffa726, intensity: 18, distance: 26 },
    { x: 33, y: 7.5, z: 0, color: 0xffa726, intensity: 18, distance: 26 }
  ],
  spawns: [
    { x: -32, y: 0.2, z: -34, yaw: -2.4, team: 'alpha' },
    { x: -18, y: 0.2, z: -35, yaw: -2.9, team: 'alpha' },
    { x: 0, y: 0.2, z: -35, yaw: Math.PI, team: 'alpha' },
    { x: 18, y: 0.2, z: -35, yaw: 2.9, team: 'alpha' },
    { x: 32, y: 0.2, z: 34, yaw: 0.6, team: 'bravo' },
    { x: 18, y: 0.2, z: 35, yaw: 0.2, team: 'bravo' },
    { x: 0, y: 0.2, z: 35, yaw: 0, team: 'bravo' },
    { x: -18, y: 0.2, z: 35, yaw: -0.2, team: 'bravo' },
    { x: -34, y: 4.7, z: 0, yaw: -Math.PI / 2 },
    { x: 34, y: 4.7, z: 0, yaw: Math.PI / 2 }
  ],
  zones: [
    { id: 'A', x: -18, y: 0.05, z: -10, radius: 5.0 },
    { id: 'B', x: 0, y: 0.05, z: 0, radius: 5.5 },
    { id: 'C', x: 18, y: 0.05, z: 10, radius: 5.0 }
  ],
  waypoints: [
    { x: 0, y: 0, z: -18 },
    { x: 0, y: 0, z: 18 },
    { x: -18, y: 0, z: -10 },
    { x: 18, y: 0, z: 10 },
    { x: -18, y: 0, z: 12 },
    { x: 18, y: 0, z: -12 },
    { x: -6, y: 0, z: -6 },
    { x: 6, y: 0, z: 6 },
    { x: -34, y: 4.5, z: 0 },
    { x: 34, y: 4.5, z: 0 },
    { x: 0, y: 0, z: -34 },
    { x: 0, y: 0, z: 34 }
  ],
  menuCamera: { radius: 46, height: 22, lookY: 3 }
};
