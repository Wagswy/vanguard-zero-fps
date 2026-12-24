import * as THREE from 'three';
import { CamoId, WeaponId } from '../types';
import { CAMOS } from '../weapons/WeaponRegistry';

export interface WeaponModelRig {
  root: THREE.Group;
  muzzlePoint: THREE.Object3D;
  muzzleFlashMesh: THREE.Group;
  magazine: THREE.Object3D;
  ejectPoint: THREE.Object3D;
}

export function buildWeaponModel(
  weaponId: WeaponId,
  camoId: CamoId,
  includeHands = false
): WeaponModelRig {
  const camo = CAMOS[camoId];
  const root = new THREE.Group();
  root.name = `weapon_${weaponId}`;

  const bodyMat = new THREE.MeshStandardMaterial({
    color: camo.primaryColor,
    metalness: camo.metalness,
    roughness: camo.roughness
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: camo.accentColor,
    metalness: Math.min(0.95, camo.metalness + 0.14),
    roughness: Math.max(0.16, camo.roughness - 0.08)
  });
  const barrelMat = new THREE.MeshStandardMaterial({
    color: 0x1a1e26,
    metalness: 0.9,
    roughness: 0.26
  });
  const gripMat = new THREE.MeshStandardMaterial({
    color: 0x14171c,
    metalness: 0.15,
    roughness: 0.82
  });
  const opticGlowMat = new THREE.MeshBasicMaterial({
    color: camo.emissiveColor
  });
  const lensMat = new THREE.MeshStandardMaterial({
    color: 0x0c2438,
    emissive: camo.emissiveColor,
    emissiveIntensity: 0.55,
    metalness: 0.92,
    roughness: 0.08,
    transparent: true,
    opacity: 0.72
  });

  const addBox = (
    w: number,
    h: number,
    l: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    parent: THREE.Object3D = root
  ): THREE.Mesh => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    parent.add(m);
    return m;
  };

  const addCyl = (
    rt: number,
    rb: number,
    len: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    rotX = Math.PI / 2,
    parent: THREE.Object3D = root
  ): THREE.Mesh => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, len, 12), mat);
    m.position.set(x, y, z);
    m.rotation.x = rotX;
    m.castShadow = true;
    parent.add(m);
    return m;
  };

  const magazine = new THREE.Group();
  root.add(magazine);

  const muzzlePoint = new THREE.Object3D();
  const ejectPoint = new THREE.Object3D();
  ejectPoint.position.set(0.05, 0.03, -0.05);
  root.add(muzzlePoint, ejectPoint);

  // 3D Star-shaped Muzzle Flash attached to muzzlePoint
  const muzzleFlashMesh = new THREE.Group();
  const flashMat = new THREE.MeshBasicMaterial({
    color: 0xffd580,
    transparent: true,
    opacity: 0.92,
    depthWrite: false
  });
  for (let i = 0; i < 3; i++) {
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.16), flashMat);
    plane.rotation.z = (i * Math.PI) / 3;
    plane.position.z = -0.04;
    muzzleFlashMesh.add(plane);
  }
  const flashCore = new THREE.Mesh(
    new THREE.ConeGeometry(0.045, 0.22, 8),
    new THREE.MeshBasicMaterial({ color: 0xfff3c4, transparent: true, opacity: 0.95 })
  );
  flashCore.rotation.x = -Math.PI / 2;
  flashCore.position.z = -0.1;
  muzzleFlashMesh.add(flashCore);
  muzzleFlashMesh.visible = false;
  muzzlePoint.add(muzzleFlashMesh);

  // Helper to attach gloved first-person tactical forearms
  const addTacticalHands = (rightZ: number, leftZ: number | null) => {
    if (!includeHands) return;
    const gloveMat = new THREE.MeshStandardMaterial({
      color: 0x1b2029,
      metalness: 0.22,
      roughness: 0.78
    });
    const sleeveMat = new THREE.MeshStandardMaterial({
      color: 0x263242,
      metalness: 0.35,
      roughness: 0.65
    });
    const knuckleMat = new THREE.MeshStandardMaterial({
      color: 0x3b485e,
      metalness: 0.5,
      roughness: 0.45
    });

    // Right hand & forearm
    const rHand = addBox(0.068, 0.074, 0.088, 0.015, -0.085, rightZ, gloveMat);
    rHand.rotation.x = 0.2;
    addBox(0.072, 0.02, 0.055, 0.015, -0.058, rightZ - 0.01, knuckleMat);
    const rArm = addBox(0.076, 0.08, 0.34, 0.06, -0.15, rightZ + 0.19, sleeveMat);
    rArm.rotation.set(0.26, -0.22, 0);

    // Left support hand & forearm for two-handed weapons
    if (leftZ !== null) {
      const lHand = addBox(0.07, 0.062, 0.095, -0.018, -0.042, leftZ, gloveMat);
      lHand.rotation.z = 0.25;
      const lArm = addBox(0.076, 0.078, 0.36, -0.13, -0.145, leftZ + 0.2, sleeveMat);
      lArm.rotation.set(0.28, 0.48, 0.18);
    }
  };

  if (weaponId === 'knife_karambit') {
    addBox(0.032, 0.04, 0.14, 0, -0.02, 0.04, gripMat);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.006, 8, 18), accentMat);
    ring.position.set(0, -0.02, 0.125);
    ring.rotation.y = Math.PI / 2;
    root.add(ring);
    const blade1 = addBox(0.009, 0.036, 0.14, 0, -0.005, -0.08, barrelMat);
    blade1.rotation.x = -0.18;
    const blade2 = addBox(0.007, 0.026, 0.11, 0, -0.032, -0.18, accentMat);
    blade2.rotation.x = -0.52;
    const edge = addBox(0.011, 0.006, 0.13, 0, -0.022, -0.085, opticGlowMat);
    edge.rotation.x = -0.18;
    muzzlePoint.position.set(0, -0.03, -0.25);
    addTacticalHands(0.04, null);
    return { root, muzzlePoint, muzzleFlashMesh, magazine, ejectPoint };
  }

  if (weaponId === 'pistol_p220') {
    addBox(0.046, 0.052, 0.24, 0, 0.02, -0.05, bodyMat);
    addBox(0.04, 0.03, 0.22, 0, -0.015, -0.04, accentMat);
    addCyl(0.011, 0.011, 0.08, 0, 0.025, -0.19, barrelMat);
    const grip = addBox(0.038, 0.125, 0.062, 0, -0.08, 0.03, gripMat);
    grip.rotation.x = 0.22;
    addBox(0.026, 0.1, 0.042, 0, -0.09, 0.03, barrelMat, magazine);
    addBox(0.008, 0.012, 0.008, -0.014, 0.052, 0.055, opticGlowMat);
    addBox(0.008, 0.012, 0.008, 0.014, 0.052, 0.055, opticGlowMat);
    addBox(0.007, 0.014, 0.008, 0, 0.053, -0.155, opticGlowMat);
    muzzlePoint.position.set(0, 0.025, -0.24);
    addTacticalHands(0.03, null);
    return { root, muzzlePoint, muzzleFlashMesh, magazine, ejectPoint };
  }

  if (weaponId === 'revolver_44') {
    addBox(0.042, 0.055, 0.12, 0, 0.01, -0.01, bodyMat);
    addCyl(0.032, 0.032, 0.075, 0, 0.02, -0.04, accentMat, Math.PI / 2, magazine);
    addBox(0.034, 0.048, 0.22, 0, 0.028, -0.18, barrelMat);
    addBox(0.016, 0.014, 0.19, 0, 0.056, -0.17, accentMat);
    const grip = addBox(0.036, 0.12, 0.055, 0, -0.075, 0.055, gripMat);
    grip.rotation.x = 0.34;
    addBox(0.008, 0.016, 0.012, 0, 0.066, -0.275, opticGlowMat);
    muzzlePoint.position.set(0, 0.03, -0.3);
    addTacticalHands(0.05, null);
    return { root, muzzlePoint, muzzleFlashMesh, magazine, ejectPoint };
  }

  const isSmg = weaponId === 'smg_k9';
  const isShotgun = weaponId === 'shotgun_m870';
  const isDmr = weaponId === 'dmr_mk14';
  const isSniper = weaponId === 'sniper_l96';

  const recLen = isSmg ? 0.28 : isSniper ? 0.44 : 0.36;
  const barrelLen = isSmg ? 0.16 : isSniper ? 0.48 : isDmr ? 0.38 : isShotgun ? 0.34 : 0.28;

  addBox(0.064, 0.078, recLen, 0, 0.01, -0.05, bodyMat);
  addBox(0.07, 0.022, recLen * 0.92, 0, 0.054, -0.05, accentMat);
  const handguardZ = -0.05 - recLen * 0.5 - barrelLen * 0.34;
  addBox(0.058, 0.062, barrelLen * 0.72, 0, 0.01, handguardZ, accentMat);

  const barrelZ = -0.05 - recLen * 0.5 - barrelLen * 0.55;
  addCyl(0.013, 0.014, barrelLen, 0, 0.022, barrelZ, barrelMat);
  addBox(0.028, 0.028, 0.055, 0, 0.022, barrelZ - barrelLen * 0.5, accentMat);

  if (isShotgun) {
    addCyl(0.015, 0.015, barrelLen * 0.9, 0, -0.014, barrelZ + 0.02, barrelMat);
    addBox(0.054, 0.044, 0.15, 0, -0.016, barrelZ + 0.04, gripMat);
  }

  const grip = addBox(0.042, 0.125, 0.058, 0, -0.08, 0.075, gripMat);
  grip.rotation.x = 0.22;
  addBox(0.048, 0.078, isSmg ? 0.14 : 0.22, 0, -0.005, 0.2, bodyMat);
  addBox(0.052, 0.105, 0.028, 0, -0.018, isSmg ? 0.27 : 0.31, gripMat);

  if (!isShotgun) {
    const magH = isSmg ? 0.18 : isSniper ? 0.095 : 0.15;
    const magW = 0.036;
    const magL = isSmg ? 0.042 : isDmr || isSniper ? 0.082 : 0.066;
    const magMesh = addBox(magW, magH, magL, 0, -0.1, -0.11, barrelMat, magazine);
    if (!isSniper && !isDmr) magMesh.rotation.x = -0.14;
    addBox(magW + 0.004, 0.016, magL + 0.004, 0, -0.1 - magH * 0.45, -0.11, accentMat, magazine);
  }

  if (isSniper || isDmr) {
    const scopeLen = isSniper ? 0.34 : 0.22;
    addCyl(0.024, 0.02, scopeLen, 0, 0.095, -0.06, barrelMat);
    addCyl(0.03, 0.024, 0.07, 0, 0.095, -0.06 - scopeLen * 0.5, accentMat);
    addBox(0.018, 0.03, 0.022, 0, 0.072, -0.01, barrelMat);
    addBox(0.018, 0.03, 0.022, 0, 0.072, -0.12, barrelMat);
    addCyl(0.026, 0.026, 0.008, 0, 0.095, -0.06 - scopeLen * 0.53, lensMat);
  } else {
    addBox(0.044, 0.014, 0.085, 0, 0.072, -0.03, barrelMat);
    addBox(0.006, 0.042, 0.068, -0.02, 0.095, -0.03, accentMat);
    addBox(0.006, 0.042, 0.068, 0.02, 0.095, -0.03, accentMat);
    addBox(0.046, 0.007, 0.068, 0, 0.116, -0.03, accentMat);
    addBox(0.034, 0.032, 0.004, 0, 0.095, -0.03, lensMat);
    addBox(0.005, 0.005, 0.005, 0, 0.095, -0.03, opticGlowMat);
  }

  addBox(0.068, 0.008, recLen * 0.55, 0, 0.024, -0.06, opticGlowMat);
  muzzlePoint.position.set(0, 0.022, barrelZ - barrelLen * 0.56);
  addTacticalHands(0.075, handguardZ + 0.02);

  return { root, muzzlePoint, muzzleFlashMesh, magazine, ejectPoint };
}
