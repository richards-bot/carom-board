import * as THREE from 'three';
import { BOARD_HALF, POCKET_RADIUS, POCKETS } from '../physics/constants';
import type { Disc, DiscKind } from '../physics/world';
import { createDiscTexture, createFrameTexture, createSurfaceTexture, DISC_SIDE_COLORS } from './textures';

export const RAIL_WIDTH = 0.05;
export const RAIL_HEIGHT = 0.022;
export const DISC_HEIGHT = 0.008;
const SLAB_THICKNESS = 0.024;
const TABLE_Y = -0.3;

/**
 * Board-space to scene-space: physics (x east, y north) maps to three.js (x, up, -y),
 * so north is away from the camera. All board children live in this local frame.
 */
export function boardToLocal(x: number, y: number, height = 0): THREE.Vector3 {
  return new THREE.Vector3(x, height, -y);
}

/** The tilting board: slab, playing surface, rails and pockets. Origin is the centre of the playing surface. */
export function buildBoard(anisotropy: number): THREE.Group {
  const group = new THREE.Group();
  const frameTexture = createFrameTexture(anisotropy);
  const frameMaterial = new THREE.MeshStandardMaterial({ map: frameTexture, roughness: 0.55, metalness: 0.02 });
  const outer = 2 * (BOARD_HALF + RAIL_WIDTH);

  const slab = new THREE.Mesh(new THREE.BoxGeometry(outer, SLAB_THICKNESS, outer), frameMaterial);
  slab.position.y = -SLAB_THICKNESS / 2 - 0.0005;
  slab.castShadow = true;
  slab.receiveShadow = true;
  group.add(slab);

  const surface = new THREE.Mesh(
    new THREE.PlaneGeometry(2 * BOARD_HALF, 2 * BOARD_HALF).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ map: createSurfaceTexture(anisotropy), roughness: 0.38, metalness: 0 }),
  );
  surface.receiveShadow = true;
  group.add(surface);

  // Rails are built lying along x and rotated into place so the grain always runs along the rail.
  // North/south rails span the full width; east/west rails fit between them (no overlapping corners).
  const longRail = new THREE.BoxGeometry(outer, RAIL_HEIGHT, RAIL_WIDTH);
  const shortRail = new THREE.BoxGeometry(2 * BOARD_HALF, RAIL_HEIGHT, RAIL_WIDTH);
  for (let side = 0; side < 4; side++) {
    const rail = new THREE.Mesh(side % 2 === 0 ? longRail : shortRail, frameMaterial);
    const angle = (side * Math.PI) / 2;
    rail.rotation.y = angle;
    const offset = BOARD_HALF + RAIL_WIDTH / 2;
    rail.position.set(Math.sin(angle) * offset, RAIL_HEIGHT / 2, Math.cos(angle) * offset);
    rail.castShadow = true;
    rail.receiveShadow = true;
    group.add(rail);
  }

  const holeGeometry = new THREE.CircleGeometry(POCKET_RADIUS, 40).rotateX(-Math.PI / 2);
  const holeMaterial = new THREE.MeshBasicMaterial({ color: 0x070403 });
  const lipGeometry = new THREE.RingGeometry(POCKET_RADIUS, POCKET_RADIUS + 0.0035, 40).rotateX(-Math.PI / 2);
  const lipMaterial = new THREE.MeshStandardMaterial({ color: 0x3a1d0d, roughness: 0.7 });
  for (const p of POCKETS) {
    const hole = new THREE.Mesh(holeGeometry, holeMaterial);
    hole.position.copy(boardToLocal(p.x, p.y, 0.0006));
    const lip = new THREE.Mesh(lipGeometry, lipMaterial);
    lip.position.copy(boardToLocal(p.x, p.y, 0.0004));
    group.add(hole, lip);
  }
  return group;
}

/** Fixed furniture that does not tilt: a table top and the pedestal the board pivots on. */
export function buildStand(): THREE.Group {
  const group = new THREE.Group();
  const table = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 14).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x24343a, roughness: 0.95 }),
  );
  table.position.y = TABLE_Y;
  table.receiveShadow = true;
  const metal = new THREE.MeshStandardMaterial({ color: 0x3b3531, roughness: 0.45, metalness: 0.6 });
  const pivotY = -SLAB_THICKNESS - 0.03;
  const column = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.11, pivotY - TABLE_Y, 32), metal);
  column.position.y = (pivotY + TABLE_Y) / 2;
  column.castShadow = true;
  const joint = new THREE.Mesh(new THREE.SphereGeometry(0.045, 24, 16), metal);
  joint.position.y = pivotY;
  group.add(table, column, joint);
  return group;
}

/** One mesh per disc, indexed like `world.discs`. Geometry, textures and materials are shared per kind. */
export function buildDiscMeshes(discs: readonly Disc[], anisotropy: number): THREE.Mesh[] {
  const materials = new Map<DiscKind, THREE.Material[]>();
  const geometries = new Map<number, THREE.CylinderGeometry>();
  return discs.map((disc) => {
    let geometry = geometries.get(disc.radius);
    if (!geometry) {
      geometry = new THREE.CylinderGeometry(disc.radius, disc.radius, DISC_HEIGHT, 48);
      geometries.set(disc.radius, geometry);
    }
    let material = materials.get(disc.kind);
    if (!material) {
      const side = new THREE.MeshStandardMaterial({ color: DISC_SIDE_COLORS[disc.kind], roughness: 0.35 });
      const top = new THREE.MeshStandardMaterial({ map: createDiscTexture(disc.kind, anisotropy), roughness: 0.3 });
      material = [side, top, side];
      materials.set(disc.kind, material);
    }
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  });
}
