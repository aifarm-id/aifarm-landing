import * as THREE from "three"

import { LAMP_COUNT, patchMaterial, type SceneContext } from "./core"
import { BARN, STALLS, terrainHeight } from "./layout"
import { createRng, lerp, smoothstep } from "./math"

const WOOD = 0
const CONCRETE = 1
export const STRAW = 2
export const STEEL = 3
export const WHITE = 4

type BoxOptions = {
  kind?: number
  tone?: number
  rotate?: [number, number, number]
}

/** Assembles timber, slabs and bales into one mesh with grain-aligned UVs. */
export class Carpenter {
  private position: number[] = []
  private normal: number[] = []
  private uv: number[] = []
  private surface: number[] = []
  private index: number[] = []
  private rng = createRng(7)
  private occlusion: (p: THREE.Vector3, n: THREE.Vector3) => number

  constructor(
    occlusion: (p: THREE.Vector3, n: THREE.Vector3) => number = () => 1
  ) {
    this.occlusion = occlusion
  }

  box(
    center: [number, number, number],
    size: [number, number, number],
    options: BoxOptions = {}
  ) {
    const box = new THREE.BoxGeometry(...size)
    const matrix = new THREE.Matrix4().compose(
      new THREE.Vector3(...center),
      new THREE.Quaternion().setFromEuler(
        new THREE.Euler(...(options.rotate ?? [0, 0, 0]))
      ),
      new THREE.Vector3(1, 1, 1)
    )
    const longest = size.indexOf(Math.max(...size))
    const seed = this.rng()
    const tone = (options.tone ?? 1) * lerp(0.76, 1.18, this.rng())
    const start = this.position.length / 3
    const p = new THREE.Vector3()
    const n = new THREE.Vector3()
    const src = box.attributes.position
    for (let i = 0; i < src.count; i++) {
      p.fromBufferAttribute(src, i)
      const local = [p.x, p.y, p.z]
      const along = local[longest]
      const across = local[(longest + 1) % 3] + local[(longest + 2) % 3]
      p.applyMatrix4(matrix)
      n.fromBufferAttribute(box.attributes.normal, i).transformDirection(matrix)
      this.position.push(p.x, p.y, p.z)
      this.normal.push(n.x, n.y, n.z)
      this.uv.push(along + seed * 17, across + seed * 5)
      this.surface.push(options.kind ?? WOOD, tone, this.occlusion(p, n))
    }
    for (const i of box.index!.array) this.index.push(start + i)
    box.dispose()
    return this
  }

