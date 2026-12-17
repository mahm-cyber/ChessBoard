import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { PieceFactory, type PieceColor, type PieceMaterials, type PieceType } from './pieceGeometry';
import {
  BOARD_THEMES,
  createCoordinateStripTexture,
  createRadialShadowTexture,
  createSurfaceTexture,
  type BoardThemeId,
} from './textures';

export type CameraPreset = 'white' | 'black' | 'side' | 'top' | 'title';

export interface BoardPieceState {
  square: string;
  type: PieceType;
  color: PieceColor;
}

export interface MoveAnimationSpec {
  from: string;
  to: string;
  pieceType: PieceType;
  pieceColor: PieceColor;
  captured?: { type: PieceType; color: PieceColor; square: string };
  castleRook?: { from: string; to: string };
  promotion?: PieceType;
}

interface ActivePieceAnim {
  mesh: THREE.Group;
  startPos: THREE.Vector3;
  endPos: THREE.Vector3;
  elapsed: number;
  duration: number;
  arcHeight: number;
  isKnight: boolean;
  isCaptureOut: boolean;
  onFinish?: () => void;
}

interface BurstParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  active: boolean;
}

// Reusable math scratchpads (zero GC in render loop)
const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _mouse = new THREE.Vector2();

const SQUARE_SIZE = 1.0;
const BOARD_TOP_Y = 0.24;
const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['1', '2', '3', '4', '5', '6', '7', '8'];

export function squareToWorld(square: string, target: THREE.Vector3): THREE.Vector3 {
  const fileIdx = FILES.indexOf(square[0]);
  const rankIdx = parseInt(square[1], 10) - 1;
  // a1 is bottom-left from White's perspective (-X, +Z)
  const x = (fileIdx - 3.5) * SQUARE_SIZE;
  const z = (3.5 - rankIdx) * SQUARE_SIZE;
  return target.set(x, BOARD_TOP_Y, z);
}

const CAMERA_PRESETS: Record<CameraPreset, { pos: [number, number, number]; target: [number, number, number] }> = {
  white: { pos: [0, 7.6, 8.3], target: [0, 0.25, 0.2] },
  black: { pos: [0, 7.6, -8.3], target: [0, 0.25, -0.2] },
  side: { pos: [8.8, 6.4, 3.8], target: [0, 0.35, 0] },
  top: { pos: [0, 12.2, 1.3], target: [0, 0.2, 0] },
  title: { pos: [6.8, 5.2, 7.8], target: [0, 0.55, 0] },
};

export class ChessScene3D {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private raycaster: THREE.Raycaster;
  private isSoftwareGl: boolean;
  private clock: THREE.Clock;

  private pieceFactory: PieceFactory;
  private pieceMaterials: PieceMaterials;
  private themeId: BoardThemeId = 'walnut';

  // Scene groups & references
  private boardGroup: THREE.Group;
  private piecesGroup: THREE.Group;
  private highlightsGroup: THREE.Group;
  private capturedGroup: THREE.Group;
  private squareHitMeshes: THREE.Mesh[] = [];
  private squareTileMeshes: { mesh: THREE.Mesh; isLight: boolean; square: string }[] = [];
  private frameMeshes: THREE.Mesh[] = [];
  private trimMeshes: THREE.Mesh[] = [];
  private coordMeshes: THREE.Mesh[] = [];
  private tableMesh!: THREE.Mesh;

  // Dynamic materials for themes
  private lightTileMat!: THREE.MeshStandardMaterial;
  private darkTileMat!: THREE.MeshStandardMaterial;
  private frameMat!: THREE.MeshStandardMaterial;
  private trimMat!: THREE.MeshStandardMaterial;
  private tableMat!: THREE.MeshStandardMaterial;
  private generatedTextures: THREE.Texture[] = [];

  // Piece map: square -> THREE.Group
  private pieceMap = new Map<string, THREE.Group>();
  private capturedWhiteCount = 0;
  private capturedBlackCount = 0;

  // Highlight meshes
  private selectedRing!: THREE.Mesh;
  private hoverRing!: THREE.Mesh;
  private checkRing!: THREE.Mesh;
  private lastMoveFromMesh!: THREE.Mesh;
  private lastMoveToMesh!: THREE.Mesh;
  private hintFromMesh!: THREE.Mesh;
  private hintToMesh!: THREE.Mesh;
  private legalMoveMarkers: THREE.Mesh[] = [];
  private legalCaptureMarkers: THREE.Mesh[] = [];

  // Animation & particles
  private activeAnims: ActivePieceAnim[] = [];
  private particles: BurstParticle[] = [];
  private shakeIntensity = 0;

