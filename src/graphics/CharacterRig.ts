import * as THREE from 'three';
import { CamoId, TeamId, WeaponId } from '../types';
import { buildWeaponModel } from './WeaponModels';

export class CharacterRig {
  public readonly root = new THREE.Group();
  public readonly headMesh: THREE.Mesh;
  public readonly bodyGroup = new THREE.Group();
  private leftLeg: THREE.Group;
  private rightLeg: THREE.Group;
  private leftArm: THREE.Group;
  private rightArm: THREE.Group;
  private weaponMount: THREE.Group;
  private visorMat: THREE.MeshStandardMaterial;
  private armorMat: THREE.MeshStandardMaterial;
  private nameplateSprite: THREE.Sprite;
  private nameplateCanvas: HTMLCanvasElement;
  private nameplateTex: THREE.CanvasTexture;
  private lastHpDrawn = -1;
  private playerName: string;
  private team: TeamId;

  private currentWeaponId: WeaponId | null = null;
  private currentCamoId: CamoId = 'matte_tactical';
  private walkPhase = 0;
  private hitFlashTimer = 0;
  private deathFallProgress = 0;
  private baseAccentHex: number;

  constructor(
    playerId: string,
    playerName: string,
    team: TeamId,
    weaponId: WeaponId,
    camoId: CamoId
  ) {
    this.root.name = `operator_${playerId}`;
    this.root.userData.playerId = playerId;
    this.playerName = playerName;
    this.team = team;

    this.baseAccentHex =
      team === 'alpha' ? 0x00d8ff : team === 'bravo' ? 0xff4655 : 0xffb300;

    this.armorMat = new THREE.MeshStandardMaterial({
      color: team === 'alpha' ? 0x2a384c : team === 'bravo' ? 0x45282f : 0x3b352a,
      metalness: 0.48,
      roughness: 0.44
    });
    const underMat = new THREE.MeshStandardMaterial({
      color: 0x161a22,
      metalness: 0.2,
      roughness: 0.78
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: this.baseAccentHex,
      emissive: this.baseAccentHex,
      emissiveIntensity: 0.75,
      metalness: 0.55,
      roughness: 0.3
    });
    this.visorMat = new THREE.MeshStandardMaterial({
      color: this.baseAccentHex,
      emissive: this.baseAccentHex,
      emissiveIntensity: 1.85,
      metalness: 0.88,
      roughness: 0.12
    });

    this.root.add(this.bodyGroup);

    // Torso & tactical chest rig
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.66, 0.32), this.armorMat);
    torso.position.set(0, 1.12, 0);
    torso.castShadow = true;
    torso.userData = { playerId, hitZone: 'body' };
    this.bodyGroup.add(torso);

    const chestPlate = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.4, 0.36), underMat);
    chestPlate.position.set(0, 1.18, 0);
    chestPlate.userData = { playerId, hitZone: 'body' };
    this.bodyGroup.add(chestPlate);

    const chestLight = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.045, 0.38), accentMat);
    chestLight.position.set(0, 1.24, 0);
    this.bodyGroup.add(chestLight);

    // Tactical Backpack + Comms Antenna
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.46, 0.18), underMat);
    pack.position.set(0, 1.16, 0.24);
    pack.castShadow = true;
    pack.userData = { playerId, hitZone: 'body' };
    this.bodyGroup.add(pack);

    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.012, 0.42, 6), accentMat);
    antenna.position.set(0.14, 1.54, 0.24);
    this.bodyGroup.add(antenna);

    // Helmet + glowing visor
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.35, 0.36), this.armorMat);
    head.position.set(0, 1.63, 0);
    head.castShadow = true;
    head.userData = { playerId, hitZone: 'head' };
    this.bodyGroup.add(head);
    this.headMesh = head;

    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.11, 0.06), this.visorMat);
    visor.position.set(0, 0.02, -0.17);
    visor.userData = { playerId, hitZone: 'head' };
    head.add(visor);

    // Shoulder pads
    const lPad = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.17, 0.26), accentMat);
    lPad.position.set(-0.35, 1.35, 0);
    const rPad = lPad.clone();
    rPad.position.x = 0.35;
    this.bodyGroup.add(lPad, rPad);

    const makeLimb = (w: number, h: number, d: number, x: number, y: number): THREE.Group => {
      const pivot = new THREE.Group();
      pivot.position.set(x, y, 0);
      const upper = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), underMat);
      upper.position.set(0, -h * 0.5, 0);
      upper.castShadow = true;
      upper.userData = { playerId, hitZone: 'body' };
      pivot.add(upper);
      const knee = new THREE.Mesh(new THREE.BoxGeometry(w + 0.035, 0.13, d + 0.035), this.armorMat);
      knee.position.set(0, -h * 0.52, 0);
      pivot.add(knee);
      return pivot;
    };

    this.leftLeg = makeLimb(0.21, 0.8, 0.22, -0.15, 0.8);
    this.rightLeg = makeLimb(0.21, 0.8, 0.22, 0.15, 0.8);
    this.leftArm = makeLimb(0.16, 0.58, 0.16, -0.35, 1.32);
    this.rightArm = makeLimb(0.16, 0.58, 0.16, 0.35, 1.32);

    this.bodyGroup.add(this.leftLeg, this.rightLeg, this.leftArm, this.rightArm);

    this.weaponMount = new THREE.Group();
    this.weaponMount.position.set(0.02, -0.44, -0.18);
    this.rightArm.add(this.weaponMount);

    // Overhead floating Nameplate + HP Bar Sprite
    this.nameplateCanvas = document.createElement('canvas');
    this.nameplateCanvas.width = 256;
    this.nameplateCanvas.height = 64;
    this.nameplateTex = new THREE.CanvasTexture(this.nameplateCanvas);
    this.nameplateTex.colorSpace = THREE.SRGBColorSpace;
    const spMat = new THREE.SpriteMaterial({
      map: this.nameplateTex,
      transparent: true,
      depthTest: true,
      depthWrite: false
    });
    this.nameplateSprite = new THREE.Sprite(spMat);
    this.nameplateSprite.position.set(0, 2.22, 0);
    this.nameplateSprite.scale.set(1.5, 0.38, 1);
    this.root.add(this.nameplateSprite);

    this.drawNameplate(100, 100);
    this.setWeapon(weaponId, camoId);
  }

  private drawNameplate(hp: number, maxHp: number): void {
    const rounded = Math.ceil(hp);
    if (rounded === this.lastHpDrawn) return;
    this.lastHpDrawn = rounded;

    const ctx = this.nameplateCanvas.getContext('2d')!;
    ctx.clearRect(0, 0, 256, 64);

    // Subtle dark pill background
    ctx.fillStyle = 'rgba(6, 10, 20, 0.72)';
    ctx.fillRect(16, 6, 224, 48);

    const accent =
      this.team === 'alpha' ? '#00e5ff' : this.team === 'bravo' ? '#ff4655' : '#fbbf24';
    ctx.font = 'bold 20px monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = accent;
    ctx.fillText(this.playerName.slice(0, 12), 128, 29);

    // Health bar track
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(32, 38, 192, 9);
    const pct = Math.max(0, Math.min(1, hp / maxHp));
    ctx.fillStyle = pct > 0.35 ? accent : '#ef4444';
    ctx.fillRect(32, 38, Math.round(192 * pct), 9);

    this.nameplateTex.needsUpdate = true;
  }

  public setWeapon(weaponId: WeaponId, camoId: CamoId): void {
    if (this.currentWeaponId === weaponId && this.currentCamoId === camoId) return;
    this.currentWeaponId = weaponId;
    this.currentCamoId = camoId;
    while (this.weaponMount.children.length > 0) {
      this.weaponMount.remove(this.weaponMount.children[0]);
    }
    const model = buildWeaponModel(weaponId, camoId, false);
    model.root.scale.setScalar(1.35);
    this.weaponMount.add(model.root);
  }

  public triggerHitFlash(): void {
    this.hitFlashTimer = 0.14;
  }

  public update(
    dt: number,
    x: number,
    y: number,
    z: number,
    yaw: number,
    pitch: number,
    speed: number,
    crouching: boolean,
    alive: boolean,
    hp = 100,
    maxHp = 100
  ): void {
    this.root.position.set(x, y, z);
    this.root.rotation.y = yaw;

    if (!alive) {
      this.nameplateSprite.visible = false;
      this.deathFallProgress = Math.min(1, this.deathFallProgress + dt * 3.8);
      this.bodyGroup.rotation.x = -this.deathFallProgress * (Math.PI * 0.48);
      this.bodyGroup.position.y = -this.deathFallProgress * 0.35;
      this.root.visible = this.deathFallProgress < 0.98;
      return;
    }

    this.root.visible = true;
    this.nameplateSprite.visible = true;
    this.deathFallProgress = 0;
    this.bodyGroup.rotation.x = 0;
    this.drawNameplate(hp, maxHp);

    const targetBodyY = crouching ? -0.36 : 0;
    this.bodyGroup.position.y += (targetBodyY - this.bodyGroup.position.y) * Math.min(1, dt * 14);

    if (speed > 0.35) {
      this.walkPhase += dt * Math.min(15, speed * 1.9);
      const swing = Math.sin(this.walkPhase) * 0.68;
      this.leftLeg.rotation.x = swing;
      this.rightLeg.rotation.x = -swing;
    } else {
      this.leftLeg.rotation.x *= 0.84;
      this.rightLeg.rotation.x *= 0.84;
    }

    this.rightArm.rotation.x = Math.PI * 0.42 + pitch * 0.55;
    this.leftArm.rotation.x = Math.PI * 0.36 + pitch * 0.45;
    this.leftArm.rotation.z = -0.22;
    this.headMesh.rotation.x = pitch * 0.45;

    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
      this.armorMat.emissive.setHex(0xffffff);
      this.armorMat.emissiveIntensity = 0.85 * (this.hitFlashTimer / 0.14);
    } else {
      this.armorMat.emissiveIntensity = 0;
    }
  }
}
