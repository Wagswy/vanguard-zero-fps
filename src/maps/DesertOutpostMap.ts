import { BoxBlock, MapDefinition } from './MapTypes';

function buildSandStairs(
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
      out.push({ x: x + stepL * (i + 0.5), y: y0, z, w: stepL + 0.06, h, d: w, mat: 'sandstone' });
    } else if (dir === 'x-') {
      out.push({ x: x - stepL * (i + 0.5), y: y0, z, w: stepL + 0.06, h, d: w, mat: 'sandstone' });
    } else if (dir === 'z+') {
      out.push({ x, y: y0, z: z + stepL * (i + 0.5), w, h, d: stepL + 0.06, mat: 'sandstone' });
    } else {
      out.push({ x, y: y0, z: z - stepL * (i + 0.5), w, h, d: stepL + 0.06, mat: 'sandstone' });
    }
  }
  return out;
}

const blocks: BoxBlock[] = [
  // Sun-baked sandstone compound walls
  { x: 0, y: 0, z: -40, w: 82, h: 7.5, d: 2, mat: 'sandstone', repeatX: 14, repeatY: 2 },
  { x: 0, y: 0, z: 40, w: 82, h: 7.5, d: 2, mat: 'sandstone', repeatX: 14, repeatY: 2 },
  { x: -40, y: 0, z: 0, w: 2, h: 7.5, d: 82, mat: 'sandstone', repeatX: 14, repeatY: 2 },
  { x: 40, y: 0, z: 0, w: 2, h: 7.5, d: 82, mat: 'sandstone', repeatX: 14, repeatY: 2 },

  // Central Courtyard Monument & Low Cover Walls
  { x: 0, y: 0, z: 0, w: 5.5, h: 2.2, d: 5.5, mat: 'sandstone', repeatX: 2, repeatY: 1 },
  { x: 0, y: 2.2, z: 0, w: 2.6, h: 4.0, d: 2.6, mat: 'sandstone' },
  { x: -10, y: 0, z: 0, w: 1.5, h: 2.0, d: 8.5, mat: 'sandstone', repeatX: 2, repeatY: 1 },
  { x: 10, y: 0, z: 0, w: 1.5, h: 2.0, d: 8.5, mat: 'sandstone', repeatX: 2, repeatY: 1 },

  // Interior Building Rooms (West & East with open doorways)
  // West House
  { x: -24, y: 0, z: -12, w: 12, h: 5.0, d: 1.4, mat: 'sandstone', repeatX: 3, repeatY: 1 },
  { x: -24, y: 0, z: 12, w: 12, h: 5.0, d: 1.4, mat: 'sandstone', repeatX: 3, repeatY: 1 },
  { x: -30, y: 0, z: 0, w: 1.4, h: 5.0, d: 24, mat: 'sandstone', repeatX: 5, repeatY: 1 },
  { x: -18, y: 0, z: -7.5, w: 1.4, h: 5.0, d: 9, mat: 'sandstone', repeatX: 2, repeatY: 1 },
  { x: -18, y: 0, z: 7.5, w: 1.4, h: 5.0, d: 9, mat: 'sandstone', repeatX: 2, repeatY: 1 },
  { x: -24, y: 5.0, z: 0, w: 13.5, h: 0.7, d: 25.5, mat: 'sandstone', repeatX: 3, repeatY: 4 },

  // East House
  { x: 24, y: 0, z: -12, w: 12, h: 5.0, d: 1.4, mat: 'sandstone', repeatX: 3, repeatY: 1 },
  { x: 24, y: 0, z: 12, w: 12, h: 5.0, d: 1.4, mat: 'sandstone', repeatX: 3, repeatY: 1 },
  { x: 30, y: 0, z: 0, w: 1.4, h: 5.0, d: 24, mat: 'sandstone', repeatX: 5, repeatY: 1 },
  { x: 18, y: 0, z: -7.5, w: 1.4, h: 5.0, d: 9, mat: 'sandstone', repeatX: 2, repeatY: 1 },
  { x: 18, y: 0, z: 7.5, w: 1.4, h: 5.0, d: 9, mat: 'sandstone', repeatX: 2, repeatY: 1 },
  { x: 24, y: 5.0, z: 0, w: 13.5, h: 0.7, d: 25.5, mat: 'sandstone', repeatX: 3, repeatY: 4 },

  // Arched Alleyways (North & South overheads)
  { x: -6, y: 0, z: -22, w: 3.0, h: 5.5, d: 3.0, mat: 'sandstone' },
  { x: 6, y: 0, z: -22, w: 3.0, h: 5.5, d: 3.0, mat: 'sandstone' },
  { x: 0, y: 4.5, z: -22, w: 15, h: 1.6, d: 3.2, mat: 'sandstone', repeatX: 3, repeatY: 1 },

  { x: -6, y: 0, z: 22, w: 3.0, h: 5.5, d: 3.0, mat: 'sandstone' },
  { x: 6, y: 0, z: 22, w: 3.0, h: 5.5, d: 3.0, mat: 'sandstone' },
  { x: 0, y: 4.5, z: 22, w: 15, h: 1.6, d: 3.2, mat: 'sandstone', repeatX: 3, repeatY: 1 },

  // Elevated Watchtowers (NW & SE corners) + Stairs
  { x: -32, y: 0, z: -31, w: 9, h: 4.5, d: 9, mat: 'sandstone', repeatX: 2, repeatY: 1 },
  { x: -27.7, y: 4.5, z: -31, w: 0.6, h: 1.2, d: 8.5, mat: 'sandstone' },
  { x: -32, y: 4.5, z: -26.7, w: 8.5, h: 1.2, d: 0.6, mat: 'sandstone' },
  ...buildSandStairs(-21, 0, -31, 3.8, 4.5, 7, 'x-', 8),

  { x: 32, y: 0, z: 31, w: 9, h: 4.5, d: 9, mat: 'sandstone', repeatX: 2, repeatY: 1 },
  { x: 27.7, y: 4.5, z: 31, w: 0.6, h: 1.2, d: 8.5, mat: 'sandstone' },
  { x: 32, y: 4.5, z: 26.7, w: 8.5, h: 1.2, d: 0.6, mat: 'sandstone' },
  ...buildSandStairs(21, 0, 31, 3.8, 4.5, 7, 'x+', 8),

  // Supply crates in courtyard & alleys
  { x: -12, y: 0, z: -15, w: 2.5, h: 2.0, d: 2.5, mat: 'crate_tactical' },
  { x: 12, y: 0, z: 15, w: 2.5, h: 2.0, d: 2.5, mat: 'crate_tactical' },
  { x: 14, y: 0, z: -26, w: 3.0, h: 2.2, d: 2.4, mat: 'crate_tactical' },
  { x: -14, y: 0, z: 26, w: 3.0, h: 2.2, d: 2.4, mat: 'crate_tactical' }
];

