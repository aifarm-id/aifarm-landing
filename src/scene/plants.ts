import * as THREE from "three"

import {
  patchDepthMaterial,
  patchMaterial,
  type SceneContext,
  type SurfacePatch,
} from "./core"
import {
  BARN,
  STALLS,
  barnToWorld,
  fieldRightEdge,
  terrainHeight,
} from "./layout"
import { createRng, lerp, type Rng } from "./math"

export const KIND = { leaf: 0, stem: 1, tassel: 2, husk: 3, bark: 4 } as const

/** Collects ribbons and tubes; `part` carries [across, along, kind]. */
export class PlantBuilder {
  position: number[] = []
  part: number[] = []
  index: number[] = []

  private vertex(
    x: number,
    y: number,
    z: number,
    u: number,
    v: number,
    kind: number
  ) {
    this.position.push(x, y, z)
    this.part.push(u, v, kind)
    return this.position.length / 3 - 1
  }

  /** A leaf that leaves the stem steeply and arches over under its own weight. */
  ribbon(o: {
    origin: [number, number, number]
    azimuth: number
    length: number
    width: number
    rise: number
    droop: number
    segments: number
    fold: number
    wave?: number
    twist?: number
    kind?: number
    ragged?: Rng
    shape?: (t: number) => number
  }) {
    const kind = o.kind ?? KIND.leaf
    const ca = Math.cos(o.azimuth)
    const sa = Math.sin(o.azimuth)
    const cols = o.fold > 0 ? 3 : 2
    const ds = o.length / o.segments
    let r = 0
    let y = 0
    const start = this.position.length / 3
    for (let i = 0; i <= o.segments; i++) {
      const t = i / o.segments
      const angle = o.rise + (o.droop - o.rise) * Math.pow(t, 1.25)
      if (i > 0) {
        r += Math.sin(angle) * ds
        y += Math.cos(angle) * ds
      }
      const profile = o.shape
        ? o.shape(t)
        : Math.pow(Math.sin(Math.PI * Math.min(1, 0.16 + t * 0.84)), 0.75)
      const w = o.width * 0.5 * Math.max(0.02, profile)
      const roll = (o.twist ?? 0) * t
      const lift = o.fold * w
      for (let j = 0; j < cols; j++) {
        const u = cols === 3 ? j - 1 : j * 2 - 1
        const edge = Math.abs(u)
        const jag = o.ragged && edge ? 1 - o.ragged() * 0.38 : 1
        const side = u * w * Math.cos(roll) * jag
        const up =
          edge * lift +
          u * w * Math.sin(roll) +
          edge * (o.wave ?? 0) * Math.sin(t * 17 + u * 2 + o.azimuth * 5)
        const out = r - Math.cos(angle) * up
        this.vertex(
          o.origin[0] + ca * out - sa * side,
          o.origin[1] + y + Math.sin(angle) * up,
          o.origin[2] + sa * out + ca * side,
          u,
          t,
          kind
        )
      }
    }
    for (let i = 0; i < o.segments; i++) {
      for (let j = 0; j < cols - 1; j++) {
        const a = start + i * cols + j
        this.index.push(a, a + 1, a + cols, a + 1, a + cols + 1, a + cols)
      }
    }
  }

  tube(
    path: (t: number) => [number, number, number],
    radius: (t: number) => number,
    rings: number,
    sides: number,
    kind: number
  ) {
    const start = this.position.length / 3
    for (let i = 0; i <= rings; i++) {
      const t = i / rings
      const c = path(t)
      const r = radius(t)
      for (let j = 0; j <= sides; j++) {
        const a = (j / sides) * Math.PI * 2
        this.vertex(
          c[0] + Math.cos(a) * r,
          c[1],
          c[2] + Math.sin(a) * r,
          j / sides,
          t,
          kind
        )
      }
    }
    const stride = sides + 1
    for (let i = 0; i < rings; i++) {
      for (let j = 0; j < sides; j++) {
        const a = start + i * stride + j
        this.index.push(a, a + stride, a + 1, a + 1, a + stride, a + stride + 1)
      }
    }
  }

  build(ctx: SceneContext) {
    const geometry = ctx.bin.add(new THREE.BufferGeometry())
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(this.position, 3)
    )
    geometry.setAttribute(
      "aPart",
      new THREE.Float32BufferAttribute(this.part, 3)
    )
    geometry.setIndex(this.index)
    geometry.computeVertexNormals()
    return geometry
  }
}

