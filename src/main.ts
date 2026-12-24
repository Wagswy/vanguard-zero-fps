import './ui/styles.css';
import { GameEngine } from './engine/GameEngine';
import { HUD } from './ui/HUD';
import { MenuUI } from './ui/MenuUI';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const hudLayer = document.getElementById('hud-layer') as HTMLElement;
const touchLayer = document.getElementById('touch-layer') as HTMLElement;
const uiLayer = document.getElementById('ui-layer') as HTMLElement;

const hud = new HUD(hudLayer);
let menu!: MenuUI;

const engine = new GameEngine(canvas, touchLayer, {
  onHudUpdate: (snap) => {
    hud.setVisible(true);
    hud.setCrosshairStyle(engine.settings.crosshair);
    const needsLock = !engine.input.pointerLocked && !engine.paused && !engine.input.isTouchDevice;
    hud.update(snap, engine.input.isScoreboardHeld(), engine.settings.showFps, needsLock, engine.input.isTouchDevice);
  },
  onHitmarker: (headshot, kill) => hud.triggerHitmarker(headshot, kill),
  onDamageTaken: (angleRad) => hud.triggerDamage(angleRad),
  onMedal: (medal) => hud.showMedal(medal),
  onPauseChanged: (paused) => {
    hud.setVisible(engine.inMatch);
    menu.showPauseOverlay(paused);
  },
  onMatchEnded: (winnerLabel, players, mapId, modeId) => {
    hud.setVisible(false);
    menu.showPostMatch(winnerLabel, players, mapId, modeId);
  },
  onQuickLoadoutToggle: () => {
    menu.openQuickLoadout();
  }
});

hud.onLoadoutClick = () => {
  menu.openQuickLoadout();
};

menu = new MenuUI(uiLayer, engine);

// Register PWA service worker
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}
