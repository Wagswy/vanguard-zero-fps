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
  private currentWeaponId: WeaponId | null = null;
  private currentCamoId: CamoId = 'matte_tactical';
  private walkPhase = 0;
  private hitFlashTimer = 0;
  private baseAccentHex: number;

  constructor(playerId: string, team: TeamId, weaponId: WeaponId, camoId: CamoId) {
    this.root.name = `operator_${playerId}`;
    this.root.userData.playerId = playerId;

    this.baseAccentHex =
      team === 'alpha' ? 0x00d8ff : team === 'bravo' ? 0xff4655 : 0xffb300;

    this.armorMat = new THREE.MeshStandardMaterial({
      color: team === 'alpha' ? 0x263242 : team === 'bravo' ? 0x3b262b : 0x353129,
      metalness: 0.45,
      roughness: 0.48
    });
    const underMat = new THREE.MeshStandardMaterial({
      color: 0x161920,
      metalness: 0.2,
      roughness: 0.78
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: this.baseAccentHex,
      emissive: this.baseAccentHex,
      emissiveIntensity: 0.55,
      metalness: 0.5,
      roughness: 0.35
    });
    this.visorMat = new THREE.MeshStandardMaterial({
      color: this.baseAccentHex,
      emissive: this.baseAccentHex,
      emissiveIntensity: 1.5,
      metalness: 0.85,
      roughness: 0.15
    });

    this.root.add(this.bodyGroup);

    // Torso & tactical chest rig
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.64, 0.3), this.armorMat);
    torso.position.set(0, 1.12, 0);
    torso.castShadow = true;
    torso.userData = { playerId, hitZone: 'body' };
    this.bodyGroup.add(torso);

    // Chest plate + glowing team strip
    const chestPlate = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.38, 0.34), underMat);
    chestPlate.position.set(0, 1.18, 0);
    chestPlate.userData = { playerId, hitZone: 'body' };
    this.bodyGroup.add(chestPlate);

    const chestLight = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.04, 0.36), accentMat);
    chestLight.position.set(0, 1.24, 0);
    this.bodyGroup.add(chestLight);

    // Helmet + glowing visor
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.34), this.armorMat);
    head.position.set(0, 1.62, 0);
    head.castShadow = true;
    head.userData = { playerId, hitZone: 'head' };
    this.bodyGroup.add(head);
    this.headMesh = head;

    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.1, 0.06), this.visorMat);
    visor.position.set(0, 0.02, -0.16);
    visor.userData = { playerId, hitZone: 'head' };
    head.add(visor);

    // Shoulder pads
    const lPad = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.24), accentMat);
    lPad.position.set(-0.34, 1.35, 0);
    const rPad = lPad.clone();
    rPad.position.x = 0.34;
    this.bodyGroup.add(lPad, rPad);

    // Articulated limbs
    const makeLimb = (w: number, h: number, d: number, x: number, y: number): THREE.Group => {
      const pivot = new THREE.Group();
      pivot.position.set(x, y, 0);
      const upper = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), underMat);
      upper.position.set(0, -h * 0.5, 0);
      upper.castShadow = true;
      upper.userData = { playerId, hitZone: 'body' };
      pivot.add(upper);
      const knee = new THREE.Mesh(new THREE.BoxGeometry(w + 0.03, 0.12, d + 0.03), this.armorMat);
      knee.position.set(0, -h * 0.52, 0);
      pivot.add(knee);
      return pivot;
    };

    this.leftLeg = makeLimb(0.2, 0.78, 0.22, -0.15, 0.8);
    this.rightLeg = makeLimb(0.2, 0.78, 0.22, 0.15, 0.8);
    this.leftArm = makeLimb(0.16, 0.58, 0.16, -0.35, 1.32);
    this.rightArm = makeLimb(0.16, 0.58, 0.16, 0.35, 1.32);

    this.bodyGroup.add(this.leftLeg, this.rightLeg, this.leftArm, this.rightArm);

    // Weapon mount attached to right arm
    this.weaponMount = new THREE.Group();
    this.weaponMount.position.set(0.02, -0.44, -0.18);
    this.rightArm.add(this.weaponMount);

    this.setWeapon(weaponId, camoId);
  }

  public setWeapon(weaponId: WeaponId, camoId: CamoId): void {
    if (this.currentWeaponId === weaponId && this.currentCamoId === camoId) return;
    this.currentWeaponId = weaponId;
    this.currentCamoId = camoId;
    while (this.weaponMount.children.length > 0) {
      this.weaponMount.remove(this.weaponMount.children[0]);
    }
    const model = buildWeaponModel(weaponId, camoId);
    model.root.scale.setScalar(1.35);
    this.weaponMount.add(model.root);
  }

  public triggerHitFlash(): void {
    this.hitFlashTimer = 0.12;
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
    alive: boolean
  ): void {
    this.root.visible = alive;
    if (!alive) return;

    this.root.position.set(x, y, z);
    this.root.rotation.y = yaw;

    // Crouch offset
    const targetBodyY = crouching ? -0.34 : 0;
    this.bodyGroup.position.y += (targetBodyY - this.bodyGroup.position.y) * Math.min(1, dt * 14);

    // Run cycle animation
    if (speed > 0.35) {
      this.walkPhase += dt * Math.min(14, speed * 1.85);
      const swing = Math.sin(this.walkPhase) * 0.62;
      this.leftLeg.rotation.x = swing;
      this.rightLeg.rotation.x = -swing;
    } else {
      this.leftLeg.rotation.x *= 0.85;
      this.rightLeg.rotation.x *= 0.85;
    }

    // Arms aim weapon forward based on pitch
    this.rightArm.rotation.x = Math.PI * 0.42 + pitch * 0.55;
    this.leftArm.rotation.x = Math.PI * 0.36 + pitch * 0.45;
    this.leftArm.rotation.z = -0.22;
    this.headMesh.rotation.x = pitch * 0.45;

    // Hit flash feedback
    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
      this.armorMat.emissive.setHex(0xffffff);
      this.armorMat.emissiveIntensity = 0.75 * (this.hitFlashTimer / 0.12);
    } else {
      this.armorMat.emissiveIntensity = 0;
    }
  }
}
