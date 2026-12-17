import * as THREE from 'three';

export type PieceType = 'p' | 'r' | 'n' | 'b' | 'q' | 'k';
export type PieceColor = 'w' | 'b';

export interface PieceMaterials {
  whiteBody: THREE.MeshPhysicalMaterial;
  blackBody: THREE.MeshPhysicalMaterial;
  feltBase: THREE.MeshStandardMaterial;
  accentMetal: THREE.MeshStandardMaterial;
  whiteTrim: THREE.MeshStandardMaterial;
  blackTrim: THREE.MeshStandardMaterial;
}

interface SharedGeometries {
  feltPad: THREE.CylinderGeometry;
  pawnBody: THREE.LatheGeometry;
  pawnHead: THREE.SphereGeometry;
  pawnCollar: THREE.TorusGeometry;

  rookBody: THREE.LatheGeometry;
  rookRing: THREE.TorusGeometry;
  rookMerlon: THREE.BoxGeometry;
  rookCap: THREE.CylinderGeometry;

  knightPedestal: THREE.LatheGeometry;
  knightCollar: THREE.TorusGeometry;
  knightHead: THREE.ExtrudeGeometry;
  knightEar: THREE.ConeGeometry;
  knightMane: THREE.BoxGeometry;

  bishopBody: THREE.LatheGeometry;
  bishopCollar: THREE.TorusGeometry;
  bishopFinial: THREE.SphereGeometry;
  bishopSlash: THREE.BoxGeometry;

  queenBody: THREE.LatheGeometry;
  queenCollar: THREE.TorusGeometry;
  queenBead: THREE.SphereGeometry;
  queenFinial: THREE.SphereGeometry;

  kingBody: THREE.LatheGeometry;
  kingCollarLow: THREE.TorusGeometry;
  kingCollarHigh: THREE.TorusGeometry;
  kingCrossV: THREE.BoxGeometry;
  kingCrossH: THREE.BoxGeometry;
}

function toVec2(pairs: [number, number][]): THREE.Vector2[] {
  return pairs.map(([x, y]) => new THREE.Vector2(x, y));
}

function buildKnightHeadGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  // Sculpted Staunton horse silhouette in XY plane (X = forward/back, Y = up)
  shape.moveTo(-0.18, 0.0);
  shape.lineTo(0.18, 0.0);
  // Chest curve rising forward
  shape.bezierCurveTo(0.22, 0.14, 0.16, 0.28, 0.22, 0.40);
  // Under-jaw & chin
  shape.lineTo(0.32, 0.36);
  // Muzzle tip & flared nostril
  shape.bezierCurveTo(0.38, 0.39, 0.39, 0.48, 0.33, 0.53);
  // Nasal bridge up to brow
  shape.lineTo(0.16, 0.65);
  // Forehead / poll
  shape.bezierCurveTo(0.10, 0.72, 0.01, 0.76, -0.08, 0.73);
  // Sweeping arched mane crest down to pedestal
  shape.bezierCurveTo(-0.24, 0.65, -0.29, 0.42, -0.24, 0.18);
  shape.bezierCurveTo(-0.22, 0.09, -0.20, 0.03, -0.18, 0.0);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.18,
    bevelEnabled: true,
    bevelThickness: 0.045,
    bevelSize: 0.035,
    bevelSegments: 4,
    curveSegments: 14,
  });
  // Center along Z extrusion depth and align X forward -> -Z forward
  geo.translate(0, 0, -0.09);
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

export class PieceFactory {
  private geos: SharedGeometries;