const PLANT_VERTEX = /* glsl */ `
attribute vec3 aPart;
attribute float aTone;
uniform float uFlex;
varying vec3 vPart;
varying float vTone;
varying float vRise;
`
const PLANT_MOTION = /* glsl */ `
{
  vPart = aPart; vTone = aTone; vRise = position.y;
  vec3 at = instanceMatrix[3].xyz;
  float gust = texture2D(tNoise, at.xz * 0.02 + vec2(-uTime * 0.03, uTime * 0.01)).r;
  float h = position.y * uFlex;
  float push = (gust - 0.32) * h * h * uWind;
  float shiver = sin(uTime * 2.1 + at.x * 3.0 + aPart.y * 4.0 + aTone * 20.0) * 0.022 * aPart.y * step(aPart.z, 0.5) * uWind;
  vec3 world = vec3(push * 0.9, shiver, push * 0.3 + shiver * 0.6);
  mat3 im3 = mat3(instanceMatrix);
  transformed += (world * im3) / dot(im3[0], im3[0]);
}
`

export function plantPatch(
  kind: "corn" | "palm" | "banana" | "forage",
  flex: number
): SurfacePatch {
  const leaf = {
    corn: "mix(vec3(0.052, 0.112, 0.02), vec3(0.12, 0.2, 0.035), vPart.y)",
    palm: "mix(vec3(0.05, 0.085, 0.018), vec3(0.135, 0.17, 0.04), vPart.y)",
    banana:
      "mix(vec3(0.085, 0.16, 0.024), vec3(0.15, 0.235, 0.04), abs(vPart.x))",
    forage: "mix(vec3(0.045, 0.1, 0.018), vec3(0.15, 0.225, 0.045), vPart.y)",
  }[kind]
  return {
    key: `plant-${kind}`,
    foliage: true,
    vertexAir: true,
    uniforms: { uFlex: { value: flex } },
    vertexPars: PLANT_VERTEX,
    vertexTransform: PLANT_MOTION,
    fragmentPars:
      "varying vec3 vPart; varying float vTone; varying float vRise;",
    fragmentColor: /* glsl */ `
      vec3 leafColor = ${leaf};
      leafColor *= mix(0.72, 1.3, vTone);
      leafColor = mix(leafColor, vec3(0.2, 0.27, 0.09), smoothstep(0.16, 0.05, abs(vPart.x)) * ${kind === "corn" || kind === "banana" ? "0.75" : "0.0"});
      leafColor = mix(leafColor, vec3(0.34, 0.25, 0.1), smoothstep(0.8, 1.0, vPart.y + (vTone - 0.5) * 0.35) * 0.6);
      float isStem = step(0.5, vPart.z) * step(vPart.z, 1.5);
      float isTassel = step(1.5, vPart.z) * step(vPart.z, 2.5);
      float isHusk = step(2.5, vPart.z) * step(vPart.z, 3.5);
      float isBark = step(3.5, vPart.z);
      vec3 plant = mix(leafColor, vec3(0.13, 0.19, 0.05), isStem);
      plant = mix(plant, vec3(0.43, 0.345, 0.17) * (0.7 + 0.5 * vTone), isTassel);
      plant = mix(plant, mix(vec3(0.2, 0.27, 0.08), vec3(0.32, 0.12, 0.04), smoothstep(0.86, 0.97, vPart.y)), isHusk);
      if (isBark > 0.5) {
        // Old leaf scars ring the trunk, never quite level and half worn away.
        float worn = texture2D(tNoise, vec2(vPart.x * 1.7, vPart.y * 5.0)).r;
        float fibre = texture2D(tNoise, vec2(vPart.x * 5.0, vPart.y * 1.6)).g;
        float scar = fract(vPart.y * 34.0 + (worn - 0.5) * 0.9);
        float ring = smoothstep(0.0, 0.16, scar) * smoothstep(1.0, 0.8, scar);
        plant = mix(vec3(0.115, 0.098, 0.078), vec3(0.245, 0.215, 0.175), fibre)
          * mix(mix(0.62, 1.0, worn), 1.0, ring) * mix(0.82, 1.08, worn);
      }
      diffuseColor.rgb = plant;
      surfaceAO = ${
        kind === "corn"
          ? "mix(0.2, 1.0, smoothstep(0.1, 1.5, vRise))"
          : kind === "forage"
            ? "mix(0.2, 1.0, smoothstep(0.0, 0.8, vRise))"
            : "mix(0.7, 1.0, vPart.y)"
      };`,
    fragmentLight: /* glsl */ `
      {
        float through = clamp(dot(-geometryNormal, directLight.direction), 0.0, 1.0);
        float leafy = 1.0 - min(1.0, isStem + isTassel * 0.4 + isHusk + isBark);
        reflectedLight.directDiffuse += directLight.color * BRDF_Lambert(diffuseColor.rgb * vec3(1.25, 1.35, 0.45))
          * through * 0.85 * leafy * surfaceAO;
        // Waxy cuticle: a broad soft highlight from the sky side.
        vec3 halfway = normalize(directLight.direction + geometryViewDir);
        float gloss = pow(clamp(dot(geometryNormal, halfway), 0.0, 1.0), 18.0);
        reflectedLight.directDiffuse += directLight.color * gloss * 0.022 * leafy;
      }`,
  }
}

