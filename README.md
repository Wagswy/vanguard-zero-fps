# VANGUARD ZERO — Tactical 3D Multiplayer FPS (PWA)

A studio-grade, zero-external-asset 3D multiplayer First-Person Shooter built with **Vite**, **TypeScript**, **Three.js (WebGL2)**, **Web Audio**, **WebRTC DataChannels**, and **Firebase Realtime Database**, deployed live on GitHub Pages as an installable Progressive Web App (PWA).

## Highlights
- **Procedural PBR Graphics Engine (`src/graphics/`)**: Startup-generated 512×512 Canvas textures (Albedo, Bump, Roughness) for weathered concrete, wet asphalt, corrugated containers, sandstone masonry, tactical crates, gunmetal, carbon fiber, hazard barriers, neon panels, and glass skybridges; `ACESFilmicToneMapping`, PMREM reflections, soft PCF shadows, volumetric-style sky domes, and threshold `UnrealBloomPass`.
- **3 Distinct Playable Arenas (`src/maps/`)**:
  1. **Iron Foundry** *(Golden Hour)* — Industrial cargo yard, stacked containers, central warehouse, and elevated sniper catwalks.
  2. **Neon District** *(Cyber Night)* — Wet reflective rooftops, glowing cyan/magenta signage, enclosed glass skybridges, and fast CQB corridors.
  3. **Miraj Outpost** *(High Noon)* — Sun-baked sandstone compound, central courtyard, interior rooms, arched alleyways, and elevated watchtowers.
- **4 Full Game Modes (`src/modes/`)**: Team Deathmatch (TDM), Free-For-All (FFA), Domination (3 holographic capture zones A/B/C), and Gun Game (8-tier arms race).
- **Full Armory & Loadout System (`src/weapons/`)**: 5 Primaries (VX-47 Carbine AR, K-9 Vector SMG, M870 Breacher Shotgun, MK-14 Sentinel DMR, L96 Phantom Sniper), 2 Secondaries (P220 Tactical Pistol, .44 Judge Revolver), Karambit Combat Knife, Frag Grenades, live interactive 3D preview turntable, and 5 persistent weapon camos.
- **Hybrid Multiplayer + Tactical AI Bots (`src/network/`, `src/ai/`)**: Firebase Realtime Database lobby/room codes/presence + WebRTC star-topology DataChannels with automatic RTDB fallback, plus waypoint-aware AI bots (Easy/Medium/Hard) that auto-fill empty slots.
- **Dual Controls**: Desktop Pointer Lock (`WASD`, `Shift`, `C`, `Space`, `R`, `1-3`/Scroll, `G`, LMB/RMB, `Tab`, `B`) + responsive Mobile/Tablet touch HUD with virtual joystick, aim pad, and action buttons.

## Local Development
```bash
npm install
npm run dev
```

## Production Build
```bash
npm run build
```

## Connecting Firebase Multiplayer (Zero Rebuild)
1. Create a free Spark-tier Firebase project and enable **Realtime Database**.
2. Deploy `database.rules.json` to your Realtime Database rules.
3. Open the live game, click **CONNECT FIREBASE** in the top bar (or Settings), and paste your Firebase web config JSON.
