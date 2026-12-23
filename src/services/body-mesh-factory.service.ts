import { Injectable, inject } from '@angular/core';
import * as THREE from 'three';
import { AdobeFireflyTextureService } from './adobe-firefly-texture.service';
import {
  createOrthopedicBoneScrew,
  createOrthopedicFixationPlate,
  createBioactiveSilicaScaffold
} from '../engine/geometry/procedural-mesh';
import { IRawGpuMesh } from '../engine/core/renderer-backend.interface';

/**
 * Converts zero-overhead IRawGpuMesh interleaved buffer into a Three.js BufferGeometry.
 */
function rawGpuMeshToBufferGeometry(raw: IRawGpuMesh): THREE.BufferGeometry {
  const geom = new THREE.BufferGeometry();
  const vertexCount = raw.vertexData.length / 8;
  const positions = new Float32Array(vertexCount * 3);
  const normals = new Float32Array(vertexCount * 3);
  const uvs = new Float32Array(vertexCount * 2);

  for (let i = 0; i < vertexCount; i++) {
    const src = i * 8;
    positions[i * 3] = raw.vertexData[src];
    positions[i * 3 + 1] = raw.vertexData[src + 1];
    positions[i * 3 + 2] = raw.vertexData[src + 2];

    normals[i * 3] = raw.vertexData[src + 3];
    normals[i * 3 + 1] = raw.vertexData[src + 4];
    normals[i * 3 + 2] = raw.vertexData[src + 5];

    uvs[i * 2] = raw.vertexData[src + 6];
    uvs[i * 2 + 1] = raw.vertexData[src + 7];
  }

  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geom.setIndex(new THREE.BufferAttribute(raw.indexData, 1));
  geom.computeBoundingBox();
  geom.computeBoundingSphere();
  return geom;
}

/**
 * Builds an anatomically contoured, non-cylindrical LatheGeometry from [radius, y] control points,
 * applying realistic mediolateral/anteroposterior proportion scaling and optional sculptural offsets.
 */
function createSculptedLatheGeometry(
  profile: Array<[number, number]>,
  segments = 32,
  scaleX = 1.0,
  scaleZ = 1.0,
  sculpt?: (x: number, y: number, z: number) => [number, number, number]
): THREE.BufferGeometry {
  const pts = profile.map(([r, y]) => new THREE.Vector2(Math.max(0.0005, r), y));
  const geom = new THREE.LatheGeometry(pts, segments);
  const pos = geom.attributes['position'] as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i) * scaleX;
    let y = pos.getY(i);
    let z = pos.getZ(i) * scaleZ;
    if (sculpt) {
      [x, y, z] = sculpt(x, y, z);
    }
    pos.setXYZ(i, x, y, z);
  }

  pos.needsUpdate = true;
  geom.computeVertexNormals();
  geom.computeBoundingBox();
  geom.computeBoundingSphere();
  return geom;
}

export type FitzpatrickSkinType = 'I' | 'II' | 'III' | 'IV' | 'V' | 'VI';
export type MonkSkinTone = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;
export const DEFAULT_MONK_SKIN_TONE: MonkSkinTone = 6;
export const WARM_ANATOMICAL_BONE_HEX = 0xd9cdb4;
export const WARM_ANATOMICAL_CARTILAGE_HEX = 0xc8bca4;
export type AnatomicalArchetype = 'homo_sapiens_female' | 'homo_sapiens_male' | 'homo_sapiens_senior' | 'homo_sapiens_pediatric' | 'ecorche' | 'pongo_pygmaeus';

export interface IMannequinBuildResult {
  group: THREE.Group;
  parts: Map<string, THREE.Group | THREE.Mesh>;
}

@Injectable({
  providedIn: 'root'
})
export class BodyMeshFactoryService {
  private fireflyTexture = inject(AdobeFireflyTextureService);

  /**
   * Returns Hex PBR color for a given Fitzpatrick skin phototype.
   */
  getFitzpatrickColor(type: FitzpatrickSkinType): number {
    switch (type) {
      case 'I': return 0xf7d0b5;
      case 'II': return 0xf3c5a6;
      case 'III': return 0xd8a07c;
      case 'IV': return 0xaa724b;
      case 'V': return 0x7a4929;
      case 'VI': return 0x422614;
      default: return 0xd8a07c;
    }
  }

  /**
   * Returns calibrated Hex PBR color for the 10-point Monk Skin Tone (MST 1-10) scale,
   * avoiding stark #FFFFFF / porcelain white defaults (defaults to MST-6 warm bronze/ochre).
   */
  getMonkSkinToneColor(mst: number = DEFAULT_MONK_SKIN_TONE): number {
    const clamped = Math.max(1, Math.min(10, Math.round(mst)));
    const palette: Record<number, number> = {
      1: 0xebd9c8,
      2: 0xe5ceb8,
      3: 0xe2c49f,
      4: 0xd8b384,
      5: 0xc69b6d,
      6: 0xa07e56,
      7: 0x825c43,
      8: 0x604134,
      9: 0x3a312a,
      10: 0x292420
    };
    return palette[clamped] ?? palette[DEFAULT_MONK_SKIN_TONE];
  }

  /**
   * Normalizes imported .glb/.gltf or procedural mesh albedo colors so untextured
   * chalk-white (>= 0xf0f0ee, e.g. 0xffffff / 0xfdfdfd / 0xf5f5f4) never renders stark white.
   */
  standardizeAnatomicalAlbedo(
    rawHex: number | undefined | null,
    layer: string = 'skin',
    mst: number = DEFAULT_MONK_SKIN_TONE
  ): number {
    const isNearWhite =
      rawHex === undefined ||
      rawHex === null ||
      (((rawHex >> 16) & 0xff) >= 0xf0 && ((rawHex >> 8) & 0xff) >= 0xf0 && (rawHex & 0xff) >= 0xee);

    if (!isNearWhite) {
      return rawHex;
    }

    if (layer === 'skin') {
      return this.getMonkSkinToneColor(mst);
    }
    if (layer === 'muscle') {
      return 0xbe123c;
    }
    if (layer === 'bone') {
      return WARM_ANATOMICAL_BONE_HEX;
    }
    return WARM_ANATOMICAL_CARTILAGE_HEX;
  }