export type Placement = {
  x: number
  z: number
  yaw: number
  scale: number
  tone: number
  lean?: number
  lift?: number
}

export function scatter(
  ctx: SceneContext,
  geometry: THREE.BufferGeometry,
  patch: SurfacePatch,
  placements: Placement[],
  castShadow: boolean,
  receiveShadow: boolean,
  heightAt: (x: number, z: number) => number = terrainHeight
): THREE.InstancedMesh {
  const material = ctx.bin.add(
    new THREE.MeshLambertMaterial({ side: THREE.DoubleSide })
  )
  patchMaterial(ctx.uniforms, material, patch)
  const own = ctx.bin.add(geometry.clone())
  own.setAttribute(
    "aTone",
    new THREE.InstancedBufferAttribute(
      Float32Array.from(placements, (p) => p.tone),
      1
    )
  )
  const mesh = new THREE.InstancedMesh(own, material, placements.length)
  const dummy = new THREE.Object3D()
  placements.forEach((p, i) => {
    dummy.position.set(p.x, heightAt(p.x, p.z) - 0.03 + (p.lift ?? 0), p.z)
    dummy.rotation.set(p.lean ?? 0, p.yaw, (p.lean ?? 0) * 0.6)
    dummy.scale.setScalar(p.scale)
    dummy.updateMatrix()
    mesh.setMatrixAt(i, dummy.matrix)
  })
  mesh.frustumCulled = false
  mesh.castShadow = castShadow
  mesh.receiveShadow = receiveShadow
  if (castShadow)
    mesh.customDepthMaterial = ctx.bin.add(
      patchDepthMaterial(ctx.uniforms, patch)
    )
  ctx.bin.add(mesh)
  return mesh
}

/** `leaves` can be raised on the light version so it matches the fine one. */
export function cornPlant(
  ctx: SceneContext,
  seed: number,
  fine: boolean,
  leaves = fine ? 11 : 8
) {
  const rng = createRng(seed)
  const b = new PlantBuilder()
  const height = 1.52
  const spin = rng() * Math.PI
  if (fine) {
    b.tube(
      (t) => [0, t * height, 0],
      (t) => lerp(0.0145, 0.006, t),
      5,
      5,
      KIND.stem
    )
  } else {
    b.ribbon({
      origin: [0, 0, 0],
      azimuth: spin,
      length: height,
      width: 0.026,
      rise: 0,
      droop: 0.01,
      segments: 1,
      fold: 0,
      kind: KIND.stem,
      shape: () => 1,
    })
  }
  for (let i = 0; i < leaves; i++) {
    const t = i / (leaves - 1)
    const mid = Math.sin(Math.PI * lerp(0.22, 0.92, t))
    b.ribbon({
      origin: [0, lerp(0.14, height * 0.93, t), 0],
      azimuth: spin + (i % 2) * Math.PI + (rng() - 0.5) * 0.75,
      length: lerp(0.4, 0.86, mid) * lerp(0.88, 1.12, rng()),
      width: lerp(0.05, 0.088, mid) * (fine ? 1 : 1.25),
      rise: lerp(0.62, 0.3, t),
      droop: lerp(2.35, 1.55, t) + (rng() - 0.5) * 0.5,
      segments: fine ? 7 : 3,
      fold: fine ? 0.34 : 0,
      wave: fine ? 0.007 : 0,
      twist: (rng() - 0.5) * 0.9,
    })
  }
  const spikes = fine ? 9 : 3
  for (let i = 0; i < spikes; i++) {
    b.ribbon({
      origin: [0, height * (i === 0 ? 0.97 : 0.95), 0],
      azimuth: (i / spikes) * Math.PI * 2 + rng(),
      length: i === 0 ? 0.3 : lerp(0.17, 0.25, rng()),
      width: fine ? 0.0085 : 0.02,
      rise: i === 0 ? 0.03 : 0.42,
      droop: i === 0 ? 0.1 : 1.05,
      segments: fine ? 3 : 1,
      fold: 0,
      kind: KIND.tassel,
      shape: (q) => 1 - q * 0.65,
    })
  }
  if (fine) {
    const a = spin + 0.3
    b.tube(
      (t) => [
        Math.cos(a) * (0.02 + t * 0.055),
        0.66 + t * 0.21,
        Math.sin(a) * (0.02 + t * 0.055),
      ],
      (t) =>
        0.027 *
        Math.pow(Math.sin(Math.PI * Math.min(0.97, 0.18 + t * 0.8)), 0.7),
      5,
      6,
      KIND.husk
    )
  }
  return b.build(ctx)
}

