import * as THREE from "three"
import {
  mergeGeometries,
  mergeVertices,
} from "three/examples/jsm/utils/BufferGeometryUtils.js"

import { barnOcclusion, Carpenter, EAVE, STEEL, STRAW } from "./barn"
import { INDOORS_GLSL, patchMaterial, type SceneContext } from "./core"
import { BARN, STALLS, terrainHeight } from "./layout"
import { createRng, lerp } from "./math"

/**
 * What there is to see inside the barn: numbered cages on both sides of the
 * aisle, and a corner for milking at the far end. Everything is placed in the
 * barn's own coordinates, x along the aisle and y up from the ground.
 */

const HALF = BARN.length / 2
const DEPTH = BARN.depth / 2
const { floor: FLOOR, aisle: AISLE, parlour: PARLOUR, bays: BAYS } = STALLS
const BAY = BARN.length / BAYS
const RAILS = [0.24, 0.5, 0.78]

/** Where the doe being milked stands, for the herd to put one there. */
export const MILKING_STAND = { x: 4.5, z: -2.2, top: FLOOR + 0.42 }

export type MilkLog = { tag: string; litres: number }[]

/** What the signs in here say, in the visitor's language. */
export type StallWords = {
  cage: string
  milking: string
  example: string
  total: string
  litres: (litres: number) => string
}

const bayCentre = (i: number) => -HALF + (i + 0.5) * BAY

