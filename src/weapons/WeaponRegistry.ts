import { CamoDefinition, CamoId, Loadout, WeaponDefinition, WeaponId } from '../types';

export const WEAPONS: Record<WeaponId, WeaponDefinition> = {
  ar_vx47: {
    id: 'ar_vx47',
    name: 'VX-47 Carbine',
    category: 'Assault Rifle',
    slot: 'primary',
    damage: 28,
    headshotMultiplier: 1.85,
    rpm: 680,
    automatic: true,
    pellets: 1,
    hipSpread: 0.024,
    adsSpread: 0.004,
    range: 130,
    magSize: 30,
    reserveAmmo: 150,
    reloadTime: 1.85,
    adsFov: 56,
    isScoped: false,
    moveSpeedMult: 0.94,
    recoilKick: 0.032,
    recoilClimb: 0.011,
    muzzleColor: 0xffb74d,
    soundType: 'ar',
    stats: { damage: 64, fireRate: 74, accuracy: 76, range: 74, mobility: 72 }
  },
  smg_k9: {
    id: 'smg_k9',
    name: 'K-9 Vector',
    category: 'SMG',
    slot: 'primary',
    damage: 21,
    headshotMultiplier: 1.65,
    rpm: 940,
    automatic: true,
    pellets: 1,
    hipSpread: 0.028,
    adsSpread: 0.008,
    range: 80,
    magSize: 36,
    reserveAmmo: 180,
    reloadTime: 1.45,
    adsFov: 60,
    isScoped: false,
    moveSpeedMult: 1.04,
    recoilKick: 0.022,
    recoilClimb: 0.008,
    muzzleColor: 0xffcc80,
    soundType: 'smg',
    stats: { damage: 48, fireRate: 94, accuracy: 66, range: 48, mobility: 92 }
  },
  shotgun_m870: {
    id: 'shotgun_m870',
    name: 'M870 Breacher',
    category: 'Tactical Shotgun',
    slot: 'primary',
    damage: 17, // x 8 pellets = 136 point-blank
    headshotMultiplier: 1.45,
    rpm: 82,
    automatic: false,
    pellets: 8,
    hipSpread: 0.072,
    adsSpread: 0.048,
    range: 42,
    magSize: 8,
    reserveAmmo: 40,
    reloadTime: 2.15,
    adsFov: 62,
    isScoped: false,
    moveSpeedMult: 0.96,
    recoilKick: 0.085,
    recoilClimb: 0.034,
    muzzleColor: 0xff9100,
    soundType: 'shotgun',
    stats: { damage: 94, fireRate: 28, accuracy: 42, range: 26, mobility: 80 }
  },
  dmr_mk14: {
    id: 'dmr_mk14',
    name: 'MK-14 Sentinel',
    category: 'Marksman DMR',
    slot: 'primary',
    damage: 48,
    headshotMultiplier: 2.1,
    rpm: 270,
    automatic: false,
    pellets: 1,
    hipSpread: 0.035,
    adsSpread: 0.002,
    range: 180,
    magSize: 16,
    reserveAmmo: 80,
    reloadTime: 2.0,
    adsFov: 44,
    isScoped: false,
    moveSpeedMult: 0.9,
    recoilKick: 0.052,
    recoilClimb: 0.02,
    muzzleColor: 0xffab40,
    soundType: 'dmr',
    stats: { damage: 82, fireRate: 48, accuracy: 88, range: 88, mobility: 66 }
  },
  sniper_l96: {
    id: 'sniper_l96',
    name: 'L96 Phantom',
    category: 'Bolt-Action Sniper',
    slot: 'primary',
    damage: 92,
    headshotMultiplier: 2.5,
    rpm: 46,
    automatic: false,
    pellets: 1,
    hipSpread: 0.065,
    adsSpread: 0.0005,
    range: 260,
    magSize: 5,
    reserveAmmo: 30,
    reloadTime: 2.5,
    adsFov: 22,
    isScoped: true,
    moveSpeedMult: 0.84,
    recoilKick: 0.1,
    recoilClimb: 0.042,
    muzzleColor: 0xffe082,
    soundType: 'sniper',
    stats: { damage: 100, fireRate: 18, accuracy: 98, range: 100, mobility: 54 }
  },
  pistol_p220: {
    id: 'pistol_p220',
    name: 'P220 Tactical',
    category: 'Sidearm Pistol',
    slot: 'secondary',
    damage: 26,
    headshotMultiplier: 1.9,
    rpm: 420,
    automatic: false,
    pellets: 1,
    hipSpread: 0.022,
    adsSpread: 0.005,
    range: 75,
    magSize: 15,
    reserveAmmo: 75,
    reloadTime: 1.3,
    adsFov: 62,
    isScoped: false,
    moveSpeedMult: 1.06,
    recoilKick: 0.03,
    recoilClimb: 0.012,
    muzzleColor: 0xffcc80,
    soundType: 'pistol',
    stats: { damage: 52, fireRate: 62, accuracy: 74, range: 46, mobility: 96 }
  },
  revolver_44: {
    id: 'revolver_44',
    name: '.44 Judge',
    category: 'Heavy Revolver',
    slot: 'secondary',
    damage: 58,
    headshotMultiplier: 2.15,
    rpm: 155,
    automatic: false,
    pellets: 1,
    hipSpread: 0.03,
    adsSpread: 0.003,
    range: 95,
    magSize: 6,
    reserveAmmo: 36,
    reloadTime: 1.9,
    adsFov: 58,
    isScoped: false,
    moveSpeedMult: 1.02,
    recoilKick: 0.075,
    recoilClimb: 0.032,
    muzzleColor: 0xffab40,
    soundType: 'revolver',
    stats: { damage: 86, fireRate: 34, accuracy: 82, range: 64, mobility: 90 }
  },
  knife_karambit: {
    id: 'knife_karambit',
    name: 'Karambit Tactical',
    category: 'Combat Melee',
    slot: 'melee',
    damage: 75,
    headshotMultiplier: 1.5,
    rpm: 115,
    automatic: false,
    pellets: 1,
    hipSpread: 0,
    adsSpread: 0,
    range: 3.6,
    magSize: 1,
    reserveAmmo: 0,
    reloadTime: 0.1,
    adsFov: 70,
    isScoped: false,
    moveSpeedMult: 1.15,
    recoilKick: 0.06,
    recoilClimb: 0,
    muzzleColor: 0x00e5ff,
    soundType: 'knife',
    stats: { damage: 80, fireRate: 50, accuracy: 100, range: 12, mobility: 100 }
  }
};