export function coconutPalm(ctx: SceneContext, seed: number) {
  const rng = createRng(seed)
  const b = new PlantBuilder()
  const height = 8.4
  const bow = 1.1
  const spine = (t: number): [number, number, number] => [
    bow * t * t,
    height * t,
    0.25 * Math.sin(t * 2),
  ]
  b.tube(
    spine,
    (t) => lerp(0.2, 0.105, t) + 0.09 * Math.exp(-t * 26),
    16,
    8,
    KIND.bark
  )
  const [cx, cy, cz] = spine(1)
  const fronds = 19
  for (let i = 0; i < fronds; i++) {
    const age = i / (fronds - 1)
    const az = i * 2.399 + rng() * 0.3
    const length = lerp(2.5, 3.5, Math.sin(Math.PI * lerp(0.25, 0.8, age)))
    const rise = lerp(0.12, 1.5, age)
    const droop = lerp(1.35, 2.75, age)
    const ca = Math.cos(az)
    const sa = Math.sin(az)
    const steps = 28
    let r = 0.08
    let y = 0
    for (let s = 0; s < steps; s++) {
      const t = s / steps
      const angle = rise + (droop - rise) * Math.pow(t, 1.2)
      r += (Math.sin(angle) * length) / steps
      y += (Math.cos(angle) * length) / steps
      if (s < 2) continue
      const leaflet =
        0.82 * Math.pow(Math.sin(Math.PI * lerp(0.13, 0.96, t)), 0.6)
      for (const side of [1, -1]) {
        b.ribbon({
          origin: [cx + ca * r, cy + y, cz + sa * r],
          azimuth: az + side * lerp(1.25, 0.62, t) + (rng() - 0.5) * 0.12,
          length: leaflet * lerp(0.9, 1.08, rng()),
          width: 0.078,
          rise: Math.min(2.2, angle * 0.55 + 0.75),
          droop: 2.75,
          segments: 2,
          fold: 0,
          shape: (q) => 1 - q * 0.86,
        })
      }
    }
    b.ribbon({
      origin: [cx, cy, cz],
      azimuth: az,
      length,
      width: 0.055,
      rise,
      droop,
      segments: 9,
      fold: 0,
      kind: KIND.stem,
      shape: (q) => 1 - q * 0.8,
    })
  }
  for (let i = 0; i < 7; i++) {
    const a = i * 0.9 + 0.4
    b.tube(
      (t) => [
        cx + Math.cos(a) * 0.23,
        cy - 0.12 - t * 0.27,
        cz + Math.sin(a) * 0.23,
      ],
      (t) => 0.13 * Math.sqrt(Math.max(0, 1 - (t * 2 - 1) ** 2)),
      5,
      7,
      KIND.husk
    )
  }
  return b.build(ctx)
}