function buildJoinery(ctx: SceneContext) {
  const c = new Carpenter(barnOcclusion)
  // Planks close together, so feet don't catch where hooves don't mind.
  for (let i = 0; i < 9; i++)
    c.box(
      [0, FLOOR - 0.012, lerp(-AISLE, AISLE, (i + 0.5) / 9)],
      [BARN.length, 0.03, 0.162],
      { tone: 1.12 }
    )
  c.box(
    [(PARLOUR + HALF) / 2, FLOOR - 0.016, -(AISLE + DEPTH) / 2],
    [HALF - PARLOUR - 0.06, 0.026, DEPTH - AISLE]
  )

  for (let i = 0; i <= BAYS; i++) {
    const x = Math.max(-HALF + 0.07, Math.min(HALF - 0.07, -HALF + i * BAY))
    for (const side of [1, -1])
      c.box(
        [x, (FLOOR + EAVE - 0.13) / 2, side * (AISLE + 0.06)],
        [0.095, EAVE - 0.13 - FLOOR, 0.095]
      )
  }

  for (const side of [1, -1]) {
    const z = side * (AISLE + 0.03)
    const face = side * (AISLE + 0.005)
    for (let i = 0; i < (side > 0 ? BAYS : BAYS - 1); i++) {
      const x = bayCentre(i)
      for (const h of RAILS) c.box([x, FLOOR + h, z], [BAY - 0.1, 0.092, 0.03])
      // A gate in the middle: two stiles, a brace, hinges and a latch.
      for (const dx of [-0.45, 0.45])
        c.box([x + dx, FLOOR + 0.51, face], [0.075, 0.68, 0.028])
      c.box([x, FLOOR + 0.51, side * (AISLE + 0.012)], [0.98, 0.07, 0.02], {
        rotate: [0, 0, 0.52 * (i % 2 ? 1 : -1)],
      })
      for (const h of [RAILS[0], RAILS[2]])
        c.box([x - 0.4, FLOOR + h, side * (AISLE - 0.014)], [0.2, 0.03, 0.01], {
          kind: STEEL,
          tone: 0.4,
        })
      c.box(
        [x + 0.5, FLOOR + 0.62, side * (AISLE - 0.02)],
        [0.2, 0.024, 0.024],
        {
          kind: STEEL,
          tone: 0.5,
        }
      )
    }
  }

  // Feed troughs for the back row, just inside their gates.
  for (let i = 0; i < BAYS - 1; i++) {
    const x = bayCentre(i)
    const width = BAY - 0.24
    const z = -AISLE - 0.25
    c.box([x, FLOOR + 0.17, z], [width, 0.03, 0.34])
    c.box([x, FLOOR + 0.27, z - 0.18], [width, 0.2, 0.026], {
      rotate: [-0.2, 0, 0],
    })
    c.box([x, FLOOR + 0.27, z + 0.16], [width, 0.2, 0.026])
    for (const end of [-1, 1])
      c.box([x + (end * width) / 2, FLOOR + 0.26, z], [0.026, 0.22, 0.36])
    for (const end of [-0.7, 0.7])
      c.box([x + end, FLOOR + 0.08, z], [0.06, 0.16, 0.28])
  }

  // Boards between the last cage and the milking corner.
  for (let i = 0; i < 9; i++)
    c.box(
      [PARLOUR + 0.045, FLOOR + 0.56, -AISLE - 0.2 - i * 0.205],
      [0.022, 1.1, 0.19]
    )

  // The milking stand, with a rail along the wall and a yoke for the neck.
  const { x: sx, z: sz, top } = MILKING_STAND
  for (let i = 0; i < 5; i++)
    c.box([sx + 0.08, top - 0.016, sz - 0.24 + i * 0.12], [1.5, 0.032, 0.112], {
      tone: 1.25,
    })
  for (const dx of [-0.6, 0.76])
    for (const dz of [-0.24, 0.24])
      c.box(
        [sx + dx, (FLOOR + top) / 2 - 0.02, sz + dz],
        [0.07, top - FLOOR, 0.07]
      )
  for (const dz of [-0.24, 0.24])
    c.box([sx + 0.08, top - 0.08, sz + dz], [1.42, 0.09, 0.03])
  for (const dz of [-0.27, 0.27])
    c.box([sx + 0.74, top + 0.5, sz + dz], [0.05, 1.05, 0.05])
  for (const dz of [-0.13, 0.13])
    c.box([sx + 0.74, top + 0.5, sz + dz], [0.035, 1, 0.05])
  for (const h of [0.06, 1]) c.box([sx + 0.74, top + h, sz], [0.06, 0.06, 0.6])
  c.box([sx + 0.98, top + 0.42, sz], [0.3, 0.16, 0.44], { tone: 0.9 })

  // Frame behind the milk log on the end wall.
  for (const dz of [-0.45, 0.45])
    c.box([HALF - 0.04, FLOOR + 1.1, dz], [0.03, 1.75, 0.08])

  // Straw bales, a fork and a broom.
  c.box([HALF - 0.42, FLOOR + 0.22, -DEPTH + 0.36], [0.62, 0.44, 0.5], {
    kind: STRAW,
  })
  const lean = (x: number, z: number, height: number) => {
    const foot = new THREE.Vector3(x + 0.26, FLOOR, z + 0.1)
    const head = new THREE.Vector3(x + 0.05, FLOOR + height, z)
    c.pole(foot, head, 0.014, 0.014, { tone: 1.5 })
    return { foot, head }
  }
  const fork = lean(PARLOUR + 0.04, -2.2, 1.5)
  for (let i = -1.5; i <= 1.5; i++)
    c.pole(
      fork.head.clone().add(new THREE.Vector3(0, 0, i * 0.045)),
      fork.head.clone().add(new THREE.Vector3(-0.02, 0.26, i * 0.05)),
      0.006,
      0.003,
      { kind: STEEL }
    )
  c.box([fork.head.x, fork.head.y, fork.head.z], [0.02, 0.02, 0.16], {
    kind: STEEL,
  })
  return c.build(ctx)
}

/** Loose straw: deep where the kids sleep, a few wisps everywhere else. */
function buildStraw(ctx: SceneContext) {
  const c = new Carpenter(barnOcclusion)
  const rng = createRng(611)
  const wisp = (x: number, z: number, y = 0) =>
    c.box(
      [x, FLOOR - 0.018 + y + rng() * 0.006, z],
      [lerp(0.09, 0.26, rng()), 0.005, 0.009],
      {
        kind: STRAW,
        tone: lerp(1.1, 1.7, rng()),
        rotate: [0, rng() * Math.PI, (rng() - 0.5) * 0.3],
      }
    )
  const share = lerp(0.5, 1, ctx.detail)
  for (let i = 0; i < 520 * share; i++) {
    const side = rng() < 0.5 ? 1 : -1
    wisp(
      lerp(-HALF, side < 0 ? PARLOUR : HALF, rng()),
      side * lerp(AISLE + 0.05, DEPTH - 0.1, rng())
    )
  }
  for (let i = 0; i < 110 * share; i++) {
    const x = lerp(-HALF, HALF, rng())
    wisp(x, (rng() < 0.5 ? 1 : -1) * AISLE * Math.sqrt(rng()), 0.024)
  }
  for (let i = 0; i < 620 * share; i++) {
    const a = rng() * Math.PI * 2
    const r = Math.sqrt(rng())
    wisp(
      bayCentre(1) + 0.35 + Math.cos(a) * r * 0.7,
      -1.95 + Math.sin(a) * r * 0.55,
      0.07 * (1 - r) * rng() + 0.02
    )
  }
  const mesh = c.build(ctx)
  mesh.castShadow = false
  return mesh
}

