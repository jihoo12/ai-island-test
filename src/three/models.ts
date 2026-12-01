import * as THREE from 'three';
import type { ResidentName } from '../types/sandbox';
import {
  createBarkTexture,
  createContactShadowTexture,
  createShingleTexture,
  createSignTextTexture,
  createStoneTexture,
  createWoodPlankTexture,
} from './textures';

export interface MaterialPalette {
  woodPlank: THREE.MeshStandardMaterial;
  woodDark: THREE.MeshStandardMaterial;
  woodEndGrain: THREE.MeshStandardMaterial;
  bark: THREE.MeshStandardMaterial;
  stone: THREE.MeshStandardMaterial;
  stoneDark: THREE.MeshStandardMaterial;
  stoneWarm: THREE.MeshStandardMaterial;
  moss: THREE.MeshStandardMaterial;
  iron: THREE.MeshStandardMaterial;
  shingle: THREE.MeshStandardMaterial;
  twine: THREE.MeshStandardMaterial;
  lanternGlass: THREE.MeshPhysicalMaterial;
  flameOuter: THREE.MeshStandardMaterial;
  flameInner: THREE.MeshStandardMaterial;
  ember: THREE.MeshStandardMaterial;
  pineDark: THREE.MeshStandardMaterial;
  pineMid: THREE.MeshStandardMaterial;
  pineLight: THREE.MeshStandardMaterial;
  blossom: THREE.MeshStandardMaterial;
  contactShadow: THREE.MeshBasicMaterial;
  skin: THREE.MeshStandardMaterial;
  eyes: THREE.MeshStandardMaterial;
  cheek: THREE.MeshStandardMaterial;
  boots: THREE.MeshStandardMaterial;
  hatStraw: THREE.MeshStandardMaterial;
  hatExplorer: THREE.MeshStandardMaterial;
  hatBeret: THREE.MeshStandardMaterial;
  scarfCream: THREE.MeshStandardMaterial;
  tunicNori: THREE.MeshStandardMaterial;
  tunicMugi: THREE.MeshStandardMaterial;
  tunicSora: THREE.MeshStandardMaterial;
  textures: THREE.Texture[];
}

