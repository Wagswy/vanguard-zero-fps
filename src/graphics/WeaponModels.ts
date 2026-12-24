import * as THREE from 'three';
import { CamoId, WeaponId } from '../types';
import { CAMOS } from '../weapons/WeaponRegistry';

export interface WeaponModelRig {
  root: THREE.Group;
  muzzlePoint: THREE.Object3D;
  magazine: THREE.Object3D;
  ejectPoint: THREE.Object3D;
}

export function buildWeaponModel(weaponId: WeaponId, camoId: CamoId): WeaponModelRig {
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
    metalness: Math.min(0.95, camo.metalness + 0.12),
    roughness: Math.max(0.18, camo.roughness - 0.08)
  });
  const barrelMat = new THREE.MeshStandardMaterial({
    color: 0x1b1f26,
    metalness: 0.88,
    roughness: 0.28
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
    emissiveIntensity: 0.5,
    metalness: 0.9,
    roughness: 0.1,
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

  if (weaponId === 'knife_karambit') {
    // Handle
    addBox(0.032, 0.04, 0.14, 0, -0.02, 0.04, gripMat);
    // Finger ring
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.006, 8, 18), accentMat);
    ring.position.set(0, -0.02, 0.125);
    ring.rotation.y = Math.PI / 2;
    root.add(ring);
    // Curved metallic blade segments
    const blade1 = addBox(0.009, 0.036, 0.14, 0, -0.005, -0.08, barrelMat);
    blade1.rotation.x = -0.18;
    const blade2 = addBox(0.007, 0.026, 0.11, 0, -0.032, -0.18, accentMat);
    blade2.rotation.x = -0.52;
    // Glowing edge trim
    const edge = addBox(0.011, 0.006, 0.13, 0, -0.022, -0.085, opticGlowMat);
    edge.rotation.x = -0.18;
    muzzlePoint.position.set(0, -0.03, -0.25);
    return { root, muzzlePoint, magazine, ejectPoint };
  }

  if (weaponId === 'pistol_p220') {
    addBox(0.046, 0.052, 0.24, 0, 0.02, -0.05, bodyMat); // Slide
    addBox(0.04, 0.03, 0.22, 0, -0.015, -0.04, accentMat); // Lower frame
    addCyl(0.011, 0.011, 0.08, 0, 0.025, -0.19, barrelMat); // Threaded barrel
    const grip = addBox(0.038, 0.125, 0.062, 0, -0.08, 0.03, gripMat);
    grip.rotation.x = 0.22;
    addBox(0.026, 0.1, 0.042, 0, -0.09, 0.03, barrelMat, magazine); // Mag
    // Glowing tritium sights
    addBox(0.008, 0.012, 0.008, -0.014, 0.052, 0.055, opticGlowMat);
    addBox(0.008, 0.012, 0.008, 0.014, 0.052, 0.055, opticGlowMat);
    addBox(0.007, 0.014, 0.008, 0, 0.053, -0.155, opticGlowMat);
    muzzlePoint.position.set(0, 0.025, -0.24);
    return { root, muzzlePoint, magazine, ejectPoint };
  }

  if (weaponId === 'revolver_44') {
    addBox(0.042, 0.055, 0.12, 0, 0.01, -0.01, bodyMat);
    addCyl(0.032, 0.032, 0.075, 0, 0.02, -0.04, accentMat, Math.PI / 2, magazine); // Cylinder
    addBox(0.034, 0.048, 0.22, 0, 0.028, -0.18, barrelMat); // Heavy ribbed barrel
    addBox(0.016, 0.014, 0.19, 0, 0.056, -0.17, accentMat); // Top rib
    const grip = addBox(0.036, 0.12, 0.055, 0, -0.075, 0.055, gripMat);
    grip.rotation.x = 0.34;
    addBox(0.008, 0.016, 0.012, 0, 0.066, -0.275, opticGlowMat);
    muzzlePoint.position.set(0, 0.03, -0.3);
    return { root, muzzlePoint, magazine, ejectPoint };
  }

  // Long guns (AR, SMG, Shotgun, DMR, Sniper)
  const isSmg = weaponId === 'smg_k9';
  const isShotgun = weaponId === 'shotgun_m870';
  const isDmr = weaponId === 'dmr_mk14';
  const isSniper = weaponId === 'sniper_l96';

  const recLen = isSmg ? 0.28 : isSniper ? 0.44 : 0.36;
  const barrelLen = isSmg ? 0.16 : isSniper ? 0.48 : isDmr ? 0.38 : isShotgun ? 0.34 : 0.28;

  // Upper & lower receiver
  addBox(0.064, 0.078, recLen, 0, 0.01, -0.05, bodyMat);
  addBox(0.07, 0.022, recLen * 0.92, 0, 0.054, -0.05, accentMat); // Top Picatinny rail
  // Handguard / shroud
  addBox(0.058, 0.062, barrelLen * 0.72, 0, 0.01, -0.05 - recLen * 0.5 - barrelLen * 0.34, accentMat);
  // Barrel & muzzle brake
  const barrelZ = -0.05 - recLen * 0.5 - barrelLen * 0.55;
  addCyl(0.013, 0.014, barrelLen, 0, 0.022, barrelZ, barrelMat);
  addBox(0.028, 0.028, 0.055, 0, 0.022, barrelZ - barrelLen * 0.5, accentMat);

  if (isShotgun) {
    // Underbarrel tube + pump
    addCyl(0.015, 0.015, barrelLen * 0.9, 0, -0.014, barrelZ + 0.02, barrelMat);
    addBox(0.054, 0.044, 0.15, 0, -0.016, barrelZ + 0.04, gripMat);
  }

  // Pistol grip & stock
  const grip = addBox(0.042, 0.125, 0.058, 0, -0.08, 0.075, gripMat);
  grip.rotation.x = 0.22;
  addBox(0.048, 0.078, isSmg ? 0.14 : 0.22, 0, -0.005, 0.2, bodyMat);
  addBox(0.052, 0.105, 0.028, 0, -0.018, isSmg ? 0.27 : 0.31, gripMat);

  // Magazine
  if (!isShotgun) {
    const magH = isSmg ? 0.18 : isSniper ? 0.095 : 0.15;
    const magW = 0.036;
    const magL = isSmg ? 0.042 : isDmr || isSniper ? 0.082 : 0.066;
    const magMesh = addBox(magW, magH, magL, 0, -0.1, -0.11, barrelMat, magazine);
    if (!isSniper && !isDmr) magMesh.rotation.x = -0.14;
    addBox(magW + 0.004, 0.016, magL + 0.004, 0, -0.1 - magH * 0.45, -0.11, accentMat, magazine);
  }

  // Optics: Sniper scope vs Red-Dot Holographic sight
  if (isSniper || isDmr) {
    const scopeLen = isSniper ? 0.34 : 0.22;
    addCyl(0.024, 0.02, scopeLen, 0, 0.095, -0.06, barrelMat);
    addCyl(0.03, 0.024, 0.07, 0, 0.095, -0.06 - scopeLen * 0.5, accentMat);
    addBox(0.018, 0.03, 0.022, 0, 0.072, -0.01, barrelMat);
    addBox(0.018, 0.03, 0.022, 0, 0.072, -0.12, barrelMat);
    addCyl(0.026, 0.026, 0.008, 0, 0.095, -0.06 - scopeLen * 0.53, lensMat);
  } else {
    // Sleek holographic reflex sight
    addBox(0.044, 0.014, 0.085, 0, 0.072, -0.03, barrelMat);
    addBox(0.006, 0.042, 0.068, -0.02, 0.095, -0.03, accentMat);
    addBox(0.006, 0.042, 0.068, 0.02, 0.095, -0.03, accentMat);
    addBox(0.046, 0.007, 0.068, 0, 0.116, -0.03, accentMat);
    addBox(0.034, 0.032, 0.004, 0, 0.095, -0.03, lensMat);
    // Glowing holographic reticle dot
    addBox(0.005, 0.005, 0.005, 0, 0.095, -0.03, opticGlowMat);
  }

  // Glowing side accent strip
  addBox(0.068, 0.008, recLen * 0.55, 0, 0.024, -0.06, opticGlowMat);

  muzzlePoint.position.set(0, 0.022, barrelZ - barrelLen * 0.56);
  return { root, muzzlePoint, magazine, ejectPoint };
}