/** Feed sacks and buckets, painted per corner so they share one mesh. */
function buildGoods(ctx: SceneContext) {
  const parts: THREE.BufferGeometry[] = []
  const add = (geometry: THREE.BufferGeometry, color: string) => {
    const tint = new THREE.Color(color)
    const { count } = geometry.attributes.position
    const colors = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) tint.toArray(colors, i * 3)
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3))
    geometry.deleteAttribute("uv")
    parts.push(geometry.index ? geometry.toNonIndexed() : geometry)
    geometry.dispose()
  }
  const box = new THREE.BoxGeometry(0.42, 0.17, 0.66, 9, 4, 12)
  box.deleteAttribute("uv")
  box.deleteAttribute("normal")
  const pillow = mergeVertices(box)
  const at = pillow.attributes.position
  for (let i = 0; i < at.count; i++) {
    const [u, v, w] = [at.getX(i) / 0.21, at.getY(i) / 0.085, at.getZ(i) / 0.33]
    const full = Math.sqrt((1 - u ** 6 * 0.96) * (1 - w ** 8 * 0.98))
    const crease = 0.004 * Math.sin(w * 17 + u * 5) + 0.003 * Math.sin(u * 23)
    at.setXYZ(
      i,
      at.getX(i) * (1 - 0.05 * w * w),
      v * (0.012 + 0.073 * full + crease * full),
      at.getZ(i)
    )
  }
  pillow.computeVertexNormals()
  const rng = createRng(33)
  for (let i = 0; i < 4; i++) {
    const sack = pillow.clone()
    sack.rotateY((rng() - 0.5) * 0.16)
    sack.translate(PARLOUR + 0.3, FLOOR + 0.08 + i * 0.148, -1.5)
    add(sack, i === 2 ? "#b9a884" : "#cfc6b0")
  }
  pillow.dispose()
  const bucket = (x: number, y: number, z: number, size: number, c: string) => {
    const wall = new THREE.LatheGeometry(
      [
        [0, 0.012],
        [0.098, 0.012],
        [0.1, 0],
        [0.128, 0.225],
        [0.137, 0.228],
        [0.137, 0.24],
        [0.124, 0.24],
        [0.096, 0.02],
        [0, 0.02],
      ].map(([r, h]) => new THREE.Vector2(r, h)),
      28
    )
    wall.scale(size, size, size)
    wall.translate(x, y, z)
    add(wall, c)
  }
  const { x, z, top } = MILKING_STAND
  bucket(x - 0.2, top, z + 0.02, 0.82, "#c9ced1")
  bucket(HALF - 0.34, FLOOR, -0.62, 1.1, "#1f6d66")
  for (const i of [0, 2, 4])
    bucket(bayCentre(i) - 0.95, FLOOR, 1.05, 1, "#27506e")
  for (const i of [1, 3])
    bucket(bayCentre(i) + 0.95, FLOOR, -2.35, 1, "#27506e")
  const geometry = ctx.bin.add(mergeGeometries(parts))
  for (const part of parts) part.dispose()
  const mesh = new THREE.Mesh(
    geometry,
    patchMaterial(
      ctx.uniforms,
      ctx.bin.add(
        new THREE.MeshLambertMaterial({
          vertexColors: true,
          side: THREE.DoubleSide,
        })
      ),
      {
        key: "goods",
        fragmentColor: /* glsl */ `
          float weave = texture2D(tNoise, vWPos.xz * 5.0 + vWPos.y * 3.0).g;
          float grime = texture2D(tNoise, vWPos.zx * 0.9 + vWPos.y).r;
          diffuseColor.rgb *= mix(0.72, 1.08, weave) * mix(0.8, 1.05, grime);
          surfaceAO = 0.62;`,
      }
    )
  )
  mesh.castShadow = true
  mesh.receiveShadow = true
  return mesh
}

type Sign = { texture: THREE.Texture; write: (words: StallWords) => void }