  /** A round pole or rail between two points. */
  pole(
    a: THREE.Vector3,
    b: THREE.Vector3,
    r0: number,
    r1: number,
    options: BoxOptions = {}
  ) {
    const axis = b.clone().sub(a)
    const length = axis.length()
    axis.normalize()
    const side = new THREE.Vector3(0.31, 0.17, 0.93).cross(axis).normalize()
    const up = new THREE.Vector3().crossVectors(axis, side)
    const seed = this.rng()
    const tone = (options.tone ?? 1) * lerp(0.76, 1.15, this.rng())
    const start = this.position.length / 3
    const sides = 7
    const p = new THREE.Vector3()
    const n = new THREE.Vector3()
    for (let i = 0; i <= 3; i++) {
      const t = i / 3
      const r = lerp(r0, r1, t) * lerp(0.9, 1.08, this.rng())
      const wobble = (this.rng() - 0.5) * r * 0.5
      for (let j = 0; j <= sides; j++) {
        const q = (j / sides) * Math.PI * 2
        const c = Math.cos(q)
        const s = Math.sin(q)
        p.copy(a)
          .addScaledVector(axis, t * length)
          .addScaledVector(side, c * r + wobble)
          .addScaledVector(up, s * r)
        this.position.push(p.x, p.y, p.z)
        n.copy(side).multiplyScalar(c).addScaledVector(up, s)
        this.normal.push(n.x, n.y, n.z)
        this.uv.push(t * length + seed * 17, (j / sides) * 0.3 + seed * 5)
        this.surface.push(options.kind ?? WOOD, tone, this.occlusion(p, n))
      }
    }
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < sides; j++) {
        const k = start + i * (sides + 1) + j
        this.index.push(
          k,
          k + 1,
          k + sides + 1,
          k + 1,
          k + sides + 2,
          k + sides + 1
        )
      }
    return this
  }

  build(ctx: SceneContext) {
    const geometry = ctx.bin.add(new THREE.BufferGeometry())
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(this.position, 3)
    )
    geometry.setAttribute(
      "normal",
      new THREE.Float32BufferAttribute(this.normal, 3)
    )
    geometry.setAttribute(
      "aGrain",
      new THREE.Float32BufferAttribute(this.uv, 2)
    )
    geometry.setAttribute(
      "aSurface",
      new THREE.Float32BufferAttribute(this.surface, 3)
    )
    geometry.setIndex(this.index)
    const material = ctx.bin.add(
      new THREE.MeshLambertMaterial({ side: THREE.DoubleSide })
    )
    patchMaterial(ctx.uniforms, material, {
      key: "carpentry",
      vertexPars:
        "attribute vec2 aGrain; attribute vec3 aSurface; varying vec2 vGrain; varying vec3 vSurface;",
      vertexTransform: "vGrain = aGrain; vSurface = aSurface;",
      fragmentPars: "varying vec2 vGrain; varying vec3 vSurface;",
      fragmentColor: /* glsl */ `
        float kind = floor(vSurface.x + 0.5);
        float fibre = texture2D(tNoise, vGrain * vec2(0.16, 2.6)).g;
        float weather = texture2D(tNoise, vGrain * vec2(0.07, 0.36)).r;
        float relief = fibre;
        vec3 col = mix(vec3(0.075, 0.047, 0.028), vec3(0.3, 0.215, 0.142), fibre * 0.75 + weather * 0.35);
        col = mix(col, vec3(0.255, 0.235, 0.205), smoothstep(0.45, 0.75, weather) * 0.55);
        if (kind > 0.5) {
          float speck = texture2D(tNoise, vGrain * 1.3).g;
          if (kind < 1.5) col = mix(vec3(0.24, 0.225, 0.2), vec3(0.42, 0.4, 0.36), speck) * mix(0.62, 1.05, weather);
          else if (kind < 2.5) { col = mix(vec3(0.13, 0.088, 0.034), vec3(0.47, 0.35, 0.155), texture2D(tNoise, vGrain * vec2(1.4, 7.0)).g) * mix(0.7, 1.1, weather); }
          else if (kind < 3.5) col = vec3(0.42, 0.44, 0.45) * (0.8 + 0.3 * speck);
          else col = vec3(0.62, 0.64, 0.62) * (0.93 + 0.1 * weather);
          relief = speck;
        }
        diffuseColor.rgb = col * vSurface.y;
        surfaceAO = vSurface.z;`,
      fragmentNormal:
        "normal = bumpNormal(normal, relief, kind < 0.5 ? 0.009 : kind < 2.5 ? 0.004 : 0.0);",
      fragmentLight:
        "reflectedLight.directDiffuse *= mix(0.55, 1.0, surfaceAO);",
    })
    const mesh = new THREE.Mesh(geometry, material)
    mesh.castShadow = true
    mesh.receiveShadow = true
    return mesh
  }
}

const HALF = BARN.length / 2
const DEPTH = BARN.depth / 2
const FLOOR = STALLS.floor
const AISLE = STALLS.aisle
export const EAVE = 3
const RIDGE = 4.72
const SLOPE = Math.atan2(RIDGE - EAVE, DEPTH)
const OVERHANG = 0.86

/** Light dies quickly under the low roof of a kandang. */
export function barnOcclusion(p: THREE.Vector3, n: THREE.Vector3) {
  // Boards facing outwards get the full sky, whatever is behind them.
  const outside =
    (p.z < 0.1 - DEPTH && n.z < 0.3) ||
    (Math.abs(p.x) > HALF - 0.02 && n.x * p.x > 0.3)
  if (outside) return 1 - 0.35 * smoothstep(EAVE - 0.8, EAVE + 0.1, p.y)
  const inside =
    smoothstep(DEPTH + 0.5, -0.6, p.z) *
    smoothstep(HALF + 0.7, HALF - 0.9, Math.abs(p.x))
  const under =
    smoothstep(FLOOR, FLOOR - 0.5, p.y) *
    smoothstep(DEPTH + 0.3, DEPTH - 1, Math.abs(p.z))
  const eave =
    smoothstep(EAVE - 1, EAVE, p.y) *
    smoothstep(DEPTH + 1, DEPTH, Math.abs(p.z))
  return lerp(
    (1 - inside * 0.8) * (1 - under * 0.7) * (1 - eave * 0.4),
    1,
    0.24
  )
}