export const DESERT_OUTPOST_MAP: MapDefinition = {
  id: 'desert_outpost',
  name: 'Miraj Outpost',
  subtitle: 'Desert Compound — High Noon',
  themeTag: 'HIGH NOON',
  accentHex: '#eab308',
  bounds: { minX: -38, maxX: 38, minZ: -38, maxZ: 38 },
  floorMat: 'sand_ground',
  floorRepeat: 18,
  blocks,
  lights: [
    { x: -24, y: 4.2, z: 0, color: 0xffd59e, intensity: 16, distance: 22 },
    { x: 24, y: 4.2, z: 0, color: 0xffd59e, intensity: 16, distance: 22 }
  ],
  spawns: [
    { x: -12, y: 0.2, z: -34, yaw: -2.8, team: 'alpha' },
    { x: 0, y: 0.2, z: -34, yaw: Math.PI, team: 'alpha' },
    { x: 14, y: 0.2, z: -34, yaw: 2.8, team: 'alpha' },
    { x: 28, y: 0.2, z: -30, yaw: 2.3, team: 'alpha' },
    { x: 12, y: 0.2, z: 34, yaw: 0.3, team: 'bravo' },
    { x: 0, y: 0.2, z: 34, yaw: 0, team: 'bravo' },
    { x: -14, y: 0.2, z: 34, yaw: -0.3, team: 'bravo' },
    { x: -28, y: 0.2, z: 30, yaw: -0.8, team: 'bravo' },
    { x: -32, y: 5.0, z: -31, yaw: -2.3 },
    { x: 32, y: 5.0, z: 31, yaw: 0.8 }
  ],
  zones: [
    { id: 'A', x: -24, y: 0.05, z: 0, radius: 5.0 },
    { id: 'B', x: 0, y: 0.05, z: -11, radius: 5.2 },
    { id: 'C', x: 24, y: 0.05, z: 0, radius: 5.0 }
  ],
  waypoints: [
    { x: 0, y: 0, z: -12 },
    { x: 0, y: 0, z: 12 },
    { x: -24, y: 0, z: 0 },
    { x: 24, y: 0, z: 0 },
    { x: -14, y: 0, z: -22 },
    { x: 14, y: 0, z: 22 },
    { x: 0, y: 0, z: -28 },
    { x: 0, y: 0, z: 28 },
    { x: -14, y: 0, z: 16 },
    { x: 14, y: 0, z: -16 },
    { x: -32, y: 4.8, z: -31 },
    { x: 32, y: 4.8, z: 31 }
  ],
  menuCamera: { radius: 46, height: 21, lookY: 3 }
};