export function createMaterialPalette(maxAnisotropy: number, isSoftwareGl: boolean): MaterialPalette {
  const woodTex = createWoodPlankTexture(maxAnisotropy, '#a67449');
  const woodDarkTex = createWoodPlankTexture(maxAnisotropy, '#6a472e');
  const barkTex = createBarkTexture(maxAnisotropy);
  const stoneTex = createStoneTexture(maxAnisotropy);
  const shingleTex = createShingleTexture(maxAnisotropy);
  const shadowTex = createContactShadowTexture();

  return {
    woodPlank: new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.78, metalness: 0.04 }),
    woodDark: new THREE.MeshStandardMaterial({ map: woodDarkTex, roughness: 0.82, metalness: 0.05 }),
    woodEndGrain: new THREE.MeshStandardMaterial({ color: 0xe3c396, roughness: 0.88, metalness: 0.0 }),
    bark: new THREE.MeshStandardMaterial({ map: barkTex, roughness: 0.92, metalness: 0.0 }),
    stone: new THREE.MeshStandardMaterial({ map: stoneTex, color: 0xadb3ae, roughness: 0.86, metalness: 0.06 }),
    stoneDark: new THREE.MeshStandardMaterial({ map: stoneTex, color: 0x6f7774, roughness: 0.9, metalness: 0.08 }),
    stoneWarm: new THREE.MeshStandardMaterial({ map: stoneTex, color: 0xc9bc9f, roughness: 0.84, metalness: 0.04 }),
    moss: new THREE.MeshStandardMaterial({ color: 0x5d8c4d, roughness: 0.94, metalness: 0.0 }),
    iron: new THREE.MeshStandardMaterial({ color: 0x2f363a, roughness: 0.36, metalness: 0.82 }),
    shingle: new THREE.MeshStandardMaterial({ map: shingleTex, roughness: 0.82, metalness: 0.05 }),
    twine: new THREE.MeshStandardMaterial({ color: 0xc8a974, roughness: 0.92, metalness: 0.0 }),
    lanternGlass: new THREE.MeshPhysicalMaterial({
      color: 0xffdf99,
      emissive: 0xffa838,
      emissiveIntensity: 1.4,
      roughness: 0.22,
      metalness: 0.0,
      transmission: isSoftwareGl ? 0 : 0.45,
      transparent: true,
      opacity: isSoftwareGl ? 0.85 : 0.95,
      ior: 1.45,
    }),
    flameOuter: new THREE.MeshStandardMaterial({
      color: 0xff7b1f,
      emissive: 0xff5a00,
      emissiveIntensity: 2.1,
      roughness: 0.4,
      transparent: true,
      opacity: 0.9,
    }),
    flameInner: new THREE.MeshStandardMaterial({
      color: 0xffe478,
      emissive: 0xffca40,
      emissiveIntensity: 2.8,
      roughness: 0.2,
    }),
    ember: new THREE.MeshStandardMaterial({
      color: 0x421a0f,
      emissive: 0xe84812,
      emissiveIntensity: 1.4,
      roughness: 0.95,
    }),
    pineDark: new THREE.MeshStandardMaterial({ color: 0x2e6145, roughness: 0.88, metalness: 0.0 }),
    pineMid: new THREE.MeshStandardMaterial({ color: 0x3f7b53, roughness: 0.84, metalness: 0.0 }),
    pineLight: new THREE.MeshStandardMaterial({ color: 0x569661, roughness: 0.8, metalness: 0.0 }),
    blossom: new THREE.MeshStandardMaterial({ color: 0xe6a5b2, roughness: 0.78, metalness: 0.0 }),
    contactShadow: new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.75,
    }),
    skin: new THREE.MeshStandardMaterial({ color: 0xf4cfb0, roughness: 0.74, metalness: 0.0 }),
    eyes: new THREE.MeshStandardMaterial({ color: 0x1e2226, roughness: 0.25, metalness: 0.1 }),
    cheek: new THREE.MeshStandardMaterial({ color: 0xe8958a, roughness: 0.85, metalness: 0.0 }),
    boots: new THREE.MeshStandardMaterial({ color: 0x453124, roughness: 0.58, metalness: 0.12 }),
    hatStraw: new THREE.MeshStandardMaterial({ color: 0xe0c47e, roughness: 0.88, metalness: 0.0 }),
    hatExplorer: new THREE.MeshStandardMaterial({ color: 0xb98d56, roughness: 0.84, metalness: 0.0 }),
    hatBeret: new THREE.MeshStandardMaterial({ color: 0x8d3f64, roughness: 0.9, metalness: 0.0 }),
    scarfCream: new THREE.MeshStandardMaterial({ color: 0xf2ead7, roughness: 0.9, metalness: 0.0 }),
    tunicNori: new THREE.MeshStandardMaterial({ color: 0x286752, roughness: 0.76, metalness: 0.04 }),
    tunicMugi: new THREE.MeshStandardMaterial({ color: 0x7b3e5e, roughness: 0.78, metalness: 0.04 }),
    tunicSora: new THREE.MeshStandardMaterial({ color: 0x3c5f8a, roughness: 0.74, metalness: 0.05 }),
    textures: [woodTex, woodDarkTex, barkTex, stoneTex, shingleTex, shadowTex],
  };
}

function addContactShadow(group: THREE.Group, mat: THREE.MeshBasicMaterial, radius: number) {
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2), mat);
  plane.rotation.x = -Math.PI / 2;
  plane.position.y = 0.014;
  plane.renderOrder = 1;
  group.add(plane);
}

function enableShadows(obj: THREE.Object3D, cast = true, receive = true) {
  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      const mesh = child as THREE.Mesh;
      if (mesh.material && !(mesh.material as THREE.MeshBasicMaterial).isMeshBasicMaterial) {
        mesh.castShadow = cast;
        mesh.receiveShadow = receive;
      }
    }
  });
}

export interface ResidentRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  headGroup: THREE.Group;
  woodBadge: THREE.Mesh;
  stoneBadge: THREE.Mesh;
  fishingRod: THREE.Group;
  mallet: THREE.Group;
}