export function bananaPlant(ctx: SceneContext, seed: number) {
  const rng = createRng(seed)
  const b = new PlantBuilder()
  for (const [ox, oz, size] of [
    [0, 0, 1],
    [0.55, 0.35, 0.72],
    [-0.45, 0.4, 0.55],
  ]) {
    const trunk = 2.1 * size
    b.tube(
      (t) => [ox + 0.08 * t, t * trunk, oz],
      (t) => lerp(0.13, 0.07, t) * size,
      5,
      8,
      KIND.stem
    )
    for (let i = 0; i < 8; i++) {
      const age = i / 7
      b.ribbon({
        origin: [ox + 0.08, trunk * lerp(1, 0.94, age), oz],
        azimuth: i * 2.399 + rng() * 0.4,
        length: lerp(1.7, 2.25, Math.sin(Math.PI * lerp(0.3, 0.9, age))) * size,
        width: 0.56 * size,
        rise: lerp(0.1, 0.75, age),
        droop: lerp(1.2, 2.7, age),
        segments: 15,
        fold: 0.26,
        ragged: rng,
        shape: (t) =>
          t < 0.13
            ? 0.06
            : Math.pow(Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.88)), 0.5),
      })
    }
  }
  return b.build(ctx)
}

export function forageClump(ctx: SceneContext, blades = 52, segments = 5) {
  const rng = createRng(5)
  const b = new PlantBuilder()
  for (let i = 0; i < blades; i++) {
    const a = rng() * Math.PI * 2
    const r = Math.sqrt(rng()) * 0.24
    b.ribbon({
      origin: [Math.cos(a) * r, 0, Math.sin(a) * r],
      azimuth: a + (rng() - 0.5) * 1.2,
      length: lerp(0.7, 1.5, rng()),
      width: (0.03 * 52) / blades,
      rise: lerp(0.04, 0.4, rng()),
      droop: lerp(0.9, 2.3, rng()),
      segments,
      fold: 0,
    })
  }
  return b.build(ctx)
}

export function createTropicalPlants(ctx: SceneContext): THREE.Group {
  const group = new THREE.Group()
  const palms: Placement[] = [
    { x: -3.6, z: -48, yaw: 2.6, scale: 1, tone: 0.5 },
    { x: 9.8, z: -41, yaw: 0.4, scale: 0.98, tone: 0.2 },
    { x: 17.8, z: -37, yaw: 2.9, scale: 0.98, tone: 0.8 },
    { x: 20.5, z: -41, yaw: 0.9, scale: 1.08, tone: 0.4 },
    { x: -9.5, z: -52, yaw: 1.4, scale: 1.05, tone: 0.6 },
    { x: -13, z: -55, yaw: 3.7, scale: 0.92, tone: 0.3 },
    { x: 27, z: -46, yaw: 5.2, scale: 1.02, tone: 0.7 },
  ]
  group.add(
    scatter(
      ctx,
      coconutPalm(ctx, 8),
      plantPatch("palm", 0.05),
      palms,
      false,
      false
    )
  )

  const corner = (lx: number, lz: number) => barnToWorld(lx, lz)
  const [ax, az] = corner(-BARN.length / 2 - 1.7, -3.2)
  const [bx, bz] = corner(BARN.length / 2 + 1.9, 0.6)
  const bananas: Placement[] = [
    { x: ax, z: az, yaw: 0.4, scale: 1.12, tone: 0.55 },
    { x: ax - 1.6, z: az - 1.8, yaw: 2.3, scale: 0.95, tone: 0.25 },
    { x: bx, z: bz, yaw: 1.1, scale: 1.1, tone: 0.7 },
    { x: bx + 1.5, z: bz - 1.4, yaw: 3.9, scale: 1.2, tone: 0.4 },
    { x: 13.6, z: -31.5, yaw: 5.1, scale: 1.25, tone: 0.6 },
  ]
  group.add(
    scatter(
      ctx,
      bananaPlant(ctx, 3),
      plantPatch("banana", 0.12),
      bananas,
      true,
      true
    )
  )

  const rng = createRng(19)
  const forage: Placement[] = []
  for (let i = 0; i < 26; i++) {
    const d = lerp(13.5, 30, i / 25)
    forage.push({
      x: fieldRightEdge(d) + 0.42 + (rng() - 0.5) * 0.3,
      z: -d,
      yaw: rng() * 6.28,
      scale: lerp(0.42, 0.8, rng()),
      tone: rng(),
    })
  }
  for (let i = 0; i < 22; i++) {
    const [x, z] = corner(
      lerp(-BARN.length / 2 - 3, BARN.length / 2 + 4, rng()),
      -BARN.depth / 2 - lerp(0.8, 3, rng())
    )
    forage.push({
      x,
      z,
      yaw: rng() * 6.28,
      scale: lerp(0.8, 1.3, rng()),
      tone: rng(),
    })
  }
  // Fresh-cut forage lying in the trough.
  const floor = terrainHeight(BARN.x, BARN.z + 1)
  for (let i = 0; i < 38; i++) {
    const [x, z] = corner(
      lerp(-BARN.length / 2 + 0.4, BARN.length / 2 - 0.4, i / 37),
      BARN.depth / 2 + 0.28
    )
    forage.push({
      x,
      z,
      yaw: rng() * 6.28,
      scale: lerp(0.24, 0.36, rng()),
      tone: rng(),
      lift: floor + 1.1 - terrainHeight(x, z),
    })
  }
  // And in the smaller troughs along the aisle inside.
  for (let i = 0; i < 26; i++) {
    const [x, z] = corner(
      lerp(-BARN.length / 2 + 0.3, STALLS.parlour - 0.3, i / 25),
      -STALLS.aisle - 0.25
    )
    forage.push({
      x,
      z,
      yaw: rng() * 6.28,
      scale: lerp(0.17, 0.25, rng()),
      tone: rng(),
      lift: floor + STALLS.floor + 0.24 - terrainHeight(x, z),
    })
  }
  group.add(
    scatter(
      ctx,
      forageClump(ctx),
      plantPatch("forage", 0.35),
      forage,
      true,
      true
    )
  )
  return group
}