/** Clay pantiles, each one its own colour, laid over a raised goat barn. */
function createRoof(ctx: SceneContext): THREE.Group {
  const group = new THREE.Group()
  const width = 0.225
  const course = 0.265
  const length = 0.33
  const cols = 8
  const position: number[] = []
  const index: number[] = []
  const profile = (u: number) =>
    0.03 * Math.sin(u * Math.PI * 2 - 0.5) + 0.011 * Math.sin(u * Math.PI * 4)
  for (let i = 0; i <= 2; i++) {
    const t = i === 0 ? 0 : i === 1 ? 1 : 1
    for (let j = 0; j <= cols; j++) {
      const u = j / cols
      position.push(
        (u - 0.5) * width * 1.06,
        profile(u) + 0.034 * t - (i === 2 ? 0.024 : 0),
        t * length
      )
    }
  }
  const stride = cols + 1
  for (let i = 0; i < 2; i++)
    for (let j = 0; j < cols; j++) {
      const a = i * stride + j
      index.push(a, a + stride, a + 1, a + 1, a + stride, a + stride + 1)
    }
  const tile = ctx.bin.add(new THREE.BufferGeometry())
  tile.setAttribute("position", new THREE.Float32BufferAttribute(position, 3))
  tile.setIndex(index)
  tile.computeVertexNormals()

  const rng = createRng(88)
  const run = (DEPTH + OVERHANG) / Math.cos(SLOPE)
  const rows = Math.floor(run / course)
  const across = Math.floor((BARN.length + 1.7) / width)
  const material = ctx.bin.add(
    new THREE.MeshLambertMaterial({ side: THREE.DoubleSide })
  )
  patchMaterial(ctx.uniforms, material, {
    key: "tiles",
    vertexAir: true,
    noLamps: true,
    vertexPars: "attribute vec2 aTile; varying vec2 vTile; varying float vLip;",
    vertexTransform: "vTile = aTile; vLip = position.z;",
    fragmentPars: "varying vec2 vTile; varying float vLip;",
    fragmentColor: /* glsl */ `
      float grime = texture2D(tNoise, vWPos.xz * 0.42 + vWPos.y * 0.2).r;
      float grit = texture2D(tNoise, vWPos.xy * 2.1).g;
      vec3 clay = mix(vec3(0.225, 0.075, 0.038), vec3(0.42, 0.17, 0.088), vTile.x);
      clay = mix(clay, vec3(0.115, 0.075, 0.058), smoothstep(0.62, 0.95, vTile.x * 0.5 + grime * 0.75) * 0.8);
      clay = mix(clay, vec3(0.15, 0.165, 0.09), smoothstep(0.55, 0.78, grime + vTile.y * 0.16) * 0.45);
      diffuseColor.rgb = clay * (0.72 + 0.5 * grit);
      surfaceAO = mix(0.42, 1.0, smoothstep(0.02, 0.17, vLip));`,
  })
  const count = (rows + 1) * across
  const tiles = new THREE.InstancedMesh(tile, material, count)
  const data = new Float32Array(count * 2)
  const dummy = new THREE.Object3D()
  let k = 0
  for (let r = 0; r <= rows; r++) {
    for (let c = 0; c < across; c++) {
      const s = r * course
      dummy.position.set(
        (c - (across - 1) / 2) * width + (rng() - 0.5) * 0.006,
        RIDGE +
          0.07 -
          Math.sin(SLOPE) * s +
          (rng() - 0.5) * 0.007 -
          0.025 * Math.sin((c / across) * Math.PI),
        Math.cos(SLOPE) * s
      )
      dummy.rotation.set(SLOPE + (rng() - 0.5) * 0.02, (rng() - 0.5) * 0.03, 0)
      dummy.updateMatrix()
      tiles.setMatrixAt(k, dummy.matrix)
      data.set([rng(), r / rows], k * 2)
      k++
    }
  }
  tile.setAttribute("aTile", new THREE.InstancedBufferAttribute(data, 2))
  tiles.receiveShadow = true
  tiles.frustumCulled = false
  ctx.bin.add(tiles)
  group.add(tiles)
  const back = tiles.clone()
  back.rotation.y = Math.PI
  ctx.bin.add(back)
  group.add(back)

  // Ridge caps.
  const cap = ctx.bin.add(
    new THREE.CylinderGeometry(
      0.125,
      0.14,
      0.36,
      9,
      1,
      true,
      -Math.PI / 2,
      Math.PI
    )
  )
  cap.rotateZ(Math.PI / 2)
  cap.rotateX(-Math.PI / 2)
  const capCount = Math.ceil((BARN.length + 1.7) / 0.32)
  const capData = new Float32Array(capCount * 2)
  const caps = new THREE.InstancedMesh(cap, material, capCount)
  for (let i = 0; i < capCount; i++) {
    dummy.position.set((i - (capCount - 1) / 2) * 0.32, RIDGE + 0.09, 0)
    dummy.rotation.set(0, 0, 0.025)
    dummy.updateMatrix()
    caps.setMatrixAt(i, dummy.matrix)
    capData.set([rng(), 0.2], i * 2)
  }
  cap.setAttribute("aTile", new THREE.InstancedBufferAttribute(capData, 2))
  caps.frustumCulled = false
  ctx.bin.add(caps)
  group.add(caps)
  return group
}