const paint = (
  width: number,
  height: number,
  draw: (g: CanvasRenderingContext2D, words: StallWords) => void
): Sign => {
  const canvas = document.createElement("canvas")
  canvas.width = width
  canvas.height = height
  const g = canvas.getContext("2d")
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  return {
    texture,
    write(words) {
      if (!g) return
      g.save()
      draw(g, words)
      g.restore()
      texture.needsUpdate = true
    },
  }
}
const FONT = "'Inter Variable', system-ui, sans-serif"
const INK = "#0b2f2c"
const TEAL = "#0f766e"

/** A plate on every gate, with the code staff scan before they feed a cage. */
function buildPlates(
  ctx: SceneContext,
  material: (sign: Sign) => THREE.Material
) {
  const [W, H] = [256, 160]
  const count = BAYS * 2 - 1
  const sign = paint(W * 3, H * 3, (g, words) => {
    const rng = createRng(5150)
    for (let i = 0; i < count; i++) {
      g.save()
      g.translate((i % 3) * W, Math.floor(i / 3) * H)
      g.fillStyle = "#f3f5f2"
      g.fillRect(0, 0, W, H)
      g.fillStyle = TEAL
      g.fillRect(0, 0, W, 10)
      g.fillStyle = INK
      const cell = 11
      for (let row = 0; row < 11; row++)
        for (let col = 0; col < 11; col++) {
          const corner =
            (row < 3 || row > 7) && (col < 3 || (col > 7 && row < 3))
          if (corner ? row % 8 !== 1 || col % 8 !== 1 : rng() < 0.46)
            g.fillRect(16 + col * cell, 26 + row * cell, cell, cell)
        }
      g.textAlign = "center"
      g.font = `600 30px ${FONT}`
      g.fillText(words.cage, 197, 62, 106)
      g.fillStyle = TEAL
      g.font = `700 82px ${FONT}`
      g.fillText(String(i + 1), 197, 138)
      g.restore()
    }
  })
  const plates = Array.from({ length: count }, (_, i) => {
    const front = i < BAYS
    const plate = new THREE.PlaneGeometry(0.29, 0.181)
    const uv = plate.attributes.uv
    for (let k = 0; k < uv.count; k++)
      uv.setXY(
        k,
        ((i % 3) + uv.getX(k)) / 3,
        (2 - Math.floor(i / 3) + uv.getY(k)) / 3
      )
    if (front) plate.rotateY(Math.PI)
    plate.translate(
      bayCentre(front ? i : i - BAYS),
      FLOOR + 0.64,
      (front ? 1 : -1) * (AISLE - 0.016)
    )
    return plate
  })
  const mesh = new THREE.Mesh(
    ctx.bin.add(mergeGeometries(plates)),
    material(sign)
  )
  for (const plate of plates) plate.dispose()
  return mesh
}

/** This morning's litres, best first, on the end wall. */
function buildMilkLog(
  ctx: SceneContext,
  log: MilkLog,
  material: (sign: Sign) => THREE.Material
) {
  const rows = [...log].sort((a, b) => b.litres - a.litres)
  const sign = paint(1024, 640, (g, words) => {
    g.fillStyle = "#f6f8f6"
    g.fillRect(0, 0, 1024, 640)
    g.fillStyle = TEAL
    g.fillRect(0, 0, 1024, 116)
    g.fillStyle = "#ffffff"
    g.textBaseline = "middle"
    g.font = `600 56px ${FONT}`
    g.fillText(words.milking, 48, 61)
    g.textAlign = "right"
    g.font = `600 36px ${FONT}`
    g.fillText(words.example, 976, 62)
    const step = 408 / rows.length
    rows.forEach(({ tag, litres }, i) => {
      const y = 134 + step * (i + 0.5)
      g.textAlign = "left"
      g.fillStyle = "#33504d"
      g.font = `600 44px ${FONT}`
      g.fillText(String(i + 1), 52, y)
      g.fillStyle = INK
      g.font = `700 50px ${FONT}`
      g.fillText(tag, 116, y)
      g.fillStyle = "#2a9d8f"
      g.fillRect(392, y - 15, litres * 160, 30)
      g.textAlign = "right"
      g.fillStyle = INK
      g.fillText(words.litres(litres), 976, y)
      g.fillStyle = "#d5dedb"
      g.fillRect(48, y + step / 2 - 1, 928, 2)
    })
    const total = rows.reduce((sum, { litres }) => sum + litres, 0)
    g.fillStyle = INK
    g.textAlign = "left"
    g.font = `700 48px ${FONT}`
    g.fillText(words.total, 116, 592)
    g.textAlign = "right"
    g.fillText(words.litres(total), 976, 592)
  })
  const board = new THREE.Mesh(
    ctx.bin.add(new THREE.PlaneGeometry(1.2, 0.75)),
    material(sign)
  )
  board.position.set(HALF - 0.062, FLOOR + 1.45, 0)
  board.rotation.y = -Math.PI / 2
  return board
}

