import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type {
  CameraPreset,
  IslandWorldState,
  ProjectedLabel,
  ResidentActivity,
  ResidentName,
  SelectedTarget,
  TimeOfDay,
  VoxelBlockKind,
} from '../types/sandbox';
import { ACTIVITY_LABELS, RESIDENT_META } from '../sim/sandboxEngine';
import {
  createCairnModel,
  createCampfireModel,
  createFlowerbedModel,
  createLanternModel,
  createMaterialPalette,
  createPathTileModel,
  createResidentModel,
  createShelterModel,
  createSignpostModel,
  createStoneClusterModel,
  createTreeModel,
  createWellModel,
  createWoodPileModel,
  createBenchModel,
  type MaterialPalette,
  type ResidentRig,
} from './models';
import { createGrassTexture, createSandTexture } from './textures';

export const TILE_SIZE = 1.95;
const GROUND_Y = 0.0;
const TILE_STEP_Y = 0.42;
const BLOCK_HEIGHT = 0.92;

// Module-scope reusable scratch objects (Zero GC inside render loop!)
const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _vec3C = new THREE.Vector3();
const _vec3D = new THREE.Vector3();
const _colorA = new THREE.Color();
const _colorB = new THREE.Color();
const _dummy = new THREE.Object3D();

interface AtmosphereConfig {
  sky: number;
  fog: number;
  fogDensity: number;
  sunColor: number;
  sunIntensity: number;
  sunPos: [number, number, number];
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  rimColor: number;
  rimIntensity: number;
  waterColor: number;
  fireLightScale: number;
  starsOpacity: number;
  exposure: number;
}

const ATMOSPHERES: Record<TimeOfDay, AtmosphereConfig> = {
  morning: {
    sky: 0xcbe3eb,
    fog: 0xd4e6eb,
    fogDensity: 0.0062,
    sunColor: 0xffe2be,
    sunIntensity: 2.0,
    sunPos: [28, 24, 20],
    hemiSky: 0x9bd1ef,
    hemiGround: 0x62734e,
    hemiIntensity: 0.92,
    rimColor: 0x8cc7e8,
    rimIntensity: 0.55,
    waterColor: 0x2f8799,
    fireLightScale: 0.55,
    starsOpacity: 0,
    exposure: 1.05,
  },
  day: {
    sky: 0x9ecce8,
    fog: 0xb7d9ec,
    fogDensity: 0.0052,
    sunColor: 0xfff4dd,
    sunIntensity: 2.35,
    sunPos: [24, 34, 18],
    hemiSky: 0x98d0f7,
    hemiGround: 0x5c7548,
    hemiIntensity: 0.95,
    rimColor: 0x87c6ea,
    rimIntensity: 0.5,
    waterColor: 0x227f9e,
    fireLightScale: 0.35,
    starsOpacity: 0,
    exposure: 1.08,
  },
  sunset: {
    sky: 0xd98a6c,
    fog: 0xd99272,
    fogDensity: 0.0072,
    sunColor: 0xffa45b,
    sunIntensity: 2.2,
    sunPos: [-32, 13, 16],
    hemiSky: 0xf4a882,
    hemiGround: 0x4b3f44,
    hemiIntensity: 0.78,
    rimColor: 0x8290c9,
    rimIntensity: 0.6,
    waterColor: 0x355c78,
    fireLightScale: 1.45,
    starsOpacity: 0.35,
    exposure: 1.04,
  },
  night: {
    sky: 0x101c2b,
    fog: 0x112031,
    fogDensity: 0.008,
    sunColor: 0x9abde8,
    sunIntensity: 0.82,
    sunPos: [-22, 28, -22],
    hemiSky: 0x385880,
    hemiGround: 0x1a2623,
    hemiIntensity: 0.58,
    rimColor: 0x5d82b0,
    rimIntensity: 0.42,
    waterColor: 0x14334a,
    fireLightScale: 2.35,
    starsOpacity: 0.95,
    exposure: 0.98,
  },
};

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

interface TileVisualRecord {
  key: string;
  signature: string;
  mesh: THREE.Group;
  bornAt: number;
  dynamicTexture?: THREE.CanvasTexture;
  flameOuter?: THREE.Mesh;
  flameInner?: THREE.Mesh;
  pointLight?: THREE.PointLight;
  baseLightIntensity?: number;
}

interface ResidentAnimState {
  rig: ResidentRig;
  currentPos: THREE.Vector3;
  targetPos: THREE.Vector3;
  startPos: THREE.Vector3;
  moveT: number; // 0..1
  moveSpeed: number;
  currentFacing: number;
  targetFacing: number;
  phaseOffset: number;
  activity: ResidentActivity;
  activityUntil: number;
}

export interface SceneCallbacks {
  onTileClick: (x: number, y: number) => void;
  onResidentClick: (name: ResidentName, x: number, y: number) => void;
  onTileHover: (coords: { x: number; y: number } | null) => void;
  onProjectedLabels: (labels: ProjectedLabel[]) => void;
  onContextLost: (lost: boolean) => void;
}

export class IslandSceneManager {
  private container: HTMLElement;
  private callbacks: SceneCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private palette: MaterialPalette;
  private maxAnisotropy: number;

  // Lights & environment
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private fog: THREE.FogExp2;
  private waterMaterial!: THREE.MeshPhysicalMaterial;
  private waterShaderUniforms: { uTime: { value: number } } = { uTime: { value: 0 } };
  private starsMaterial!: THREE.PointsMaterial;
  private envMapTexture: THREE.Texture | null = null;

  // Scene groups
  private terrainGroup = new THREE.Group();
  private tilePadsGroup = new THREE.Group();
  private voxelBlocksGroup = new THREE.Group();
  private tileContentGroup = new THREE.Group();
  private residentsGroup = new THREE.Group();
  private ambientGroup = new THREE.Group();
  private hoverRing!: THREE.Mesh;
  private selectRing!: THREE.Mesh;

  // State tracking
  private currentSize = 0;
  private currentTerrainKey = '';
  private lastVoxelSignature = '';
  private worldSnapshot: IslandWorldState | null = null;
  private tileVisuals = new Map<string, TileVisualRecord>();
  private residentAnims = new Map<ResidentName, ResidentAnimState>();
  private tileHitInst: THREE.InstancedMesh | null = null;
  private voxelHitEntries: Array<{ mesh: THREE.InstancedMesh; coords: Array<{ x: number; y: number }> }> = [];
  private residentHitMeshes: THREE.Mesh[] = [];
  private pressedKeys = new Set<string>();
  private clouds: Array<{ mesh: THREE.Group; speed: number; radius: number; angle: number; y: number }> = [];
  private birds: Array<{ mesh: THREE.Group; leftWing: THREE.Mesh; rightWing: THREE.Mesh; angle: number; radius: number; y: number; speed: number }> = [];
  private grassTexture: THREE.CanvasTexture;
  private sandTexture: THREE.CanvasTexture;
  private voxelMaterials: Record<VoxelBlockKind, THREE.MeshStandardMaterial>;

  // Camera & Atmosphere transitions
  private timeOfDay: TimeOfDay = 'day';
  private cameraPreset: CameraPreset = 'overview';
  private followTarget: ResidentName = 'Nori';
  private cameraTransitionActive = false;
  private desiredCamPos = new THREE.Vector3(20.5, 16.5, 22.0);
  private desiredTarget = new THREE.Vector3(0, 0.5, 0);
  private selectedTarget: SelectedTarget | null = null;

  // Interaction & Raycasting
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private pointerDownPos = new THREE.Vector2();
  private lastHoverRaycast = 0;
  private hoveredTile: { x: number; y: number } | null = null;

  // Loop management
  private clock = new THREE.Clock();
  private frameId = 0;
  private disposed = false;
  private lastLabelEmit = 0;
  private resizeObserver: ResizeObserver;