  constructor() {
    this.geos = {
      feltPad: new THREE.CylinderGeometry(0.35, 0.365, 0.035, 28),

      pawnBody: new THREE.LatheGeometry(
        toVec2([
          [0.001, 0.035],
          [0.32, 0.035],
          [0.32, 0.09],
          [0.27, 0.13],
          [0.22, 0.19],
          [0.14, 0.36],
          [0.115, 0.56],
          [0.165, 0.60],
          [0.125, 0.64],
          [0.001, 0.64],
        ]),
        28,
      ),
      pawnHead: new THREE.SphereGeometry(0.185, 24, 18),
      pawnCollar: new THREE.TorusGeometry(0.148, 0.022, 10, 24),

      rookBody: new THREE.LatheGeometry(
        toVec2([
          [0.001, 0.035],
          [0.35, 0.035],
          [0.35, 0.10],
          [0.29, 0.15],
          [0.24, 0.22],
          [0.20, 0.46],
          [0.19, 0.72],
          [0.265, 0.78],
          [0.275, 0.87],
          [0.22, 0.87],
          [0.21, 0.80],
          [0.001, 0.80],
        ]),
        28,
      ),
      rookRing: new THREE.TorusGeometry(0.218, 0.022, 10, 28),
      rookMerlon: new THREE.BoxGeometry(0.105, 0.13, 0.085),
      rookCap: new THREE.CylinderGeometry(0.21, 0.21, 0.04, 24),

      knightPedestal: new THREE.LatheGeometry(
        toVec2([
          [0.001, 0.035],
          [0.35, 0.035],
          [0.35, 0.10],
          [0.29, 0.15],
          [0.24, 0.24],
          [0.215, 0.34],
          [0.001, 0.34],
        ]),
        28,
      ),
      knightCollar: new THREE.TorusGeometry(0.225, 0.024, 10, 28),
      knightHead: buildKnightHeadGeometry(),
      knightEar: new THREE.ConeGeometry(0.042, 0.145, 8),
      knightMane: new THREE.BoxGeometry(0.055, 0.28, 0.09),

      bishopBody: new THREE.LatheGeometry(
        toVec2([
          [0.001, 0.035],
          [0.34, 0.035],
          [0.34, 0.10],
          [0.28, 0.15],
          [0.22, 0.22],
          [0.155, 0.48],
          [0.135, 0.68],
          [0.205, 0.73],
          [0.16, 0.77],
          [0.22, 0.90],
          [0.19, 1.04],
          [0.095, 1.15],
          [0.001, 1.19],
        ]),
        28,
      ),
      bishopCollar: new THREE.TorusGeometry(0.185, 0.022, 10, 28),
      bishopFinial: new THREE.SphereGeometry(0.068, 18, 14),
      bishopSlash: new THREE.BoxGeometry(0.32, 0.032, 0.045),

      queenBody: new THREE.LatheGeometry(
        toVec2([
          [0.001, 0.035],
          [0.37, 0.035],
          [0.37, 0.11],
          [0.31, 0.16],
          [0.25, 0.25],
          [0.175, 0.56],
          [0.15, 0.86],
          [0.235, 0.92],
          [0.18, 0.97],
          [0.245, 1.15],
          [0.20, 1.24],
          [0.12, 1.29],
          [0.001, 1.30],
        ]),
        32,
      ),
      queenCollar: new THREE.TorusGeometry(0.215, 0.024, 10, 30),
      queenBead: new THREE.SphereGeometry(0.045, 12, 10),
      queenFinial: new THREE.SphereGeometry(0.088, 20, 16),

      kingBody: new THREE.LatheGeometry(
        toVec2([
          [0.001, 0.035],
          [0.38, 0.035],
          [0.38, 0.115],
          [0.32, 0.17],
          [0.26, 0.27],
          [0.185, 0.62],
          [0.165, 0.96],
          [0.255, 1.02],
          [0.20, 1.07],
          [0.265, 1.26],
          [0.21, 1.35],
          [0.11, 1.39],
          [0.001, 1.40],
        ]),
        32,
      ),
      kingCollarLow: new THREE.TorusGeometry(0.235, 0.025, 10, 30),
      kingCollarHigh: new THREE.TorusGeometry(0.235, 0.02, 10, 30),
      kingCrossV: new THREE.BoxGeometry(0.068, 0.28, 0.068),
      kingCrossH: new THREE.BoxGeometry(0.21, 0.066, 0.066),
    };
  }

  public createPiece(
    type: PieceType,
    color: PieceColor,
    materials: PieceMaterials,
    castShadow: boolean,
  ): THREE.Group {
    const group = new THREE.Group();
    const bodyMat = color === 'w' ? materials.whiteBody : materials.blackBody;
    const trimMat = materials.accentMetal;
    const detailMat = color === 'w' ? materials.whiteTrim : materials.blackTrim;

    const addPart = (
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      pos: [number, number, number] = [0, 0, 0],
      rot: [number, number, number] = [0, 0, 0],
      scale: [number, number, number] = [1, 1, 1],
    ) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(pos[0], pos[1], pos[2]);
      m.rotation.set(rot[0], rot[1], rot[2]);
      m.scale.set(scale[0], scale[1], scale[2]);
      m.castShadow = castShadow;
      m.receiveShadow = true;
      group.add(m);
      return m;
    };