/** Expressive 10+ part articulated islander grounded bottom-center at y = 0. */
export function createResidentModel(name: ResidentName, pal: MaterialPalette): ResidentRig {
  const root = new THREE.Group();
  root.name = `resident-${name}`;
  addContactShadow(root, pal.contactShadow, 0.42);

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const tunicMat =
    name === 'Nori' ? pal.tunicNori : name === 'Mugi' ? pal.tunicMugi : pal.tunicSora;

  // Articulated legs
  const legGeo = new THREE.CylinderGeometry(0.065, 0.06, 0.26, 10);
  const footGeo = new THREE.BoxGeometry(0.12, 0.08, 0.19);

  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.11, 0.28, 0);
  const lLegMesh = new THREE.Mesh(legGeo, pal.boots);
  lLegMesh.position.y = -0.13;
  const lFoot = new THREE.Mesh(footGeo, pal.boots);
  lFoot.position.set(0, -0.24, 0.03);
  leftLeg.add(lLegMesh, lFoot);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.11, 0.28, 0);
  const rLegMesh = new THREE.Mesh(legGeo, pal.boots);
  rLegMesh.position.y = -0.13;
  const rFoot = new THREE.Mesh(footGeo, pal.boots);
  rFoot.position.set(0, -0.24, 0.03);
  rightLeg.add(rLegMesh, rFoot);
  bodyGroup.add(leftLeg, rightLeg);

  // Tunic torso using LatheGeometry for organic cozy coat silhouette
  const coatPoints = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.28, 0.02),
    new THREE.Vector2(0.26, 0.22),
    new THREE.Vector2(0.2, 0.48),
    new THREE.Vector2(0.13, 0.56),
    new THREE.Vector2(0.0, 0.56),
  ];
  const torso = new THREE.Mesh(new THREE.LatheGeometry(coatPoints, 16), tunicMat);
  torso.position.y = 0.24;
  bodyGroup.add(torso);

  // Cream scarf / collar accent
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.048, 8, 18), pal.scarfCream);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.78;
  bodyGroup.add(collar);

  // Backpack + dynamic carried-item indicators
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.28, 0.14), pal.woodDark);
  pack.position.set(0, 0.54, -0.22);
  const packFlap = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.07, 0.15), pal.hatExplorer);
  packFlap.position.set(0, 0.67, -0.22);
  bodyGroup.add(pack, packFlap);

  const woodBadge = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.28, 8), pal.bark);
  woodBadge.rotation.z = Math.PI / 2;
  woodBadge.position.set(0, 0.73, -0.24);
  bodyGroup.add(woodBadge);

  const stoneBadge = new THREE.Mesh(new THREE.DodecahedronGeometry(0.065, 0), pal.stone);
  stoneBadge.position.set(0.14, 0.52, -0.25);
  bodyGroup.add(stoneBadge);

  // Articulated arms
  const armGeo = new THREE.CapsuleGeometry(0.055, 0.2, 4, 8);
  const handGeo = new THREE.SphereGeometry(0.055, 10, 10);

  const leftArm = new THREE.Group();
  leftArm.position.set(-0.26, 0.7, 0);
  const lArmMesh = new THREE.Mesh(armGeo, tunicMat);
  lArmMesh.position.y = -0.14;
  lArmMesh.rotation.z = 0.18;
  const lHand = new THREE.Mesh(handGeo, pal.skin);
  lHand.position.set(-0.04, -0.28, 0.02);
  leftArm.add(lArmMesh, lHand);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.26, 0.7, 0);
  const rArmMesh = new THREE.Mesh(armGeo, tunicMat);
  rArmMesh.position.y = -0.14;
  rArmMesh.rotation.z = -0.18;
  const rHand = new THREE.Mesh(handGeo, pal.skin);
  rHand.position.set(0.04, -0.28, 0.02);
  rightArm.add(rArmMesh, rHand);

  // Procedural bamboo fishing rod attached to right hand (shown during 'fish')
  const fishingRod = new THREE.Group();
  fishingRod.position.set(0.04, -0.28, 0.05);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.022, 1.35, 6), pal.woodPlank);
  pole.rotation.x = Math.PI * 0.36;
  pole.position.set(0, 0.26, 0.58);
  const line = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.9, 4), pal.scarfCream);
  line.position.set(0, 0.12, 1.18);
  const bobber = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), pal.flameOuter);
  bobber.position.set(0, -0.32, 1.18);
  fishingRod.add(pole, line, bobber);
  fishingRod.visible = false;
  rightArm.add(fishingRod);

  // Procedural builder's wooden mallet attached to right hand (shown during 'build')
  const mallet = new THREE.Group();
  mallet.position.set(0.04, -0.28, 0.04);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.32, 6), pal.woodPlank);
  handle.rotation.x = Math.PI / 2;
  handle.position.z = 0.14;
  const headM = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.18, 8), pal.woodDark);
  headM.rotation.z = Math.PI / 2;
  headM.position.z = 0.28;
  mallet.add(handle, headM);
  mallet.visible = false;
  rightArm.add(mallet);

  bodyGroup.add(leftArm, rightArm);

  // Head + facial features + unique hat
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.99, 0);
  bodyGroup.add(headGroup);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 18, 16), pal.skin);
  headGroup.add(head);

  // Eyes & warm cheeks facing +Z
  const eyeGeo = new THREE.SphereGeometry(0.026, 8, 8);
  const leftEye = new THREE.Mesh(eyeGeo, pal.eyes);
  leftEye.position.set(-0.075, 0.02, 0.188);
  const rightEye = new THREE.Mesh(eyeGeo, pal.eyes);
  rightEye.position.set(0.075, 0.02, 0.188);

  const cheekGeo = new THREE.SphereGeometry(0.032, 8, 8);
  const leftCheek = new THREE.Mesh(cheekGeo, pal.cheek);
  leftCheek.scale.set(1.2, 0.65, 0.5);
  leftCheek.position.set(-0.12, -0.03, 0.17);
  const rightCheek = new THREE.Mesh(cheekGeo, pal.cheek);
  rightCheek.scale.set(1.2, 0.65, 0.5);
  rightCheek.position.set(0.12, -0.03, 0.17);
  headGroup.add(leftEye, rightEye, leftCheek, rightCheek);

  // Unique signature headwear
  if (name === 'Nori') {
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 0.035, 18), pal.hatExplorer);
    brim.position.y = 0.13;
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.17, 16), pal.hatExplorer);
    crown.position.y = 0.22;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.205, 0.045, 16), pal.tunicNori);
    band.position.y = 0.16;
    headGroup.add(brim, crown, band);
  } else if (name === 'Mugi') {
    const beret = new THREE.Mesh(new THREE.SphereGeometry(0.23, 16, 12), pal.hatBeret);
    beret.scale.set(1.12, 0.52, 1.12);
    beret.position.set(-0.02, 0.18, -0.02);
    beret.rotation.z = 0.18;
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 10), pal.scarfCream);
    pom.position.set(-0.05, 0.29, -0.02);
    headGroup.add(beret, pom);
  } else {
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.38, 0.03, 20), pal.hatStraw);
    brim.position.y = 0.13;
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.19, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
      pal.hatStraw,
    );
    dome.position.y = 0.13;
    const ribbon = new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.198, 0.042, 18), pal.tunicSora);
    ribbon.position.y = 0.165;
    headGroup.add(brim, dome, ribbon);
  }

  enableShadows(root, true, true);
  return {
    root,
    bodyGroup,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    headGroup,
    woodBadge,
    stoneBadge,
    fishingRod,
    mallet,
  };
}