  constructor(container: HTMLElement, callbacks: SceneCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareGl();

    // Renderer setup following Three.js studio PBR & Software-WebGL guard
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);
    this.renderer.setSize(width, height);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.maxAnisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());

    // Scene & Fog
    const initAtmo = ATMOSPHERES.day;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(initAtmo.sky);
    this.fog = new THREE.FogExp2(initAtmo.fog, initAtmo.fogDensity);
    this.scene.fog = this.fog;

    // Mandatory studio environment reflections (RoomEnvironment) on EVERY device
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envMapTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envMapTexture;
    pmrem.dispose();

    // Camera
    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.25, 360);
    this.camera.position.copy(this.desiredCamPos);

    // OrbitControls with generous open-world panning & zoom
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.065;
    this.controls.screenSpacePanning = false;
    this.controls.maxPolarAngle = Math.PI * 0.468;
    this.controls.minPolarAngle = 0.2;
    this.controls.minDistance = 5.5;
    this.controls.maxDistance = 68;
    this.controls.target.copy(this.desiredTarget);
    this.controls.addEventListener('start', () => {
      // Never fight manual user camera drag
      this.cameraTransitionActive = false;
      if (this.cameraPreset === 'follow') {
        this.cameraPreset = 'overview';
      }
    });

    // 3-point outdoor lighting rig (1 shadow caster <= 3)
    this.sunLight = new THREE.DirectionalLight(initAtmo.sunColor, initAtmo.sunIntensity);
    this.sunLight.position.set(...initAtmo.sunPos);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 110;
    const shadowBound = 24;
    this.sunLight.shadow.camera.left = -shadowBound;
    this.sunLight.shadow.camera.right = shadowBound;
    this.sunLight.shadow.camera.top = shadowBound;
    this.sunLight.shadow.camera.bottom = -shadowBound;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);

    this.hemiLight = new THREE.HemisphereLight(
      initAtmo.hemiSky,
      initAtmo.hemiGround,
      initAtmo.hemiIntensity,
    );
    this.scene.add(this.hemiLight);

    this.rimLight = new THREE.DirectionalLight(initAtmo.rimColor, initAtmo.rimIntensity);
    this.rimLight.position.set(-16, 11, -15);
    this.scene.add(this.rimLight);

    // Shared procedural textures & material palette
    this.palette = createMaterialPalette(this.maxAnisotropy, this.isSoftwareGl);
    this.grassTexture = createGrassTexture(this.maxAnisotropy, 3);
    this.sandTexture = createSandTexture(this.maxAnisotropy);
    this.voxelMaterials = {
      oak: new THREE.MeshStandardMaterial({
        map: this.palette.woodPlank.map,
        color: 0xffffff,
        roughness: 0.82,
        metalness: 0.02,
      }),
      cobble: new THREE.MeshStandardMaterial({
        map: this.palette.stone.map,
        color: 0xffffff,
        roughness: 0.9,
        metalness: 0.04,
      }),
      moss: new THREE.MeshStandardMaterial({
        map: this.grassTexture,
        color: 0xffffff,
        roughness: 0.88,
        metalness: 0.0,
      }),
      brick: new THREE.MeshStandardMaterial({
        map: this.palette.shingle.map,
        color: 0xffffff,
        roughness: 0.85,
        metalness: 0.02,
      }),
      glow: new THREE.MeshStandardMaterial({
        color: 0xfff2be,
        emissive: 0xffb347,
        emissiveIntensity: 0.85,
        roughness: 0.36,
        metalness: 0.04,
      }),
    };

    // Add hierarchy groups
    this.scene.add(
      this.terrainGroup,
      this.tilePadsGroup,
      this.voxelBlocksGroup,
      this.tileContentGroup,
      this.residentsGroup,
      this.ambientGroup,
    );

    // Build ocean, sky stars, clouds, birds & selection rings
    this.buildOceanAndSky();
    this.buildHighlightRings();

    // Raycaster configured strictly for interactive proxy layer 1
    this.raycaster.layers.set(1);

    // Bind events
    this.bindEvents();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    // Pre-warm shaders on hardware GPU
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Start paced render loop
    this.clock.start();
    this.tick();
  }

  private buildOceanAndSky() {
    // Shimmering endless ocean extending past fog horizon with PBR wave displacement
    const waterGeo = new THREE.PlaneGeometry(380, 380, 72, 72);
    waterGeo.rotateX(-Math.PI / 2);

    this.waterMaterial = new THREE.MeshPhysicalMaterial({
      color: ATMOSPHERES.day.waterColor,
      roughness: 0.16,
      metalness: 0.08,
      clearcoat: 0.85,
      clearcoatRoughness: 0.18,
      reflectivity: 0.9,
      transparent: true,
      opacity: 0.92,
    });

    const uniforms = this.waterShaderUniforms;
    this.waterMaterial.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = uniforms.uTime;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
           uniform float uTime;`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           float wave1 = sin(transformed.x * 0.34 + uTime * 1.15) * 0.09;
           float wave2 = cos(transformed.z * 0.28 + uTime * 0.95) * 0.08;
           float wave3 = sin((transformed.x + transformed.z) * 0.18 - uTime * 0.7) * 0.06;
           transformed.y += wave1 + wave2 + wave3;`,
        );
    };

    const ocean = new THREE.Mesh(waterGeo, this.waterMaterial);
    ocean.position.y = -0.68;
    ocean.receiveShadow = true;
    this.ambientGroup.add(ocean);

    // Deep seabed beneath water so shallow water glows naturally
    const seabed = new THREE.Mesh(
      new THREE.CircleGeometry(180, 36),
      new THREE.MeshStandardMaterial({ color: 0x1a4c5e, roughness: 0.96 }),
    );
    seabed.rotation.x = -Math.PI / 2;
    seabed.position.y = -1.65;
    this.ambientGroup.add(seabed);

    // Night stars (Points)
    const starCount = 420;
    const starPositions = new Float32Array(starCount * 3);
    let s = 1091;
    const rand = () => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
    for (let i = 0; i < starCount; i++) {
      const theta = rand() * Math.PI * 2;
      const phi = rand() * Math.PI * 0.42;
      const r = 82 + rand() * 14;
      starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = r * Math.cos(phi) + 6;
      starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    this.starsMaterial = new THREE.PointsMaterial({
      color: 0xf4f7ff,
      size: 0.65,
      transparent: true,
      opacity: 0,
      fog: false,
      depthWrite: false,
    });
    const stars = new THREE.Points(starGeo, this.starsMaterial);
    this.ambientGroup.add(stars);

    // Stylized puffy clouds drifting gently across the sky
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.95,
      metalness: 0.0,
      transparent: true,
      opacity: 0.88,
    });
    const puffGeo = new THREE.SphereGeometry(1, 12, 10);
    for (let i = 0; i < 8; i++) {
      const cloud = new THREE.Group();
      const parts = 3 + (i % 3);
      for (let p = 0; p < parts; p++) {
        const puff = new THREE.Mesh(puffGeo, cloudMat);
        const sx = 1.2 + rand() * 1.1;
        const sy = 0.65 + rand() * 0.45;
        const sz = 1.0 + rand() * 0.8;
        puff.scale.set(sx, sy, sz);
        puff.position.set((p - parts / 2) * 1.35, (rand() - 0.5) * 0.4, (rand() - 0.5) * 0.7);
        cloud.add(puff);
      }
      const radius = 24 + rand() * 24;
      const angle = (i / 8) * Math.PI * 2 + rand() * 0.4;
      const y = 13.5 + rand() * 5.5;
      cloud.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
      this.ambientGroup.add(cloud);
      this.clouds.push({ mesh: cloud, speed: 0.015 + rand() * 0.015, radius, angle, y });
    }

    // Gliding coastal seabirds
    const birdMat = new THREE.MeshStandardMaterial({ color: 0xf6f8fa, roughness: 0.7 });
    const wingGeo = new THREE.BoxGeometry(0.45, 0.03, 0.16);
    wingGeo.translate(0.22, 0, 0);
    for (let i = 0; i < 4; i++) {
      const bird = new THREE.Group();
      const body = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.28, 6), birdMat);
      body.rotation.x = Math.PI / 2;
      const leftWing = new THREE.Mesh(wingGeo, birdMat);
      const rightWing = new THREE.Mesh(wingGeo, birdMat);
      rightWing.scale.x = -1;
      bird.add(body, leftWing, rightWing);
      this.ambientGroup.add(bird);
      this.birds.push({
        mesh: bird,
        leftWing,
        rightWing,
        angle: i * 1.6,
        radius: 10 + i * 2.8,
        y: 6.2 + i * 1.1,
        speed: 0.24 + i * 0.035,
      });
    }
  }

  private buildHighlightRings() {
    const createRing = (color: number, opacity: number) => {
      const outer = TILE_SIZE * 0.48;
      const inner = TILE_SIZE * 0.41;
      const shape = new THREE.Shape();
      shape.moveTo(-outer, -outer);
      shape.lineTo(outer, -outer);
      shape.lineTo(outer, outer);
      shape.lineTo(-outer, outer);
      shape.closePath();

      const hole = new THREE.Path();
      hole.moveTo(-inner, -inner);
      hole.lineTo(inner, -inner);
      hole.lineTo(inner, inner);
      hole.lineTo(-inner, inner);
      hole.closePath();
      shape.holes.push(hole);

      const geo = new THREE.ShapeGeometry(shape);
      geo.rotateX(-Math.PI / 2);
      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.y = 0.045;
      mesh.visible = false;
      mesh.renderOrder = 3;
      return mesh;
    };

    this.hoverRing = createRing(0xfff4c2, 0.85);
    this.selectRing = createRing(0x63e2b7, 0.92);
    this.scene.add(this.hoverRing, this.selectRing);
  }

  private tileSurfaceY(gx: number, gy: number): number {
    if (!this.worldSnapshot) return GROUND_Y;
    const tile = this.worldSnapshot.board[gy]?.[gx];
    if (!tile) return GROUND_Y;
    if (tile.biome === 'water') return -0.18;
    return tile.elevation * TILE_STEP_Y;
  }

  private tileTopSurfaceY(gx: number, gy: number): number {
    const base = this.tileSurfaceY(gx, gy);
    const stack = this.worldSnapshot?.board[gy]?.[gx]?.blocks?.length ?? 0;
    return base + stack * BLOCK_HEIGHT;
  }

  private groundHeightAt(wx: number, wz: number, size: number): number {
    const half = (size - 1) / 2;
    const gxFloat = wx / TILE_SIZE + half;
    const gyFloat = wz / TILE_SIZE + half;
    const rx = Math.round(gxFloat);
    const ry = Math.round(gyFloat);

    // Inside the terraced Minecraft-style open-world tile grid
    if (this.worldSnapshot && rx >= 0 && rx < size && ry >= 0 && ry < size) {
      const tile = this.worldSnapshot.board[ry]?.[rx];
      const base = this.tileSurfaceY(rx, ry);
      // Let residents step naturally onto 1-block-high stairs/platforms without teleporting up tall walls
      if (tile?.blocks && tile.blocks.length === 1) {
        return base + BLOCK_HEIGHT;
      }
      return base;
    }

    const boardSpan = size * TILE_SIZE;
    const plateauRadius = boardSpan * 0.68 + 1.4;
    const dist = Math.hypot(wx, wz);

    // Check if standing on south-east wooden pier (rotated +0.25 rad around Y)
    const angle = Math.atan2(wz, wx);
    const pierAngle = Math.PI / 2 - 0.25;
    let angleDiff = angle - pierAngle;
    while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
    while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
    if (Math.abs(angleDiff) < 0.2 && dist > plateauRadius + 0.4) {
      return -0.28;
    }

    // Sloping sandy beach rim outside the open-world grid
    const t = THREE.MathUtils.clamp((dist - (boardSpan * 0.52)) / 2.2, 0, 1);
    return THREE.MathUtils.lerp(GROUND_Y, -0.24, t);
  }

  private gridToWorld(gx: number, gy: number, size: number, out: THREE.Vector3): THREE.Vector3 {
    const half = (size - 1) / 2;
    const wx = (gx - half) * TILE_SIZE;
    const wz = (gy - half) * TILE_SIZE;
    return out.set(wx, this.groundHeightAt(wx, wz, size), wz);
  }

  /** Rebuild Minecraft-style terraced open-world island terrain & InstancedMesh blocks when size or seed changes. */
  private rebuildIslandTerrain(world: IslandWorldState) {
    const size = world.size;
    this.currentSize = size;
    this.currentTerrainKey = `${world.size}:${world.seed}`;

    // Clear old terrain & tile pads
    this.disposeGroupChildren(this.terrainGroup);
    this.disposeGroupChildren(this.tilePadsGroup);
    this.tileHitInst = null;

    const boardSpan = size * TILE_SIZE;
    const plateauRadius = boardSpan * 0.68 + 1.4;
    const beachRadius = plateauRadius + 4.0;

    // Scale sun shadow frustum & orbit maxDistance to fit 12x12, 16x16, or 24x24 open world cleanly
    const shadowBound = boardSpan * 0.68 + 4;
    this.sunLight.shadow.camera.left = -shadowBound;
    this.sunLight.shadow.camera.right = shadowBound;
    this.sunLight.shadow.camera.top = shadowBound;
    this.sunLight.shadow.camera.bottom = -shadowBound;
    this.sunLight.shadow.camera.far = Math.max(100, boardSpan * 2.4);
    this.sunLight.shadow.camera.updateProjectionMatrix();
    this.controls.maxDistance = Math.max(46, boardSpan * 1.48);

    // 1. Wide sloping coastal sandy beach shelf beneath the voxel-terraced island
    const beachGeo = new THREE.CylinderGeometry(plateauRadius + 1.6, beachRadius, 0.92, 48, 2);
    const bPos = beachGeo.attributes.position;
    for (let i = 0; i < bPos.count; i++) {
      const vx = bPos.getX(i);
      const vy = bPos.getY(i);
      const vz = bPos.getZ(i);
      const angle = Math.atan2(vz, vx);
      const wobble = 1 + Math.sin(angle * 3) * 0.045 + Math.cos(angle * 5 + 0.8) * 0.03;
      bPos.setXYZ(i, vx * wobble, vy, vz * wobble);
    }
    beachGeo.computeVertexNormals();
    const beachMat = new THREE.MeshStandardMaterial({
      map: this.sandTexture,
      roughness: 0.92,
      metalness: 0.0,
    });
    const beachMesh = new THREE.Mesh(beachGeo, beachMat);
    beachMesh.position.y = -0.68;
    beachMesh.receiveShadow = true;
    this.terrainGroup.add(beachMesh);

    // 2. Translucent shoreline foam ring
    const foamGeo = new THREE.RingGeometry(beachRadius - 0.6, beachRadius + 0.95, 56);
    foamGeo.rotateX(-Math.PI / 2);
    const foamMat = new THREE.MeshBasicMaterial({
      color: 0xeaf8fb,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    });
    const foamMesh = new THREE.Mesh(foamGeo, foamMat);
    foamMesh.position.y = -0.6;
    this.terrainGroup.add(foamMesh);

    // 3. Charming wooden pier/jetty on the south-east shore
    const jetty = new THREE.Group();
    const jettyZ = beachRadius - 1.3;
    const deckPlankGeo = new THREE.BoxGeometry(1.75, 0.09, 0.36);
    for (let i = 0; i < 9; i++) {
      const plank = new THREE.Mesh(deckPlankGeo, i % 2 === 0 ? this.palette.woodPlank : this.palette.woodDark);
      plank.position.set(0, -0.34, jettyZ + i * 0.4);
      plank.castShadow = true;
      plank.receiveShadow = true;
      jetty.add(plank);
    }
    const pilingGeo = new THREE.CylinderGeometry(0.11, 0.13, 1.5, 8);
    for (const px of [-0.74, 0.74]) {
      for (const pz of [jettyZ + 0.4, jettyZ + 1.6, jettyZ + 2.8]) {
        const post = new THREE.Mesh(pilingGeo, this.palette.bark);
        post.position.set(px, -0.82, pz);
        post.castShadow = true;
        jetty.add(post);
      }
    }
    jetty.rotation.y = 0.25;
    this.terrainGroup.add(jetty);

    // 4. Distant scenic rocky islets pushed cleanly past the open-world shoreline
    const isletDist = beachRadius + 18;
    const isletConfigs: Array<[number, number, number, number]> = [
      [-isletDist * 0.85, -isletDist * 0.72, 6.2, 2.8],
      [isletDist * 0.92, -isletDist * 0.62, 5.4, 2.3],
      [isletDist * 0.82, isletDist * 0.74, 4.8, 1.9],
      [-isletDist * 0.94, isletDist * 0.58, 7.0, 3.2],
    ];
    const rockIsletGeo = new THREE.DodecahedronGeometry(1, 1);
    const isletCapMat = new THREE.MeshStandardMaterial({
      map: this.grassTexture,
      color: 0x8eb86d,
      roughness: 0.9,
    });
    for (const [ix, iz, rx, ry] of isletConfigs) {
      const islet = new THREE.Mesh(rockIsletGeo, this.palette.stoneDark);
      islet.scale.set(rx, ry, rx * 0.85);
      islet.position.set(ix, -0.4, iz);
      islet.rotation.y = ix * 0.3;
      this.terrainGroup.add(islet);

      const cap = new THREE.Mesh(new THREE.CylinderGeometry(rx * 0.55, rx * 0.78, 0.5, 9), isletCapMat);
      cap.position.set(ix, ry * 0.55 - 0.4, iz);
      this.terrainGroup.add(cap);
    }

    // 5. Instanced coastal boulders along outer sandy beach rim
    let seed = 8821 + world.seed * 17 + size * 31;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    const rockCount = Math.min(48, Math.round(size * 2.2));
    const rockInst = new THREE.InstancedMesh(
      new THREE.DodecahedronGeometry(0.48, 0),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 }),
      rockCount,
    );
    rockInst.castShadow = true;
    rockInst.receiveShadow = true;
    for (let i = 0; i < rockCount; i++) {
      const angle = (i / rockCount) * Math.PI * 2 + rand() * 0.16;
      const dist = plateauRadius + 1.2 + rand() * 2.3;
      const sx = 0.75 + rand() * 0.95;
      const sy = 0.45 + rand() * 0.55;
      const sz = 0.75 + rand() * 0.85;
      _dummy.position.set(Math.cos(angle) * dist, -0.38 + sy * 0.12, Math.sin(angle) * dist);
      _dummy.rotation.set(rand() * 2, rand() * 3, rand() * 2);
      _dummy.scale.set(sx, sy, sz);
      _dummy.updateMatrix();
      rockInst.setMatrixAt(i, _dummy.matrix);
      _colorA.setHSL(0.11 + rand() * 0.04, 0.08, 0.46 + rand() * 0.14);
      rockInst.setColorAt(i, _colorA);
    }
    rockInst.instanceMatrix.needsUpdate = true;
    if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
    rockInst.computeBoundingSphere();
    this.terrainGroup.add(rockInst);

    // 6. HIGH-PERFORMANCE MINECRAFT-STYLE TERRACED OPEN-WORLD VOXEL BLOCKS (InstancedMesh!)
    const totalTiles = size * size;
    const half = (size - 1) / 2;

    // Vertical earthen/sand/stone block columns underneath every tile
    const baseGeo = new THREE.BoxGeometry(TILE_SIZE - 0.02, 1.0, TILE_SIZE - 0.02);
    const baseMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.93,
      metalness: 0.0,
    });
    const baseInst = new THREE.InstancedMesh(baseGeo, baseMat, totalTiles);
    baseInst.castShadow = true;
    baseInst.receiveShadow = true;

    // Crisp top turf / sand / highland stone cap slab (ALSO acts as our O(1) layer-1 raycast target!)
    const capGeo = new THREE.BoxGeometry(TILE_SIZE - 0.01, 0.14, TILE_SIZE - 0.01);
    const capMat = new THREE.MeshStandardMaterial({
      map: this.grassTexture,
      color: 0xffffff,
      roughness: 0.88,
      metalness: 0.0,
    });
    const capInst = new THREE.InstancedMesh(capGeo, capMat, totalTiles);
    capInst.receiveShadow = true;
    capInst.castShadow = false;
    capInst.layers.enable(1); // Visible on layer 0 AND raycastable on layer 1!

    // Translucent shimmering water blocks for inland ponds
    const pondTiles: Array<{ wx: number; wz: number }> = [];

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const idx = y * size + x;
        const tile = world.board[y][x];
        const wx = (x - half) * TILE_SIZE;
        const wz = (y - half) * TILE_SIZE;
        const checker = (x + y) % 2 === 0 ? 0.018 : -0.018;

        if (tile.biome === 'water') {
          // Recessed sandy pond bed beneath translucent water surface
          const bedTopY = -0.52;
          const baseH = 0.55;
          _dummy.position.set(wx, bedTopY - baseH * 0.5, wz);
          _dummy.rotation.set(0, 0, 0);
          _dummy.scale.set(1, baseH, 1);
          _dummy.updateMatrix();
          baseInst.setMatrixAt(idx, _dummy.matrix);
          _colorA.setHex(0x887f64);
          baseInst.setColorAt(idx, _colorA);

          // Cap acts as thin clickable pond-surface plane at y = -0.18
          _dummy.position.set(wx, -0.25, wz);
          _dummy.scale.set(1, 0.4, 1);
          _dummy.updateMatrix();
          capInst.setMatrixAt(idx, _dummy.matrix);
          _colorB.setHex(0x3a9eb3);
          capInst.setColorAt(idx, _colorB);

          pondTiles.push({ wx, wz });
        } else {
          const topY = tile.elevation * TILE_STEP_Y;
          const bottomY = -0.78;
          const colHeight = Math.max(0.2, topY - 0.11 - bottomY);

          _dummy.position.set(wx, bottomY + colHeight * 0.5, wz);
          _dummy.rotation.set(0, 0, 0);
          _dummy.scale.set(1, colHeight, 1);
          _dummy.updateMatrix();
          baseInst.setMatrixAt(idx, _dummy.matrix);

          if (tile.biome === 'sand') {
            _colorA.setHSL(0.11, 0.34, 0.62 + checker * 0.5);
          } else if (tile.biome === 'hill') {
            _colorA.setHSL(0.08, 0.14, 0.42 + checker * 0.5);
          } else {
            _colorA.setHSL(0.075, 0.34, 0.34 + checker * 0.5);
          }
          baseInst.setColorAt(idx, _colorA);

          _dummy.position.set(wx, topY - 0.07, wz);
          _dummy.scale.set(1, 1, 1);
          _dummy.updateMatrix();
          capInst.setMatrixAt(idx, _dummy.matrix);

          if (tile.biome === 'sand') {
            _colorB.setHSL(0.115, 0.42, 0.72 + checker);
          } else if (tile.biome === 'forest') {
            _colorB.setHSL(0.32, 0.38, 0.46 + checker);
          } else if (tile.biome === 'hill') {
            _colorB.setHSL(0.25, 0.34, 0.56 + checker);
          } else {
            _colorB.setHSL(0.27, 0.42, 0.58 + checker);
          }
          capInst.setColorAt(idx, _colorB);
        }
      }
    }

    baseInst.instanceMatrix.needsUpdate = true;
    if (baseInst.instanceColor) baseInst.instanceColor.needsUpdate = true;
    baseInst.computeBoundingSphere();

    capInst.instanceMatrix.needsUpdate = true;
    if (capInst.instanceColor) capInst.instanceColor.needsUpdate = true;
    capInst.computeBoundingSphere();

    this.tileHitInst = capInst;
    this.tilePadsGroup.add(baseInst, capInst);

    if (pondTiles.length > 0) {
      const pondGeo = new THREE.BoxGeometry(TILE_SIZE, 0.24, TILE_SIZE);
      const pondMat = new THREE.MeshPhysicalMaterial({
        color: 0x3eb6cb,
        roughness: 0.12,
        metalness: 0.04,
        transparent: true,
        opacity: 0.74,
        clearcoat: 0.9,
      });
      const pondInst = new THREE.InstancedMesh(pondGeo, pondMat, pondTiles.length);
      pondTiles.forEach((p, i) => {
        _dummy.position.set(p.wx, -0.3, p.wz);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        pondInst.setMatrixAt(i, _dummy.matrix);
      });
      pondInst.instanceMatrix.needsUpdate = true;
      pondInst.computeBoundingSphere();
      this.tilePadsGroup.add(pondInst);
    }

    // Adjust camera framing smoothly for the open-world size
    this.applyCameraPreset(this.cameraPreset, false);
  }

  /** Rebuild Minecraft-style stacked 3D voxel blocks using at most 5 pooled InstancedMeshes. */
  private syncVoxelBlocks(world: IslandWorldState) {
    const sigParts: string[] = [`${world.size}:${world.seed}`];
    for (let y = 0; y < world.size; y++) {
      for (let x = 0; x < world.size; x++) {
        const blocks = world.board[y][x].blocks;
        if (blocks && blocks.length > 0) {
          sigParts.push(`${x},${y}:${blocks.join('')}`);
        }
      }
    }
    const signature = sigParts.join('|');
    if (signature === this.lastVoxelSignature) return;
    this.lastVoxelSignature = signature;

    this.disposeGroupChildren(this.voxelBlocksGroup);
    this.voxelHitEntries = [];

    const buckets: Record<
      VoxelBlockKind,
      Array<{ x: number; y: number; k: number; wx: number; wy: number; wz: number }>
    > = {
      oak: [],
      cobble: [],
      moss: [],
      brick: [],
      glow: [],
    };

    const half = (world.size - 1) / 2;
    for (let y = 0; y < world.size; y++) {
      for (let x = 0; x < world.size; x++) {
        const tile = world.board[y][x];
        if (!tile.blocks || tile.blocks.length === 0) continue;
        const wx = (x - half) * TILE_SIZE;
        const wz = (y - half) * TILE_SIZE;
        const baseY = tile.biome === 'water' ? -0.18 : tile.elevation * TILE_STEP_Y;
        for (let k = 0; k < tile.blocks.length; k++) {
          const kind = tile.blocks[k];
          buckets[kind].push({
            x,
            y,
            k,
            wx,
            wy: baseY + (k + 0.5) * BLOCK_HEIGHT,
            wz,
          });
        }
      }
    }

    const kinds: VoxelBlockKind[] = ['oak', 'cobble', 'moss', 'brick', 'glow'];
    for (const kind of kinds) {
      const items = buckets[kind];
      if (items.length === 0) continue;

      const geo = new THREE.BoxGeometry(TILE_SIZE - 0.06, BLOCK_HEIGHT, TILE_SIZE - 0.06);
      const inst = new THREE.InstancedMesh(geo, this.voxelMaterials[kind], items.length);
      inst.castShadow = true;
      inst.receiveShadow = true;
      inst.layers.enable(1); // Allow clicking directly on tall block stacks!

      const coords: Array<{ x: number; y: number }> = [];
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        _dummy.position.set(it.wx, it.wy, it.wz);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        inst.setMatrixAt(i, _dummy.matrix);

        // Subtle deterministic tint variation so stacked blocks look crisp & tactile
        const jitter = (((it.x * 13 + it.y * 29 + it.k * 7) % 5) - 2) * 0.018;
        if (kind === 'oak') {
          _colorA.setHSL(0.082, 0.48, 0.58 + jitter);
        } else if (kind === 'cobble') {
          _colorA.setHSL(0.54, 0.06, 0.68 + jitter);
        } else if (kind === 'moss') {
          _colorA.setHSL(0.31, 0.42, 0.48 + jitter);
        } else if (kind === 'brick') {
          _colorA.setHSL(0.036, 0.52, 0.47 + jitter);
        } else {
          _colorA.setHSL(0.12, 0.92, 0.8 + jitter * 0.4);
        }
        inst.setColorAt(i, _colorA);
        coords.push({ x: it.x, y: it.y });
      }

      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.computeBoundingSphere();
      this.voxelBlocksGroup.add(inst);
      this.voxelHitEntries.push({ mesh: inst, coords });
    }

    if (this.hoveredTile) {
      this.hoverRing.position.y = this.tileTopSurfaceY(this.hoveredTile.x, this.hoveredTile.y) + 0.042;
    }
  }

  /** Synchronize the 3D world with the latest React simulation state. */
  public syncWorld(world: IslandWorldState) {
    this.worldSnapshot = world;

    const terrainKey = `${world.size}:${world.seed}`;
    if (this.currentTerrainKey !== terrainKey) {
      this.rebuildIslandTerrain(world);
    }

    // 0. Sync stackable Minecraft-style 3D voxel blocks
    this.syncVoxelBlocks(world);

    // 1. Diff tile props & structures
    const activeKeys = new Set<string>();
    for (let y = 0; y < world.size; y++) {
      for (let x = 0; x < world.size; x++) {
        const tile = world.board[y][x];
        const key = `${x},${y}`;
        const signature = `${tile.structure}|${tile.item}|${tile.text}`;
        if (!tile.structure && !tile.item) {
          const existing = this.tileVisuals.get(key);
          if (existing) {
            this.removeTileVisual(existing);
            this.tileVisuals.delete(key);
          }
          continue;
        }
        activeKeys.add(key);
        const existing = this.tileVisuals.get(key);
        if (existing && existing.signature === signature) {
          continue;
        }
        if (existing) {
          this.removeTileVisual(existing);
        }

        // Build new composite 3D prop/structure
        const record = this.createTileVisual(key, signature, x, y, world.size, tile);
        if (record) {
          this.tileVisuals.set(key, record);
          this.tileContentGroup.add(record.mesh);
        }
      }
    }

    for (const [key, rec] of this.tileVisuals.entries()) {
      if (!activeKeys.has(key)) {
        this.removeTileVisual(rec);
        this.tileVisuals.delete(key);
      }
    }

    // 2. Sync residents & initiate smooth free-roaming transitions + activity states
    for (let i = 0; i < world.actors.length; i++) {
      const actor = world.actors[i];
      let anim = this.residentAnims.get(actor.name);
      this.gridToWorld(actor.x, actor.y, world.size, _vec3A);

      // Slight organic separation if two residents stand on nearly the exact same spot
      const veryClosePeers = world.actors.filter(
        (a) => Math.hypot(a.x - actor.x, a.y - actor.y) < 0.25,
      );
      if (veryClosePeers.length > 1) {
        const peerIndex = veryClosePeers.findIndex((a) => a.name === actor.name);
        const offsetAngle = (peerIndex / veryClosePeers.length) * Math.PI * 2 + 0.5;
        _vec3A.x += Math.cos(offsetAngle) * 0.44;
        _vec3A.z += Math.sin(offsetAngle) * 0.44;
      }

      if (!anim) {
        const rig = createResidentModel(actor.name, this.palette);
        rig.root.position.copy(_vec3A);
        rig.root.rotation.y = actor.facing;

        const hitBox = new THREE.Mesh(
          new THREE.CylinderGeometry(0.45, 0.45, 1.4, 8),
          new THREE.MeshBasicMaterial({ visible: false }),
        );
        hitBox.position.y = 0.7;
        hitBox.layers.set(1);
        hitBox.userData = { kind: 'resident', name: actor.name };
        rig.root.add(hitBox);
        this.residentHitMeshes.push(hitBox);

        this.residentsGroup.add(rig.root);
        anim = {
          rig,
          currentPos: _vec3A.clone(),
          targetPos: _vec3A.clone(),
          startPos: _vec3A.clone(),
          moveT: 1,
          moveSpeed: 1.6,
          currentFacing: actor.facing,
          targetFacing: actor.facing,
          phaseOffset: i * 2.1,
          activity: actor.activity,
          activityUntil: actor.activityUntil,
        };
        this.residentAnims.set(actor.name, anim);
      } else {
        const dist = anim.targetPos.distanceTo(_vec3A);
        if (dist > 0.08) {
          anim.startPos.copy(anim.currentPos);
          anim.targetPos.copy(_vec3A);
          anim.moveT = 0;
          const baseSpeed = actor.activity === 'sprint' ? 4.4 : 2.55;
          anim.moveSpeed = Math.max(0.55, Math.min(2.6, baseSpeed / Math.max(dist, 0.8)));
          anim.targetFacing = Math.atan2(
            anim.targetPos.x - anim.startPos.x,
            anim.targetPos.z - anim.startPos.z,
          );
        } else {
          anim.targetFacing = actor.facing;
        }
        anim.activity = actor.activity;
        anim.activityUntil = actor.activityUntil;
      }

      // Show/hide carried wood & stone badges on resident backpack
      anim.rig.woodBadge.visible = actor.bag.wood > 0;
      anim.rig.stoneBadge.visible = actor.bag.stone > 0;
    }

    this.updateSelectionRing();
  }

  private createTileVisual(
    key: string,
    signature: string,
    x: number,
    y: number,
    size: number,
    tile: IslandWorldState['board'][number][number],
  ): TileVisualRecord | null {
    let mesh: THREE.Group | null = null;
    let dynamicTexture: THREE.CanvasTexture | undefined;
    let flameOuter: THREE.Mesh | undefined;
    let flameInner: THREE.Mesh | undefined;
    let pointLight: THREE.PointLight | undefined;
    let baseLightIntensity: number | undefined;

    if (tile.structure === 'path') {
      mesh = createPathTileModel(this.palette, tile.variant);
    } else if (tile.structure === 'bench') {
      mesh = createBenchModel(this.palette, tile.variant);
    } else if (tile.structure === 'sign') {
      const created = createSignpostModel(tile.text, this.palette, this.maxAnisotropy);
      mesh = created.group;
      dynamicTexture = created.dynamicTexture;
    } else if (tile.structure === 'campfire') {
      const created = createCampfireModel(this.palette);
      mesh = created.group;
      flameOuter = created.flameOuter;
      flameInner = created.flameInner;
      pointLight = created.light;
      baseLightIntensity = 1.4;
    } else if (tile.structure === 'lantern') {
      const created = createLanternModel(this.palette);
      mesh = created.group;
      pointLight = created.light;
      baseLightIntensity = 1.25;
    } else if (tile.structure === 'tree') {
      mesh = createTreeModel(this.palette, tile.variant);
    } else if (tile.structure === 'shelter') {
      mesh = createShelterModel(this.palette);
    } else if (tile.structure === 'flowerbed') {
      mesh = createFlowerbedModel(this.palette, tile.variant);
    } else if (tile.structure === 'cairn') {
      mesh = createCairnModel(this.palette, tile.variant);
    } else if (tile.structure === 'well') {
      mesh = createWellModel(this.palette);
    } else if (tile.item === 'wood') {
      mesh = createWoodPileModel(this.palette);
    } else if (tile.item === 'stone') {
      mesh = createStoneClusterModel(this.palette);
    }

    if (!mesh) return null;

    this.gridToWorld(x, y, size, _vec3B);
    mesh.position.copy(_vec3B);
    mesh.scale.setScalar(0.01);

    return {
      key,
      signature,
      mesh,
      bornAt: performance.now(),
      dynamicTexture,
      flameOuter,
      flameInner,
      pointLight,
      baseLightIntensity,
    };
  }

  private removeTileVisual(rec: TileVisualRecord) {
    this.tileContentGroup.remove(rec.mesh);
    if (rec.dynamicTexture) {
      rec.dynamicTexture.dispose();
    }
    rec.mesh.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const m = child as THREE.Mesh;
        m.geometry?.dispose();
      }
    });
  }

  public setTimeOfDay(tod: TimeOfDay) {
    this.timeOfDay = tod;
  }

  public setSelectedTarget(target: SelectedTarget | null) {
    this.selectedTarget = target;
    this.updateSelectionRing();
  }

  private updateSelectionRing() {
    if (!this.selectedTarget || !this.worldSnapshot) {
      this.selectRing.visible = false;
      return;
    }
    let tx = this.selectedTarget.x;
    let ty = this.selectedTarget.y;
    if (this.selectedTarget.kind === 'resident' && this.selectedTarget.residentName) {
      const actor = this.worldSnapshot.actors.find((a) => a.name === this.selectedTarget?.residentName);
      if (actor) {
        tx = actor.x;
        ty = actor.y;
      }
    }
    this.gridToWorld(tx, ty, this.worldSnapshot.size, _vec3A);
    const ringY =
      this.selectedTarget.kind === 'tile'
        ? this.tileTopSurfaceY(Math.round(tx), Math.round(ty)) + 0.048
        : _vec3A.y + 0.048;
    this.selectRing.position.set(_vec3A.x, ringY, _vec3A.z);
    this.selectRing.visible = true;
  }

  public setCameraPreset(preset: CameraPreset, followResident?: ResidentName) {
    this.cameraPreset = preset;
    if (followResident) {
      this.followTarget = followResident;
    }
    this.applyCameraPreset(preset, true);
  }

  private applyCameraPreset(preset: CameraPreset, animate: boolean) {
    const scale = this.currentSize >= 24 ? 1.55 : this.currentSize >= 16 ? 1.2 : 1.0;

    if (preset === 'overview') {
      this.desiredCamPos.set(17.5 * scale, 14.5 * scale, 18.8 * scale);
      this.desiredTarget.set(0, 0.5, 0);
    } else if (preset === 'isometric') {
      this.desiredCamPos.set(20.5 * scale, 21.0 * scale, 20.5 * scale);
      this.desiredTarget.set(0, 0.35, 0);
    } else if (preset === 'close') {
      this.desiredCamPos.set(7.2, 4.6, 8.8);
      this.desiredTarget.set(0, 0.85, 0);
    } else if (preset === 'follow') {
      const anim = this.residentAnims.get(this.followTarget);
      if (anim) {
        this.desiredTarget.set(anim.currentPos.x, anim.currentPos.y + 0.9, anim.currentPos.z);
        this.desiredCamPos.set(anim.currentPos.x + 5.2, anim.currentPos.y + 4.4, anim.currentPos.z + 6.0);
      }
    }

    if (animate) {
      this.cameraTransitionActive = true;
    } else {
      this.camera.position.copy(this.desiredCamPos);
      this.controls.target.copy(this.desiredTarget);
      this.controls.update();
    }
  }

  private bindEvents() {
    const dom = this.renderer.domElement;
    dom.addEventListener('pointermove', this.onPointerMove);
    dom.addEventListener('pointerdown', this.onPointerDown);
    dom.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('pointerleave', this.onPointerLeave);
    dom.addEventListener('webglcontextlost', this.onContextLost);
    dom.addEventListener('webglcontextrestored', this.onContextRestored);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
  }

  private onKeyDown = (e: KeyboardEvent) => {
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
      return;
    }
    const key = e.key.toLowerCase();
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) {
      this.pressedKeys.add(key);
      this.cameraTransitionActive = false;
      if (this.cameraPreset === 'follow') {
        this.cameraPreset = 'overview';
      }
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.pressedKeys.delete(e.key.toLowerCase());
  };

  private updatePointer(e: PointerEvent) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private raycastTile(): { x: number; y: number } | null {
    if (!this.tileHitInst || this.currentSize <= 0) return null;

    let bestDist = Infinity;
    let bestTile: { x: number; y: number } | null = null;

    // Check stacked voxel blocks first so clicking tall towers hits the exact stack
    for (const entry of this.voxelHitEntries) {
      const hits = this.raycaster.intersectObject(entry.mesh, false);
      if (hits.length > 0 && typeof hits[0].instanceId === 'number' && hits[0].distance < bestDist) {
        const coord = entry.coords[hits[0].instanceId];
        if (coord) {
          bestDist = hits[0].distance;
          bestTile = coord;
        }
      }
    }

    const terrainHits = this.raycaster.intersectObject(this.tileHitInst, false);
    if (
      terrainHits.length > 0 &&
      typeof terrainHits[0].instanceId === 'number' &&
      terrainHits[0].distance < bestDist
    ) {
      const id = terrainHits[0].instanceId;
      bestTile = {
        x: id % this.currentSize,
        y: Math.floor(id / this.currentSize),
      };
    }

    return bestTile;
  }

  private onPointerMove = (e: PointerEvent) => {
    const now = performance.now();
    if (now - this.lastHoverRaycast < 45) return;
    this.lastHoverRaycast = now;

    this.updatePointer(e);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hitTile = this.raycastTile();

    if (hitTile) {
      const { x, y } = hitTile;
      if (!this.hoveredTile || this.hoveredTile.x !== x || this.hoveredTile.y !== y) {
        this.hoveredTile = { x, y };
        this.gridToWorld(x, y, this.currentSize, _vec3A);
        this.hoverRing.position.set(_vec3A.x, this.tileTopSurfaceY(x, y) + 0.042, _vec3A.z);
        this.hoverRing.visible = true;
        this.renderer.domElement.style.cursor = 'pointer';
        this.callbacks.onTileHover({ x, y });
      }
    } else if (this.hoveredTile) {
      this.hoveredTile = null;
      this.hoverRing.visible = false;
      this.renderer.domElement.style.cursor = 'grab';
      this.callbacks.onTileHover(null);
    }
  };

  private onPointerLeave = () => {
    this.hoveredTile = null;
    this.hoverRing.visible = false;
    this.callbacks.onTileHover(null);
  };

  private onPointerDown = (e: PointerEvent) => {
    this.pointerDownPos.set(e.clientX, e.clientY);
  };

  private onPointerUp = (e: PointerEvent) => {
    if (e.button !== 0) return;
    const dx = e.clientX - this.pointerDownPos.x;
    const dy = e.clientY - this.pointerDownPos.y;
    if (dx * dx + dy * dy > 36) return; // Ignore orbit drags

    this.updatePointer(e);
    this.raycaster.setFromCamera(this.pointer, this.camera);

    // Check residents first if clicking directly on them
    const resHits = this.raycaster.intersectObjects(this.residentHitMeshes, false);
    if (resHits.length > 0 && this.worldSnapshot) {
      const name = resHits[0].object.userData.name as ResidentName;
      const actor = this.worldSnapshot.actors.find((a) => a.name === name);
      if (actor) {
        this.callbacks.onResidentClick(name, Math.round(actor.x), Math.round(actor.y));
        return;
      }
    }

    // Otherwise check open-world tile via O(1) InstancedMesh instanceId
    const hitTile = this.raycastTile();
    if (hitTile) {
      this.callbacks.onTileClick(hitTile.x, hitTile.y);
    }
  };

  private onContextLost = (e: Event) => {
    e.preventDefault();
    this.callbacks.onContextLost(true);
  };

  private onContextRestored = () => {
    this.callbacks.onContextLost(false);
  };

  private handleResize() {
    if (this.disposed) return;
    const width = Math.max(this.container.clientWidth, 1);
    const height = Math.max(this.container.clientHeight, 1);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  /** Wait for GPU commands to finish on software WebGL (SwiftShader/llvmpipe) before scheduling next tick. */
  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = () => {
    if (this.disposed) return;

    const dt = Math.min(this.clock.getDelta(), 0.08);
    const elapsed = this.clock.getElapsedTime();
    const now = performance.now();

    // 1. Update ocean wave shader uniform
    this.waterShaderUniforms.uTime.value = elapsed;

    // 2. Smooth exponential damping of atmosphere (sun, sky, fog, water, stars)
    const atmo = ATMOSPHERES[this.timeOfDay];
    const atmoFactor = 1 - Math.exp(-3.5 * dt);

    _colorA.setHex(atmo.sky);
    (this.scene.background as THREE.Color).lerp(_colorA, atmoFactor);
    _colorB.setHex(atmo.fog);
    this.fog.color.lerp(_colorB, atmoFactor);
    this.fog.density = THREE.MathUtils.damp(this.fog.density, atmo.fogDensity, 3.5, dt);

    _colorA.setHex(atmo.sunColor);
    this.sunLight.color.lerp(_colorA, atmoFactor);
    this.sunLight.intensity = THREE.MathUtils.damp(this.sunLight.intensity, atmo.sunIntensity, 3.5, dt);
    _vec3A.set(...atmo.sunPos);
    this.sunLight.position.lerp(_vec3A, atmoFactor);

    _colorA.setHex(atmo.hemiSky);
    this.hemiLight.color.lerp(_colorA, atmoFactor);
    _colorB.setHex(atmo.hemiGround);
    this.hemiLight.groundColor.lerp(_colorB, atmoFactor);
    this.hemiLight.intensity = THREE.MathUtils.damp(this.hemiLight.intensity, atmo.hemiIntensity, 3.5, dt);

    _colorA.setHex(atmo.rimColor);
    this.rimLight.color.lerp(_colorA, atmoFactor);
    this.rimLight.intensity = THREE.MathUtils.damp(this.rimLight.intensity, atmo.rimIntensity, 3.5, dt);

    _colorA.setHex(atmo.waterColor);
    this.waterMaterial.color.lerp(_colorA, atmoFactor);
    this.starsMaterial.opacity = THREE.MathUtils.damp(
      this.starsMaterial.opacity,
      atmo.starsOpacity,
      2.6,
      dt,
    );
    this.renderer.toneMappingExposure = THREE.MathUtils.damp(
      this.renderer.toneMappingExposure,
      atmo.exposure,
      3.0,
      dt,
    );
    this.voxelMaterials.glow.emissiveIntensity = THREE.MathUtils.damp(
      this.voxelMaterials.glow.emissiveIntensity,
      0.55 + atmo.fireLightScale * 0.55,
      4.0,
      dt,
    );

    // 3. Animate tile pop-in springs & campfire flicker / lantern glow
    for (const rec of this.tileVisuals.values()) {
      const ageSec = (now - rec.bornAt) / 1000;
      if (ageSec < 0.45) {
        const t = Math.min(1, ageSec / 0.36);
        const overshoot = 1 + Math.sin(t * Math.PI) * 0.14 * (1 - t);
        const eased = 1 - Math.pow(1 - t, 3);
        rec.mesh.scale.setScalar(Math.max(0.01, eased * overshoot));
      } else if (rec.mesh.scale.x !== 1) {
        rec.mesh.scale.setScalar(1);
      }

      if (rec.flameOuter && rec.flameInner) {
        const flicker = Math.sin(elapsed * 11 + rec.mesh.position.x) * 0.12;
        rec.flameOuter.scale.set(1 + flicker * 0.5, 1 + flicker, 1 - flicker * 0.4);
        rec.flameInner.scale.set(1 - flicker * 0.3, 1 + flicker * 1.3, 1 + flicker * 0.3);
      }
      if (rec.pointLight && rec.baseLightIntensity !== undefined) {
        const flicker = rec.flameOuter ? Math.sin(elapsed * 13 + rec.mesh.position.z) * 0.18 : 0;
        const targetInt = (rec.baseLightIntensity + flicker) * atmo.fireLightScale;
        rec.pointLight.intensity = THREE.MathUtils.damp(rec.pointLight.intensity, targetInt, 8, dt);
      }
    }

    // 4. Animate expressive free-roaming residents (walk, sprint, sit, warm, dance, wave, fish, build, chat)
    const wallNow = Date.now();
    for (const anim of this.residentAnims.values()) {
      const isMoving = anim.moveT < 1;
      const act = anim.activity;
      const rig = anim.rig;

      // Toggle contextual hand props
      rig.fishingRod.visible = !isMoving && act === 'fish';
      rig.mallet.visible = !isMoving && act === 'build' && wallNow < anim.activityUntil;

      if (isMoving) {
        anim.moveT = Math.min(1, anim.moveT + dt * anim.moveSpeed);
        const smoothT = anim.moveT * anim.moveT * (3 - 2 * anim.moveT);
        anim.currentPos.lerpVectors(anim.startPos, anim.targetPos, smoothT);
        const groundY = this.groundHeightAt(anim.currentPos.x, anim.currentPos.z, this.currentSize);
        const isSprint = act === 'sprint';
        const hopAmp = isSprint ? 0.28 : 0.16;
        const stepFreq = isSprint ? 16 : 11;
        const hop = Math.abs(Math.sin(elapsed * stepFreq + anim.phaseOffset)) * hopAmp;

        rig.root.position.set(anim.currentPos.x, groundY + hop, anim.currentPos.z);
        rig.bodyGroup.position.y = THREE.MathUtils.damp(rig.bodyGroup.position.y, 0, 10, dt);
        rig.bodyGroup.rotation.x = THREE.MathUtils.damp(
          rig.bodyGroup.rotation.x,
          isSprint ? 0.16 : 0.05,
          10,
          dt,
        );
        rig.bodyGroup.rotation.y = THREE.MathUtils.damp(rig.bodyGroup.rotation.y, 0, 10, dt);

        const stride = Math.sin(elapsed * stepFreq + anim.phaseOffset) * (isSprint ? 0.85 : 0.62);
        rig.leftLeg.rotation.x = stride;
        rig.rightLeg.rotation.x = -stride;
        rig.leftArm.rotation.x = -stride * 0.75;
        rig.rightArm.rotation.x = stride * 0.75;
        rig.leftArm.rotation.z = THREE.MathUtils.damp(rig.leftArm.rotation.z, 0, 10, dt);
        rig.rightArm.rotation.z = THREE.MathUtils.damp(rig.rightArm.rotation.z, 0, 10, dt);
      } else {
        const groundY = this.groundHeightAt(anim.currentPos.x, anim.currentPos.z, this.currentSize);
        rig.root.position.set(anim.currentPos.x, groundY, anim.currentPos.z);
        rig.bodyGroup.rotation.x = THREE.MathUtils.damp(rig.bodyGroup.rotation.x, 0, 8, dt);

        if (act === 'sit') {
          // Relaxed seated pose on bench with dangling feet
          rig.bodyGroup.position.y = THREE.MathUtils.damp(rig.bodyGroup.position.y, 0.16, 8, dt);
          rig.bodyGroup.rotation.y = THREE.MathUtils.damp(rig.bodyGroup.rotation.y, 0, 8, dt);
          rig.leftLeg.rotation.x = THREE.MathUtils.damp(
            rig.leftLeg.rotation.x,
            -1.25 + Math.sin(elapsed * 2.2 + anim.phaseOffset) * 0.14,
            8,
            dt,
          );
          rig.rightLeg.rotation.x = THREE.MathUtils.damp(
            rig.rightLeg.rotation.x,
            -1.25 - Math.sin(elapsed * 2.2 + anim.phaseOffset) * 0.14,
            8,
            dt,
          );
          rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, -0.35, 8, dt);
          rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, -0.35, 8, dt);
          rig.leftArm.rotation.z = THREE.MathUtils.damp(rig.leftArm.rotation.z, 0.1, 8, dt);
          rig.rightArm.rotation.z = THREE.MathUtils.damp(rig.rightArm.rotation.z, -0.1, 8, dt);
          rig.headGroup.rotation.y = Math.sin(elapsed * 0.7 + anim.phaseOffset) * 0.32;
        } else if (act === 'dance') {
          // Joyful bounce + rhythmic spin + raised swaying arms
          const bounce = Math.abs(Math.sin(elapsed * 7.5 + anim.phaseOffset)) * 0.24;
          rig.bodyGroup.position.y = bounce;
          rig.bodyGroup.rotation.y = Math.sin(elapsed * 3.8 + anim.phaseOffset) * 0.85;
          rig.leftArm.rotation.x = -2.35 + Math.sin(elapsed * 7.5 + anim.phaseOffset) * 0.35;
          rig.rightArm.rotation.x = -2.35 - Math.sin(elapsed * 7.5 + anim.phaseOffset) * 0.35;
          rig.leftArm.rotation.z = 0.35;
          rig.rightArm.rotation.z = -0.35;
          rig.leftLeg.rotation.x = Math.sin(elapsed * 7.5 + anim.phaseOffset) * 0.35;
          rig.rightLeg.rotation.x = -Math.sin(elapsed * 7.5 + anim.phaseOffset) * 0.35;
          rig.headGroup.rotation.y = Math.sin(elapsed * 5.0) * 0.25;
        } else if (act === 'wave') {
          rig.bodyGroup.position.y = Math.abs(Math.sin(elapsed * 4.5 + anim.phaseOffset)) * 0.06;
          rig.bodyGroup.rotation.y = THREE.MathUtils.damp(rig.bodyGroup.rotation.y, 0, 8, dt);
          rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, 0, 10, dt);
          rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, 0, 10, dt);
          rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, 0, 8, dt);
          rig.leftArm.rotation.z = THREE.MathUtils.damp(rig.leftArm.rotation.z, 0, 8, dt);
          rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, -2.55, 10, dt);
          rig.rightArm.rotation.z = -0.3 + Math.sin(elapsed * 11) * 0.35;
          rig.headGroup.rotation.y = Math.sin(elapsed * 3.0) * 0.18;
        } else if (act === 'warm') {
          // Rubbing & extending hands toward campfire
          rig.bodyGroup.position.y = Math.sin(elapsed * 2.5 + anim.phaseOffset) * 0.015;
          rig.bodyGroup.rotation.y = THREE.MathUtils.damp(rig.bodyGroup.rotation.y, 0, 8, dt);
          rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, 0, 10, dt);
          rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, 0, 10, dt);
          rig.leftArm.rotation.x = -1.15 + Math.sin(elapsed * 5.5) * 0.12;
          rig.rightArm.rotation.x = -1.15 - Math.sin(elapsed * 5.5) * 0.12;
          rig.leftArm.rotation.z = -0.25;
          rig.rightArm.rotation.z = 0.25;
          rig.headGroup.rotation.y = Math.sin(elapsed * 1.1) * 0.14;
        } else if (act === 'fish') {
          // Relaxed fishing pose on wooden pier with gentle rod bobbing
          rig.bodyGroup.position.y = Math.sin(elapsed * 1.8 + anim.phaseOffset) * 0.012;
          rig.bodyGroup.rotation.y = THREE.MathUtils.damp(rig.bodyGroup.rotation.y, 0, 8, dt);
          rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, 0, 10, dt);
          rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, 0, 10, dt);
          rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, -0.2, 8, dt);
          rig.rightArm.rotation.x = -0.95 + Math.sin(elapsed * 2.4) * 0.08;
          rig.leftArm.rotation.z = 0;
          rig.rightArm.rotation.z = 0;
          rig.headGroup.rotation.y = Math.sin(elapsed * 0.6) * 0.18;
        } else if (act === 'build' && wallNow < anim.activityUntil) {
          // Upbeat hammering motion
          rig.bodyGroup.position.y = Math.abs(Math.sin(elapsed * 9)) * 0.04;
          rig.bodyGroup.rotation.y = THREE.MathUtils.damp(rig.bodyGroup.rotation.y, 0, 8, dt);
          rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, 0, 10, dt);
          rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, 0, 10, dt);
          rig.leftArm.rotation.x = -0.5;
          rig.rightArm.rotation.x = -1.35 + Math.sin(elapsed * 12) * 0.65;
          rig.leftArm.rotation.z = 0;
          rig.rightArm.rotation.z = 0;
        } else if (act === 'chat') {
          // Expressive talking gestures & nods
          rig.bodyGroup.position.y = Math.sin(elapsed * 3.4 + anim.phaseOffset) * 0.025;
          rig.bodyGroup.rotation.y = THREE.MathUtils.damp(rig.bodyGroup.rotation.y, 0, 8, dt);
          rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, 0, 10, dt);
          rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, 0, 10, dt);
          rig.leftArm.rotation.x = -0.45 + Math.sin(elapsed * 6.2 + anim.phaseOffset) * 0.25;
          rig.rightArm.rotation.x = -0.45 - Math.sin(elapsed * 6.2 + anim.phaseOffset) * 0.25;
          rig.leftArm.rotation.z = 0.14;
          rig.rightArm.rotation.z = -0.14;
          rig.headGroup.rotation.y = Math.sin(elapsed * 2.4 + anim.phaseOffset) * 0.16;
        } else {
          // Calm idle breathing & curious looking around
          rig.bodyGroup.position.y = THREE.MathUtils.damp(
            rig.bodyGroup.position.y,
            Math.sin(elapsed * 2.3 + anim.phaseOffset) * 0.018,
            8,
            dt,
          );
          rig.bodyGroup.rotation.y = THREE.MathUtils.damp(rig.bodyGroup.rotation.y, 0, 8, dt);
          rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, 0, 10, dt);
          rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, 0, 10, dt);
          rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, 0, 10, dt);
          rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, 0, 10, dt);
          rig.leftArm.rotation.z = THREE.MathUtils.damp(rig.leftArm.rotation.z, 0, 10, dt);
          rig.rightArm.rotation.z = THREE.MathUtils.damp(rig.rightArm.rotation.z, 0, 10, dt);
          rig.headGroup.rotation.y = Math.sin(elapsed * 0.9 + anim.phaseOffset) * 0.28;
        }
      }

      // Smooth shortest-angle facing turn
      let diff = anim.targetFacing - anim.currentFacing;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      anim.currentFacing += diff * (1 - Math.exp(-9 * dt));
      rig.root.rotation.y = anim.currentFacing;
    }

    // 5. Drift clouds & seabirds
    for (const c of this.clouds) {
      c.angle += c.speed * dt;
      c.mesh.position.set(Math.cos(c.angle) * c.radius, c.y, Math.sin(c.angle) * c.radius);
    }
    for (const b of this.birds) {
      b.angle += b.speed * dt;
      const bx = Math.cos(b.angle) * b.radius;
      const bz = Math.sin(b.angle) * b.radius;
      b.mesh.position.set(bx, b.y + Math.sin(elapsed * 1.4 + b.angle) * 0.35, bz);
      b.mesh.rotation.y = -b.angle;
      const flap = Math.sin(elapsed * 6.5 + b.radius) * 0.42;
      b.leftWing.rotation.z = flap;
      b.rightWing.rotation.z = -flap;
    }

    // 6. Smooth WASD / Arrow-key open-world camera pan + follow / preset damping
    if (this.pressedKeys.size > 0) {
      const panSpeed = 14 * dt;
      this.camera.getWorldDirection(_vec3A);
      _vec3A.y = 0;
      if (_vec3A.lengthSq() > 0.0001) _vec3A.normalize();
      _vec3B.set(-_vec3A.z, 0, _vec3A.x); // Right vector on XZ plane

      _vec3D.set(0, 0, 0);
      if (this.pressedKeys.has('w') || this.pressedKeys.has('arrowup')) _vec3D.add(_vec3A);
      if (this.pressedKeys.has('s') || this.pressedKeys.has('arrowdown')) _vec3D.sub(_vec3A);
      if (this.pressedKeys.has('d') || this.pressedKeys.has('arrowright')) _vec3D.add(_vec3B);
      if (this.pressedKeys.has('a') || this.pressedKeys.has('arrowleft')) _vec3D.sub(_vec3B);

      if (_vec3D.lengthSq() > 0.0001) {
        _vec3D.normalize().multiplyScalar(panSpeed);
        const bound = Math.max(14, this.currentSize * TILE_SIZE * 0.6);
        const nextTargetX = THREE.MathUtils.clamp(this.controls.target.x + _vec3D.x, -bound, bound);
        const nextTargetZ = THREE.MathUtils.clamp(this.controls.target.z + _vec3D.z, -bound, bound);
        const appliedX = nextTargetX - this.controls.target.x;
        const appliedZ = nextTargetZ - this.controls.target.z;
        this.controls.target.x += appliedX;
        this.controls.target.z += appliedZ;
        this.camera.position.x += appliedX;
        this.camera.position.z += appliedZ;
      }
    }

    if (this.cameraPreset === 'follow') {
      const targetAnim = this.residentAnims.get(this.followTarget);
      if (targetAnim) {
        const groundY = this.groundHeightAt(targetAnim.currentPos.x, targetAnim.currentPos.z, this.currentSize);
        _vec3B.set(targetAnim.currentPos.x, groundY + 0.9, targetAnim.currentPos.z);
        this.controls.target.lerp(_vec3B, 1 - Math.exp(-5.5 * dt));
        _vec3C.set(targetAnim.currentPos.x + 5.2, groundY + 4.4, targetAnim.currentPos.z + 6.0);
        this.camera.position.lerp(_vec3C, 1 - Math.exp(-3.8 * dt));
      }
    } else if (this.cameraTransitionActive) {
      const camEase = 1 - Math.exp(-5.5 * dt);
      this.camera.position.lerp(this.desiredCamPos, camEase);
      this.controls.target.lerp(this.desiredTarget, camEase);
      if (
        this.camera.position.distanceToSquared(this.desiredCamPos) < 0.008 &&
        this.controls.target.distanceToSquared(this.desiredTarget) < 0.008
      ) {
        this.cameraTransitionActive = false;
      }
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);

    // 7. Project 3D speech bubbles & resident labels to DOM (~15fps to avoid React churn)
    if (now - this.lastLabelEmit > 66) {
      this.lastLabelEmit = now;
      this.emitProjectedLabels(now);
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private emitProjectedLabels(nowMs: number) {
    if (!this.worldSnapshot) return;
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    if (width <= 0 || height <= 0) return;

    const labels: ProjectedLabel[] = [];

    for (const actor of this.worldSnapshot.actors) {
      const anim = this.residentAnims.get(actor.name);
      if (!anim) continue;

      _vec3A.set(anim.rig.root.position.x, anim.rig.root.position.y + 1.56, anim.rig.root.position.z);
      _vec3A.project(this.camera);

      const inFront = _vec3A.z < 1 && _vec3A.z > -1;
      const sx = ((_vec3A.x + 1) / 2) * width;
      const sy = ((-_vec3A.y + 1) / 2) * height;
      const inBounds = inFront && sx > 24 && sx < width - 24 && sy > 52 && sy < height - 60;

      const hasRecentSpeech = actor.lastSpeech && nowMs - actor.lastSpeech.at < 6800;
      const proj = actor.project;
      const subtitle = proj
        ? `${proj.style === 'weird' ? '엉뚱' : '건축'} · ${proj.title} (${proj.completed}/${proj.total})`
        : ACTIVITY_LABELS[actor.activity] || actor.mood;
      labels.push({
        id: `res-${actor.name}`,
        kind: hasRecentSpeech ? 'speech' : 'resident',
        x: sx,
        y: sy,
        visible: inBounds,
        title: actor.name,
        subtitle,
        recipient: hasRecentSpeech ? actor.lastSpeech!.to : undefined,
        body: hasRecentSpeech ? actor.lastSpeech!.text : undefined,
        accent: RESIDENT_META[actor.name].color,
      });
    }

    this.callbacks.onProjectedLabels(labels);
  }

  private disposeGroupChildren(group: THREE.Group) {
    while (group.children.length > 0) {
      const child = group.children[0];
      group.remove(child);
      child.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry?.dispose();
          if (Array.isArray(m.material)) {
            m.material.forEach((mat) => mat.dispose());
          } else if (m.material && !this.isSharedPaletteMaterial(m.material)) {
            m.material.dispose();
          }
        }
      });
    }
  }

  private isSharedPaletteMaterial(mat: THREE.Material): boolean {
    return (
      Object.values(this.palette).includes(mat as never) ||
      Object.values(this.voxelMaterials).includes(mat as THREE.MeshStandardMaterial)
    );
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver.disconnect();

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointermove', this.onPointerMove);
    dom.removeEventListener('pointerdown', this.onPointerDown);
    dom.removeEventListener('pointerup', this.onPointerUp);
    dom.removeEventListener('pointerleave', this.onPointerLeave);
    dom.removeEventListener('webglcontextlost', this.onContextLost);
    dom.removeEventListener('webglcontextrestored', this.onContextRestored);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);

    for (const rec of this.tileVisuals.values()) {
      this.removeTileVisual(rec);
    }
    this.tileVisuals.clear();

    this.disposeGroupChildren(this.terrainGroup);
    this.disposeGroupChildren(this.tilePadsGroup);
    this.disposeGroupChildren(this.voxelBlocksGroup);
    this.disposeGroupChildren(this.residentsGroup);
    this.disposeGroupChildren(this.ambientGroup);

    Object.values(this.voxelMaterials).forEach((m) => m.dispose());
    this.grassTexture.dispose();
    this.sandTexture.dispose();
    this.palette.textures.forEach((t) => t.dispose());
    this.envMapTexture?.dispose();

    this.controls.dispose();
    this.renderer.dispose();
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}