    // Grounded felt cushion pad on every Staunton piece (bottom sits at y = 0)
    const feltScale = type === 'p' ? 0.88 : type === 'k' || type === 'q' ? 1.04 : 0.96;
    addPart(this.geos.feltPad, materials.feltBase, [0, 0.0175, 0], [0, 0, 0], [feltScale, 1, feltScale]);

    if (type === 'p') {
      addPart(this.geos.pawnBody, bodyMat);
      addPart(this.geos.pawnCollar, trimMat, [0, 0.60, 0], [Math.PI / 2, 0, 0]);
      addPart(this.geos.pawnHead, bodyMat, [0, 0.78, 0]);
    } else if (type === 'r') {
      addPart(this.geos.rookBody, bodyMat);
      addPart(this.geos.rookRing, trimMat, [0, 0.73, 0], [Math.PI / 2, 0, 0]);
      addPart(this.geos.rookCap, detailMat, [0, 0.80, 0]);
      const merlonCount = 6;
      const radius = 0.228;
      for (let i = 0; i < merlonCount; i++) {
        const angle = (i / merlonCount) * Math.PI * 2;
        addPart(
          this.geos.rookMerlon,
          bodyMat,
          [Math.cos(angle) * radius, 0.92, Math.sin(angle) * radius],
          [0, -angle, 0],
        );
      }
    } else if (type === 'n') {
      addPart(this.geos.knightPedestal, bodyMat);
      addPart(this.geos.knightCollar, trimMat, [0, 0.33, 0], [Math.PI / 2, 0, 0]);
      addPart(this.geos.knightHead, bodyMat, [0, 0.31, 0]);
      // Left & right alert horse ears
      addPart(this.geos.knightEar, bodyMat, [-0.068, 1.05, -0.02], [-0.15, 0, 0.16]);
      addPart(this.geos.knightEar, bodyMat, [0.068, 1.05, -0.02], [-0.15, 0, -0.16]);
      // Sculpted dorsal mane ridge accent
      addPart(this.geos.knightMane, detailMat, [0, 0.72, 0.21], [0.22, 0, 0]);
      // White knights face -Z (toward rank 8), Black knights face +Z (toward rank 1)
      group.rotation.y = color === 'w' ? Math.PI : 0;
    } else if (type === 'b') {
      addPart(this.geos.bishopBody, bodyMat);
      addPart(this.geos.bishopCollar, trimMat, [0, 0.73, 0], [Math.PI / 2, 0, 0]);
      addPart(this.geos.bishopFinial, trimMat, [0, 1.24, 0]);
      // Iconic miter diagonal cleft inlay
      addPart(this.geos.bishopSlash, trimMat, [0.06, 1.01, 0], [0, 0, -0.68]);
    } else if (type === 'q') {
      addPart(this.geos.queenBody, bodyMat);
      addPart(this.geos.queenCollar, trimMat, [0, 0.92, 0], [Math.PI / 2, 0, 0]);
      addPart(this.geos.queenFinial, trimMat, [0, 1.37, 0]);
      // 8 sculpted crown coronet spires
      const beadCount = 8;
      const r = 0.215;
      for (let i = 0; i < beadCount; i++) {
        const a = (i / beadCount) * Math.PI * 2;
        addPart(
          this.geos.queenBead,
          trimMat,
          [Math.cos(a) * r, 1.23, Math.sin(a) * r],
        );
      }
    } else if (type === 'k') {
      addPart(this.geos.kingBody, bodyMat);
      addPart(this.geos.kingCollarLow, trimMat, [0, 1.02, 0], [Math.PI / 2, 0, 0]);
      addPart(this.geos.kingCollarHigh, trimMat, [0, 1.24, 0], [Math.PI / 2, 0, 0]);
      // Sovereign 3D cross finial
      addPart(this.geos.kingCrossV, trimMat, [0, 1.52, 0]);
      addPart(this.geos.kingCrossH, trimMat, [0, 1.56, 0]);
    }

    return group;
  }

  public dispose() {
    Object.values(this.geos).forEach((g) => g.dispose());
  }
}