/** One twig of broadleaf foliage, painted once and reused on every canopy card. */
function foliageTexture(ctx: SceneContext) {
  const size = 256
  const canvas = document.createElement("canvas")
  canvas.width = canvas.height = size
  const g = canvas.getContext("2d")
  const rng = createRng(99)
  if (g) {
    for (let i = 0; i < 74; i++) {
      const a = rng() * Math.PI * 2
      const r = Math.pow(rng(), 0.7) * size * 0.4
      const x = size / 2 + Math.cos(a) * r
      const y = size / 2 + Math.sin(a) * r
      const shade = Math.round(
        lerp(120, 255, Math.pow(i / 74, 0.8) * lerp(0.7, 1, rng()))
      )
      g.save()
      g.translate(x, y)
      g.rotate(a + (rng() - 0.5) * 1.6)
      g.fillStyle = `rgb(${shade},${shade},${shade})`
      g.beginPath()
      const L = lerp(15, 27, rng())
      g.moveTo(-L, 0)
      g.quadraticCurveTo(0, -L * 0.62, L, 0)
      g.quadraticCurveTo(0, L * 0.62, -L, 0)
      g.fill()
      g.restore()
    }
  }
  const texture = ctx.bin.add(new THREE.CanvasTexture(canvas))
  texture.anisotropy = 2
  return texture
}

type Lobe = { c: THREE.Vector3; r: number }

export function broadleafTree(
  ctx: SceneContext,
  seed: number,
  cards: number,
  crown?: (rng: Rng) => Lobe[]
) {
  const rng = createRng(seed)
  const position: number[] = []
  const normal: number[] = []
  const uv: number[] = []
  const shade: number[] = []
  const index: number[] = []
  const lobes: Lobe[] =
    crown?.(rng) ??
    Array.from({ length: 8 }, (_, i) => {
      const a = i * 2.4 + rng()
      const spread = i === 0 ? 0 : lerp(0.7, 1.7, rng())
      return {
        c: new THREE.Vector3(
          Math.cos(a) * spread,
          lerp(2.6, 4.5, rng()) + (i === 0 ? 0.5 : 0),
          Math.sin(a) * spread
        ),
        r: lerp(0.95, 1.5, rng()),
      }
    })
  const right = new THREE.Vector3()
  const up = new THREE.Vector3()
  const dir = new THREE.Vector3()
  const p = new THREE.Vector3()
  for (let i = 0; i < cards; i++) {
    const lobe = lobes[i % lobes.length]
    dir.set(rng() * 2 - 1, rng() * 1.7 - 0.7, rng() * 2 - 1).normalize()
    const depth = Math.pow(rng(), 0.4)
    p.copy(lobe.c).addScaledVector(dir, lobe.r * depth)
    right
      .set(rng() - 0.5, rng() - 0.5, rng() - 0.5)
      .cross(dir)
      .normalize()
    // Tilted at random, or the crown's top would be seen as flat slivers.
    const tilt = lerp(0.2, 0.75, rng())
    up.crossVectors(dir, right).normalize().lerp(dir, tilt).normalize()
    const s = lerp(0.42, 0.72, rng())
    const base = position.length / 3
    const occlusion =
      lerp(0.3, 1, depth) *
      lerp(0.45, 1, Math.min(1, Math.max(0, (p.y - 1.6) / 3.4)))
    for (const [u, v] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ]) {
      position.push(
        p.x + (right.x * (u - 0.5) + up.x * (v - 0.5)) * s * 2,
        p.y + (right.y * (u - 0.5) + up.y * (v - 0.5)) * s * 2,
        p.z + (right.z * (u - 0.5) + up.z * (v - 0.5)) * s * 2
      )
      normal.push(dir.x, dir.y + 0.25, dir.z)
      uv.push(u, v)
      shade.push(occlusion)
    }
    index.push(base, base + 1, base + 2, base, base + 2, base + 3)
  }
  const geometry = ctx.bin.add(new THREE.BufferGeometry())
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(position, 3)
  )
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3))
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2))
  geometry.setAttribute("aShade", new THREE.Float32BufferAttribute(shade, 1))
  geometry.setIndex(index)
  return geometry
}