/** 6-part tied bundle of cut logs (wood pickup). */
export function createWoodPileModel(pal: MaterialPalette): THREE.Group {
  const group = new THREE.Group();
  addContactShadow(group, pal.contactShadow, 0.44);

  const logGeo = new THREE.CylinderGeometry(0.095, 0.105, 0.68, 10);
  const logMats = [pal.bark, pal.woodEndGrain, pal.woodEndGrain];

  const coords: Array<[number, number, number, number]> = [
    [-0.12, 0.1, 0.0, 0.08],
    [0.09, 0.1, 0.04, -0.06],
    [-0.02, 0.25, -0.02, 0.03],
    [0.14, 0.23, -0.05, 0.22],
  ];

  for (const [x, y, z, rotY] of coords) {
    const log = new THREE.Mesh(logGeo, logMats);
    log.rotation.z = Math.PI / 2;
    log.rotation.y = rotY;
    log.position.set(x, y, z);
    group.add(log);
  }

  // Twine wrap bands
  const bandGeo = new THREE.TorusGeometry(0.19, 0.018, 6, 16);
  const band1 = new THREE.Mesh(bandGeo, pal.twine);
  band1.rotation.y = Math.PI / 2;
  band1.position.set(-0.18, 0.17, 0);
  const band2 = band1.clone();
  band2.position.x = 0.18;
  group.add(band1, band2);

  enableShadows(group, true, true);
  return group;
}

/** 5-part faceted granite boulder cairn (stone pickup). */
export function createStoneClusterModel(pal: MaterialPalette): THREE.Group {
  const group = new THREE.Group();
  addContactShadow(group, pal.contactShadow, 0.44);

  const mainRock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), pal.stone);
  mainRock.scale.set(1.2, 0.85, 1.05);
  mainRock.position.set(-0.04, 0.18, 0.02);
  mainRock.rotation.set(0.3, 0.5, 0.2);

  const rock2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.17, 0), pal.stoneDark);
  rock2.scale.set(1.1, 0.78, 0.95);
  rock2.position.set(0.2, 0.12, -0.08);
  rock2.rotation.set(0.8, 1.1, 0.1);

  const rock3 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.12, 0), pal.stoneWarm);
  rock3.scale.set(1.0, 0.75, 1.15);
  rock3.position.set(-0.2, 0.08, -0.14);

  const mossCap = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), pal.moss);
  mossCap.scale.set(1.3, 0.35, 1.0);
  mossCap.position.set(-0.05, 0.34, 0.02);

  group.add(mainRock, rock2, rock3, mossCap);
  enableShadows(group, true, true);
  return group;
}