/** Hand-painted sign in the brand teal. */
export function signTexture(ctx: SceneContext, text = "Aifarm") {
  const canvas = document.createElement("canvas")
  canvas.width = 512
  canvas.height = 128
  const g = canvas.getContext("2d")
  if (g) {
    g.fillStyle = "#0f766e"
    g.fillRect(0, 0, 512, 128)
    g.strokeStyle = "rgba(255,255,255,0.75)"
    g.lineWidth = 4
    g.strokeRect(10, 10, 492, 108)
    g.fillStyle = "#f8fafc"
    g.font = "600 76px 'Inter Variable', system-ui, sans-serif"
    g.textAlign = "center"
    g.textBaseline = "middle"
    g.fillText(text, 256, 69, 450)
  }
  const texture = ctx.bin.add(new THREE.CanvasTexture(canvas))
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

export function createBarn(ctx: SceneContext): THREE.Group {
  const group = new THREE.Group()
  group.position.set(BARN.x, terrainHeight(BARN.x, BARN.z + 1), BARN.z)
  group.rotation.y = BARN.yaw

  const c = new Carpenter(barnOcclusion)
  const rng = createRng(12)
  const bays = 5
  const postX = Array.from({ length: bays + 1 }, (_, i) =>
    lerp(-HALF, HALF, i / bays)
  )
  for (const x of postX) {
    for (const z of [DEPTH - 0.08, -DEPTH + 0.08]) {
      c.box([x, 0.12, z], [0.34, 0.34, 0.34], { kind: CONCRETE })
      c.box([x, (EAVE + 0.25) / 2, z], [0.14, EAVE - 0.2, 0.14])
    }
    c.box([x, 0.12, 0], [0.34, 0.34, 0.34], { kind: CONCRETE })
    c.box([x, 0.55, 0], [0.13, 0.75, 0.13])
    c.box([x, EAVE - 0.06, 0], [0.11, 0.15, BARN.depth])
    c.box([x, (EAVE + RIDGE) / 2, 0], [0.1, RIDGE - EAVE, 0.1])
    // Pen partitions, on both sides of the aisle.
    const across = DEPTH - 0.12 - AISLE
    if (Math.abs(x) < HALF - 0.1)
      for (const y of [1.3, 1.62, 1.95])
        for (const side of [1, -1])
          c.box([x, y, side * (AISLE + across / 2)], [0.05, 0.1, across])
    // Knee braces.
    c.box([x + 0.24, EAVE - 0.32, DEPTH - 0.08], [0.07, 0.62, 0.07], {
      rotate: [0, 0, -0.78],
    })
  }
  for (const z of [DEPTH - 0.08, 0, -DEPTH + 0.08]) {
    c.box([0, FLOOR - 0.17, z], [BARN.length + 0.2, 0.17, 0.11])
    c.box([0, EAVE + 0.02, z], [BARN.length + 0.5, 0.15, 0.12])
  }
  // Slatted floor: droppings fall through, hooves stay dry.
  for (let i = 0; i < 24; i++)
    c.box(
      [0, FLOOR - 0.05, lerp(-DEPTH, DEPTH, (i + 0.5) / 24)],
      [BARN.length + 0.1, 0.045, 0.17]
    )
  // Back wall and gable ends, boards with daylight between them.
  for (let i = 0; i < 78; i++) {
    const x = lerp(-HALF, HALF, (i + 0.5) / 78)
    c.box(
      [x, (FLOOR + EAVE) / 2, -DEPTH],
      [0.132, EAVE - FLOOR + rng() * 0.04, 0.025]
    )
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 8; i++) {
      const y = FLOOR + 0.1 + i * 0.165
      if (side > 0) {
        c.box([HALF, y, 0], [0.028, 0.14, BARN.depth])
        continue
      }
      // The west end has the door in the middle.
      const wing = DEPTH - AISLE - 0.05
      for (const half of [1, -1])
        c.box([-HALF, y, half * (DEPTH - wing / 2)], [0.028, 0.14, wing])
    }
    for (let i = 0; i < 26; i++) {
      const z = lerp(-DEPTH, DEPTH, (i + 0.5) / 26)
      const top = lerp(RIDGE, EAVE, Math.abs(z) / DEPTH) - 0.04
      c.box(
        [side * (HALF + 0.05), (EAVE + top) / 2, z],
        [0.026, Math.max(0.05, top - EAVE + 0.1), 0.185]
      )
    }
    c.box(
      [
        side * (HALF + 0.84),
        (RIDGE + EAVE - 0.55) / 2 + 0.06,
        (DEPTH + OVERHANG) / 2,
      ],
      [0.035, 0.2, (DEPTH + OVERHANG) / Math.cos(SLOPE)],
      { rotate: [SLOPE, 0, 0] }
    )
  }
  // Feed barrier: goats put their heads through to reach the trough.
  const front = DEPTH - 0.02
  for (let i = 0; i < 3; i++)
    c.box([0, FLOOR + 0.08 + i * 0.125, front], [BARN.length, 0.105, 0.028])
  c.box([0, FLOOR + 1.12, front], [BARN.length, 0.09, 0.05])
  for (let i = 0; i <= 44; i++) {
    const x = lerp(-HALF, HALF, i / 44)
    c.box([x, FLOOR + 0.75, front], [0.045, 0.72, 0.03], {
      rotate: [0, 0, (rng() - 0.5) * 0.03],
    })
  }
  const trough = DEPTH + 0.3
  c.box([0, FLOOR + 0.12, trough], [BARN.length - 0.2, 0.035, 0.42])
  c.box([0, FLOOR + 0.27, trough + 0.22], [BARN.length - 0.2, 0.3, 0.03], {
    rotate: [0.22, 0, 0],
  })
  c.box([0, FLOOR + 0.24, trough - 0.2], [BARN.length - 0.2, 0.24, 0.03])
  for (const x of postX)
    c.box([x, FLOOR - 0.12, trough - 0.1], [0.07, 0.07, 0.62], {
      rotate: [-0.62, 0, 0],
    })
  // Rafters and battens show under the eave.
  const slopeRun = (DEPTH + OVERHANG) / Math.cos(SLOPE)
  for (const side of [1, -1]) {
    for (let i = 0; i <= 15; i++) {
      const x = lerp(-HALF - 0.75, HALF + 0.75, i / 15)
      c.box(
        [
          x,
          RIDGE - (Math.sin(SLOPE) * slopeRun) / 2 - 0.03,
          (side * (DEPTH + OVERHANG)) / 2,
        ],
        [0.07, 0.1, slopeRun],
        { rotate: [side * SLOPE, 0, 0] }
      )
    }
    c.box(
      [
        0,
        RIDGE - (Math.sin(SLOPE) * slopeRun) / 2 + 0.04,
        (side * (DEPTH + OVERHANG)) / 2,
      ],
      [BARN.length + 1.68, 0.02, slopeRun],
      { rotate: [side * SLOPE, 0, 0], tone: 0.5 }
    )
  }
  c.box(
    [0, RIDGE - Math.sin(SLOPE) * slopeRun + 0.02, DEPTH + OVERHANG],
    [BARN.length + 1.7, 0.16, 0.03]
  )
  // Ramp up to the door, with cleats for hooves and a rail on either side.
  const pitch = Math.atan2(FLOOR, STALLS.ramp)
  const down = (out: number) => FLOOR * (1 - out / STALLS.ramp)
  for (let i = 0; i < 7; i++)
    c.box(
      [
        -HALF - STALLS.ramp / 2,
        FLOOR / 2 - 0.028,
        lerp(-AISLE, AISLE, (i + 0.5) / 7),
      ],
      [Math.hypot(FLOOR, STALLS.ramp) + 0.06, 0.05, 0.21],
      { rotate: [0, 0, pitch] }
    )
  for (let i = 0; i < 9; i++) {
    const out = 0.12 + i * 0.235
    c.box([-HALF - out, down(out) + 0.012, 0], [0.045, 0.03, AISLE * 2], {
      rotate: [0, 0, pitch],
    })
  }
  for (const side of [1, -1]) {
    const z = side * (AISLE + 0.07)
    const outs = [0.1, 1.15, STALLS.ramp - 0.05]
    for (const out of outs)
      c.pole(
        new THREE.Vector3(-HALF - out, -0.15, z),
        new THREE.Vector3(-HALF - out, down(out) + 0.98, z),
        0.045,
        0.036
      )
    for (const h of [0.52, 0.92])
      c.pole(
        new THREE.Vector3(-HALF, FLOOR + h, z),
        new THREE.Vector3(-HALF - STALLS.ramp - 0.08, h - 0.03, z),
        0.034,
        0.028
      )
    c.box([-HALF, (FLOOR + EAVE) / 2, side * (AISLE + 0.02)], [0.1, 2.05, 0.09])
  }
  // The door stands open, folded back against the wall.
  for (let i = 0; i < 7; i++)
    c.box(
      [-HALF - 0.07, FLOOR + 0.88, AISLE + 0.26 + i * 0.2],
      [0.026, 1.66, 0.185]
    )
  for (const y of [0.3, 1.42])
    c.box([-HALF - 0.1, FLOOR + y, AISLE + 0.86], [0.03, 0.1, 1.3])
  c.box([-HALF - 0.1, FLOOR + 0.86, AISLE + 0.86], [0.03, 0.09, 1.62], {
    rotate: [0.72, 0, 0],
  })
  // Straw bales by the far post.
  for (const [x, y, z, r] of [
    [HALF - 0.9, 0.24, DEPTH + 1.75, 0.1],
    [HALF - 1.95, 0.24, DEPTH + 1.85, -0.07],
    [HALF - 1.4, 0.68, DEPTH + 1.8, 0.04],
    [HALF + 0.2, 0.24, DEPTH + 1.55, 0.3],
  ])
    c.box([x, y, z], [0.98, 0.44, 0.5], { kind: STRAW, rotate: [0, r, 0] })
  group.add(c.build(ctx), createRoof(ctx))

  const sign = new THREE.Mesh(
    ctx.bin.add(new THREE.BoxGeometry(1.95, 0.49, 0.035)),
    patchMaterial(
      ctx.uniforms,
      ctx.bin.add(new THREE.MeshLambertMaterial({ map: signTexture(ctx) })),
      {
        key: "sign",
        fragmentColor:
          "diffuseColor.rgb *= 0.8 + 0.3 * texture2D(tNoise, vWPos.xy * 0.7).g;",
      }
    )
  )
  sign.position.set(-1.2, EAVE - 0.86, DEPTH + OVERHANG - 0.1)
  sign.castShadow = true
  group.add(sign)

  // Lamps: always modelled, only lit at dusk.
  const bulb = ctx.bin.add(new THREE.SphereGeometry(0.075, 12, 10))
  const shade = ctx.bin.add(new THREE.ConeGeometry(0.21, 0.16, 18, 1, true))
  const glow = ctx.bin.add(
    new THREE.ShaderMaterial({
      uniforms: ctx.uniforms,
      vertexShader:
        "void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: /* glsl */ `uniform float uLamp;
        void main(){ gl_FragColor = vec4(mix(vec3(0.62), vec3(7.0, 4.2, 1.9), uLamp), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`,
    })
  )
  const enamel = patchMaterial(
    ctx.uniforms,
    ctx.bin.add(
      new THREE.MeshLambertMaterial({
        color: "#1f6d66",
        side: THREE.DoubleSide,
      })
    ),
    { key: "enamel" }
  )
  group.updateMatrixWorld(true)
  for (let i = 0; i < LAMP_COUNT; i++) {
    const p = new THREE.Vector3(
      lerp(-3.7, 3.7, i / (LAMP_COUNT - 1)),
      EAVE - 0.42,
      DEPTH - 0.75
    )
    const b = new THREE.Mesh(bulb, glow)
    b.position.copy(p)
    const s = new THREE.Mesh(shade, enamel)
    s.position.copy(p).add(new THREE.Vector3(0, 0.1, 0))
    group.add(b, s)
    ctx.uniforms.uLampPos.value[i]
      .copy(p)
      .setY(p.y - 0.12)
      .applyMatrix4(group.matrixWorld)
  }
  return group
}

/** Everything between field and barn: fence, sensor mast, milk cans, chill tank. */
export function createFarmyard(ctx: SceneContext) {
  const group = new THREE.Group()
  const c = new Carpenter()
  const at = (x: number, z: number, h: number) =>
    new THREE.Vector3(x, terrainHeight(x, z) + h, z)

  // Split-rail fence between the grazing and the yard.
  const rng = createRng(4)
  const posts: [number, number][] = []
  for (let i = 0; i < 6; i++)
    posts.push([6.35 + i * 2.05, -17.35 + i * 0.16 + (rng() - 0.5) * 0.1])
  posts.forEach(([x, z], i) => {
    c.pole(
      at(x, z, -0.2),
      at(x + (rng() - 0.5) * 0.07, z, 1.08 + rng() * 0.1),
      0.062,
      0.05
    )
    const next = posts[i + 1]
    if (!next) return
    for (const h of [0.42, 0.86])
      c.pole(
        at(x - 0.14, z + 0.06, h + (rng() - 0.5) * 0.06),
        at(next[0] + 0.14, next[1] + 0.06, h + (rng() - 0.5) * 0.06),
        0.037,
        0.03
      )
  })

  const metal = ctx.bin.add(
    new THREE.MeshStandardMaterial({
      color: "#c9cdd0",
      metalness: 1,
      roughness: 0.3,
      side: THREE.DoubleSide,
    })
  )
  patchMaterial(ctx.uniforms, metal, {
    key: "steel",
    fragmentColor: /* glsl */ `
      float smear = texture2D(tNoise, vWPos.xy * vec2(0.9, 0.25) + vWPos.z * 0.4).g;
      float dust = smoothstep(0.5, -0.1, vWPos.y - 0.25);`,
    fragmentRoughness:
      "roughnessFactor = clamp(0.2 + smear * 0.34, 0.05, 1.0); metalnessFactor = 1.0 - dust * 0.12;",
    // Under a roof there is timber to mirror instead of sky.
    fragmentLight:
      "reflectedLight.indirectSpecular *= mix(vec3(1.0), vec3(0.4, 0.33, 0.26), housed(vWPos));",
  })

  // Milk cans on a pallet, waiting for the morning pick-up.
  const cans = { x: 4.05, z: -11 }
  const ground = terrainHeight(cans.x, cans.z)
  const pallet = -0.35
  const spin = (lx: number, lz: number): [number, number] => [
    cans.x + lx * Math.cos(pallet) + lz * Math.sin(pallet),
    cans.z - lx * Math.sin(pallet) + lz * Math.cos(pallet),
  ]
  for (let i = 0; i < 7; i++) {
    const [x, z] = spin(-0.66 + i * 0.22, 0)
    c.box([x, ground + 0.185, z], [0.16, 0.03, 0.82], {
      rotate: [0, pallet, 0],
    })
  }
  for (const lz of [-0.32, 0, 0.32]) {
    const [x, z] = spin(0, lz)
    c.box([x, ground + 0.09, z], [1.5, 0.16, 0.09], { rotate: [0, pallet, 0] })
  }
  const outline: [number, number][] = [
    [0, 0],
    [0.158, 0],
    [0.168, 0.012],
    [0.168, 0.03],
    [0.16, 0.04],
    [0.16, 0.2],
    [0.166, 0.207],
    [0.166, 0.225],
    [0.16, 0.232],
    [0.16, 0.37],
    [0.15, 0.415],
    [0.118, 0.465],
    [0.098, 0.492],
    [0.096, 0.545],
    [0.112, 0.552],
    [0.114, 0.572],
    [0.126, 0.576],
    [0.126, 0.6],
    [0.112, 0.622],
    [0.05, 0.636],
    [0, 0.638],
  ]
  const can = ctx.bin.add(
    new THREE.LatheGeometry(
      outline.map(([x, y]) => new THREE.Vector2(x, y)),
      36
    )
  )
  const handle = ctx.bin.add(
    new THREE.TorusGeometry(0.052, 0.0085, 8, 16, Math.PI)
  )
  for (const [lx, lz, turn] of [
    [-0.45, 0.06, 0.4],
    [-0.03, -0.12, 1.6],
    [0.4, 0.1, 2.5],
  ]) {
    const [x, z] = spin(lx, lz)
    const milk = new THREE.Group()
    const body = new THREE.Mesh(can, metal)
    body.castShadow = true
    body.receiveShadow = true
    milk.add(body)
    for (const side of [1, -1]) {
      const h = new THREE.Mesh(handle, metal)
      h.position.set(side * 0.125, 0.45, 0)
      h.rotation.set(0, side > 0 ? 0 : Math.PI, -Math.PI / 2 + 0.35)
      milk.add(h)
    }
    milk.position.set(x, ground + 0.2, z)
    milk.rotation.y = turn
    group.add(milk)
  }
  /** Another can of the same make, to stand wherever it is needed. */
  const milkCan = () => {
    const [one] = group.children
    return one.clone()
  }

  // Bulk milk cooler with its temperature read-out inside the 4 to 7 °C window.
  const tank = new THREE.Group()
  const tx = 8.5
  const tz = -20.4
  tank.position.set(tx, terrainHeight(tx, tz), tz)
  tank.rotation.y = -0.2
  const shell = ctx.bin.add(new THREE.CapsuleGeometry(0.58, 1.35, 14, 44))
  shell.rotateZ(Math.PI / 2)
  shell.scale(1, 1, 0.94)
  const body = new THREE.Mesh(shell, metal)
  body.position.y = 1.02
  body.castShadow = true
  body.receiveShadow = true
  tank.add(body)
  const addMetal = (
    geometry: THREE.BufferGeometry,
    x: number,
    y: number,
    z: number,
    rx = 0,
    rz = 0
  ) => {
    const mesh = new THREE.Mesh(ctx.bin.add(geometry), metal)
    mesh.position.set(x, y, z)
    mesh.rotation.set(rx, 0, rz)
    mesh.castShadow = true
    tank.add(mesh)
  }
  for (const x of [-0.72, 0.72]) {
    addMetal(new THREE.TorusGeometry(0.575, 0.013, 8, 48), x, 1.02, 0)
    ;(tank.children[tank.children.length - 1] as THREE.Mesh).rotation.y =
      Math.PI / 2
    for (const z of [-0.36, 0.36])
      addMetal(new THREE.CylinderGeometry(0.036, 0.036, 0.62, 12), x, 0.38, z)
  }
  addMetal(new THREE.CylinderGeometry(0.24, 0.25, 0.1, 32), -0.35, 1.61, 0)
  addMetal(new THREE.CylinderGeometry(0.025, 0.025, 0.2, 10), -0.35, 1.72, 0)
  addMetal(new THREE.CylinderGeometry(0.1, 0.1, 0.26, 20), 0.42, 1.7, 0)
  addMetal(
    new THREE.CylinderGeometry(0.032, 0.032, 0.24, 12),
    1.28,
    0.66,
    0.12,
    0,
    Math.PI / 2
  )
  const slab = new Carpenter()
  slab.box([0, 0.03, 0], [3.1, 0.14, 1.9], { kind: CONCRETE })
  slab.box([-1.42, 0.85, 0.42], [0.42, 1.5, 0.3], { kind: WHITE })
  tank.add(slab.build(ctx))

  const screenCanvas = document.createElement("canvas")
  screenCanvas.width = 256
  screenCanvas.height = 128
  const g = screenCanvas.getContext("2d")
  if (g) {
    g.fillStyle = "#04211f"
    g.fillRect(0, 0, 256, 128)
    g.fillStyle = "#5eead4"
    g.font = "600 74px 'Inter Variable', system-ui, sans-serif"
    g.textAlign = "center"
    g.textBaseline = "middle"
    g.fillText("4.2°C", 128, 68)
  }
  const screenMap = ctx.bin.add(new THREE.CanvasTexture(screenCanvas))
  screenMap.colorSpace = THREE.SRGBColorSpace
  const screen = new THREE.Mesh(
    ctx.bin.add(new THREE.PlaneGeometry(0.34, 0.17)),
    ctx.bin.add(new THREE.MeshBasicMaterial({ map: screenMap }))
  )
  screen.position.set(-1.42, 1.38, 0.575)
  tank.add(screen)
  group.add(tank)

  // Field station: air temperature, wind and soil probe for Aifarm Grow.
  const mast = new THREE.Group()
  const mx = 0.78
  const mz = -12.5
  mast.position.set(mx, terrainHeight(mx, mz), mz)
  const parts = new Carpenter()
  parts.pole(
    new THREE.Vector3(0, -0.1, 0),
    new THREE.Vector3(0, 2.75, 0),
    0.026,
    0.022,
    { kind: STEEL }
  )
  parts.box([0, 1.42, 0.075], [0.24, 0.32, 0.11], { kind: WHITE })
  parts.pole(
    new THREE.Vector3(-0.36, 2.28, 0),
    new THREE.Vector3(0.4, 2.28, 0),
    0.013,
    0.013,
    { kind: STEEL }
  )
  for (let i = 0; i < 6; i++)
    parts.box([0.36, 2.1 + i * 0.032, 0], [0.17, 0.012, 0.17], { kind: WHITE })
  parts.pole(
    new THREE.Vector3(0, 0.32, 0.1),
    new THREE.Vector3(0.24, -0.05, 0.22),
    0.008,
    0.008,
    { kind: STEEL, tone: 0.3 }
  )
  mast.add(parts.build(ctx))
  const panel = new THREE.Mesh(
    ctx.bin.add(new THREE.BoxGeometry(0.46, 0.02, 0.33)),
    patchMaterial(
      ctx.uniforms,
      ctx.bin.add(
        new THREE.MeshStandardMaterial({
          color: "#0b1a2e",
          roughness: 0.14,
          metalness: 0.25,
        })
      ),
      { key: "panel" }
    )
  )
  panel.position.set(-0.05, 1.86, 0.12)
  panel.rotation.set(0.62, -0.5, 0)
  panel.castShadow = true
  mast.add(panel)
  const cups = new THREE.Group()
  cups.position.set(-0.34, 2.42, 0)
  const cup = ctx.bin.add(
    new THREE.SphereGeometry(0.038, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2)
  )
  const cupMaterial = patchMaterial(
    ctx.uniforms,
    ctx.bin.add(
      new THREE.MeshLambertMaterial({
        color: "#2b3033",
        side: THREE.DoubleSide,
      })
    ),
    { key: "enamel" }
  )
  const arm = ctx.bin.add(new THREE.CylinderGeometry(0.005, 0.005, 0.13, 6))
  arm.rotateZ(Math.PI / 2)
  arm.translate(0.065, 0, 0)
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2
    const holder = new THREE.Group()
    holder.rotation.y = a
    const m = new THREE.Mesh(cup, cupMaterial)
    m.position.x = 0.13
    m.rotation.x = Math.PI / 2
    holder.add(m, new THREE.Mesh(arm, cupMaterial))
    cups.add(holder)
  }
  const stem = new THREE.Mesh(
    ctx.bin.add(new THREE.CylinderGeometry(0.009, 0.009, 0.16, 6)),
    cupMaterial
  )
  stem.position.set(-0.34, 2.35, 0)
  mast.add(cups, stem)
  const led = new THREE.Mesh(
    ctx.bin.add(new THREE.SphereGeometry(0.013, 8, 8)),
    ctx.bin.add(new THREE.MeshBasicMaterial({ color: "#2dd4bf" }))
  )
  led.position.set(0.07, 1.5, 0.137)
  mast.add(led)
  group.add(mast)

  group.add(c.build(ctx))

  return {
    group,
    metal,
    milkCan,
    update(time: number) {
      cups.rotation.y = time * 3.2 + Math.sin(time * 0.4) * 1.5
      const on = time % 2.4 < 0.16
      led.scale.setScalar(on ? 1.9 : 0.8)
    },
  }
}
