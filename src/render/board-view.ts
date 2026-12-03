import * as THREE from 'three';
import { BOARD_HALF, POCKETS } from '../physics/constants';
import { tiltNormal, type Tilt } from '../physics/tilt';
import type { World } from '../physics/world';
import type { InteractionController, Point } from '../interaction/controller';
import { AimOverlay } from './aim-overlay';
import { boardToLocal, buildBoard, buildDiscMeshes, buildStand, DISC_HEIGHT, RAIL_HEIGHT, RAIL_WIDTH } from './board-meshes';

const CAMERA_FOV = 38;
/** Camera elevation above the horizon: steep enough to aim accurately, shallow enough to read the tilt. */
const CAMERA_ELEVATION_DEG = 64;
const FIT_MARGIN_X = 0.95;
const FIT_MARGIN_Y = 0.9;
const SINK_SECONDS = 0.28;
const SINK_DEPTH = 0.03;
const BACKGROUND = 0x12191c;
const UP = new THREE.Vector3(0, 1, 0);

/** Three.js presentation of a `World`. Reads physics state each frame; never writes it. */
export class BoardView {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(CAMERA_FOV, 1, 0.05, 30);
  private readonly tiltGroup = new THREE.Group();
  private readonly discMeshes: THREE.Mesh[];
  private readonly sink: number[];
  private readonly overlay = new AimOverlay();
  private readonly raycaster = new THREE.Raycaster();
  private readonly plane = new THREE.Plane();
  private clock = 0;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    world: World,
  ) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.scene.background = new THREE.Color(BACKGROUND);
    this.scene.fog = new THREE.Fog(BACKGROUND, 3, 7);

    const anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    this.tiltGroup.add(buildBoard(anisotropy));
    this.discMeshes = buildDiscMeshes(world.discs, anisotropy);
    this.sink = world.discs.map(() => 0);
    this.tiltGroup.add(...this.discMeshes, this.overlay.group);
    this.scene.add(this.tiltGroup, buildStand());
    this.addLights();
    this.setTilt(world.tilt);
    this.resize();
  }

  private addLights(): void {
    this.scene.add(new THREE.HemisphereLight(0xfff1dc, 0x2b2118, 1.1));
    const sun = new THREE.DirectionalLight(0xfff6e8, 2.6);
    sun.position.set(-0.7, 1.9, 0.9);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    const extent = 0.85;
    Object.assign(sun.shadow.camera, { left: -extent, right: extent, top: extent, bottom: -extent, near: 0.2, far: 5 });
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.002;
    this.scene.add(sun);
  }

  /** Match the drawing buffer to the canvas's CSS box and re-frame the board. */
  resize(): void {
    const width = Math.max(1, this.canvas.clientWidth);
    const height = Math.max(1, this.canvas.clientHeight);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.fitCamera();
  }

  /** Binary-search the closest camera distance that keeps the whole board inside the view margins. */
  private fitCamera(): void {
    const elevation = THREE.MathUtils.degToRad(CAMERA_ELEVATION_DEG);
    const direction = new THREE.Vector3(0, Math.sin(elevation), Math.cos(elevation));
    const half = BOARD_HALF + RAIL_WIDTH;
    const corners: THREE.Vector3[] = [];
    for (const x of [-half, half]) {
      for (const z of [-half, half]) {
        for (const y of [-0.06, RAIL_HEIGHT + 0.06]) corners.push(new THREE.Vector3(x, y, z));
      }
    }
    const fits = (distance: number) => {
      this.camera.position.copy(direction).multiplyScalar(distance);
      this.camera.lookAt(0, 0, 0);
      this.camera.updateMatrixWorld();
      this.camera.updateProjectionMatrix();
      return corners.every((corner) => {
        const ndc = corner.clone().project(this.camera);
        return Math.abs(ndc.x) <= FIT_MARGIN_X && Math.abs(ndc.y) <= FIT_MARGIN_Y;
      });
    };
    let near = 0.6;
    let far = 12;
    for (let i = 0; i < 24; i++) {
      const mid = (near + far) / 2;
      if (fits(mid)) far = mid;
      else near = mid;
    }
    fits(far);
    const fog = this.scene.fog as THREE.Fog;
    fog.near = far + 0.8;
    fog.far = far + 5;
  }

  /** Lean the board so its surface normal is exactly the one the physics uses for gravity. */
  setTilt(tilt: Tilt): void {
    const n = tiltNormal(tilt);
    this.tiltGroup.quaternion.setFromUnitVectors(UP, boardToLocal(n.x, n.y, n.z));
    this.tiltGroup.updateMatrixWorld(true);
  }

  render(world: World, controller: InteractionController, frameSeconds: number): void {
    this.clock += frameSeconds;
    world.discs.forEach((disc, i) => this.updateDisc(i, disc.x, disc.y, disc.pocketed, frameSeconds));
    this.overlay.update(controller.selected(), controller.aim, controller.mode === 'flick', this.clock);
    this.renderer.render(this.scene, this.camera);
  }

  private updateDisc(index: number, x: number, y: number, pocketed: boolean, frameSeconds: number): void {
    const mesh = this.discMeshes[index];
    const sink = pocketed ? Math.min(1, this.sink[index] + frameSeconds / SINK_SECONDS) : 0;
    this.sink[index] = sink;
    mesh.visible = sink < 1;
    if (sink === 0) {
      mesh.position.copy(boardToLocal(x, y, DISC_HEIGHT / 2));
      mesh.scale.setScalar(1);
      return;
    }
    // Pocketed: slide to the hole centre while dropping below the surface.
    const pocket = POCKETS.reduce((best, p) =>
      Math.hypot(p.x - x, p.y - y) < Math.hypot(best.x - x, best.y - y) ? p : best,
    );
    const px = x + (pocket.x - x) * sink;
    const py = y + (pocket.y - y) * sink;
    mesh.position.copy(boardToLocal(px, py, DISC_HEIGHT / 2 - sink * SINK_DEPTH));
    mesh.scale.setScalar(1 - 0.35 * sink);
  }

  /** Project a pointer position onto the (possibly tilted) playing surface. May lie outside the rails. */
  clientToBoard(clientX: number, clientY: number): Point | null {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -(((clientY - rect.top) / rect.height) * 2 - 1),
    );
    this.raycaster.setFromCamera(ndc, this.camera);
    const normal = UP.clone().applyQuaternion(this.tiltGroup.quaternion);
    this.plane.setFromNormalAndCoplanarPoint(normal, this.tiltGroup.position);
    const hit = this.raycaster.ray.intersectPlane(this.plane, new THREE.Vector3());
    if (!hit) return null;
    const local = this.tiltGroup.worldToLocal(hit);
    return { x: local.x, y: -local.z };
  }

  /** Screen position (CSS pixels) of a board point; the inverse of `clientToBoard`. */
  boardToClient(x: number, y: number): Point {
    const rect = this.canvas.getBoundingClientRect();
    const ndc = this.tiltGroup.localToWorld(boardToLocal(x, y, 0)).project(this.camera);
    return {
      x: rect.left + ((ndc.x + 1) / 2) * rect.width,
      y: rect.top + ((1 - ndc.y) / 2) * rect.height,
    };
  }
}
