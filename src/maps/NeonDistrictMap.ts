import { BoxBlock, MapDefinition } from './MapTypes';

function buildRamp(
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
      out.push({ x: x + stepL * (i + 0.5), y: y0, z, w: stepL + 0.06, h, d: w, mat: 'dark_panel' });
    } else if (dir === 'x-') {
      out.push({ x: x - stepL * (i + 0.5), y: y0, z, w: stepL + 0.06, h, d: w, mat: 'dark_panel' });
    } else if (dir === 'z+') {
      out.push({ x, y: y0, z: z + stepL * (i + 0.5), w, h, d: stepL + 0.06, mat: 'dark_panel' });
    } else {
      out.push({ x, y: y0, z: z - stepL * (i + 0.5), w, h, d: stepL + 0.06, mat: 'dark_panel' });
    }
  }
  return out;
}

const blocks: BoxBlock[] = [
  // Rooftop perimeter glass/steel parapet walls
  { x: 0, y: 0, z: -38, w: 78, h: 4.5, d: 1.6, mat: 'dark_panel', repeatX: 12, repeatY: 1 },
  { x: 0, y: 0, z: 38, w: 78, h: 4.5, d: 1.6, mat: 'dark_panel', repeatX: 12, repeatY: 1 },
  { x: -38, y: 0, z: 0, w: 1.6, h: 4.5, d: 78, mat: 'dark_panel', repeatX: 12, repeatY: 1 },
  { x: 38, y: 0, z: 0, w: 1.6, h: 4.5, d: 78, mat: 'dark_panel', repeatX: 12, repeatY: 1 },

  // Glowing Neon Signage Towers
  { x: -36.5, y: 4.5, z: -18, w: 1.0, h: 7.5, d: 10, mat: 'neon_panel_cyan' },
  { x: 36.5, y: 4.5, z: 18, w: 1.0, h: 7.5, d: 10, mat: 'neon_panel_magenta' },
  { x: 0, y: 4.5, z: -36.5, w: 14, h: 6.0, d: 1.0, mat: 'neon_panel_magenta' },
  { x: 0, y: 4.5, z: 36.5, w: 14, h: 6.0, d: 1.0, mat: 'neon_panel_cyan' },

  // North & South Rooftop Penthouse CQB Hubs (with elevated deck at y=4.0)
  { x: -18, y: 0, z: -18, w: 14, h: 4.0, d: 12, mat: 'dark_panel', repeatX: 3, repeatY: 1 },
  { x: 18, y: 0, z: 18, w: 14, h: 4.0, d: 12, mat: 'dark_panel', repeatX: 3, repeatY: 1 },
  { x: 18, y: 0, z: -18, w: 14, h: 4.0, d: 12, mat: 'dark_panel', repeatX: 3, repeatY: 1 },
  { x: -18, y: 0, z: 18, w: 14, h: 4.0, d: 12, mat: 'dark_panel', repeatX: 3, repeatY: 1 },

  // Enclosed Glass Skybridges linking the elevated rooftops across mid
  { x: 0, y: 3.8, z: -18, w: 22, h: 0.45, d: 5.0, mat: 'glass_bridge', repeatX: 4, repeatY: 1 },
  { x: 0, y: 3.8, z: 18, w: 22, h: 0.45, d: 5.0, mat: 'glass_bridge', repeatX: 4, repeatY: 1 },
  { x: -18, y: 3.8, z: 0, w: 5.0, h: 0.45, d: 24, mat: 'glass_bridge', repeatX: 1, repeatY: 4 },
  { x: 18, y: 3.8, z: 0, w: 5.0, h: 0.45, d: 24, mat: 'glass_bridge', repeatX: 1, repeatY: 4 },

  // Glass side rails along skybridges
  { x: 0, y: 4.25, z: -20.4, w: 22, h: 1.3, d: 0.25, mat: 'glass_bridge' },
  { x: 0, y: 4.25, z: 20.4, w: 22, h: 1.3, d: 0.25, mat: 'glass_bridge' },

  // Ramps up to the 4 rooftop decks
  ...buildRamp(-18, 0, -31, 4.5, 4.0, 7, 'z+', 8),
  ...buildRamp(18, 0, 31, 4.5, 4.0, 7, 'z-', 8),
  ...buildRamp(31, 0, -18, 4.5, 4.0, 7, 'x-', 8),
  ...buildRamp(-31, 0, 18, 4.5, 4.0, 7, 'x+', 8),

  // Central Server Core & Fast CQB Corridors
  { x: 0, y: 0, z: 0, w: 5.5, h: 4.2, d: 5.5, mat: 'carbon_fiber', repeatX: 2, repeatY: 2 },
  { x: 0, y: 4.2, z: 0, w: 5.8, h: 0.5, d: 5.8, mat: 'neon_panel_cyan' },
  { x: -8, y: 0, z: -6, w: 3.4, h: 2.2, d: 1.4, mat: 'dark_panel' },
  { x: 8, y: 0, z: 6, w: 3.4, h: 2.2, d: 1.4, mat: 'dark_panel' },
  { x: -8, y: 0, z: 6, w: 1.4, h: 2.2, d: 3.4, mat: 'dark_panel' },
  { x: 8, y: 0, z: -6, w: 1.4, h: 2.2, d: 3.4, mat: 'dark_panel' }
];

