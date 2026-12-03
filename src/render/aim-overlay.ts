import * as THREE from 'three';
import { BOARD_HALF, MAX_PULL } from '../physics/constants';
import type { Disc } from '../physics/world';
import type { AimState } from '../interaction/controller';
import { boardToLocal, DISC_HEIGHT } from './board-meshes';

const OVERLAY_Y = DISC_HEIGHT + 0.003;
const MIN_ARROW = 0.04;
const MAX_ARROW = 0.26;
const HEAD_LENGTH = 0.026;
const DOT_COUNT = 22;
const DOT_SPACING = 0.028;

function overlayMaterial(color: number, opacity: number): THREE.MeshBasicMaterial {
  // Drawn without depth testing so the preview is never hidden behind rails or pieces.
  return new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthTest: false, depthWrite: false });
}

function flat<T extends THREE.BufferGeometry>(geometry: T): T {
  geometry.rotateX(-Math.PI / 2);
  return geometry;
}

/**
 * Selection ring plus the shot preview: a power-coloured arrow in the shot
 * direction, a dotted guide to the first rail, and the slingshot pull band.
 * Lives inside the tilting board group so it stays glued to the surface.
 */
export class AimOverlay {
  readonly group = new THREE.Group();
  private readonly ring: THREE.Mesh;
  private readonly aimGroup = new THREE.Group();
  private readonly shaft: THREE.Mesh;
  private readonly head: THREE.Mesh;
  private readonly band: THREE.Mesh;
  private readonly knob: THREE.Mesh;
  private readonly dots: THREE.Mesh[] = [];
  private readonly arrowMaterial = overlayMaterial(0x4caf50, 0.95);

  constructor() {
    this.ring = new THREE.Mesh(flat(new THREE.RingGeometry(1.2, 1.5, 48)), overlayMaterial(0xffd76a, 0.9));
    this.shaft = new THREE.Mesh(flat(new THREE.PlaneGeometry(1, 1)), this.arrowMaterial);
    const triangle = new THREE.Shape();
    triangle.moveTo(0, -0.016);
    triangle.lineTo(HEAD_LENGTH, 0);
    triangle.lineTo(0, 0.016);
    triangle.closePath();
    this.head = new THREE.Mesh(flat(new THREE.ShapeGeometry(triangle)), this.arrowMaterial);
    this.band = new THREE.Mesh(flat(new THREE.PlaneGeometry(1, 1)), overlayMaterial(0xffffff, 0.55));
    this.knob = new THREE.Mesh(flat(new THREE.CircleGeometry(0.009, 24)), overlayMaterial(0xffffff, 0.85));
    const dotGeometry = flat(new THREE.CircleGeometry(0.0035, 12));
    const dotMaterial = overlayMaterial(0xffffff, 0.7);
    for (let i = 0; i < DOT_COUNT; i++) {
      const dot = new THREE.Mesh(dotGeometry, dotMaterial);
      this.dots.push(dot);
      this.aimGroup.add(dot);
    }
    this.aimGroup.add(this.band, this.knob, this.shaft, this.head);
    this.group.add(this.ring, this.aimGroup);
    this.group.traverse((o) => {
      o.renderOrder = 10;
    });
    this.group.visible = false;
  }

  update(selected: Disc | null, aim: AimState | null, showSelection: boolean, timeSeconds: number): void {
    this.group.visible = selected !== null && (showSelection || aim !== null);
    if (!selected) return;
    this.ring.position.copy(boardToLocal(selected.x, selected.y, 0.0012));
    const pulse = 1 + 0.05 * Math.sin(timeSeconds * 5);
    this.ring.scale.setScalar(selected.radius * pulse);

    const hasDirection = aim !== null && aim.pull > 0;
    this.aimGroup.visible = hasDirection;
    if (!aim || !hasDirection) return;

    this.aimGroup.position.copy(boardToLocal(selected.x, selected.y, OVERLAY_Y));
    // Rotating about +Y by theta carries local +X to (cos theta, 0, -sin theta), i.e. board direction (cos, sin).
    this.aimGroup.rotation.y = Math.atan2(aim.dirY, aim.dirX);

    const pull = Math.min(aim.pull, MAX_PULL);
    this.band.scale.set(pull, 1, 0.004);
    this.band.position.set(-pull / 2, 0, 0);
    this.knob.position.set(-pull, 0, 0);

    const armed = aim.armed;
    this.shaft.visible = armed;
    this.head.visible = armed;
    const length = MIN_ARROW + aim.power * (MAX_ARROW - MIN_ARROW);
    const start = selected.radius + 0.004;
    this.shaft.scale.set(length, 1, 0.006 + aim.power * 0.006);
    this.shaft.position.set(start + length / 2, 0, 0);
    this.head.position.set(start + length, 0, 0);
    // Green at low power through amber to red at full power.
    this.arrowMaterial.color.setHSL(0.33 * (1 - aim.power), 0.9, 0.5);

    const railDistance = distanceToRail(selected, aim.dirX, aim.dirY);
    const firstDot = start + length + HEAD_LENGTH + 0.012;
    this.dots.forEach((dot, i) => {
      const at = firstDot + i * DOT_SPACING;
      dot.visible = armed && at < railDistance;
      dot.position.set(at, 0, 0);
    });
  }
}

/** Distance from the disc centre along (dirX, dirY) to where its edge would first touch a rail. */
function distanceToRail(disc: Disc, dirX: number, dirY: number): number {
  const limit = BOARD_HALF - disc.radius;
  const tx = dirX > 0 ? (limit - disc.x) / dirX : dirX < 0 ? (-limit - disc.x) / dirX : Infinity;
  const ty = dirY > 0 ? (limit - disc.y) / dirY : dirY < 0 ? (-limit - disc.y) / dirY : Infinity;
  return Math.max(0, Math.min(tx, ty));
}