  // Camera transition state
  private cameraTransitionActive = false;
  private cameraTargetPos = new THREE.Vector3();
  private cameraTargetLook = new THREE.Vector3();
  private titleOrbitMode = true;
  private titleOrbitAngle = 0.72;

  // Interaction state
  private onSquareClick: (square: string) => void;
  private pointerDownPos = { x: 0, y: 0 };
  private lastHoverCheck = 0;
  private hoveredSquare: string | null = null;
  private disposed = false;
  private frameId = 0;

  constructor(container: HTMLElement, onSquareClick: (square: string) => void) {
    this.container = container;
    this.onSquareClick = onSquareClick;

    // Detect Software WebGL (SwiftShader / llvmpipe / WARP) via renderer string only
    this.isSoftwareGl = (() => {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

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
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const initialTheme = BOARD_THEMES[this.themeId];
    this.scene.background = new THREE.Color(initialTheme.bgColor);
    this.scene.fog = new THREE.FogExp2(initialTheme.bgColor, 0.026);

    // Mandatory studio environment map via RoomEnvironment on every device
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(40, w / h, 0.1, 120);
    this.camera.position.set(...CAMERA_PRESETS.title.pos);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.07;
    this.controls.minDistance = 5.4;
    this.controls.maxDistance = 18.5;
    this.controls.maxPolarAngle = Math.PI * 0.455;
    this.controls.minPolarAngle = 0.14;
    this.controls.target.set(...CAMERA_PRESETS.title.target);
    this.controls.enablePan = false;
    this.controls.addEventListener('start', () => {
      // Cancel scripted transitions when user grabs camera
      this.cameraTransitionActive = false;
    });

    this.raycaster = new THREE.Raycaster();
    this.raycaster.layers.set(1); // Dedicated raycast layer for square hit-planes
    this.clock = new THREE.Clock();

    this.boardGroup = new THREE.Group();
    this.piecesGroup = new THREE.Group();
    this.highlightsGroup = new THREE.Group();
    this.capturedGroup = new THREE.Group();
    this.scene.add(this.boardGroup, this.piecesGroup, this.highlightsGroup, this.capturedGroup);

    this.pieceFactory = new PieceFactory();
    this.pieceMaterials = this.createPieceMaterials(initialTheme);

    this.setupLighting();
    this.buildBoardAndTable(initialTheme);
    this.buildHighlights();
    this.buildParticlePool();
    this.bindEvents();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.startLoop();
  }

  private createPieceMaterials(theme: typeof BOARD_THEMES[BoardThemeId]): PieceMaterials {
    return {
      whiteBody: new THREE.MeshPhysicalMaterial({
        color: theme.whitePieceColor,
        roughness: theme.whitePieceRoughness,
        metalness: theme.whitePieceMetalness,
        clearcoat: 0.48,
        clearcoatRoughness: 0.18,
      }),
      blackBody: new THREE.MeshPhysicalMaterial({
        color: theme.blackPieceColor,
        roughness: theme.blackPieceRoughness,
        metalness: theme.blackPieceMetalness,
        clearcoat: 0.52,
        clearcoatRoughness: 0.16,
      }),
      feltBase: new THREE.MeshStandardMaterial({
        color: 0x164a35,
        roughness: 0.96,
        metalness: 0.0,
      }),
      accentMetal: new THREE.MeshStandardMaterial({
        color: theme.accentMetalColor,
        roughness: 0.22,
        metalness: 0.92,
      }),
      whiteTrim: new THREE.MeshStandardMaterial({
        color: 0xd9cdb8,
        roughness: 0.45,
        metalness: 0.15,
      }),
      blackTrim: new THREE.MeshStandardMaterial({
        color: 0x3b2c24,
        roughness: 0.42,
        metalness: 0.18,
      }),
    };
  }

  private setupLighting() {
    // Cool hemisphere sky/ground fill vs warm directional key light
    const hemi = new THREE.HemisphereLight(0xb8d0f0, 0x1b1510, 0.72);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff1dc, 2.25);
    keyLight.position.set(6.5, 13.5, 7.2);
    keyLight.castShadow = !this.isSoftwareGl;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.left = -7.5;
    keyLight.shadow.camera.right = 7.5;
    keyLight.shadow.camera.top = 7.5;
    keyLight.shadow.camera.bottom = -7.5;
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 28;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.025;
    this.scene.add(keyLight);

    // Subtle cool rim/backlight for sculpted Staunton silhouettes
    const rimLight = new THREE.DirectionalLight(0x9bc4ff, 0.85);
    rimLight.position.set(-7.5, 8.0, -8.5);
    this.scene.add(rimLight);

    // Warm intimate parlor accent glow
    const warmFill = new THREE.PointLight(0xffcf88, 1.2, 22, 1.5);
    warmFill.position.set(-5.5, 4.8, 5.5);
    this.scene.add(warmFill);
  }

  private buildBoardAndTable(theme: typeof BOARD_THEMES[BoardThemeId]) {
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const surfaceStyle = theme.id === 'walnut' ? 'wood' : theme.id === 'marble' ? 'marble' : 'stone';

    const lightTex = createSurfaceTexture(theme.lightSquareHex, surfaceStyle, 101, maxAniso);
    const darkTex = createSurfaceTexture(theme.darkSquareHex, surfaceStyle, 202, maxAniso);
    const frameTex = createSurfaceTexture(theme.frameHex, 'wood', 303, maxAniso);
    const tableTex = createSurfaceTexture(theme.tableHex, 'wood', 404, maxAniso);
    tableTex.repeat.set(4, 4);
    this.generatedTextures.push(lightTex, darkTex, frameTex, tableTex);

    this.lightTileMat = new THREE.MeshStandardMaterial({
      map: lightTex,
      roughness: theme.id === 'marble' ? 0.22 : 0.36,
      metalness: theme.id === 'obsidian' ? 0.18 : 0.04,
    });
    this.darkTileMat = new THREE.MeshStandardMaterial({
      map: darkTex,
      roughness: theme.id === 'marble' ? 0.20 : 0.34,
      metalness: theme.id === 'obsidian' ? 0.22 : 0.05,
    });
    this.frameMat = new THREE.MeshStandardMaterial({
      map: frameTex,
      roughness: 0.42,
      metalness: 0.08,
    });
    this.trimMat = new THREE.MeshStandardMaterial({
      color: theme.trimHex,
      roughness: 0.22,
      metalness: 0.92,
    });
    this.tableMat = new THREE.MeshStandardMaterial({
      map: tableTex,
      roughness: 0.62,
      metalness: 0.06,
    });

    // Expansive circular mahogany parlor table underneath the chess board
    const tableGeo = new THREE.CylinderGeometry(16.5, 16.0, 0.6, 64);
    this.tableMesh = new THREE.Mesh(tableGeo, this.tableMat);
    this.tableMesh.position.set(0, -0.58, 0);
    this.tableMesh.receiveShadow = true;
    this.boardGroup.add(this.tableMesh);

    // Soft radial contact shadow plane directly beneath chess board base
    const contactTex = createRadialShadowTexture();
    this.generatedTextures.push(contactTex);
    const contactMat = new THREE.MeshBasicMaterial({
      map: contactTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.68,
    });
    const contactPlane = new THREE.Mesh(new THREE.PlaneGeometry(11.6, 11.6), contactMat);
    contactPlane.rotation.x = -Math.PI / 2;
    contactPlane.position.y = -0.26;
    this.boardGroup.add(contactPlane);

    // Lower chamfered board plinth
    const basePlinth = new THREE.Mesh(new THREE.BoxGeometry(9.65, 0.28, 9.65), this.frameMat);
    basePlinth.position.set(0, -0.11, 0);
    basePlinth.receiveShadow = true;
    basePlinth.castShadow = !this.isSoftwareGl;
    this.boardGroup.add(basePlinth);
    this.frameMeshes.push(basePlinth);

    // Upper frame deck surrounding 8x8 tiles
    const upperFrame = new THREE.Mesh(new THREE.BoxGeometry(9.35, 0.20, 9.35), this.frameMat);
    upperFrame.position.set(0, 0.11, 0);
    upperFrame.receiveShadow = true;
    upperFrame.castShadow = !this.isSoftwareGl;
    this.boardGroup.add(upperFrame);
    this.frameMeshes.push(upperFrame);

    // Recessed brushed brass inlay trim lines framing the 8x8 grid
    const trimOffsets: [number, number, number, number][] = [
      [0, 4.05, 8.18, 0.08],
      [0, -4.05, 8.18, 0.08],
      [4.05, 0, 0.08, 8.18],
      [-4.05, 0, 0.08, 8.18],
    ];
    for (const [x, z, w, d] of trimOffsets) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(w, 0.035, d), this.trimMat);
      strip.position.set(x, 0.228, z);
      this.boardGroup.add(strip);
      this.trimMeshes.push(strip);
    }