/** Motes that only show while they drift through a sunbeam. */
function buildDust(ctx: SceneContext) {
  const rng = createRng(808)
  const count = Math.round(lerp(140, 420, ctx.detail))
  const position = new Float32Array(count * 3)
  const seed = new Float32Array(count)
  for (let i = 0; i < count; i++) {
    // Most of them near the door, where the light comes in.
    const along = rng() ** 1.7 * BARN.length
    position.set(
      [
        -HALF + along,
        lerp(FLOOR + 0.05, EAVE - 0.2, rng()),
        lerp(-DEPTH + 0.2, DEPTH - 0.2, rng()),
      ],
      i * 3
    )
    seed[i] = rng()
  }
  const geometry = ctx.bin.add(new THREE.BufferGeometry())
  geometry.setAttribute("position", new THREE.BufferAttribute(position, 3))
  geometry.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1))
  const points = new THREE.Points(
    geometry,
    ctx.bin.add(
      new THREE.ShaderMaterial({
        uniforms: ctx.uniforms,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: /* glsl */ `
          attribute float aSeed;
          uniform float uTime; uniform float uNight; uniform float uWind;
          varying float vGlow;
          ${INDOORS_GLSL}
          void main() {
            float t = uTime * 0.05 * uWind + aSeed * 90.0;
            vec3 p = position + vec3(sin(t * 1.7), sin(t * 2.3 + 1.0) * 0.6, cos(t * 1.3)) * 0.35;
            vGlow = sunlitInside(p) * uIndoors * (1.0 - uNight) * (0.35 + 0.65 * fract(aSeed * 13.0));
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            gl_Position = projectionMatrix * mv;
            float size = projectionMatrix[1][1] * mix(1.6, 3.4, fract(aSeed * 7.0)) / max(0.35, -mv.z);
            vGlow *= min(1.0, size / 1.6) * smoothstep(0.25, 0.8, -mv.z);
            gl_PointSize = max(1.6, size) * step(0.01, vGlow);
          }`,
        fragmentShader: /* glsl */ `
          uniform vec3 uSunColor;
          varying float vGlow;
          void main() {
            float r = length(gl_PointCoord - 0.5) * 2.0;
            gl_FragColor = vec4(uSunColor * 0.16 * vGlow * (1.0 - smoothstep(0.3, 1.0, r)), 0.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      })
    )
  )
  points.renderOrder = 12
  return points
}

export function createStalls(
  ctx: SceneContext,
  options: { log: MilkLog; words: StallWords; milkCan: () => THREE.Object3D }
) {
  const group = new THREE.Group()
  group.position.set(BARN.x, terrainHeight(BARN.x, BARN.z + 1), BARN.z)
  group.rotation.y = BARN.yaw
  const signs: Sign[] = []
  const print = (sign: Sign) => {
    signs.push(sign)
    return patchMaterial(
      ctx.uniforms,
      ctx.bin.add(
        new THREE.MeshLambertMaterial({ map: ctx.bin.add(sign.texture) })
      ),
      {
        key: "print",
        fragmentColor:
          "diffuseColor.rgb *= 0.82 + 0.22 * texture2D(tNoise, vWPos.xy * 0.9 + vWPos.z).g; surfaceAO = 0.8;",
      }
    )
  }
  const write = (words: StallWords) =>
    signs.forEach((sign) => sign.write(words))
  group.add(
    buildJoinery(ctx),
    buildStraw(ctx),
    buildGoods(ctx),
    buildPlates(ctx, print),
    buildMilkLog(ctx, options.log, print),
    buildDust(ctx)
  )
  for (const [z, turn] of [
    [-1.02, 0.5],
    [-1.4, 2.1],
  ]) {
    const can = options.milkCan()
    can.position.set(HALF - 0.28, FLOOR, z)
    can.rotation.y = turn
    group.add(can)
  }
  write(options.words)
  return { group, write }
}