/** 7-part beveled stepping stone mosaic path (sits cleanly above grass without Z-fighting). */
export function createPathTileModel(pal: MaterialPalette, variant: number): THREE.Group {
  const group = new THREE.Group();

  // Gravel bedding recessed slightly at y = 0.022
  const bed = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.8, 0.03, 12), pal.stoneWarm);
  bed.position.y = 0.022;
  bed.receiveShadow = true;
  group.add(bed);

  const stoneSpecs: Array<[number, number, number, number, number, THREE.Material]> = [
    [-0.28, -0.22, 0.34, 0.28, 0.2 + variant, pal.stone],
    [0.24, -0.25, 0.32, 0.24, -0.3 + variant, pal.stoneWarm],
    [-0.02, 0.04, 0.38, 0.3, 0.15 - variant, pal.stone],
    [0.32, 0.16, 0.26, 0.24, 0.6 + variant, pal.stoneDark],
    [-0.32, 0.24, 0.28, 0.22, -0.4 + variant, pal.stoneWarm],
    [0.02, 0.36, 0.22, 0.18, 0.25, pal.stone],
  ];

  for (const [x, z, w, d, rot, mat] of stoneSpecs) {
    const shape = new THREE.Shape();
    const hw = w * 0.5;
    const hd = d * 0.5;
    const r = Math.min(hw, hd) * 0.35;
    shape.moveTo(-hw + r, -hd);
    shape.lineTo(hw - r, -hd);
    shape.quadraticCurveTo(hw, -hd, hw, -hd + r);
    shape.lineTo(hw, hd - r);
    shape.quadraticCurveTo(hw, hd, hw - r, hd);
    shape.lineTo(-hw + r, hd);
    shape.quadraticCurveTo(-hw, hd, -hw, hd - r);
    shape.lineTo(-hw, -hd + r);
    shape.quadraticCurveTo(-hw, -hd, -hw + r, -hd);

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.045,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.015,
      bevelSegments: 2,
    });
    geo.rotateX(Math.PI / 2);

    const paver = new THREE.Mesh(geo, mat);
    paver.position.set(x, 0.075, z);
    paver.rotation.y = rot;
    paver.castShadow = true;
    paver.receiveShadow = true;
    group.add(paver);
  }

  return group;
}

/** 10-part slatted cedar & wrought-iron garden bench. */
export function createBenchModel(pal: MaterialPalette, variant: number): THREE.Group {
  const group = new THREE.Group();
  addContactShadow(group, pal.contactShadow, 0.62);

  // Iron frame legs & armrests
  const legGeo = new THREE.BoxGeometry(0.06, 0.34, 0.06);
  const legPositions: Array<[number, number]> = [
    [-0.46, -0.16],
    [0.46, -0.16],
    [-0.46, 0.16],
    [0.46, 0.16],
  ];
  for (const [lx, lz] of legPositions) {
    const leg = new THREE.Mesh(legGeo, pal.iron);
    leg.position.set(lx, 0.17, lz);
    group.add(leg);
  }

  // Side iron brackets + armrests
  const sideBarGeo = new THREE.BoxGeometry(0.05, 0.05, 0.42);
  const armGeo = new THREE.BoxGeometry(0.06, 0.045, 0.38);
  const backPostGeo = new THREE.BoxGeometry(0.055, 0.44, 0.055);
  for (const side of [-0.46, 0.46]) {
    const bar = new THREE.Mesh(sideBarGeo, pal.iron);
    bar.position.set(side, 0.32, 0);
    const backPost = new THREE.Mesh(backPostGeo, pal.iron);
    backPost.position.set(side, 0.52, -0.2);
    backPost.rotation.x = -0.18;
    const arm = new THREE.Mesh(armGeo, pal.woodDark);
    arm.position.set(side, 0.5, 0);
    group.add(bar, backPost, arm);
  }

  // 3 cedar seat slats
  const seatSlatGeo = new THREE.BoxGeometry(1.08, 0.045, 0.11);
  for (let i = -1; i <= 1; i++) {
    const slat = new THREE.Mesh(seatSlatGeo, pal.woodPlank);
    slat.position.set(0, 0.36, i * 0.13);
    group.add(slat);
  }

  // 2 angled backrest slats
  const backSlatGeo = new THREE.BoxGeometry(1.08, 0.1, 0.04);
  for (let i = 0; i < 2; i++) {
    const bSlat = new THREE.Mesh(backSlatGeo, pal.woodPlank);
    bSlat.position.set(0, 0.54 + i * 0.14, -0.2 - i * 0.028);
    bSlat.rotation.x = -0.18;
    group.add(bSlat);
  }

  group.rotation.y = Math.floor(variant * 4) * (Math.PI / 2) * 0.5;
  enableShadows(group, true, true);
  return group;
}