export const PRIMARY_WEAPONS: WeaponId[] = [
  'ar_vx47',
  'smg_k9',
  'shotgun_m870',
  'dmr_mk14',
  'sniper_l96'
];

export const SECONDARY_WEAPONS: WeaponId[] = ['pistol_p220', 'revolver_44'];

export const GUN_GAME_LADDER: WeaponId[] = [
  'ar_vx47',
  'smg_k9',
  'shotgun_m870',
  'dmr_mk14',
  'sniper_l96',
  'revolver_44',
  'pistol_p220',
  'knife_karambit'
];

export const CAMOS: Record<CamoId, CamoDefinition> = {
  matte_tactical: {
    id: 'matte_tactical',
    name: 'Matte Tactical',
    primaryColor: 0x242a34,
    accentColor: 0x3b4454,
    emissiveColor: 0x00e5ff,
    metalness: 0.65,
    roughness: 0.42,
    swatchHex: '#242a34',
    accentHex: '#00e5ff'
  },
  desert_tan: {
    id: 'desert_tan',
    name: 'Desert Tan',
    primaryColor: 0xb69569,
    accentColor: 0x5c4a36,
    emissiveColor: 0xffa726,
    metalness: 0.35,
    roughness: 0.58,
    swatchHex: '#b69569',
    accentHex: '#5c4a36'
  },
  arctic_ops: {
    id: 'arctic_ops',
    name: 'Arctic Ops',
    primaryColor: 0xd8e2ec,
    accentColor: 0x627d98,
    emissiveColor: 0x38bdf8,
    metalness: 0.45,
    roughness: 0.36,
    swatchHex: '#d8e2ec',
    accentHex: '#38bdf8'
  },
  carbon_gold: {
    id: 'carbon_gold',
    name: 'Carbon Gold',
    primaryColor: 0x181a20,
    accentColor: 0xd4a438,
    emissiveColor: 0xffd54f,
    metalness: 0.85,
    roughness: 0.24,
    swatchHex: '#181a20',
    accentHex: '#d4a438'
  },
  cyber_neon: {
    id: 'cyber_neon',
    name: 'Cyber Neon',
    primaryColor: 0x16132b,
    accentColor: 0xe02888,
    emissiveColor: 0x00f0ff,
    metalness: 0.72,
    roughness: 0.28,
    swatchHex: '#16132b',
    accentHex: '#e02888'
  }
};

const LOADOUT_KEY = 'vanguard_zero_loadout_v1';

export function loadSavedLoadout(): Loadout {
  try {
    const raw = localStorage.getItem(LOADOUT_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Loadout>;
      if (
        parsed.primary &&
        WEAPONS[parsed.primary] &&
        parsed.secondary &&
        WEAPONS[parsed.secondary] &&
        parsed.camo &&
        CAMOS[parsed.camo]
      ) {
        return {
          primary: parsed.primary,
          secondary: parsed.secondary,
          camo: parsed.camo
        };
      }
    }
  } catch {
    // ignore storage errors
  }
  return {
    primary: 'ar_vx47',
    secondary: 'pistol_p220',
    camo: 'matte_tactical'
  };
}

export function saveLoadout(loadout: Loadout): void {
  try {
    localStorage.setItem(LOADOUT_KEY, JSON.stringify(loadout));
  } catch {
    // ignore
  }
}