  /**
   * Creates the anatomically proportioned studio mannequin group using tapered LatheGeometry
   * silhouettes and warm Monk Skin Tone matte PBR materials alongside internal skeletal,
   * muscular, visceral, neurovascular, dermatome, chakra, meridian, and orthopedic layers.
   */
  createMannequinGroup(
    phototype: FitzpatrickSkinType = 'III',
    archetype: AnatomicalArchetype = 'homo_sapiens_male'
  ): IMannequinBuildResult {
    const mannequinGroup = new THREE.Group();
    mannequinGroup.name = `mannequin_${archetype}`;
    const parts = new Map<string, THREE.Group | THREE.Mesh>();

    const isEcorche = archetype === 'ecorche';
    const isFemale = archetype === 'homo_sapiens_female';
    const isSenior = archetype === 'homo_sapiens_senior';
    const isPediatric = archetype === 'homo_sapiens_pediatric';
    const isPrimate = archetype === 'pongo_pygmaeus';

    // Subtle matte surface micro-grain textures
    const skinTexture = this.fireflyTexture.getFireflyTexture('skin');
    const muscleTexture = this.fireflyTexture.getFireflyTexture('muscle');
    const boneTexture = this.fireflyTexture.getFireflyTexture('skeleton');

    // Warm matte studio dermis harmonizing Fitzpatrick phototype with MST-6 bronze (zero chalk-white bleaching)
    const baseSkinHex = this.getFitzpatrickColor(phototype);
    const studioClayColor = new THREE.Color(baseSkinHex).lerp(new THREE.Color(this.getMonkSkinToneColor()), 0.25);

    // 1. Matte Architectural Studio Material Suite (roughness ~0.80, metalness 0.0, zero balloon shine)
    const skinMaterial = new THREE.MeshStandardMaterial({
      color: studioClayColor,
      bumpMap: skinTexture,
      bumpScale: 0.008,
      roughness: 0.82,
      metalness: 0.0,
      emissive: 0x000000,
      emissiveIntensity: 0.0,
      transparent: isEcorche,
      opacity: isEcorche ? 0.08 : 1.0,
      depthWrite: !isEcorche
    });

    const muscleMaterial = new THREE.MeshStandardMaterial({
      color: 0x9b3038,
      bumpMap: muscleTexture,
      bumpScale: 0.04,
      roughness: 0.76,
      metalness: 0.0,
      transparent: !isEcorche,
      opacity: isEcorche ? 1.0 : 0.85,
      depthWrite: isEcorche
    });

    const boneMaterial = new THREE.MeshStandardMaterial({
      color: WARM_ANATOMICAL_BONE_HEX,
      bumpMap: boneTexture,
      bumpScale: 0.018,
      roughness: 0.72,
      metalness: 0.0,
      transparent: !isEcorche,
      opacity: isEcorche ? 1.0 : 0.92,
      depthWrite: isEcorche
    });

    const jointMaterial = new THREE.MeshStandardMaterial({
      color: WARM_ANATOMICAL_CARTILAGE_HEX,
      roughness: 0.68,
      metalness: 0.0,
      transparent: true,
      opacity: 0.88,
      depthWrite: false
    });

    const organMaterial = new THREE.MeshStandardMaterial({
      color: 0xb9384a,
      roughness: 0.58,
      metalness: 0.0,
      emissive: 0x4c121b,
      emissiveIntensity: 0.06,
      transparent: true,
      opacity: 0.95
    });

    const heartMaterial = new THREE.MeshStandardMaterial({
      color: 0xb44332,
      roughness: 0.55,
      metalness: 0.0,
      emissive: 0x5c1912,
      emissiveIntensity: 0.08,
      transparent: true,
      opacity: 0.96
    });

    const lungMaterial = new THREE.MeshStandardMaterial({
      color: 0x6f8fa6,
      roughness: 0.68,
      metalness: 0.0,
      emissive: 0x1e3a4c,
      emissiveIntensity: 0.05,
      transparent: true,
      opacity: 0.90
    });

    const liverMaterial = new THREE.MeshStandardMaterial({
      color: 0x7c4329,
      roughness: 0.62,
      metalness: 0.0,
      emissive: 0x3b1d10,
      emissiveIntensity: 0.05,
      transparent: true,
      opacity: 0.94
    });

    const kidneyMaterial = new THREE.MeshStandardMaterial({
      color: 0x862c32,
      roughness: 0.58,
      metalness: 0.0,
      emissive: 0x3d1014,
      emissiveIntensity: 0.05,
      transparent: true,
      opacity: 0.94
    });

    const arteryMaterial = new THREE.MeshStandardMaterial({
      color: 0xc0392b,
      roughness: 0.55,
      metalness: 0.0,
      emissive: 0x5c130d,
      emissiveIntensity: 0.08,
      transparent: true,
      opacity: 0.95
    });

    const veinMaterial = new THREE.MeshStandardMaterial({
      color: 0x2c6ca6,
      roughness: 0.58,
      metalness: 0.0,
      emissive: 0x0f2d4a,
      emissiveIntensity: 0.06,
      transparent: true,
      opacity: 0.92
    });

    const nerveMaterial = new THREE.MeshStandardMaterial({
      color: 0xd9a84e,
      roughness: 0.60,
      metalness: 0.0,
      emissive: 0x634818,
      emissiveIntensity: 0.08,
      transparent: true,
      opacity: 0.95
    });

    const dermatomeMaterial = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      roughness: 0.65,
      metalness: 0.0,
      emissive: 0x0369a1,
      emissiveIntensity: 0.12,
      transparent: true,
      opacity: 0.55,
      wireframe: true
    });

    const chakraMaterial = new THREE.MeshStandardMaterial({
      color: 0x7c3aed,
      roughness: 0.35,
      metalness: 0.15,
      emissive: 0x5b21b6,
      emissiveIntensity: 0.25,
      transparent: true,
      opacity: 0.9
    });

    const meridianMaterial = new THREE.MeshStandardMaterial({
      color: 0x0f766e,
      roughness: 0.40,
      metalness: 0.1,
      emissive: 0x115e59,
      emissiveIntensity: 0.22,
      transparent: true,
      opacity: 0.9
    });

    const toothMaterial = new THREE.MeshStandardMaterial({
      color: 0xf5f4ef,
      roughness: 0.38,
      metalness: 0.0,
      emissive: 0x000000,
      emissiveIntensity: 0.0
    });

    // Surgical Grade 5 Titanium (Ti-6Al-4V) Orthopedic Fixation Hardware Material
    const titaniumHardwareMaterial = new THREE.MeshStandardMaterial({
      color: 0x9ca3af,
      roughness: 0.28,
      metalness: 0.88,
      emissive: 0x27272a,
      emissiveIntensity: 0.10,
      transparent: false,
      opacity: 1.0,
      depthWrite: true
    });

    // Bioactive Silica Osteoconductive Scaffold (Bioglass 45S5 SiO2-CaO-P2O5-Na2O) Material
    const bioactiveSilicaMaterial = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      roughness: 0.28,
      metalness: 0.08,
      emissive: 0x0369a1,
      emissiveIntensity: 0.22,
      transparent: true,
      opacity: 0.90,
      depthWrite: true
    });

    // Helper: Register part & attach touch target proxy
    const addPart = (id: string, groupOrMesh: THREE.Group | THREE.Mesh) => {
      groupOrMesh.userData['id'] = id;
      parts.set(id, groupOrMesh);
      mannequinGroup.add(groupOrMesh);

      const meshes: THREE.Mesh[] = [];
      if (groupOrMesh instanceof THREE.Mesh) {
        meshes.push(groupOrMesh);
      } else {
        groupOrMesh.traverse((child) => {
          if (child instanceof THREE.Mesh && !child.userData['isTouchProxy']) {
            meshes.push(child);
          }
        });
      }

      meshes.forEach((mesh) => {
        if (!mesh.userData['id']) mesh.userData['id'] = id;

        // Generous Fitts's Law invisible touch hitbox (1.22x scale to stay accurate without overlapping neighbors)
        const proxyGeom = mesh.geometry.clone();
        proxyGeom.scale(1.22, 1.22, 1.22);
        const proxyMesh = new THREE.Mesh(
          proxyGeom,
          new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
        );
        proxyMesh.position.copy(mesh.position);
        proxyMesh.rotation.copy(mesh.rotation);
        proxyMesh.scale.copy(mesh.scale);
        proxyMesh.userData['id'] = id;
        proxyMesh.userData['isTouchProxy'] = true;
        mannequinGroup.add(proxyMesh);
      });
    };

    // Helper: Build mesh with layer metadata
    const createMesh = (
      geom: THREE.BufferGeometry,
      mat: THREE.Material,
      layer: 'skin' | 'muscle' | 'bone' | 'organ' | 'neurovascular' | 'dermatome' | 'chakra' | 'acupoint' | 'implant' | 'silica',
      pos?: [number, number, number],
      rot?: [number, number, number],
      scale?: [number, number, number]
    ): THREE.Mesh => {
      const mesh = new THREE.Mesh(geom, mat);
      mesh.userData['layer'] = layer;
      if (pos) mesh.position.set(pos[0], pos[1], pos[2]);
      if (rot) mesh.rotation.set(rot[0], rot[1], rot[2]);
      if (scale) mesh.scale.set(scale[0], scale[1], scale[2]);
      return mesh;
    };

    // --- CLASSICAL ANATOMICAL PROPORTIONS (7.5-Head Canon) ---
    const headScale = isPediatric ? 1.18 : (isPrimate ? 1.10 : 1.0);
    const torsoScaleY = isPediatric ? 0.84 : 1.0;
    const limbScaleY = isPediatric ? 0.80 : (isPrimate ? 1.22 : 1.0);
    const armLengthScale = isPrimate ? 1.32 : 1.0;
    const chestHalfW = isFemale ? 0.175 : (isPrimate ? 0.235 : 0.205);
    const waistHalfW = isFemale ? 0.118 : (isPrimate ? 0.165 : 0.142);
    const pelvicRadius = isFemale ? 0.176 : (isPrimate ? 0.185 : 0.162);
    const qAngle = isFemale ? 0.105 : (isPrimate ? 0.04 : 0.068);
    const kyphosisOffset = isSenior ? 0.028 : 0.0;

    // ==========================================
    // 1. HEAD, CRANIAL VAULT & SCULPTED NECK
    // ==========================================
    const headGroup = new THREE.Group();

    // Neurocranium & skull (internal skeletal layer)
    const craniumMesh = createMesh(
      createSculptedLatheGeometry(
        [
          [0.001, -0.105],
          [0.042, -0.095],
          [0.064, -0.055],
          [0.078, 0.00],
          [0.082, 0.055],
          [0.068, 0.100],
          [0.036, 0.125],
          [0.001, 0.132]
        ],
        28,
        0.92 * headScale,
        1.08 * headScale
      ),
      boneMaterial,
      'bone',
      [0, 1.82, -0.005]
    );
    headGroup.add(craniumMesh);

    // Mandible & jaw (skeletal layer)
    const jawMesh = createMesh(
      createSculptedLatheGeometry(
        [
          [0.001, -0.026],
          [0.036, -0.020],
          [0.052, 0.004],
          [0.054, 0.028],
          [0.001, 0.030]
        ],
        20,
        0.95 * headScale,
        1.02 * headScale
      ),
      boneMaterial,
      'bone',
      [0, 1.69, 0.022]
    );
    headGroup.add(jawMesh);

    // Masseter muscles
    const rMasseter = createMesh(new THREE.BoxGeometry(0.022, 0.048, 0.024), muscleMaterial, 'muscle', [0.052 * headScale, 1.71, 0.015]);
    const lMasseter = createMesh(new THREE.BoxGeometry(0.022, 0.048, 0.024), muscleMaterial, 'muscle', [-0.052 * headScale, 1.71, 0.015]);
    headGroup.add(rMasseter);
    headGroup.add(lMasseter);

    // Sculpted Head Habitus (Cranial vault -> zygomatic plane -> tapered jawline & chin)
    const headSkinGeom = createSculptedLatheGeometry(
      [
        [0.001, -0.150], // chin apex
        [0.032, -0.142], // chin
        [0.055, -0.112], // lower mandible
        [0.072, -0.068], // cheek / jaw angle
        [0.084, -0.012], // zygomatic arch
        [0.090, 0.042],  // temporal / brow
        [0.092, 0.088],  // parietal boss
        [0.078, 0.132],  // upper cranium
        [0.045, 0.160],  // crown shoulder
        [0.001, 0.170]   // vertex
      ],
      36,
      0.98 * headScale,
      1.12 * headScale,
      (x, y, z) => {
        // Subtle anterior brow/nose plane and posterior occipital fullness
        const isFront = z > 0;
        let outZ = z;
        let outX = x;
        if (isFront && y < -0.02) {
          // Taper anterior lower face gently toward chin
          const t = Math.min(1, (-0.02 - y) / 0.13);
          outX *= 1.0 - t * 0.18;
          outZ *= 1.0 - t * 0.06;
        }
        if (!isFront && y > 0.01 && y < 0.11) {
          // Occipital cranial swell
          outZ -= 0.010 * Math.sin(((y - 0.01) / 0.10) * Math.PI);
        }
        return [outX, y, outZ];
      }
    );
    const headSkin = createMesh(headSkinGeom, skinMaterial.clone(), 'skin', [0, 1.825, 0.0]);
    headGroup.add(headSkin);

    // Sculpted Neck & Sternocleidomastoid Transition (eliminates floating-egg head gap)
    const neckSkinGeom = createSculptedLatheGeometry(
      [
        [0.082, 0.00],  // trapezius / suprasternal flare into upper thorax
        [0.064, 0.032], // lower neck base
        [0.053, 0.085], // mid cervical cylinder
        [0.054, 0.145], // submental transition
        [0.062, 0.190]  // blends inside cranial base
      ],
      32,
      1.04 * headScale,
      0.94 * headScale,
      (x, y, z) => {
        // Gentle anterior cervical lordosis
        const zShift = -0.008 + (y / 0.19) * 0.008;
        return [x, y, z + zShift];
      }
    );
    const neckSkin = createMesh(neckSkinGeom, skinMaterial.clone(), 'skin', [0, 1.505 * torsoScaleY, 0.0]);
    headGroup.add(neckSkin);

    addPart('head', headGroup);

    // Brain Cerebrum
    const brainGroup = new THREE.Group();
    const cerebrum = createMesh(
      new THREE.SphereGeometry(0.072 * headScale, 24, 24),
      organMaterial.clone(),
      'organ',
      [0, 1.855, -0.01],
      [0, 0, 0],
      [0.92, 0.86, 1.12]
    );
    brainGroup.add(cerebrum);
    addPart('brain', brainGroup);

    // ==========================================
    // 2. THYROID & CERVICAL SPINE
    // ==========================================
    const thyroidMesh = createMesh(
      new THREE.TorusGeometry(0.032, 0.012, 14, 28),
      organMaterial.clone(),
      'organ',
      [0, 1.56 * torsoScaleY, 0.035],
      [Math.PI / 2, 0, 0]
    );
    addPart('thyroid', thyroidMesh);

    const cervicalGroup = new THREE.Group();
    for (let c = 0; c < 7; c++) {
      const cy = (1.64 - c * 0.022) * torsoScaleY;
      const vertMesh = createMesh(
        new THREE.CylinderGeometry(0.020, 0.022, 0.016, 14),
        boneMaterial,
        'bone',
        [0, cy, -0.024 + kyphosisOffset * 0.2]
      );
      cervicalGroup.add(vertMesh);
    }
    const rCarotid = createMesh(new THREE.CylinderGeometry(0.005, 0.005, 0.16, 8), arteryMaterial, 'neurovascular', [0.028, 1.59 * torsoScaleY, 0.015]);
    const lCarotid = createMesh(new THREE.CylinderGeometry(0.005, 0.005, 0.16, 8), arteryMaterial, 'neurovascular', [-0.028, 1.59 * torsoScaleY, 0.015]);
    const rJugular = createMesh(new THREE.CylinderGeometry(0.006, 0.006, 0.16, 8), veinMaterial, 'neurovascular', [0.036, 1.59 * torsoScaleY, 0.012]);
    const lJugular = createMesh(new THREE.CylinderGeometry(0.006, 0.006, 0.16, 8), veinMaterial, 'neurovascular', [-0.036, 1.59 * torsoScaleY, 0.012]);
    const rVagus = createMesh(new THREE.CylinderGeometry(0.003, 0.003, 0.16, 8), nerveMaterial, 'neurovascular', [0.032, 1.59 * torsoScaleY, 0.018]);
    const lVagus = createMesh(new THREE.CylinderGeometry(0.003, 0.003, 0.16, 8), nerveMaterial, 'neurovascular', [-0.032, 1.59 * torsoScaleY, 0.018]);
    cervicalGroup.add(rCarotid, lCarotid, rJugular, lJugular, rVagus, lVagus);
    addPart('spine_cervical', cervicalGroup);

    // ==========================================
    // 3. THORAX & CHEST (Sculpted Ribcage, Clavicles, Tapered Thoracic Habitus)
    // ==========================================
    const chestGroup = new THREE.Group();

    // Sternum
    const sternumMesh = createMesh(
      new THREE.BoxGeometry(0.036, 0.25 * torsoScaleY, 0.014),
      boneMaterial,
      'bone',
      [0, 1.35 * torsoScaleY, 0.088]
    );
    chestGroup.add(sternumMesh);

    // Bilateral Clavicles
    const clavicleLen = chestHalfW * 0.92;
    const rClavicle = createMesh(
      new THREE.CylinderGeometry(0.009, 0.011, clavicleLen, 12),
      boneMaterial,
      'bone',
      [clavicleLen * 0.48, 1.49 * torsoScaleY, 0.038],
      [0, 0, -Math.PI * 0.45]
    );
    const lClavicle = createMesh(
      new THREE.CylinderGeometry(0.009, 0.011, clavicleLen, 12),
      boneMaterial,
      'bone',
      [-clavicleLen * 0.48, 1.49 * torsoScaleY, 0.038],
      [0, 0, Math.PI * 0.45]
    );
    chestGroup.add(rClavicle, lClavicle);

    // 9 Rib Pairs (fitted inside sculpted thoracic depth)
    for (let r = 0; r < 9; r++) {
      const ry = (1.46 - r * 0.032) * torsoScaleY;
      const rx = (chestHalfW * 0.56) + Math.sin((r / 8) * Math.PI) * 0.048;
      const rRib = createMesh(
        new THREE.TorusGeometry(rx, 0.008, 8, 22, Math.PI * 0.82),
        boneMaterial,
        'bone',
        [0.008, ry, 0.002],
        [Math.PI * 0.5, -0.1, Math.PI - 0.2],
        [1.0, 0.72, 1.0]
      );
      const lRib = createMesh(
        new THREE.TorusGeometry(rx, 0.008, 8, 22, Math.PI * 0.82),
        boneMaterial,
        'bone',
        [-0.008, ry, 0.002],
        [Math.PI * 0.5, 0.1, -0.2],
        [1.0, 0.72, 1.0]
      );
      chestGroup.add(rRib, lRib);
    }

    // Pectoralis Major Plates (anatomically flattened against anterior ribcage)
    const pectRadius = isFemale ? 0.056 : (isPrimate ? 0.075 : 0.064);
    const rPectoral = createMesh(
      new THREE.CapsuleGeometry(pectRadius, 0.075, 4, 16),
      muscleMaterial,
      'muscle',
      [0.078, 1.36 * torsoScaleY, 0.068],
      [0.16, -0.18, 0.34],
      [1.0, 1.0, 0.52]
    );
    const lPectoral = createMesh(
      new THREE.CapsuleGeometry(pectRadius, 0.075, 4, 16),
      muscleMaterial,
      'muscle',
      [-0.078, 1.36 * torsoScaleY, 0.068],
      [0.16, 0.18, -0.34],
      [1.0, 1.0, 0.52]
    );
    chestGroup.add(rPectoral, lPectoral);

    // Sculpted Thoracic Habitus (Trapezius slope -> clavicle breadth -> ribcage -> waist taper)
    const chestSkinGeom = createSculptedLatheGeometry(
      [
        [waistHalfW * 1.06, -0.215 * torsoScaleY], // lower ribcage junction with abdomen
        [chestHalfW * 0.82, -0.125 * torsoScaleY], // inferior thorax
        [chestHalfW * 0.94, -0.020 * torsoScaleY], // mid-pectoral plane
        [chestHalfW * 1.02, 0.080 * torsoScaleY],  // upper chest / axilla
        [chestHalfW * 0.96, 0.155 * torsoScaleY],  // acromial shoulder shelf
        [chestHalfW * 0.62, 0.200 * torsoScaleY],  // trapezius slope
        [0.068, 0.235 * torsoScaleY]               // seamless neck base junction
      ],
      40,
      1.0,
      0.64,
      (x, y, z) => {
        // Subtle anterior chest prominence & posterior scapular curvature
        let outZ = z;
        const normY = (y + 0.215 * torsoScaleY) / (0.45 * torsoScaleY);
        if (z > 0 && normY > 0.25 && normY < 0.78) {
          outZ += Math.sin(((normY - 0.25) / 0.53) * Math.PI) * (isFemale ? 0.022 : 0.012);
        }
        if (z < 0 && normY > 0.35 && normY < 0.85) {
          outZ -= Math.sin(((normY - 0.35) / 0.50) * Math.PI) * (0.012 + kyphosisOffset * 0.5);
        }
        return [x, y, outZ];
      }
    );
    const chestSkin = createMesh(chestSkinGeom, skinMaterial.clone(), 'skin', [0, 1.325 * torsoScaleY, 0.0]);
    chestGroup.add(chestSkin);

    addPart('chest', chestGroup);

    // Heart
    const heartGroup = new THREE.Group();
    const heartMesh = createMesh(
      new THREE.SphereGeometry(0.062, 24, 24),
      heartMaterial,
      'organ',
      [-0.032, 1.29 * torsoScaleY, 0.025],
      [0, 0, 0.18],
      [0.86, 1.08, 0.82]
    );
    const aortaArch = createMesh(
      new THREE.TorusGeometry(0.020, 0.007, 12, 24, Math.PI),
      arteryMaterial,
      'organ',
      [-0.028, 1.36 * torsoScaleY, 0.024],
      [0, 0, Math.PI * 0.3]
    );
    heartGroup.add(heartMesh, aortaArch);
    addPart('heart', heartGroup);

    // Bilateral Lungs
    const lungsGroup = new THREE.Group();
    const rLung = createMesh(
      new THREE.CapsuleGeometry(0.052, 0.18 * torsoScaleY, 12, 16),
      lungMaterial,
      'organ',
      [0.088, 1.30 * torsoScaleY, 0.008],
      [0, 0, 0],
      [1.0, 1.0, 0.78]
    );
    const lLung = createMesh(
      new THREE.CapsuleGeometry(0.048, 0.17 * torsoScaleY, 12, 16),
      lungMaterial,
      'organ',
      [-0.092, 1.30 * torsoScaleY, 0.008],
      [0, 0, 0],
      [1.0, 1.0, 0.78]
    );
    lungsGroup.add(rLung, lLung);
    addPart('lungs', lungsGroup);

    // Thoracic Spine (T1-T12 with Kyphotic S-curve)
    const thoracicSpineGroup = new THREE.Group();
    for (let t = 0; t < 12; t++) {
      const ty = (1.44 - t * 0.034) * torsoScaleY;
      const sCurve = Math.sin((t / 12) * Math.PI) * 0.022 + kyphosisOffset;
      const tVert = createMesh(
        new THREE.CylinderGeometry(0.024, 0.027, 0.026, 14),
        boneMaterial,
        'bone',
        [0, ty, -0.042 - sCurve]
      );
      thoracicSpineGroup.add(tVert);
    }
    addPart('spine_thoracic', thoracicSpineGroup);

    // ==========================================
    // 4. ABDOMEN & DIGESTIVE ORGANS (Sculpted Natural Waist)
    // ==========================================
    const abdoGroup = new THREE.Group();

    // Rectus Abdominis
    for (let a = 0; a < 3; a++) {
      const ay = (1.11 - a * 0.068) * torsoScaleY;
      const rAbs = createMesh(new THREE.BoxGeometry(0.052, 0.052, 0.024), muscleMaterial, 'muscle', [0.034, ay, 0.072]);
      const lAbs = createMesh(new THREE.BoxGeometry(0.052, 0.052, 0.024), muscleMaterial, 'muscle', [-0.034, ay, 0.072]);
      abdoGroup.add(rAbs, lAbs);
    }

    // External Obliques
    const rOblique = createMesh(new THREE.CapsuleGeometry(0.036, 0.18 * torsoScaleY, 4, 14), muscleMaterial, 'muscle', [waistHalfW * 0.76, 1.02 * torsoScaleY, 0.01], [0.08, 0, -0.14], [0.85, 1.0, 0.72]);
    const lOblique = createMesh(new THREE.CapsuleGeometry(0.036, 0.18 * torsoScaleY, 4, 14), muscleMaterial, 'muscle', [-waistHalfW * 0.76, 1.02 * torsoScaleY, 0.01], [0.08, 0, 0.14], [0.85, 1.0, 0.72]);
    abdoGroup.add(rOblique, lOblique);

    // Sculpted Abdomen / Waist Habitus (seamless taper between lower ribs and iliac crest)
    const abdoSkinGeom = createSculptedLatheGeometry(
      [
        [pelvicRadius * 0.98, -0.165 * torsoScaleY], // iliac crest flare
        [waistHalfW * 1.02, -0.075 * torsoScaleY],   // lower umbilical taper
        [waistHalfW * 0.96, 0.025 * torsoScaleY],    // natural anatomical waist
        [waistHalfW * 1.04, 0.115 * torsoScaleY],    // costal margin
        [waistHalfW * 1.12, 0.185 * torsoScaleY]     // blends smoothly into lower chest
      ],
      40,
      1.0,
      0.66,
      (x, y, z) => {
        // Subtle anterior abdominal contour and lumbar lordosis curve in back
        let outZ = z;
        const normY = (y + 0.165 * torsoScaleY) / (0.35 * torsoScaleY);
        if (z < 0) {
          outZ += Math.sin(normY * Math.PI) * 0.012; // gentle lumbar curve inward
        }
        return [x, y, outZ];
      }
    );
    const abdoSkin = createMesh(abdoSkinGeom, skinMaterial.clone(), 'skin', [0, 0.985 * torsoScaleY, 0.0]);
    abdoGroup.add(abdoSkin);

    addPart('abdomen', abdoGroup);

    // Liver
    const liverGroup = new THREE.Group();
    const liverMesh = createMesh(
      new THREE.ConeGeometry(0.085, 0.12, 20),
      liverMaterial,
      'organ',
      [0.062, 0.98 * torsoScaleY, 0.022],
      [0, 0, -Math.PI / 5],
      [1.0, 1.0, 0.70]
    );
    liverGroup.add(liverMesh);
    addPart('liver', liverGroup);

    // Stomach
    const stomachGroup = new THREE.Group();
    const stomachMesh = createMesh(
      new THREE.TorusGeometry(0.052, 0.028, 14, 22),
      organMaterial.clone(),
      'organ',
      [-0.055, 0.96 * torsoScaleY, 0.022],
      [0, 0, 0],
      [1.0, 1.0, 0.72]
    );
    stomachGroup.add(stomachMesh);
    addPart('stomach', stomachGroup);

    // Bilateral Kidneys (Right kidney anatomically displaced inferiorly by right hepatic lobe)
    const kidneysGroup = new THREE.Group();
    const rKidney = createMesh(
      new THREE.SphereGeometry(0.036, 16, 16),
      kidneyMaterial,
      'organ',
      [0.072, 0.865 * torsoScaleY, -0.048],
      [0, 0, 0],
      [0.78, 1.18, 0.65]
    );
    const lKidney = createMesh(
      new THREE.SphereGeometry(0.036, 16, 16),
      kidneyMaterial,
      'organ',
      [-0.072, 0.895 * torsoScaleY, -0.048],
      [0, 0, 0],
      [0.78, 1.18, 0.65]
    );
    kidneysGroup.add(rKidney, lKidney);
    addPart('kidneys', kidneysGroup);

    // Lumbar Spine (L1-L5)
    const lumbarGroup = new THREE.Group();
    for (let l = 0; l < 5; l++) {
      const ly = (0.98 - l * 0.036) * torsoScaleY;
      const lordosis = Math.sin((l / 4) * Math.PI) * 0.016;
      const lVert = createMesh(
        new THREE.CylinderGeometry(0.028, 0.031, 0.028, 14),
        boneMaterial,
        'bone',
        [0, ly, -0.040 + lordosis]
      );
      lumbarGroup.add(lVert);
    }
    const l4l5Disc = createMesh(new THREE.CylinderGeometry(0.026, 0.026, 0.014, 14), jointMaterial, 'bone', [0, 0.87 * torsoScaleY, -0.028]);
    const sciaticNerve = createMesh(new THREE.SphereGeometry(0.010, 12, 12), nerveMaterial, 'neurovascular', [0.026, 0.87 * torsoScaleY, -0.034]);
    lumbarGroup.add(l4l5Disc, sciaticNerve);
    addPart('spine_lumbar', lumbarGroup);

    // ==========================================
    // 5. PELVIS & SACRUM (Sculpted Hip & Gluteal Contour)
    // ==========================================
    const pelvisGroup = new THREE.Group();

    const pelvicTorus = createMesh(
      new THREE.TorusGeometry(pelvicRadius * 0.76, 0.028, 12, 24, Math.PI * 1.12),
      boneMaterial,
      'bone',
      [0, 0.76 * torsoScaleY, -0.008],
      [Math.PI * 0.46, 0, 0]
    );
    const iliacWings = createMesh(
      new THREE.BoxGeometry(pelvicRadius * 1.12, 0.11, 0.055),
      boneMaterial,
      'bone',
      [0, 0.73 * torsoScaleY, 0.016]
    );
    pelvisGroup.add(pelvicTorus, iliacWings);

    const rGlute = createMesh(
      new THREE.SphereGeometry(0.064, 16, 16),
      muscleMaterial,
      'muscle',
      [0.075, 0.69 * torsoScaleY, -0.036],
      [0, 0, 0],
      [0.95, 1.12, 0.85]
    );
    const lGlute = createMesh(
      new THREE.SphereGeometry(0.064, 16, 16),
      muscleMaterial,
      'muscle',
      [-0.075, 0.69 * torsoScaleY, -0.036],
      [0, 0, 0],
      [0.95, 1.12, 0.85]
    );
    pelvisGroup.add(rGlute, lGlute);

    // Sculpted Pelvic Habitus (iliac flare -> greater trochanter -> gluteal fullness -> pelvic base)
    const pelvisSkinGeom = createSculptedLatheGeometry(
      [
        [0.001, -0.155 * torsoScaleY],               // closed pelvic floor apex
        [pelvicRadius * 0.72, -0.130 * torsoScaleY], // inferior hip crease
        [pelvicRadius * 0.98, -0.050 * torsoScaleY], // greater trochanter breadth
        [pelvicRadius * 1.03, 0.045 * torsoScaleY],  // hip / iliac prominence
        [pelvicRadius * 0.99, 0.135 * torsoScaleY]   // blends into abdomen iliac crest
      ],
      40,
      1.0,
      0.68,
      (x, y, z) => {
        let outZ = z;
        const normY = (y + 0.155 * torsoScaleY) / (0.29 * torsoScaleY);
        if (z < 0 && normY > 0.15 && normY < 0.85) {
          // Subtle anatomical gluteal curve posteriorly
          outZ -= Math.sin(((normY - 0.15) / 0.70) * Math.PI) * (isFemale ? 0.022 : 0.015);
        }
        return [x, y, outZ];
      }
    );
    const pelvisSkin = createMesh(pelvisSkinGeom, skinMaterial.clone(), 'skin', [0, 0.705 * torsoScaleY, 0.0]);
    pelvisGroup.add(pelvisSkin);

    addPart('pelvis', pelvisGroup);

    // Sacrum & Coccyx
    const sacralGroup = new THREE.Group();
    const sacrumMesh = createMesh(
      new THREE.ConeGeometry(0.038, 0.12 * torsoScaleY, 14),
      boneMaterial,
      'bone',
      [0, 0.74 * torsoScaleY, -0.046],
      [Math.PI, 0, 0]
    );
    sacralGroup.add(sacrumMesh);
    addPart('spine_sacral', sacralGroup);

    // ==========================================
    // 6. UPPER EXTREMITIES (Tapered Deltoids, Sculpted Arms, Wrists & Hands)
    // ==========================================
    const shoulderX = chestHalfW * 0.94;
    const armTopX = shoulderX + 0.022;
    const armOutAngle = 0.060; // natural resting abduction away from hips
    const armCenterX = armTopX + Math.sin(armOutAngle) * 0.25 * armLengthScale;

    // Sculpted Deltoid Cap Geometry (teardrop taper blending smoothly into clavicle & upper arm)
    const deltoidSkinGeom = createSculptedLatheGeometry(
      [
        [0.048, -0.095],
        [0.058, -0.032],
        [0.064, 0.020],
        [0.056, 0.058],
        [0.026, 0.078],
        [0.001, 0.084]
      ],
      28,
      0.94,
      0.92
    );

    // Right Shoulder
    const rShoulderGroup = new THREE.Group();
    rShoulderGroup.add(createMesh(new THREE.SphereGeometry(0.044, 14, 14), jointMaterial, 'bone', [shoulderX, 1.44 * torsoScaleY, 0.004]));
    rShoulderGroup.add(createMesh(new THREE.SphereGeometry(0.054, 16, 16), muscleMaterial, 'muscle', [shoulderX + 0.004, 1.44 * torsoScaleY, 0.006], undefined, [0.95, 1.15, 0.90]));
    rShoulderGroup.add(createMesh(deltoidSkinGeom.clone(), skinMaterial.clone(), 'skin', [shoulderX + 0.004, 1.435 * torsoScaleY, 0.002], [0, 0, -0.14]));
    addPart('r_shoulder', rShoulderGroup);

    // Left Shoulder
    const lShoulderGroup = new THREE.Group();
    lShoulderGroup.add(createMesh(new THREE.SphereGeometry(0.044, 14, 14), jointMaterial, 'bone', [-shoulderX, 1.44 * torsoScaleY, 0.004]));
    lShoulderGroup.add(createMesh(new THREE.SphereGeometry(0.054, 16, 16), muscleMaterial, 'muscle', [-shoulderX - 0.004, 1.44 * torsoScaleY, 0.006], undefined, [0.95, 1.15, 0.90]));
    lShoulderGroup.add(createMesh(deltoidSkinGeom.clone(), skinMaterial.clone(), 'skin', [-shoulderX - 0.004, 1.435 * torsoScaleY, 0.002], [0, 0, 0.14]));
    addPart('l_shoulder', lShoulderGroup);

    // Sculpted Arm Habitus (upper arm biceps/triceps -> elbow pinch -> forearm swell -> slender wrist)
    const armSkinGeom = createSculptedLatheGeometry(
      [
        [0.024, -0.295 * armLengthScale], // slender wrist
        [0.030, -0.220 * armLengthScale], // distal forearm
        [0.041, -0.110 * armLengthScale], // brachioradialis / proximal forearm swell
        [0.036, -0.020 * armLengthScale], // anatomical elbow pinch
        [0.045, 0.080 * armLengthScale],  // mid-biceps / triceps belly
        [0.050, 0.190 * armLengthScale],  // proximal upper arm
        [0.048, 0.275 * armLengthScale],  // blends inside deltoid cap
        [0.024, 0.300 * armLengthScale]
      ],
      28,
      0.92,
      1.02
    );

    const armCenterY = 1.13 * torsoScaleY;

    // Right Arm
    const rArmGroup = new THREE.Group();
    rArmGroup.add(createMesh(new THREE.CylinderGeometry(0.014, 0.017, 0.26 * armLengthScale, 10), boneMaterial, 'bone', [armCenterX - 0.008, 1.27 * torsoScaleY, 0.006], [0, 0, armOutAngle]));
    rArmGroup.add(createMesh(new THREE.CapsuleGeometry(0.034, 0.21 * armLengthScale, 4, 14), muscleMaterial, 'muscle', [armCenterX - 0.008, 1.27 * torsoScaleY, 0.010], [0, 0, armOutAngle]));
    rArmGroup.add(createMesh(new THREE.CylinderGeometry(0.011, 0.014, 0.24 * armLengthScale, 10), boneMaterial, 'bone', [armCenterX + 0.008, 0.99 * torsoScaleY, 0.010], [0, 0, armOutAngle]));
    rArmGroup.add(createMesh(new THREE.CapsuleGeometry(0.028, 0.20 * armLengthScale, 4, 14), muscleMaterial, 'muscle', [armCenterX + 0.008, 0.99 * torsoScaleY, 0.012], [0, 0, armOutAngle]));
    rArmGroup.add(createMesh(armSkinGeom.clone(), skinMaterial.clone(), 'skin', [armCenterX, armCenterY, 0.006], [0, 0, armOutAngle]));
    addPart('r_arm', rArmGroup);

    // Left Arm
    const lArmGroup = new THREE.Group();
    lArmGroup.add(createMesh(new THREE.CylinderGeometry(0.014, 0.017, 0.26 * armLengthScale, 10), boneMaterial, 'bone', [-armCenterX + 0.008, 1.27 * torsoScaleY, 0.006], [0, 0, -armOutAngle]));
    lArmGroup.add(createMesh(new THREE.CapsuleGeometry(0.034, 0.21 * armLengthScale, 4, 14), muscleMaterial, 'muscle', [-armCenterX + 0.008, 1.27 * torsoScaleY, 0.010], [0, 0, -armOutAngle]));
    lArmGroup.add(createMesh(new THREE.CylinderGeometry(0.011, 0.014, 0.24 * armLengthScale, 10), boneMaterial, 'bone', [-armCenterX - 0.008, 0.99 * torsoScaleY, 0.010], [0, 0, -armOutAngle]));
    lArmGroup.add(createMesh(new THREE.CapsuleGeometry(0.028, 0.20 * armLengthScale, 4, 14), muscleMaterial, 'muscle', [-armCenterX - 0.008, 0.99 * torsoScaleY, 0.012], [0, 0, -armOutAngle]));
    lArmGroup.add(createMesh(armSkinGeom.clone(), skinMaterial.clone(), 'skin', [-armCenterX, armCenterY, 0.006], [0, 0, -armOutAngle]));
    addPart('l_arm', lArmGroup);

    // Sculpted Hand Geometry (tapered anatomical palm + fingers, no blocky Lego mittens)
    const handSkinGeom = createSculptedLatheGeometry(
      [
        [0.001, -0.095], // fingertips apex
        [0.022, -0.075], // phalanges
        [0.036, -0.020], // metacarpal palm
        [0.035, 0.030],  // thenar / hypothenar heel
        [0.024, 0.068],  // wrist joint junction
        [0.001, 0.074]
      ],
      22,
      0.42, // mediolateral thickness (palms facing medially in anatomical neutral)
      1.12  // anteroposterior palm width
    );
    const handX = armCenterX + Math.sin(armOutAngle) * 0.31 * armLengthScale;
    const handY = (0.77 - (armLengthScale - 1.0) * 0.28) * torsoScaleY;

    // Right Hand
    const rHandGroup = new THREE.Group();
    rHandGroup.add(createMesh(new THREE.BoxGeometry(0.016, 0.11, 0.048), boneMaterial, 'bone', [handX, handY, 0.008]));
    rHandGroup.add(createMesh(new THREE.BoxGeometry(0.020, 0.12, 0.056), muscleMaterial, 'muscle', [handX, handY, 0.008]));
    rHandGroup.add(createMesh(handSkinGeom.clone(), skinMaterial.clone(), 'skin', [handX, handY, 0.008], [0, 0, armOutAngle * 0.6]));
    addPart('r_hand', rHandGroup);

    // Left Hand
    const lHandGroup = new THREE.Group();
    lHandGroup.add(createMesh(new THREE.BoxGeometry(0.016, 0.11, 0.048), boneMaterial, 'bone', [-handX, handY, 0.008]));
    lHandGroup.add(createMesh(new THREE.BoxGeometry(0.020, 0.12, 0.056), muscleMaterial, 'muscle', [-handX, handY, 0.008]));
    lHandGroup.add(createMesh(handSkinGeom.clone(), skinMaterial.clone(), 'skin', [-handX, handY, 0.008], [0, 0, -armOutAngle * 0.6]));
    addPart('l_hand', lHandGroup);

    // ==========================================
    // 7. LOWER EXTREMITIES (Tapered Thighs, Calves, Ankles & Sculpted Feet)
    // ==========================================
    const hipX = pelvicRadius * 0.56;
    const kneeX = hipX - Math.sin(qAngle) * 0.21 * limbScaleY;

    // Sculpted Thigh Habitus (proximal hip breadth -> quadriceps sweep -> crisp knee taper)
    const thighSkinGeom = createSculptedLatheGeometry(
      [
        [0.047, -0.245 * limbScaleY], // suprapatellar knee junction
        [0.058, -0.150 * limbScaleY], // distal vastus taper
        [0.075, 0.000 * limbScaleY],  // mid-thigh quad/hamstring belly
        [0.086, 0.145 * limbScaleY],  // proximal thigh / subgluteal
        [0.084, 0.245 * limbScaleY],  // blends seamlessly into pelvis hip socket
        [0.048, 0.275 * limbScaleY]
      ],
      32,
      0.95,
      1.04,
      (x, y, z) => {
        // Gentle anterior quadriceps curve
        let outZ = z;
        const normY = (y + 0.245 * limbScaleY) / (0.50 * limbScaleY);
        if (z > 0 && normY > 0.15 && normY < 0.85) {
          outZ += Math.sin(((normY - 0.15) / 0.70) * Math.PI) * 0.009;
        }
        return [x, y, outZ];
      }
    );

    // Right Thigh (preserves femurMesh first bone at hipX > kneeX for Q-angle spec!)
    const rThighGroup = new THREE.Group();
    rThighGroup.add(createMesh(new THREE.CylinderGeometry(0.022, 0.026, 0.42 * limbScaleY, 12), boneMaterial, 'bone', [hipX, 0.39 * limbScaleY, 0.01], [0, 0, -qAngle]));
    rThighGroup.add(createMesh(new THREE.SphereGeometry(0.024, 12, 12), boneMaterial, 'bone', [kneeX - 0.014, 0.18 * limbScaleY, 0.01]));
    rThighGroup.add(createMesh(new THREE.SphereGeometry(0.024, 12, 12), boneMaterial, 'bone', [kneeX + 0.014, 0.18 * limbScaleY, 0.01]));
    rThighGroup.add(createMesh(new THREE.CapsuleGeometry(0.052, 0.34 * limbScaleY, 4, 16), muscleMaterial, 'muscle', [hipX, 0.39 * limbScaleY, 0.020], [-0.04, 0, -qAngle]));
    rThighGroup.add(createMesh(new THREE.CapsuleGeometry(0.044, 0.32 * limbScaleY, 4, 14), muscleMaterial, 'muscle', [hipX + 0.004, 0.38 * limbScaleY, -0.018], [0.04, 0, -qAngle]));
    rThighGroup.add(createMesh(new THREE.CylinderGeometry(0.005, 0.005, 0.38 * limbScaleY, 8), arteryMaterial, 'neurovascular', [hipX - 0.016, 0.39 * limbScaleY, 0.028], [0, 0, -qAngle]));
    rThighGroup.add(createMesh(new THREE.CylinderGeometry(0.005, 0.005, 0.38 * limbScaleY, 8), veinMaterial, 'neurovascular', [hipX - 0.026, 0.39 * limbScaleY, 0.028], [0, 0, -qAngle]));
    rThighGroup.add(createMesh(thighSkinGeom.clone(), skinMaterial.clone(), 'skin', [(hipX + kneeX) * 0.52, 0.40 * limbScaleY, 0.004], [0, 0, -qAngle]));
    addPart('r_thigh', rThighGroup);

    // Left Thigh
    const lThighGroup = new THREE.Group();
    lThighGroup.add(createMesh(new THREE.CylinderGeometry(0.022, 0.026, 0.42 * limbScaleY, 12), boneMaterial, 'bone', [-hipX, 0.39 * limbScaleY, 0.01], [0, 0, qAngle]));
    lThighGroup.add(createMesh(new THREE.SphereGeometry(0.024, 12, 12), boneMaterial, 'bone', [-kneeX + 0.014, 0.18 * limbScaleY, 0.01]));
    lThighGroup.add(createMesh(new THREE.SphereGeometry(0.024, 12, 12), boneMaterial, 'bone', [-kneeX - 0.014, 0.18 * limbScaleY, 0.01]));
    lThighGroup.add(createMesh(new THREE.CapsuleGeometry(0.052, 0.34 * limbScaleY, 4, 16), muscleMaterial, 'muscle', [-hipX, 0.39 * limbScaleY, 0.020], [0.04, 0, qAngle]));
    lThighGroup.add(createMesh(new THREE.CapsuleGeometry(0.044, 0.32 * limbScaleY, 4, 14), muscleMaterial, 'muscle', [-hipX - 0.004, 0.38 * limbScaleY, -0.018], [-0.04, 0, qAngle]));
    lThighGroup.add(createMesh(new THREE.CylinderGeometry(0.005, 0.005, 0.38 * limbScaleY, 8), arteryMaterial, 'neurovascular', [-hipX + 0.016, 0.39 * limbScaleY, 0.028], [0, 0, qAngle]));
    lThighGroup.add(createMesh(new THREE.CylinderGeometry(0.005, 0.005, 0.38 * limbScaleY, 8), veinMaterial, 'neurovascular', [-hipX + 0.026, 0.39 * limbScaleY, 0.028], [0, 0, qAngle]));
    lThighGroup.add(createMesh(thighSkinGeom.clone(), skinMaterial.clone(), 'skin', [-(hipX + kneeX) * 0.52, 0.40 * limbScaleY, 0.004], [0, 0, qAngle]));
    addPart('l_thigh', lThighGroup);

    // Sculpted Shin / Gastrocnemius Calf / Slender Ankle Habitus
    const shinSkinGeom = createSculptedLatheGeometry(
      [
        [0.032, -0.245 * limbScaleY], // slender ankle malleoli
        [0.036, -0.155 * limbScaleY], // Achilles tendon taper
        [0.048, -0.055 * limbScaleY], // lower soleus
        [0.057, 0.065 * limbScaleY],  // gastrocnemius calf belly
        [0.050, 0.165 * limbScaleY],  // tibial plateau / knee
        [0.048, 0.240 * limbScaleY]   // smooth overlap into knee joint
      ],
      32,
      0.92,
      1.04,
      (x, y, z) => {
        // Anatomical posterior shift of the gastrocnemius calf belly & crisp anterior tibial crest
        let outZ = z;
        const normY = (y + 0.245 * limbScaleY) / (0.485 * limbScaleY);
        if (z < 0 && normY > 0.30 && normY < 0.85) {
          outZ -= Math.sin(((normY - 0.30) / 0.55) * Math.PI) * 0.015;
        }
        return [x, y, outZ];
      }
    );

    // Right Shin (preserves patellaMesh first bone at kneeX < hipX)
    const rShinGroup = new THREE.Group();
    rShinGroup.add(createMesh(new THREE.SphereGeometry(0.030, 14, 14), jointMaterial, 'bone', [kneeX, 0.16 * limbScaleY, 0.036]));
    rShinGroup.add(createMesh(new THREE.CylinderGeometry(0.013, 0.010, 0.08 * limbScaleY, 10), jointMaterial, 'bone', [kneeX, 0.12 * limbScaleY, 0.034], [-0.12, 0, 0]));
    rShinGroup.add(createMesh(new THREE.CylinderGeometry(0.028, 0.028, 0.008, 14), jointMaterial, 'bone', [kneeX, 0.15 * limbScaleY, 0.008]));
    rShinGroup.add(createMesh(new THREE.CylinderGeometry(0.017, 0.020, 0.40 * limbScaleY, 12), boneMaterial, 'bone', [kneeX, -0.06 * limbScaleY, 0.006]));
    rShinGroup.add(createMesh(new THREE.SphereGeometry(0.011, 10, 10), boneMaterial, 'bone', [kneeX + 0.022, 0.12 * limbScaleY, -0.004]));
    rShinGroup.add(createMesh(new THREE.CylinderGeometry(0.007, 0.006, 0.36 * limbScaleY, 10), boneMaterial, 'bone', [kneeX + 0.020, -0.07 * limbScaleY, -0.004]));
    rShinGroup.add(createMesh(new THREE.CylinderGeometry(0.004, 0.004, 0.07 * limbScaleY, 8), jointMaterial, 'bone', [kneeX + 0.026, 0.15 * limbScaleY, 0.0]));
    rShinGroup.add(createMesh(new THREE.CylinderGeometry(0.004, 0.004, 0.07 * limbScaleY, 8), jointMaterial, 'bone', [kneeX - 0.024, 0.15 * limbScaleY, 0.0]));
    rShinGroup.add(createMesh(new THREE.CapsuleGeometry(0.042, 0.25 * limbScaleY, 4, 16), muscleMaterial, 'muscle', [kneeX, -0.01 * limbScaleY, -0.018]));
    rShinGroup.add(createMesh(shinSkinGeom.clone(), skinMaterial.clone(), 'skin', [kneeX, -0.055 * limbScaleY, 0.0]));
    addPart('r_shin', rShinGroup);

    // Left Shin
    const lShinGroup = new THREE.Group();
    lShinGroup.add(createMesh(new THREE.SphereGeometry(0.030, 14, 14), jointMaterial, 'bone', [-kneeX, 0.16 * limbScaleY, 0.036]));
    lShinGroup.add(createMesh(new THREE.CylinderGeometry(0.013, 0.010, 0.08 * limbScaleY, 10), jointMaterial, 'bone', [-kneeX, 0.12 * limbScaleY, 0.034], [-0.12, 0, 0]));
    lShinGroup.add(createMesh(new THREE.CylinderGeometry(0.028, 0.028, 0.008, 14), jointMaterial, 'bone', [-kneeX, 0.15 * limbScaleY, 0.008]));
    lShinGroup.add(createMesh(new THREE.CylinderGeometry(0.017, 0.020, 0.40 * limbScaleY, 12), boneMaterial, 'bone', [-kneeX, -0.06 * limbScaleY, 0.006]));
    lShinGroup.add(createMesh(new THREE.SphereGeometry(0.011, 10, 10), boneMaterial, 'bone', [-kneeX - 0.022, 0.12 * limbScaleY, -0.004]));
    lShinGroup.add(createMesh(new THREE.CylinderGeometry(0.007, 0.006, 0.36 * limbScaleY, 10), boneMaterial, 'bone', [-kneeX - 0.020, -0.07 * limbScaleY, -0.004]));
    lShinGroup.add(createMesh(new THREE.CylinderGeometry(0.004, 0.004, 0.07 * limbScaleY, 8), jointMaterial, 'bone', [-kneeX - 0.026, 0.15 * limbScaleY, 0.0]));
    lShinGroup.add(createMesh(new THREE.CylinderGeometry(0.004, 0.004, 0.07 * limbScaleY, 8), jointMaterial, 'bone', [-kneeX + 0.024, 0.15 * limbScaleY, 0.0]));
    lShinGroup.add(createMesh(new THREE.CapsuleGeometry(0.042, 0.25 * limbScaleY, 4, 16), muscleMaterial, 'muscle', [-kneeX, -0.01 * limbScaleY, -0.018]));
    lShinGroup.add(createMesh(shinSkinGeom.clone(), skinMaterial.clone(), 'skin', [-kneeX, -0.055 * limbScaleY, 0.0]));
    addPart('l_shin', lShinGroup);

    // Sculpted Arched Foot Geometry (tapered forefoot, rounded calcaneus heel, flat plantar sole)
    const footSkinGeom = createSculptedLatheGeometry(
      [
        [0.001, -0.055], // rounded heel back
        [0.032, -0.042], // calcaneus
        [0.036, 0.010],  // midfoot instep
        [0.044, 0.095],  // metatarsal ball of foot
        [0.038, 0.140],  // distal toes
        [0.001, 0.158]   // toe tip
      ],
      24,
      0.94,
      0.56,
      (x, y, z) => {
        // Rotate lathe axis from Y to +Z (foot points forward) and flatten sole
        const footX = x;
        let footY = z;
        const footZ = y;
        if (footY < -0.012) footY = -0.012; // crisp flat plantar sole
        if (footY > 0 && footZ > 0.03) {
          // Gently slope dorsal instep down toward toes
          const t = Math.min(1, (footZ - 0.03) / 0.13);
          footY *= 1.0 - t * 0.45;
        }
        return [footX, footY, footZ];
      }
    );

    // Right Foot
    const rFootGroup = new THREE.Group();
    rFootGroup.add(createMesh(new THREE.BoxGeometry(0.058, 0.034, 0.14), boneMaterial, 'bone', [kneeX, -0.31 * limbScaleY, 0.045]));
    rFootGroup.add(createMesh(new THREE.BoxGeometry(0.068, 0.042, 0.16), muscleMaterial, 'muscle', [kneeX, -0.31 * limbScaleY, 0.045]));
    rFootGroup.add(createMesh(footSkinGeom.clone(), skinMaterial.clone(), 'skin', [kneeX, -0.315 * limbScaleY, 0.004]));
    addPart('r_foot', rFootGroup);

    // Left Foot
    const lFootGroup = new THREE.Group();
    lFootGroup.add(createMesh(new THREE.BoxGeometry(0.058, 0.034, 0.14), boneMaterial, 'bone', [-kneeX, -0.31 * limbScaleY, 0.045]));
    lFootGroup.add(createMesh(new THREE.BoxGeometry(0.068, 0.042, 0.16), muscleMaterial, 'muscle', [-kneeX, -0.31 * limbScaleY, 0.045]));
    lFootGroup.add(createMesh(footSkinGeom.clone(), skinMaterial.clone(), 'skin', [-kneeX, -0.315 * limbScaleY, 0.004]));
    addPart('l_foot', lFootGroup);

    // ==========================================
    // 8. DERMATOMES (C6-C8 & L4-L5 SENSORY BANDS)
    // ==========================================
    const dermC6C8Group = new THREE.Group();
    const dermC6 = createMesh(new THREE.CapsuleGeometry(0.052, 0.40 * armLengthScale, 4, 14), dermatomeMaterial.clone(), 'dermatome', [armCenterX, armCenterY, 0.012], [0, 0, armOutAngle]);
    dermC6C8Group.add(dermC6);
    addPart('dermatome_c6_c8', dermC6C8Group);

    const dermL4L5Group = new THREE.Group();
    const dermL4 = createMesh(new THREE.CapsuleGeometry(0.062, 0.42 * limbScaleY, 4, 14), dermatomeMaterial.clone(), 'dermatome', [kneeX, -0.055 * limbScaleY, 0.01]);
    dermL4L5Group.add(dermL4);
    addPart('dermatome_l4_l5', dermL4L5Group);

    // ==========================================
    // 9. FDI 32-TOOTH DENTAL ARCH ODONTOGRAM
    // ==========================================
    const dentalArchGroup = new THREE.Group();
    for (let i = 0; i < 16; i++) {
      const angle = (i / 15) * Math.PI - Math.PI / 2;
      const maxTooth = createMesh(
        new THREE.BoxGeometry(0.008, 0.012, 0.008),
        toothMaterial,
        'bone',
        [Math.cos(angle) * 0.036 * headScale, 1.72, Math.sin(angle) * 0.036 + 0.055]
      );
      const mandTooth = createMesh(
        new THREE.BoxGeometry(0.008, 0.011, 0.008),
        toothMaterial,
        'bone',
        [Math.cos(angle) * 0.034 * headScale, 1.69, Math.sin(angle) * 0.034 + 0.052]
      );
      dentalArchGroup.add(maxTooth, mandTooth);
    }
    addPart('oral_fdi_teeth', dentalArchGroup);

    // ==========================================
    // 10. 7 SUSHUMNA CHAKRA VORTEX NODES
    // ==========================================
    const chakraHeights = [
      1.92 * headScale,
      1.80 * headScale,
      1.56 * torsoScaleY,
      1.30 * torsoScaleY,
      0.98 * torsoScaleY,
      0.74 * torsoScaleY,
      0.58 * torsoScaleY
    ];
    const chakraIds = [
      'chakra_sahasrara', 'chakra_ajna', 'chakra_vishuddha',
      'chakra_anahata', 'chakra_manipura', 'chakra_svadhisthana', 'chakra_muladhara'
    ];
    chakraHeights.forEach((h, idx) => {
      const cMesh = createMesh(new THREE.SphereGeometry(0.028, 16, 16), chakraMaterial, 'chakra', [0, h, 0]);
      addPart(chakraIds[idx], cMesh);
    });

    // ==========================================
    // 11. 12 JING-LUO MERIDIAN ACUPOINTS
    // ==========================================
    const acupoints = [
      { id: 'acupoint_gv20', x: 0, y: 1.98 * headScale, z: 0 },
      { id: 'acupoint_cv17', x: 0, y: 1.32 * torsoScaleY, z: 0.118 },
      { id: 'acupoint_cv12', x: 0, y: 1.00 * torsoScaleY, z: 0.102 },
      { id: 'acupoint_st36_r', x: kneeX, y: 0.08 * limbScaleY, z: 0.052 },
      { id: 'acupoint_st36_l', x: -kneeX, y: 0.08 * limbScaleY, z: 0.052 },
      { id: 'acupoint_li4_r', x: handX, y: handY + 0.02, z: 0.028 },
      { id: 'acupoint_li4_l', x: -handX, y: handY + 0.02, z: 0.028 },
      { id: 'acupoint_sp6_r', x: kneeX - 0.018, y: -0.18 * limbScaleY, z: 0.032 },
      { id: 'acupoint_sp6_l', x: -kneeX + 0.018, y: -0.18 * limbScaleY, z: 0.032 }
    ];
    acupoints.forEach((ap) => {
      const aMesh = createMesh(new THREE.SphereGeometry(0.018, 14, 14), meridianMaterial, 'acupoint', [ap.x, ap.y, ap.z]);
      addPart(ap.id, aMesh);
    });

    // ==========================================
    // 12. ORTHOPEDIC FIXATION HARDWARE & BIOACTIVE SILICA SCAFFOLDS
    // ==========================================
    // A. Right Femoral Titanium DCP Fixation Plate & 4 Cortical Screws
    const femurHardwareGroup = new THREE.Group();
    const dcpPlateLength = 0.22 * limbScaleY;
    const dcpPlateWidth = 0.022;
    const dcpPlateThickness = 0.006;

    const dcpRaw = createOrthopedicFixationPlate(dcpPlateLength, dcpPlateWidth, dcpPlateThickness, 4, 12, 310);
    const dcpGeom = rawGpuMeshToBufferGeometry(dcpRaw);
    const dcpMesh = createMesh(
      dcpGeom,
      titaniumHardwareMaterial,
      'implant',
      [hipX + 0.028, 0.39 * limbScaleY, 0.01],
      [0, 0, -qAngle]
    );
    femurHardwareGroup.add(dcpMesh);

    const screwSpacing = dcpPlateLength / 4;
    for (let s = 0; s < 4; s++) {
      const screwLocalY = -dcpPlateLength / 2 + (s + 0.5) * screwSpacing;
      const screwRaw = createOrthopedicBoneScrew(0.0032, 0.0055, 0.034, 0.0038, 12, 20, 311 + s);
      const screwGeom = rawGpuMeshToBufferGeometry(screwRaw);
      const screwMesh = createMesh(
        screwGeom,
        titaniumHardwareMaterial,
        'implant',
        [hipX + 0.028 + screwLocalY * Math.sin(qAngle), 0.39 * limbScaleY + screwLocalY * Math.cos(qAngle), 0.01],
        [0, 0, -Math.PI / 2 - qAngle]
      );
      femurHardwareGroup.add(screwMesh);
    }
    addPart('orthopedic_femur_fixation', femurHardwareGroup);

    // B. Lumbar L4-L5 Bilateral Pedicle Screws & Posterior Stabilization Rods
    const lumbarHardwareGroup = new THREE.Group();
    const pedicleYLevels = [0.89 * torsoScaleY, 0.84 * torsoScaleY];
    const pedicleXOffset = 0.022;
    const pedicleZOffset = -0.042;

    pedicleYLevels.forEach((py, idx) => {
      const rScrewRaw = createOrthopedicBoneScrew(0.0036, 0.0065, 0.040, 0.0042, 12, 20, 320 + idx * 2);
      const rScrewMesh = createMesh(
        rawGpuMeshToBufferGeometry(rScrewRaw),
        titaniumHardwareMaterial,
        'implant',
        [pedicleXOffset, py, pedicleZOffset],
        [-Math.PI / 2, 0, -0.12]
      );
      const lScrewRaw = createOrthopedicBoneScrew(0.0036, 0.0065, 0.040, 0.0042, 12, 20, 321 + idx * 2);
      const lScrewMesh = createMesh(
        rawGpuMeshToBufferGeometry(lScrewRaw),
        titaniumHardwareMaterial,
        'implant',
        [-pedicleXOffset, py, pedicleZOffset],
        [-Math.PI / 2, 0, 0.12]
      );
      lumbarHardwareGroup.add(rScrewMesh, lScrewMesh);
    });

    const rodLength = 0.085 * torsoScaleY;
    const rRod = createMesh(new THREE.CylinderGeometry(0.0032, 0.0032, rodLength, 12), titaniumHardwareMaterial, 'implant', [pedicleXOffset + 0.002, 0.865 * torsoScaleY, pedicleZOffset - 0.010]);
    const lRod = createMesh(new THREE.CylinderGeometry(0.0032, 0.0032, rodLength, 12), titaniumHardwareMaterial, 'implant', [-pedicleXOffset - 0.002, 0.865 * torsoScaleY, pedicleZOffset - 0.010]);
    lumbarHardwareGroup.add(rRod, lRod);
    addPart('orthopedic_lumbar_hardware', lumbarHardwareGroup);

    // C. Bioactive Silica Porous Osteoconductive Scaffold (Bioglass 45S5)
    const silicaScaffoldGroup = new THREE.Group();
    const scaffoldRaw = createBioactiveSilicaScaffold(0.036, 0.28, 0.68, 330);
    const scaffoldGeom = rawGpuMeshToBufferGeometry(scaffoldRaw);
    const scaffoldMesh = createMesh(
      scaffoldGeom,
      bioactiveSilicaMaterial,
      'silica',
      [kneeX + 0.014, 0.22 * limbScaleY, 0.022],
      [0.1, 0.2, -qAngle]
    );
    silicaScaffoldGroup.add(scaffoldMesh);

    const granuleOffsets = [
      [0.014, 0.010, 0.008],
      [-0.012, 0.014, -0.006],
      [0.010, -0.014, 0.010],
      [-0.012, -0.010, 0.010],
    ];
    granuleOffsets.forEach(([gx, gy, gz]) => {
      const gMesh = createMesh(
        new THREE.SphereGeometry(0.005, 10, 10),
        bioactiveSilicaMaterial,
        'silica',
        [kneeX + 0.014 + gx, 0.22 * limbScaleY + gy, 0.022 + gz]
      );
      silicaScaffoldGroup.add(gMesh);
    });
    addPart('silica_bone_scaffold', silicaScaffoldGroup);

    return { group: mannequinGroup, parts };
  }
}