/** 6-part carved signpost with live procedural CanvasTexture text. */
export function createSignpostModel(
  text: string,
  pal: MaterialPalette,
  maxAnisotropy: number,
): { group: THREE.Group; dynamicTexture: THREE.CanvasTexture } {
  const group = new THREE.Group();
  addContactShadow(group, pal.contactShadow, 0.42);

  // Stone collar at ground
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.21, 0.12, 8), pal.stoneDark);
  collar.position.y = 0.06;
  group.add(collar);

  // Timber post
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.11, 1.08, 0.11), pal.woodDark);
  post.position.y = 0.54;
  group.add(post);

  // Carved frame backing
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.52, 0.08), pal.woodDark);
  frame.position.set(0, 0.86, 0.04);
  group.add(frame);

  // Pitched protective rain cap
  const capL = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.045, 0.15), pal.shingle);
  capL.position.set(0, 1.15, 0.09);
  capL.rotation.x = 0.26;
  const capR = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.045, 0.15), pal.shingle);
  capR.position.set(0, 1.15, -0.01);
  capR.rotation.x = -0.26;
  group.add(capL, capR);

  // Live crisp text plaque on front & back
  const dynamicTexture = createSignTextTexture(text, maxAnisotropy);
  const faceMat = new THREE.MeshStandardMaterial({
    map: dynamicTexture,
    roughness: 0.72,
    metalness: 0.02,
  });

  const frontFace = new THREE.Mesh(new THREE.PlaneGeometry(0.88, 0.44), faceMat);
  frontFace.position.set(0, 0.86, 0.082);
  const backFace = new THREE.Mesh(new THREE.PlaneGeometry(0.88, 0.44), faceMat);
  backFace.position.set(0, 0.86, -0.002);
  backFace.rotation.y = Math.PI;
  group.add(frontFace, backFace);

  enableShadows(group, true, true);
  return { group, dynamicTexture };
}

/** 12-part campfire with stone ring, crossed logs, glowing embers, animated flames & warm light. */
export function createCampfireModel(pal: MaterialPalette): {
  group: THREE.Group;
  flameOuter: THREE.Mesh;
  flameInner: THREE.Mesh;
  light: THREE.PointLight;
} {
  const group = new THREE.Group();
  addContactShadow(group, pal.contactShadow, 0.6);

  // Ring of 8 river stones
  const stoneGeo = new THREE.DodecahedronGeometry(0.12, 0);
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2;
    const stone = new THREE.Mesh(stoneGeo, i % 2 === 0 ? pal.stone : pal.stoneDark);
    stone.scale.set(1.15, 0.72, 1.0);
    stone.position.set(Math.cos(angle) * 0.42, 0.075, Math.sin(angle) * 0.42);
    stone.rotation.y = angle;
    group.add(stone);
  }

  // Glowing ember bed
  const embers = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.06, 12), pal.ember);
  embers.position.y = 0.035;
  group.add(embers);

  // 3 crossed logs
  const logGeo = new THREE.CylinderGeometry(0.055, 0.06, 0.56, 8);
  for (let i = 0; i < 3; i++) {
    const log = new THREE.Mesh(logGeo, pal.bark);
    log.position.y = 0.14;
    log.rotation.z = Math.PI / 2 - 0.34;
    log.rotation.y = (i * Math.PI * 2) / 3;
    group.add(log);
  }

  // Animated flames
  const flameOuter = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.52, 7), pal.flameOuter);
  flameOuter.position.y = 0.34;
  const flameInner = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.34, 6), pal.flameInner);
  flameInner.position.y = 0.27;
  group.add(flameOuter, flameInner);

  const light = new THREE.PointLight(0xff8e3c, 1.4, 7.5, 1.8);
  light.position.set(0, 0.72, 0);
  group.add(light);

  enableShadows(group, true, true);
  flameOuter.castShadow = false;
  flameInner.castShadow = false;

  return { group, flameOuter, flameInner, light };
}

/** 8-part coastal timber & iron lantern post with warm PointLight. */
export function createLanternModel(pal: MaterialPalette): {
  group: THREE.Group;
  light: THREE.PointLight;
} {
  const group = new THREE.Group();
  addContactShadow(group, pal.contactShadow, 0.36);

  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, 0.18, 6), pal.stoneDark);
  plinth.position.y = 0.09;

  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 1.52, 8), pal.woodDark);
  post.position.y = 0.82;

  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.065, 0.065), pal.woodDark);
  arm.position.set(0.16, 1.52, 0);

  const brace = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.05, 0.05), pal.woodDark);
  brace.position.set(0.12, 1.38, 0);
  brace.rotation.z = Math.PI / 4;

  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.12, 6), pal.iron);
  cap.position.set(0.32, 1.4, 0);

  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.08, 0.22, 6), pal.lanternGlass);
  glass.position.set(0.32, 1.24, 0);

  const bottomPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.08, 0.04, 6), pal.iron);
  bottomPlate.position.set(0.32, 1.12, 0);

  const light = new THREE.PointLight(0xffbe63, 1.2, 8.5, 1.7);
  light.position.set(0.32, 1.22, 0);

  group.add(plinth, post, arm, brace, cap, glass, bottomPlate, light);
  enableShadows(group, true, true);
  glass.castShadow = false;
  return { group, light };
}