    // Engraved brass algebraic coordinate strips on all 4 board rims
    this.buildCoordinateStrips(theme, maxAniso);

    // Left & Right wooden capture trays resting on the table
    for (const side of [-1, 1]) {
      const trayBase = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.12, 8.4), this.frameMat);
      trayBase.position.set(side * 5.85, -0.21, 0);
      trayBase.receiveShadow = true;
      trayBase.castShadow = !this.isSoftwareGl;
      this.boardGroup.add(trayBase);
      this.frameMeshes.push(trayBase);

      const trayFelt = new THREE.Mesh(
        new THREE.BoxGeometry(1.32, 0.03, 8.12),
        this.pieceMaterials.feltBase,
      );
      trayFelt.position.set(side * 5.85, -0.14, 0);
      trayFelt.receiveShadow = true;
      this.boardGroup.add(trayFelt);
    }

    // 64 individual square tiles + dedicated raycast hit-planes (layer 1)
    const tileGeo = new THREE.BoxGeometry(0.992, 0.06, 0.992);
    const hitGeo = new THREE.PlaneGeometry(0.995, 0.995);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });

    for (let f = 0; f < 8; f++) {
      for (let r = 0; r < 8; r++) {
        const square = `${FILES[f]}${RANKS[r]}`;
        const isLight = (f + r) % 2 === 1;
        const pos = squareToWorld(square, new THREE.Vector3());

        const tile = new THREE.Mesh(tileGeo, isLight ? this.lightTileMat : this.darkTileMat);
        tile.position.set(pos.x, BOARD_TOP_Y - 0.03, pos.z);
        tile.receiveShadow = true;
        this.boardGroup.add(tile);
        this.squareTileMeshes.push({ mesh: tile, isLight, square });

        const hitPlane = new THREE.Mesh(hitGeo, hitMat);
        hitPlane.rotation.x = -Math.PI / 2;
        hitPlane.position.set(pos.x, BOARD_TOP_Y + 0.02, pos.z);
        hitPlane.layers.set(1);
        hitPlane.userData.square = square;
        this.boardGroup.add(hitPlane);
        this.squareHitMeshes.push(hitPlane);
      }
    }
  }

  private buildCoordinateStrips(theme: typeof BOARD_THEMES[BoardThemeId], maxAniso: number) {
    // Clear existing strips if switching themes
    this.coordMeshes.forEach((m) => {
      this.boardGroup.remove(m);
      (m.material as THREE.MeshStandardMaterial).map?.dispose();
      (m.material as THREE.MeshStandardMaterial).dispose();
      m.geometry.dispose();
    });
    this.coordMeshes = [];

    const textColor = '#D4B06A';
    const fileTex = createCoordinateStripTexture(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], theme.frameHex, textColor, maxAniso);
    const fileRevTex = createCoordinateStripTexture(['H', 'G', 'F', 'E', 'D', 'C', 'B', 'A'], theme.frameHex, textColor, maxAniso);
    const rankTex = createCoordinateStripTexture(['8', '7', '6', '5', '4', '3', '2', '1'], theme.frameHex, textColor, maxAniso);
    const rankRevTex = createCoordinateStripTexture(['1', '2', '3', '4', '5', '6', '7', '8'], theme.frameHex, textColor, maxAniso);

    const makeStrip = (tex: THREE.CanvasTexture, pos: [number, number, number], rotY: number) => {
      const mat = new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.45,
        metalness: 0.12,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(8.0, 0.44), mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.rotation.z = rotY;
      mesh.position.set(pos[0], pos[1], pos[2]);
      this.boardGroup.add(mesh);
      this.coordMeshes.push(mesh);
    };

    makeStrip(fileTex, [0, 0.215, 4.35], 0);
    makeStrip(fileRevTex, [0, 0.215, -4.35], Math.PI);
    makeStrip(rankTex, [-4.35, 0.215, 0], Math.PI / 2);
    makeStrip(rankRevTex, [4.35, 0.215, 0], -Math.PI / 2);
  }

  private buildHighlights() {
    const makeFlatTile = (color: number, opacity: number, size = 0.94) => {
      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
      m.rotation.x = -Math.PI / 2;
      m.visible = false;
      this.highlightsGroup.add(m);
      return m;
    };

    const makeRing = (inner: number, outer: number, color: number, opacity: number) => {
      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const m = new THREE.Mesh(new THREE.RingGeometry(inner, outer, 32), mat);
      m.rotation.x = -Math.PI / 2;
      m.visible = false;
      this.highlightsGroup.add(m);
      return m;
    };

    this.lastMoveFromMesh = makeFlatTile(0xd4a853, 0.28);
    this.lastMoveToMesh = makeFlatTile(0xd4a853, 0.36);
    this.hintFromMesh = makeFlatTile(0x10b981, 0.42);
    this.hintToMesh = makeFlatTile(0x34d399, 0.52);

    this.selectedRing = makeRing(0.36, 0.46, 0xf2c96b, 0.92);
    this.hoverRing = makeRing(0.39, 0.45, 0xffffff, 0.42);
    this.checkRing = makeRing(0.30, 0.47, 0xef4444, 0.95);

    // Pre-allocate up to 32 legal move discs + 16 capture rings (zero runtime allocation)
    const dotGeo = new THREE.CircleGeometry(0.16, 24);
    const dotMat = new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    for (let i = 0; i < 32; i++) {
      const m = new THREE.Mesh(dotGeo, dotMat);
      m.rotation.x = -Math.PI / 2;
      m.visible = false;
      this.highlightsGroup.add(m);
      this.legalMoveMarkers.push(m);
    }

    const capGeo = new THREE.RingGeometry(0.34, 0.45, 28);
    const capMat = new THREE.MeshBasicMaterial({
      color: 0xf97316,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    for (let i = 0; i < 16; i++) {
      const m = new THREE.Mesh(capGeo, capMat);
      m.rotation.x = -Math.PI / 2;
      m.visible = false;
      this.highlightsGroup.add(m);
      this.legalCaptureMarkers.push(m);
    }
  }

  private buildParticlePool() {
    const geo = new THREE.OctahedronGeometry(0.055, 0);
    for (let i = 0; i < 28; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0xf2c96b : 0xffffff,
        transparent: true,
        opacity: 0,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 0.5,
        active: false,
      });
    }
  }

  private spawnCaptureBurst(worldPos: THREE.Vector3) {
    let spawned = 0;
    for (const p of this.particles) {
      if (!p.active && spawned < 16) {
        p.active = true;
        p.life = 0;
        p.maxLife = 0.35 + Math.random() * 0.25;
        p.mesh.position.set(worldPos.x, worldPos.y + 0.35, worldPos.z);
        p.mesh.scale.setScalar(0.8 + Math.random() * 0.7);
        p.mesh.visible = true;
        const angle = Math.random() * Math.PI * 2;
        const speed = 1.2 + Math.random() * 2.2;
        p.vel.set(Math.cos(angle) * speed, 1.8 + Math.random() * 2.4, Math.sin(angle) * speed);
        spawned++;
      }
    }
    this.shakeIntensity = 0.085;
  }

  private getCaptureTraySlot(color: PieceColor): THREE.Vector3 {
    const count = color === 'w' ? this.capturedWhiteCount++ : this.capturedBlackCount++;
    const sideX = color === 'w' ? -5.85 : 5.85;
    const col = count % 2;
    const row = Math.floor(count / 2);
    const x = sideX + (col === 0 ? -0.34 : 0.34);
    const z = -3.4 + row * 0.94;
    return new THREE.Vector3(x, -0.12, z);
  }

  public syncBoard(pieces: BoardPieceState[], animateMove?: MoveAnimationSpec) {
    if (animateMove) {
      this.applyAnimatedMove(pieces, animateMove);
      return;
    }

    // Complete reset/sync of board state
    this.activeAnims = [];
    for (const group of this.pieceMap.values()) {
      this.piecesGroup.remove(group);
    }
    this.pieceMap.clear();

    // Clear capture trays on full board reset
    while (this.capturedGroup.children.length > 0) {
      this.capturedGroup.remove(this.capturedGroup.children[0]);
    }
    this.capturedWhiteCount = 0;
    this.capturedBlackCount = 0;

    for (const item of pieces) {
      const mesh = this.pieceFactory.createPiece(
        item.type,
        item.color,
        this.pieceMaterials,
        !this.isSoftwareGl,
      );
      squareToWorld(item.square, mesh.position);
      this.piecesGroup.add(mesh);
      this.pieceMap.set(item.square, mesh);
    }
  }

  private applyAnimatedMove(finalPieces: BoardPieceState[], move: MoveAnimationSpec) {
    // Finish any in-flight animations cleanly first
    for (const anim of this.activeAnims) {
      anim.mesh.position.copy(anim.endPos);
      anim.mesh.rotation.x = 0;
      anim.mesh.rotation.z = 0;
      if (anim.onFinish) anim.onFinish();
    }
    this.activeAnims = [];

    const movingMesh = this.pieceMap.get(move.from);
    if (!movingMesh) {
      this.syncBoard(finalPieces);
      return;
    }

    // Handle captured piece animation to side wooden capture tray
    if (move.captured) {
      const capMesh = this.pieceMap.get(move.captured.square);
      if (capMesh) {
        this.pieceMap.delete(move.captured.square);
        this.piecesGroup.remove(capMesh);
        this.capturedGroup.add(capMesh);
        const capWorld = squareToWorld(move.captured.square, new THREE.Vector3());
        this.spawnCaptureBurst(capWorld);
        const trayPos = this.getCaptureTraySlot(move.captured.color);
        this.activeAnims.push({
          mesh: capMesh,
          startPos: capMesh.position.clone(),
          endPos: trayPos,
          elapsed: 0,
          duration: 0.44,
          arcHeight: 1.35,
          isKnight: false,
          isCaptureOut: true,
        });
      }
    }

    // Animate moving piece (parabolic leap for Knight, sleek lift-glide-settle for others)
    this.pieceMap.delete(move.from);
    this.pieceMap.set(move.to, movingMesh);

    const startPos = movingMesh.position.clone();
    const endPos = squareToWorld(move.to, new THREE.Vector3());
    const dist = startPos.distanceTo(endPos);
    const isKnight = move.pieceType === 'n';
    const duration = isKnight ? 0.42 : Math.min(0.42, 0.22 + dist * 0.04);

    this.activeAnims.push({
      mesh: movingMesh,
      startPos,
      endPos,
      elapsed: 0,
      duration,
      arcHeight: isKnight ? 1.55 : Math.min(0.42, 0.14 + dist * 0.045),
      isKnight,
      isCaptureOut: false,
      onFinish: () => {
        if (move.promotion) {
          // Swap promoted pawn for regal promoted Staunton piece
          this.piecesGroup.remove(movingMesh);
          const promotedMesh = this.pieceFactory.createPiece(
            move.promotion,
            move.pieceColor,
            this.pieceMaterials,
            !this.isSoftwareGl,
          );
          promotedMesh.position.copy(endPos);
          this.piecesGroup.add(promotedMesh);
          this.pieceMap.set(move.to, promotedMesh);
          this.spawnCaptureBurst(endPos);
        }
      },
    });

    // Simultaneous Rook counter-glide during Castling
    if (move.castleRook) {
      const rookMesh = this.pieceMap.get(move.castleRook.from);
      if (rookMesh) {
        this.pieceMap.delete(move.castleRook.from);
        this.pieceMap.set(move.castleRook.to, rookMesh);
        const rStart = rookMesh.position.clone();
        const rEnd = squareToWorld(move.castleRook.to, new THREE.Vector3());
        this.activeAnims.push({
          mesh: rookMesh,
          startPos: rStart,
          endPos: rEnd,
          elapsed: 0,
          duration: 0.44,
          arcHeight: 0.65,
          isKnight: false,
          isCaptureOut: false,
        });
      }
    }
  }

  public setHighlights(opts: {
    selectedSquare: string | null;
    legalTargets: { to: string; isCapture: boolean }[];
    lastMove: { from: string; to: string } | null;
    checkSquare: string | null;
    hintMove: { from: string; to: string } | null;
  }) {
    const place = (mesh: THREE.Mesh, sq: string | null, yOffset: number) => {
      if (!sq) {
        mesh.visible = false;
        return;
      }
      squareToWorld(sq, _vecA);
      mesh.position.set(_vecA.x, BOARD_TOP_Y + yOffset, _vecA.z);
      mesh.visible = true;
    };

    place(this.selectedRing, opts.selectedSquare, 0.018);
    place(this.checkRing, opts.checkSquare, 0.022);
    place(this.lastMoveFromMesh, opts.lastMove?.from ?? null, 0.006);
    place(this.lastMoveToMesh, opts.lastMove?.to ?? null, 0.006);
    place(this.hintFromMesh, opts.hintMove?.from ?? null, 0.011);
    place(this.hintToMesh, opts.hintMove?.to ?? null, 0.011);

    this.legalMoveMarkers.forEach((m) => (m.visible = false));
    this.legalCaptureMarkers.forEach((m) => (m.visible = false));

    let quietIdx = 0;
    let capIdx = 0;
    for (const target of opts.legalTargets) {
      squareToWorld(target.to, _vecA);
      if (target.isCapture && capIdx < this.legalCaptureMarkers.length) {
        const m = this.legalCaptureMarkers[capIdx++];
        m.position.set(_vecA.x, BOARD_TOP_Y + 0.019, _vecA.z);
        m.visible = true;
      } else if (!target.isCapture && quietIdx < this.legalMoveMarkers.length) {
        const m = this.legalMoveMarkers[quietIdx++];
        m.position.set(_vecA.x, BOARD_TOP_Y + 0.017, _vecA.z);
        m.visible = true;
      }
    }
  }

  public setTheme(themeId: BoardThemeId) {
    if (this.themeId === themeId) return;
    this.themeId = themeId;
    const theme = BOARD_THEMES[themeId];
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const surfaceStyle = theme.id === 'walnut' ? 'wood' : theme.id === 'marble' ? 'marble' : 'stone';

    this.scene.background = new THREE.Color(theme.bgColor);
    this.scene.fog = new THREE.FogExp2(theme.bgColor, 0.026);

    const newLight = createSurfaceTexture(theme.lightSquareHex, surfaceStyle, 101, maxAniso);
    const newDark = createSurfaceTexture(theme.darkSquareHex, surfaceStyle, 202, maxAniso);
    const newFrame = createSurfaceTexture(theme.frameHex, 'wood', 303, maxAniso);
    const newTable = createSurfaceTexture(theme.tableHex, 'wood', 404, maxAniso);
    newTable.repeat.set(4, 4);

    this.lightTileMat.map?.dispose();
    this.darkTileMat.map?.dispose();
    this.frameMat.map?.dispose();
    this.tableMat.map?.dispose();

    this.lightTileMat.map = newLight;
    this.lightTileMat.roughness = theme.id === 'marble' ? 0.22 : 0.36;
    this.lightTileMat.metalness = theme.id === 'obsidian' ? 0.18 : 0.04;
    this.lightTileMat.needsUpdate = true;

    this.darkTileMat.map = newDark;
    this.darkTileMat.roughness = theme.id === 'marble' ? 0.20 : 0.34;
    this.darkTileMat.metalness = theme.id === 'obsidian' ? 0.22 : 0.05;
    this.darkTileMat.needsUpdate = true;

    this.frameMat.map = newFrame;
    this.frameMat.needsUpdate = true;
    this.tableMat.map = newTable;
    this.tableMat.needsUpdate = true;

    this.trimMat.color.setHex(theme.trimHex);

    this.pieceMaterials.whiteBody.color.setHex(theme.whitePieceColor);
    this.pieceMaterials.whiteBody.roughness = theme.whitePieceRoughness;
    this.pieceMaterials.whiteBody.metalness = theme.whitePieceMetalness;

    this.pieceMaterials.blackBody.color.setHex(theme.blackPieceColor);
    this.pieceMaterials.blackBody.roughness = theme.blackPieceRoughness;
    this.pieceMaterials.blackBody.metalness = theme.blackPieceMetalness;

    this.pieceMaterials.accentMetal.color.setHex(theme.accentMetalColor);

    this.buildCoordinateStrips(theme, maxAniso);
  }

  public setCameraPreset(preset: CameraPreset) {
    this.titleOrbitMode = preset === 'title';
    const spec = CAMERA_PRESETS[preset];
    this.cameraTargetPos.set(...spec.pos);
    this.cameraTargetLook.set(...spec.target);
    this.cameraTransitionActive = true;
  }

  private bindEvents() {
    const dom = this.renderer.domElement;

    dom.addEventListener('pointerdown', this.handlePointerDown);
    dom.addEventListener('pointerup', this.handlePointerUp);
    dom.addEventListener('pointermove', this.handlePointerMove);
    dom.addEventListener('webglcontextlost', this.handleContextLost);
    window.addEventListener('resize', this.handleResize);
  }

  private handleContextLost = (e: Event) => {
    e.preventDefault();
  };

  private handlePointerDown = (e: PointerEvent) => {
    this.pointerDownPos.x = e.clientX;
    this.pointerDownPos.y = e.clientY;
  };

  private handlePointerUp = (e: PointerEvent) => {
    if (this.titleOrbitMode) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const dx = e.clientX - this.pointerDownPos.x;
    const dy = e.clientY - this.pointerDownPos.y;
    if (dx * dx + dy * dy > 36) return; // Ignore camera orbit drags

    const sq = this.raycastSquare(e);
    if (sq) {
      this.onSquareClick(sq);
    }
  };

  private handlePointerMove = (e: PointerEvent) => {
    if (this.titleOrbitMode) {
      this.hoverRing.visible = false;
      return;
    }
    const now = performance.now();
    if (now - this.lastHoverCheck < 45) return; // Throttled hover raycast
    this.lastHoverCheck = now;

    const sq = this.raycastSquare(e);
    if (sq !== this.hoveredSquare) {
      this.hoveredSquare = sq;
      if (sq) {
        squareToWorld(sq, _vecA);
        this.hoverRing.position.set(_vecA.x, BOARD_TOP_Y + 0.015, _vecA.z);
        this.hoverRing.visible = true;
        this.renderer.domElement.style.cursor = 'pointer';
      } else {
        this.hoverRing.visible = false;
        this.renderer.domElement.style.cursor = 'grab';
      }
    }
  };

  private raycastSquare(e: PointerEvent): string | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    _mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    _mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(_mouse, this.camera);
    const hits = this.raycaster.intersectObjects(this.squareHitMeshes, false);
    if (hits.length > 0) {
      return hits[0].object.userData.square as string;
    }
    return null;
  }

  private handleResize = () => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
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

  private startLoop() {
    const tick = () => {
      if (this.disposed) return;
      const dt = Math.min(this.clock.getDelta(), 0.05);
      this.update(dt);
      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };
    tick();
  }

  private update(dt: number) {
    // 1. Live atmospheric title orbit or smooth damped preset transition
    if (this.titleOrbitMode && !this.isSoftwareGl) {
      this.titleOrbitAngle += dt * 0.14;
      const radius = 10.1;
      const tx = Math.sin(this.titleOrbitAngle) * radius;
      const tz = Math.cos(this.titleOrbitAngle) * radius;
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, tx, 2.2, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, 5.4, 2.2, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, tz, 2.2, dt);
      this.controls.target.x = THREE.MathUtils.damp(this.controls.target.x, 0, 3, dt);
      this.controls.target.y = THREE.MathUtils.damp(this.controls.target.y, 0.5, 3, dt);
      this.controls.target.z = THREE.MathUtils.damp(this.controls.target.z, 0, 3, dt);
    } else if (this.cameraTransitionActive) {
      const lambda = 5.8;
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.cameraTargetPos.x, lambda, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, this.cameraTargetPos.y, lambda, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this.cameraTargetPos.z, lambda, dt);
      this.controls.target.x = THREE.MathUtils.damp(this.controls.target.x, this.cameraTargetLook.x, lambda, dt);
      this.controls.target.y = THREE.MathUtils.damp(this.controls.target.y, this.cameraTargetLook.y, lambda, dt);
      this.controls.target.z = THREE.MathUtils.damp(this.controls.target.z, this.cameraTargetLook.z, lambda, dt);

      if (
        this.camera.position.distanceToSquared(this.cameraTargetPos) < 0.002 &&
        this.controls.target.distanceToSquared(this.cameraTargetLook) < 0.002
      ) {
        this.camera.position.copy(this.cameraTargetPos);
        this.controls.target.copy(this.cameraTargetLook);
        this.cameraTransitionActive = false;
      }
    }

    // Decaying micro camera shake on captures
    if (this.shakeIntensity > 0.001) {
      this.camera.position.x += (Math.random() - 0.5) * this.shakeIntensity;
      this.camera.position.y += (Math.random() - 0.5) * this.shakeIntensity * 0.6;
      this.shakeIntensity = THREE.MathUtils.damp(this.shakeIntensity, 0, 14, dt);
    }

    this.controls.update();

    // 2. Realistic piece movement & parabolic leap animations
    for (let i = this.activeAnims.length - 1; i >= 0; i--) {
      const a = this.activeAnims[i];
      a.elapsed += dt;
      const t = Math.min(1, a.elapsed / a.duration);
      // Cubic smoothstep easing for physical acceleration & weight settle
      const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

      _vecB.lerpVectors(a.startPos, a.endPos, ease);
      // Smooth sine lift arc
      const lift = Math.sin(t * Math.PI) * a.arcHeight;
      _vecB.y += lift;
      a.mesh.position.copy(_vecB);

      if (a.isKnight) {
        // Expressive stallion mid-air pitch tilt during leap
        a.mesh.rotation.x = Math.sin(t * Math.PI) * 0.24;
      } else if (a.isCaptureOut) {
        a.mesh.rotation.z = Math.sin(t * Math.PI) * 0.35;
      } else {
        a.mesh.rotation.x = Math.sin(t * Math.PI) * 0.06;
      }

      if (t >= 1) {
        a.mesh.position.copy(a.endPos);
        a.mesh.rotation.x = 0;
        a.mesh.rotation.z = 0;
        if (a.onFinish) a.onFinish();
        this.activeAnims.splice(i, 1);
      }
    }

    // 3. Pooled capture impact sparkles
    for (const p of this.particles) {
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      p.vel.y -= 8.5 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.x += dt * 5;
      p.mesh.rotation.y += dt * 4;
      const alpha = 1 - p.life / p.maxLife;
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = alpha * 0.85;
      p.mesh.scale.setScalar(Math.max(0.05, alpha * 0.9));
    }
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    dom.removeEventListener('pointerup', this.handlePointerUp);
    dom.removeEventListener('pointermove', this.handlePointerMove);
    dom.removeEventListener('webglcontextlost', this.handleContextLost);
    window.removeEventListener('resize', this.handleResize);

    this.controls.dispose();
    this.pieceFactory.dispose();
    this.generatedTextures.forEach((t) => t.dispose());
    this.scene.environment?.dispose();

    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });

    this.renderer.dispose();
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}
