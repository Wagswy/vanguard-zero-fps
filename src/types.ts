export type MapId = 'foundry' | 'neon_district' | 'desert_outpost';
export type ModeId = 'tdm' | 'ffa' | 'domination' | 'gungame';
export type TeamId = 'alpha' | 'bravo' | 'ffa';
export type QualityPreset = 'low' | 'medium' | 'high';
export type BotDifficulty = 'easy' | 'medium' | 'hard';
export type CrosshairStyle = 'dynamic' | 'dot' | 'cross' | 'tactical';
export type TouchLayoutPreset = 'thumbs' | 'claw';

export type WeaponSlot = 'primary' | 'secondary' | 'melee';
export type WeaponId =
  | 'ar_vx47'
  | 'smg_k9'
  | 'shotgun_m870'
  | 'dmr_mk14'
  | 'sniper_l96'
  | 'pistol_p220'
  | 'revolver_44'
  | 'knife_karambit';

export type CamoId =
  | 'matte_tactical'
  | 'desert_tan'
  | 'arctic_ops'
  | 'carbon_gold'
  | 'cyber_neon';

export interface WeaponStats {
  damage: number;
  fireRate: number;
  accuracy: number;
  range: number;
  mobility: number;
}

export interface WeaponDefinition {
  id: WeaponId;
  name: string;
  category: string;
  slot: WeaponSlot;
  damage: number;
  headshotMultiplier: number;
  rpm: number;
  automatic: boolean;
  pellets: number;
  hipSpread: number;
  adsSpread: number;
  range: number;
  magSize: number;
  reserveAmmo: number;
  reloadTime: number;
  adsFov: number;
  isScoped: boolean;
  moveSpeedMult: number;
  recoilKick: number;
  recoilClimb: number;
  muzzleColor: number;
  soundType: 'ar' | 'smg' | 'shotgun' | 'dmr' | 'sniper' | 'pistol' | 'revolver' | 'knife';
  stats: WeaponStats;
}

export interface CamoDefinition {
  id: CamoId;
  name: string;
  primaryColor: number;
  accentColor: number;
  emissiveColor: number;
  metalness: number;
  roughness: number;
  swatchHex: string;
  accentHex: string;
}

export interface Loadout {
  primary: WeaponId;
  secondary: WeaponId;
  camo: CamoId;
}

export interface GameSettings {
  playerName: string;
  quality: QualityPreset;
  fov: number;
  sensitivity: number;
  adsSensitivity: number;
  crosshair: CrosshairStyle;
  masterVolume: number;
  showFps: boolean;
  autoFire: boolean;
  aimAssist: boolean;
  touchLayout: TouchLayoutPreset;
  buttonScale: number;
}

export interface MatchConfig {
  roomCode: string;
  roomName: string;
  mapId: MapId;
  modeId: ModeId;
  scoreLimit: number;
  timeLimitSec: number;
  maxPlayers: number;
  botAutoFill: boolean;
  botDifficulty: BotDifficulty;
  isPublic: boolean;
  isOfflineSolo: boolean;
  hostId: string;
}

export interface PlayerState {
  id: string;
  name: string;
  team: TeamId;
  isBot: boolean;
  isLocal: boolean;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  vx: number;
  vy: number;
  vz: number;
  crouching: boolean;
  sprinting: boolean;
  alive: boolean;
  hp: number;
  maxHp: number;
  weaponId: WeaponId;
  camoId: CamoId;
  kills: number;
  deaths: number;
  assists: number;
  score: number;
  streak: number;
  gunGameLevel: number;
  respawnTimer: number;
  lastFireTime: number;
  shotsFired: number;
  shotsHit: number;
}

export interface CaptureZoneState {
  id: 'A' | 'B' | 'C';
  x: number;
  y: number;
  z: number;
  radius: number;
  owner: TeamId | 'neutral';
  progress: number;
  contested: boolean;
}

export interface KillFeedEntry {
  id: number;
  killerName: string;
  killerTeam: TeamId;
  victimName: string;
  victimTeam: TeamId;
  weaponName: string;
  headshot: boolean;
  timestamp: number;
}

export interface MedalEvent {
  title: string;
  subtitle: string;
  color: string;
}

export interface RoomListing {
  code: string;
  name: string;
  mapId: MapId;
  modeId: ModeId;
  playerCount: number;
  maxPlayers: number;
  isPublic: boolean;
  hostId: string;
  updatedAt: number;
}

export interface MatchVoteOption {
  mapId: MapId;
  modeId: ModeId;
  votes: number;
}

export interface HudSnapshot {
  hp: number;
  maxHp: number;
  ammo: number;
  reserve: number;
  reloading: boolean;
  reloadProgress: number;
  weapon: WeaponDefinition;
  grenades: number;
  isAds: boolean;
  spread: number;
  alive: boolean;
  respawnTimer: number;
  alphaScore: number;
  bravoScore: number;
  scoreLimit: number;
  timeRemaining: number;
  modeId: ModeId;
  mapId: MapId;
  zones: CaptureZoneState[];
  players: PlayerState[];
  localPlayer: PlayerState;
  killFeed: KillFeedEntry[];
  fps: number;
  roomCode: string;
  networkStatus: string;
  gunGameProgress: string;
}