/** 7-part layered pine or blossom tree grounded at y = 0. */
export function createTreeModel(pal: MaterialPalette, variant: number): THREE.Group {
  const group = new THREE.Group();
  addContactShadow(group, pal.contactShadow, 0.65);

  const isBlossom = variant > 0.72;

  // Root flare + trunk
  const rootFlare = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.21, 0.24, 7), pal.bark);
  rootFlare.position.y = 0.12;
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.13, 0.85, 8), pal.bark);
  trunk.position.y = 0.56;
  group.add(rootFlare, trunk);

  if (isBlossom) {
    const puffs: Array<[number, number, number, number]> = [
      [0, 1.24, 0, 0.44],
      [-0.28, 1.1, 0.14, 0.3],
      [0.26, 1.14, -0.12, 0.32],
      [0.06, 1.46, 0.08, 0.28],
    ];
    for (const [x, y, z, r] of puffs) {
      const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), pal.blossom);
      puff.position.set(x, y, z);
      group.add(puff);
    }
  } else {
    const tiers: Array<[number, number, number, THREE.Material]> = [
      [0.64, 0.72, 0.86, pal.pineDark],
      [0.52, 0.66, 1.28, pal.pineMid],
      [0.38, 0.58, 1.66, pal.pineLight],
      [0.22, 0.42, 1.96, pal.pineLight],
    ];
    for (const [radius, height, y, mat] of tiers) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(radius, height, 8), mat);
      cone.position.y = y;
      cone.rotation.y = variant * Math.PI * 2 + y;
      group.add(cone);
    }
  }

  const scale = 0.9 + (variant % 0.24);
  group.scale.setScalar(scale);
  enableShadows(group, true, true);
  return group;
}

/** 11-part cozy gabled island shelter / gazebo. */
export function createShelterModel(pal: MaterialPalette): THREE.Group {
  const group = new THREE.Group();
  addContactShadow(group, pal.contactShadow, 0.82);

  // Raised timber floor deck
  const deck = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.12, 1.42), pal.woodPlank);
  deck.position.y = 0.06;
  group.add(deck);

  // 4 corner posts
  const postGeo = new THREE.BoxGeometry(0.1, 1.06, 0.1);
  const corners: Array<[number, number]> = [
    [-0.58, -0.58],
    [0.58, -0.58],
    [-0.58, 0.58],
    [0.58, 0.58],
  ];
  for (const [cx, cz] of corners) {
    const post = new THREE.Mesh(postGeo, pal.woodDark);
    post.position.set(cx, 0.64, cz);
    group.add(post);
  }

  // Side railing beams
  const railGeo = new THREE.BoxGeometry(1.16, 0.07, 0.07);
  const backRail = new THREE.Mesh(railGeo, pal.woodPlank);
  backRail.position.set(0, 0.42, -0.58);
  const leftRail = new THREE.Mesh(railGeo, pal.woodPlank);
  leftRail.rotation.y = Math.PI / 2;
  leftRail.position.set(-0.58, 0.42, 0);
  const rightRail = leftRail.clone();
  rightRail.position.x = 0.58;
  group.add(backRail, leftRail, rightRail);

  // Gabled shingled roof panels + ridge beam
  const roofGeo = new THREE.BoxGeometry(1.64, 0.08, 1.06);
  const roofLeft = new THREE.Mesh(roofGeo, pal.shingle);
  roofLeft.position.set(0, 1.34, -0.38);
  roofLeft.rotation.x = -0.52;
  const roofRight = new THREE.Mesh(roofGeo, pal.shingle);
  roofRight.position.set(0, 1.34, 0.38);
  roofRight.rotation.x = 0.52;

  const ridge = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.1, 0.12), pal.woodDark);
  ridge.position.set(0, 1.59, 0);

  // Small hanging glowing orb under eaves
  const miniLantern = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 10), pal.lanternGlass);
  miniLantern.position.set(0, 1.26, 0);

  group.add(roofLeft, roofRight, ridge, miniLantern);
  enableShadows(group, true, true);
  miniLantern.castShadow = false;
  return group;
}