/** Leaf cards with softened edges, lit through from behind. */
export function foliageMaterial(ctx: SceneContext) {
  const material = ctx.bin.add(
    new THREE.MeshLambertMaterial({
      map: foliageTexture(ctx),
      side: THREE.DoubleSide,
      alphaTest: 0.42,
      alphaToCoverage: true,
      // Coverage softens the leaf edges; keep it out of the canvas alpha.
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.ZeroFactor,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneFactor,
    })
  )
  patchMaterial(ctx.uniforms, material, {
    key: "tree",
    foliage: true,
    vertexAir: true,
    vertexPars:
      "attribute float aShade; attribute float aTone; varying float vShade; varying float vTone;",
    vertexTransform: /* glsl */ `
      vShade = aShade; vTone = aTone;
      transformed.x += sin(uTime * 0.9 + instanceMatrix[3].x + position.y * 1.3) * 0.02 * position.y * 0.3 * uWind;`,
    fragmentPars: "varying float vShade; varying float vTone;",
    fragmentColor: /* glsl */ `
      // Smaller mip levels average the leaves away; keep far crowns full.
      vec2 texel = vMapUv * vec2(textureSize(map, 0));
      vec2 tx = dFdx(texel), ty = dFdy(texel);
      diffuseColor.a *= 1.0 + 0.34 * max(0.0, 0.5 * log2(max(dot(tx, tx), dot(ty, ty))));
      vec3 canopy = mix(vec3(0.034, 0.07, 0.016), vec3(0.105, 0.15, 0.03), vTone);
      diffuseColor.rgb = canopy * (0.55 + 0.75 * diffuseColor.r);
      surfaceAO = vShade;`,
    fragmentNormal: "normal = normalize(vNormal);",
    fragmentLight: /* glsl */ `
      reflectedLight.directDiffuse *= mix(0.35, 1.0, vShade);
      reflectedLight.directDiffuse += directLight.color * BRDF_Lambert(diffuseColor.rgb * vec3(1.2, 1.3, 0.5))
        * clamp(dot(-geometryNormal, directLight.direction) * 0.5 + 0.5, 0.0, 1.0) * 0.28 * vShade;`,
  })
  return material
}

/** Stands trees on the ground; the geometry is copied so tones stay per grove. */
export function plantTrees(
  ctx: SceneContext,
  source: THREE.BufferGeometry,
  material: THREE.Material,
  list: Placement[],
  heightAt: (x: number, z: number) => number = terrainHeight
) {
  const geometry = ctx.bin.add(source.clone())
  geometry.setAttribute(
    "aTone",
    new THREE.InstancedBufferAttribute(
      Float32Array.from(list, (p) => p.tone),
      1
    )
  )
  const mesh = new THREE.InstancedMesh(geometry, material, list.length)
  const dummy = new THREE.Object3D()
  list.forEach((p, j) => {
    dummy.position.set(
      p.x,
      heightAt(p.x, p.z) + (p.lift ?? -0.9 * p.scale),
      p.z
    )
    dummy.rotation.set(0, p.yaw, 0)
    dummy.scale.set(p.scale, p.scale * lerp(0.9, 1.15, p.tone), p.scale)
    dummy.updateMatrix()
    mesh.setMatrixAt(j, dummy.matrix)
  })
  mesh.frustumCulled = false
  ctx.bin.add(mesh)
  return mesh
}