export const NEON_DISTRICT_MAP: MapDefinition = {
  id: 'neon_district',
  name: 'Neon District',
  subtitle: 'Cyber Rooftop — Midnight Rain',
  themeTag: 'CYBER NIGHT',
  accentHex: '#00e5ff',
  bounds: { minX: -36, maxX: 36, minZ: -36, maxZ: 36 },
  floorMat: 'wet_asphalt',
  floorRepeat: 16,
  blocks,
  lights: [
    { x: 0, y: 7.5, z: 0, color: 0x00e5ff, intensity: 30, distance: 34 },
    { x: -24, y: 7.5, z: -18, color: 0x00e5ff, intensity: 24, distance: 30 },
    { x: 24, y: 7.5, z: 18, color: 0xff2a9d, intensity: 24, distance: 30 },
    { x: 24, y: 7.5, z: -18, color: 0xff2a9d, intensity: 20, distance: 26 },
    { x: -24, y: 7.5, z: 18, color: 0x00e5ff, intensity: 20, distance: 26 }
  ],
  spawns: [
    { x: -28, y: 0.2, z: -32, yaw: -2.4, team: 'alpha' },
    { x: 0, y: 0.2, z: -32, yaw: Math.PI, team: 'alpha' },
    { x: 26, y: 0.2, z: -32, yaw: 2.4, team: 'alpha' },
    { x: -18, y: 4.5, z: -18, yaw: Math.PI, team: 'alpha' },
    { x: 28, y: 0.2, z: 32, yaw: 0.6, team: 'bravo' },
    { x: 0, y: 0.2, z: 32, yaw: 0, team: 'bravo' },
    { x: -26, y: 0.2, z: 32, yaw: -0.6, team: 'bravo' },
    { x: 18, y: 4.5, z: 18, yaw: 0, team: 'bravo' },
    { x: -18, y: 4.5, z: 0, yaw: -Math.PI / 2 },
    { x: 18, y: 4.5, z: 0, yaw: Math.PI / 2 }
  ],
  zones: [
    { id: 'A', x: 0, y: 4.3, z: -18, radius: 4.6 },
    { id: 'B', x: 0, y: 0.05, z: 9, radius: 5.0 },
    { id: 'C', x: 0, y: 4.3, z: 18, radius: 4.6 }
  ],
  waypoints: [
    { x: 0, y: 0, z: -28 },
    { x: 0, y: 0, z: 28 },
    { x: -10, y: 0, z: 0 },
    { x: 10, y: 0, z: 0 },
    { x: 0, y: 0, z: -10 },
    { x: 0, y: 0, z: 10 },
    { x: -18, y: 4.2, z: -18 },
    { x: 18, y: 4.2, z: 18 },
    { x: -18, y: 4.2, z: 18 },
    { x: 18, y: 4.2, z: -18 },
    { x: 0, y: 4.3, z: -18 },
    { x: 0, y: 4.3, z: 18 }
  ],
  menuCamera: { radius: 44, height: 20, lookY: 3.5 }
};