/** 10-part blooming wooden flowerbed planter grounded at y = 0. */
export function createFlowerbedModel(pal: MaterialPalette, variant: number): THREE.Group {
  const group = new THREE.Group();
  addContactShadow(group, pal.contactShadow, 0.68);

  // Cedar border box + rich soil mound
  const box = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.2, 0.78), pal.woodPlank);
  box.position.y = 0.1;
  const trim = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.045, 0.84), pal.woodDark);
  trim.position.y = 0.21;
  const soil = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.08, 0.66), pal.bark);
  soil.position.y = 0.18;
  group.add(box, trim, soil);

  // Stems & colorful blooms
  const stemGeo = new THREE.CylinderGeometry(0.015, 0.02, 0.26, 6);
  const bloomGeo = new THREE.DodecahedronGeometry(0.085, 0);
  const petalMats = [pal.blossom, pal.flameInner, pal.scarfCream, pal.hatBeret];

  const spots: Array<[number, number]> = [
    [-0.36, -0.14],
    [-0.12, 0.12],
    [0.08, -0.12],
    [0.34, 0.08],
    [0.24, -0.16],
    [-0.28, 0.15],
  ];
  spots.forEach(([fx, fz], idx) => {
    const h = 0.2 + ((idx * 37 + Math.floor(variant * 100)) % 10) * 0.014;
    const stem = new THREE.Mesh(stemGeo, pal.pineLight);
    stem.position.set(fx, 0.22 + h * 0.45, fz);
    const bloom = new THREE.Mesh(bloomGeo, petalMats[(idx + Math.floor(variant * 4)) % petalMats.length]);
    bloom.position.set(fx, 0.24 + h, fz);
    bloom.scale.set(1.1, 0.7, 1.1);
    group.add(stem, bloom);
  });

  group.rotation.y = Math.floor(variant * 4) * (Math.PI / 2) * 0.5;
  enableShadows(group, true, true);
  return group;
}

/** 6-part balanced zen stone cairn / island wish tower. */
export function createCairnModel(pal: MaterialPalette, variant: number): THREE.Group {
  const group = new THREE.Group();
  addContactShadow(group, pal.contactShadow, 0.48);

  const layers: Array<[number, number, number, THREE.Material]> = [
    [0.36, 0.16, 0.08, pal.stoneDark],
    [0.28, 0.14, 0.22, pal.stone],
    [0.22, 0.12, 0.34, pal.stoneWarm],
    [0.16, 0.1, 0.45, pal.stone],
    [0.1, 0.08, 0.54, pal.stoneWarm],
  ];
  layers.forEach(([rad, h, y, mat], i) => {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(rad, 1), mat);
    rock.scale.set(1.15, h / rad, 1.0);
    rock.position.set((i % 2 === 0 ? 1 : -1) * 0.015, y, 0);
    rock.rotation.y = variant * Math.PI * 2 + i * 0.9;
    group.add(rock);
  });

  // Small moss tuft at base
  const moss = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), pal.moss);
  moss.scale.set(1.2, 0.4, 1.0);
  moss.position.set(0.28, 0.05, 0.14);
  group.add(moss);

  enableShadows(group, true, true);
  return group;
}

/** 10-part island stone water well with pitched cedar roof. */
export function createWellModel(pal: MaterialPalette): THREE.Group {
  const group = new THREE.Group();
  addContactShadow(group, pal.contactShadow, 0.65);

  // Stone base cylinder + rim
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.52, 0.52, 12), pal.stone);
  base.position.y = 0.26;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.075, 8, 16), pal.stoneDark);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.52;

  // Shimmering water interior disc
  const water = new THREE.Mesh(
    new THREE.CircleGeometry(0.39, 14),
    new THREE.MeshStandardMaterial({ color: 0x2c8ca8, roughness: 0.15, metalness: 0.25 }),
  );
  water.rotation.x = -Math.PI / 2;
  water.position.y = 0.42;

  // Twin side posts + crank bar + bucket
  const postL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.85, 0.08), pal.woodDark);
  postL.position.set(-0.44, 0.86, 0);
  const postR = postL.clone();
  postR.position.x = 0.44;
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.98, 8), pal.iron);
  bar.rotation.z = Math.PI / 2;
  bar.position.y = 0.92;
  const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.085, 0.16, 10), pal.woodPlank);
  bucket.position.y = 0.68;

  // Pitched shingle roof
  const roofGeo = new THREE.BoxGeometry(1.18, 0.06, 0.62);
  const roofL = new THREE.Mesh(roofGeo, pal.shingle);
  roofL.position.set(0, 1.38, -0.22);
  roofL.rotation.x = -0.52;
  const roofR = new THREE.Mesh(roofGeo, pal.shingle);
  roofR.position.set(0, 1.38, 0.22);
  roofR.rotation.x = 0.52;

  group.add(base, rim, water, postL, postR, bar, bucket, roofL, roofR);
  enableShadows(group, true, true);
  return group;
}
