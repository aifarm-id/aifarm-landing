import { sculptCat } from "./cat-anatomy"
import { clamp01, smoothstep } from "./math"
import {
  appendGrid,
  appendSphere,
  Shape,
  smin,
  surfaceNets,
  type Field,
  type SculptData,
  type Vec3 as V3,
  type Vec4,
} from "./sculpt"

/**
 * Livestock anatomy as pure geometry. Runs in a worker, so nothing in here may
 * touch the DOM or three.js.
 */

const PART = { coat: 0, ear: 1, horn: 2, eye: 3, tag: 4 } as const

type HeadPose = { at: V3; yaw: number; pitch: number; scale: number }

const mix3 = (a: V3, b: V3, t: number): V3 => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
]

/** Rotates a point in the side plane, used to swing legs into a stride. */
const swing = (p: V3, pivot: V3, angle: number): V3 => {
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  const x = p[0] - pivot[0]
  const y = p[1] - pivot[1]
  return [pivot[0] + x * c - y * s, pivot[1] + x * s + y * c, p[2]]
}

function headFrame(head: HeadPose) {
  const cy = Math.cos(head.yaw)
  const sy = Math.sin(head.yaw)
  const cp = Math.cos(head.pitch)
  const sp = Math.sin(head.pitch)
  const toWorld = (p: V3): V3 => {
    const x = (p[0] * cp - p[1] * sp) * head.scale
    const y = (p[0] * sp + p[1] * cp) * head.scale
    const z = p[2] * head.scale
    return [
      head.at[0] + x * cy + z * sy,
      head.at[1] + y,
      head.at[2] - x * sy + z * cy,
    ]
  }
  const toLocal = (x: number, y: number, z: number): V3 => {
    const wx = x - head.at[0]
    const wy = (y - head.at[1]) / head.scale
    const wz = z - head.at[2]
    const lx = (wx * cy - wz * sy) / head.scale
    const lz = (wx * sy + wz * cy) / head.scale
    return [lx * cp + wy * sp, -lx * sp + wy * cp, lz]
  }
  return { toWorld, toLocal }
}

type SkullOptions = { roman: number; muzzle: number; beard: number }

function skull({ roman, muzzle, beard }: SkullOptions): Shape {
  const m = muzzle
  const s = new Shape(0.026)
    .ellipsoid([-0.004, 0.004, 0], [0.066, 0.058, 0.044])
    .cone([0.02, 0.004, 0], [0.14, -0.056, 0], 0.041, 0.0235 * m)
    .ellipsoid([0.085, -0.004, 0], [0.078, 0.024 + 0.013 * roman, 0.021], -0.44)
    .ellipsoid([0.163, -0.07, 0], [0.029, 0.025 * m, 0.0225 * m], -0.35)
    .cone([-0.012, -0.04, 0], [0.14, -0.096, 0], 0.031, 0.0125 * m)
    .ellipsoid([0.034, 0.027, 0.032], [0.022, 0.012, 0.014])
    .ellipsoid([0.034, 0.027, -0.032], [0.022, 0.012, 0.014])
    .ellipsoid([0.012, -0.03, 0.026], [0.04, 0.03, 0.015])
    .ellipsoid([0.012, -0.03, -0.026], [0.04, 0.03, 0.015])
  if (beard > 0)
    s.cone([0.1, -0.104, 0], [0.08, -0.104 - 0.1 * beard, 0], 0.013, 0.004)
  return s
}

type Build = {
  parts: { shape: Shape; blend: number }[]
  headParts: { shape: Shape; blend: number }[]
  skull: Shape
  head: HeadPose
  neckBase: V3
  neckTop: V3
  tail: { shape: Shape; root: V3; tip: V3 }
  /** Where the legs bend: fore left and right, then hind left and right. */
  knees: V3[]
  udder?: Shape
  wool?: number
  bounds: { min: V3; max: V3 }
}

/** Adds four legs and returns where each one bends. */
function legs(
  b: Build["parts"],
  options: { stride: number; heavy?: number }
): V3[] {
  const g = options.heavy ?? 1
  const s = options.stride
  const knees: V3[] = []
  const hocks: V3[] = []
  for (const side of [1, -1]) {
    const z = 0.083 * side
    const front = (p: V3) => swing(p, [0.225, 0.56, 0], s * side * 0.3)
    knees.push(front([0.226, 0.225, z]))
    b.push({
      blend: 0.05,
      shape: new Shape(0.035)
        .ellipsoid([0.225, 0.565, z * 1.08], [0.088, 0.15, 0.043], 0.18)
        .cone(
          front([0.225, 0.5, z]),
          front([0.212, 0.362, z * 0.96]),
          0.05,
          0.032
        )
        .cone(
          front([0.212, 0.362, z * 0.96]),
          front([0.226, 0.225, z * 0.94]),
          0.0325,
          0.0225
        ),
    })
    b.push({
      blend: 0.012,
      shape: new Shape(0.014)
        .ellipsoid(front([0.231, 0.214, z * 0.94]), [0.027, 0.031, 0.025])
        .cone(
          front([0.227, 0.2, z * 0.94]),
          front([0.222, 0.078, z * 0.95]),
          0.0185 * g,
          0.0168 * g
        )
        .ellipsoid(front([0.2215, 0.07, z * 0.95]), [0.0235, 0.022, 0.022])
        .cone(
          front([0.224, 0.062, z * 0.95]),
          front([0.243, 0.028, z * 0.98]),
          0.0185,
          0.0225
        )
        .ellipsoid(front([0.249, 0.018, z * 0.98]), [0.036, 0.024, 0.025]),
    })
    const back = (p: V3) => swing(p, [-0.3, 0.58, 0], -s * side * 0.26)
    hocks.push(back([-0.378, 0.268, z]))
    b.push({
      blend: 0.06,
      shape: new Shape(0.04)
        .ellipsoid([-0.32, 0.525, z * 1.02], [0.1, 0.155, 0.052], -0.2)
        .cone(
          back([-0.3, 0.52, z]),
          back([-0.252, 0.392, z * 1.02]),
          0.074,
          0.048
        )
        .cone(
          back([-0.255, 0.392, z * 1.02]),
          back([-0.372, 0.272, z]),
          0.046,
          0.023
        ),
    })
    b.push({
      blend: 0.014,
      shape: new Shape(0.014)
        .ellipsoid(back([-0.383, 0.264, z]), [0.029, 0.03, 0.022], 0.5)
        .cone(
          back([-0.38, 0.252, z]),
          back([-0.352, 0.08, z]),
          0.0205 * g,
          0.0175 * g
        )
        .ellipsoid(back([-0.35, 0.071, z]), [0.0235, 0.022, 0.022])
        .cone(
          back([-0.348, 0.062, z]),
          back([-0.328, 0.028, z]),
          0.0185,
          0.0225
        )
        .ellipsoid(back([-0.322, 0.018, z]), [0.036, 0.024, 0.025]),
    })
  }
  return [...knees, ...hocks]
}

export type GoatPose = "alert" | "graze" | "stand"
export type GoatSpec = {
  pose: GoatPose
  headYaw: number
  ears: "lop" | "erect"
  horns: number
  beard: number
  udder: boolean
  stride: number
  cell: number
}

const NECKS: Record<
  GoatPose,
  { base: V3; mid: V3; top: V3; head: V3; pitch: number }
> = {
  alert: {
    base: [0.265, 0.665, 0],
    mid: [0.375, 0.815, 0],
    top: [0.448, 0.965, 0],
    head: [0.475, 1.005, 0],
    pitch: -0.2,
  },
  stand: {
    base: [0.27, 0.665, 0],
    mid: [0.395, 0.785, 0],
    top: [0.495, 0.905, 0],
    head: [0.528, 0.94, 0],
    pitch: -0.32,
  },
  graze: {
    base: [0.29, 0.635, 0],
    mid: [0.43, 0.5, 0],
    top: [0.535, 0.32, 0],
    head: [0.567, 0.262, 0],
    pitch: -1.18,
  },
}

function goatBuild(spec: GoatSpec): Build {
  const neck = NECKS[spec.pose]
  const tail = new Shape(0.02)
    .cone([-0.425, 0.7, 0], [-0.475, 0.755, 0], 0.024, 0.019)
    .cone([-0.475, 0.755, 0], [-0.52, 0.752, 0], 0.019, 0.007)
  const parts: Build["parts"] = [
    {
      blend: 0.02,
      shape: new Shape(0.085)
        .ellipsoid([0.225, 0.585, 0], [0.175, 0.18, 0.118])
        .ellipsoid([-0.02, 0.552, 0], [0.31, 0.188, 0.15])
        .ellipsoid([-0.09, 0.505, 0], [0.225, 0.17, 0.152])
        .cone([0.19, 0.705, 0], [-0.3, 0.702, 0], 0.055, 0.062)
        .ellipsoid([-0.325, 0.62, 0], [0.128, 0.13, 0.104], -0.25)
        .ellipsoid([0.355, 0.54, 0], [0.075, 0.115, 0.066], 0.3),
    },
    {
      blend: 0.06,
      shape: new Shape(0.02)
        .cone([-0.215, 0.722, 0.045], [-0.235, 0.7, 0.088], 0.022, 0.022)
        .cone([-0.215, 0.722, -0.045], [-0.235, 0.7, -0.088], 0.022, 0.022)
        .cone([0.19, 0.752, 0], [-0.2, 0.746, 0], 0.013, 0.012),
    },
    { blend: 0.03, shape: tail },
  ]
  const knees = legs(parts, { stride: spec.stride })
  const turn = spec.headYaw
  const lean: V3 = [0, 0, -Math.sin(turn) * 0.05]
  const top: V3 = [
    neck.top[0] - Math.abs(Math.sin(turn)) * 0.03,
    neck.top[1],
    lean[2],
  ]
  const at: V3 = [
    neck.head[0] - Math.abs(Math.sin(turn)) * 0.045,
    neck.head[1],
    lean[2] * 1.25,
  ]
  const headParts: Build["headParts"] = [
    {
      blend: 0.075,
      shape: new Shape(0.06)
        .cone(neck.base, neck.mid, 0.094, 0.063)
        .cone(neck.mid, top, 0.063, 0.046)
        .cone(
          [neck.base[0] + 0.05, neck.base[1] - 0.1, 0],
          mix3(neck.mid, top, 0.3),
          0.064,
          0.038
        ),
    },
  ]
  let udder: Shape | undefined
  if (spec.udder) {
    udder = new Shape(0.022)
      .ellipsoid([-0.215, 0.375, 0.028], [0.08, 0.088, 0.055])
      .ellipsoid([-0.215, 0.375, -0.028], [0.08, 0.088, 0.055])
      .cone([-0.19, 0.31, 0.036], [-0.18, 0.252, 0.046], 0.018, 0.0095)
      .cone([-0.19, 0.31, -0.036], [-0.18, 0.252, -0.046], 0.018, 0.0095)
    parts.push({ blend: 0.03, shape: udder })
  }
  return {
    parts,
    headParts,
    skull: skull({
      roman: spec.ears === "lop" ? 1 : 0.1,
      muzzle: 1,
      beard: spec.beard,
    }),
    head: { at, yaw: turn, pitch: neck.pitch, scale: 1.13 },
    neckBase: neck.base,
    neckTop: top,
    tail: { shape: tail, root: [-0.425, 0.7, 0], tip: [-0.51, 0.752, 0] },
    knees,
    udder,
    bounds: { min: [-0.58, -0.02, -0.34], max: [0.8, 1.14, 0.34] },
  }
}

function sheepBuild(grazing: boolean): Build {
  const tail = new Shape(0.03).cone(
    [-0.44, 0.6, 0],
    [-0.49, 0.42, 0],
    0.048,
    0.03
  )
  const parts: Build["parts"] = [
    {
      blend: 0.02,
      shape: new Shape(0.1)
        .ellipsoid([0, 0.55, 0], [0.37, 0.215, 0.185])
        .ellipsoid([0.23, 0.57, 0], [0.18, 0.2, 0.16])
        .ellipsoid([-0.27, 0.57, 0], [0.19, 0.2, 0.165]),
    },
    { blend: 0.05, shape: tail },
  ]
  const knees = legs(parts, { stride: grazing ? 0.15 : 0.5 })
  const base: V3 = [0.27, 0.63, 0]
  const top: V3 = grazing ? [0.5, 0.36, 0] : [0.43, 0.8, 0]
  return {
    parts,
    headParts: [
      { blend: 0.09, shape: new Shape(0.05).cone(base, top, 0.125, 0.07) },
    ],
    skull: skull({ roman: 0.7, muzzle: 1.05, beard: 0 }),
    head: {
      at: grazing ? [0.54, 0.285, 0] : [0.475, 0.83, 0],
      yaw: grazing ? 0 : -0.5,
      pitch: grazing ? -1.15 : -0.35,
      scale: 1.02,
    },
    neckBase: base,
    neckTop: top,
    tail: { shape: tail, root: [-0.44, 0.6, 0], tip: [-0.49, 0.4, 0] },
    knees,
    wool: 0.0075,
    bounds: { min: [-0.58, -0.02, -0.3], max: [0.78, 1, 0.3] },
  }
}

/** Peranakan Ongole, the white humped cattle sold for qurban across Java. */
function cowBuild(): Build {
  const tail = new Shape(0.03)
    .cone([-0.775, 1.17, 0], [-0.83, 0.66, 0], 0.03, 0.019)
    .ellipsoid([-0.835, 0.55, 0], [0.036, 0.13, 0.036])
  const knees: V3[] = []
  const hocks: V3[] = []
  const parts: Build["parts"] = [
    {
      blend: 0.03,
      shape: new Shape(0.15)
        .ellipsoid([0.42, 0.93, 0], [0.3, 0.33, 0.21])
        .ellipsoid([-0.02, 0.9, 0], [0.56, 0.35, 0.285])
        .cone([0.36, 1.18, 0], [-0.5, 1.2, 0], 0.085, 0.1)
        .ellipsoid([-0.56, 1.06, 0], [0.24, 0.24, 0.2], -0.2)
        .ellipsoid([0.38, 1.3, 0], [0.16, 0.15, 0.078], 0.25)
        .ellipsoid([0.62, 0.8, 0], [0.14, 0.24, 0.045], 0.35),
    },
    { blend: 0.02, shape: tail },
  ]
  for (const side of [1, -1]) {
    const z = 0.155 * side
    const f = side * 0.05
    knees.push([0.42 + f, 0.36, z])
    hocks.push([-0.66 - f, 0.44, z])
    parts.push({
      blend: 0.08,
      shape: new Shape(0.05)
        .ellipsoid([0.42, 0.88, z * 1.05], [0.15, 0.25, 0.075], 0.15)
        .cone([0.42, 0.78, z], [0.41 + f, 0.55, z], 0.09, 0.06)
        .cone([0.41 + f, 0.55, z], [0.42 + f, 0.36, z], 0.06, 0.043)
        .cone([0.42 + f, 0.36, z], [0.415 + f, 0.12, z], 0.036, 0.033)
        .ellipsoid([0.42 + f, 0.1, z], [0.042, 0.04, 0.04])
        .ellipsoid([0.45 + f, 0.035, z], [0.066, 0.045, 0.05]),
    })
    parts.push({
      blend: 0.1,
      shape: new Shape(0.05)
        .ellipsoid([-0.56, 0.86, z], [0.18, 0.28, 0.09], -0.2)
        .cone([-0.5, 0.75, z], [-0.47 - f, 0.62, z], 0.11, 0.075)
        .cone([-0.47 - f, 0.62, z], [-0.66 - f, 0.44, z], 0.072, 0.042)
        .cone([-0.66 - f, 0.44, z], [-0.62 - f, 0.12, z], 0.039, 0.034)
        .ellipsoid([-0.615 - f, 0.1, z], [0.042, 0.04, 0.04])
        .ellipsoid([-0.585 - f, 0.035, z], [0.066, 0.045, 0.05]),
    })
  }
  const base: V3 = [0.5, 1.07, 0]
  const top: V3 = [0.86, 1.23, 0.03]
  return {
    parts,
    headParts: [
      {
        blend: 0.14,
        shape: new Shape(0.1)
          .cone(base, top, 0.185, 0.1)
          .cone([0.58, 0.82, 0], [0.86, 1.08, 0.02], 0.055, 0.045),
      },
    ],
    skull: skull({ roman: 0.35, muzzle: 1.32, beard: 0 }),
    head: { at: [0.94, 1.27, 0.045], yaw: -0.55, pitch: -0.5, scale: 1.75 },
    neckBase: base,
    neckTop: top,
    tail: { shape: tail, root: [-0.775, 1.17, 0], tip: [-0.835, 0.44, 0] },
    knees: [...knees, ...hocks],
    bounds: { min: [-0.96, -0.03, -0.42], max: [1.36, 1.56, 0.5] },
  }
}

type Trim = {
  ears: "lop" | "erect"
  earLength: number
  horns: number
  tag: boolean
}

function sculpt(build: Build, trim: Trim, cell: number) {
  const { head, neckBase, neckTop } = build
  const frame = headFrame(head)
  const neckField: Field = (x, y, z) => {
    let d = 1e3
    for (const part of build.headParts)
      d = Math.min(d, part.shape.distance(x, y, z))
    return d
  }
  const skullField: Field = (x, y, z) => {
    // The skull is tiny next to the body; skip it when clearly out of range.
    const reach =
      Math.hypot(x - head.at[0], y - head.at[1], z - head.at[2]) -
      0.26 * head.scale
    if (reach > 0.16) return reach
    const p = frame.toLocal(x, y, z)
    return build.skull.distance(p[0], p[1], p[2]) * head.scale
  }
  const field: Field = (x, y, z) => {
    let d = 1e3
    for (const part of build.parts) d = part.shape.join(d, part.blend, x, y, z)
    for (const part of build.headParts)
      d = part.shape.join(d, part.blend, x, y, z)
    if (build.wool) {
      const curl =
        Math.sin(x * 31 + Math.sin(y * 23) * 1.9 + z * 9) *
        Math.sin(y * 29 + Math.sin(z * 27 + x * 11) * 1.7)
      if (y > 0.33) d -= curl * build.wool * smoothstep(0.33, 0.45, y)
    }
    d = smin(d, skullField(x, y, z), 0.045 * head.scale)
    return Math.max(d, 0.002 - y)
  }
  const nx = neckTop[0] - neckBase[0]
  const ny = neckTop[1] - neckBase[1]
  const nz = neckTop[2] - neckBase[2]
  const nn = nx * nx + ny * ny + nz * nz
  const { root, tip, shape: tail } = build.tail
  const reach2 = (tip[0] - root[0]) ** 2 + (tip[1] - root[1]) ** 2
  /** How far down its tail, from 0 on the body to 1 at the tip. */
  const onTail = (x: number, y: number, z: number) =>
    clamp01(
      ((x - root[0]) * (tip[0] - root[0]) +
        (y - root[1]) * (tip[1] - root[1])) /
        reach2
    ) * smoothstep(0.03, 0.006, tail.distance(x, y, z))
  const mask = (x: number, y: number, z: number): Vec4 => {
    const t =
      ((x - neckBase[0]) * nx +
        (y - neckBase[1]) * ny +
        (z - neckBase[2]) * nz) /
      nn
    const near = Math.min(neckField(x, y, z), skullField(x, y, z))
    const follow = smoothstep(0.05, 1, t) * smoothstep(0.09, 0.01, near)
    const skin = build.udder
      ? smoothstep(0.022, 0.002, build.udder.distance(x, y, z))
      : 0
    return [follow, skin, onTail(x, y, z), PART.coat]
  }
  const data = surfaceNets(
    field,
    build.bounds.min,
    build.bounds.max,
    cell,
    mask
  )

  for (const side of [1, -1]) {
    // Ears: thin cupped leaves. Lop ears hang, erect ears sit out to the side.
    const L = trim.earLength
    const centre = (u: number): V3 =>
      trim.ears === "lop"
        ? [
            -0.014 + 0.05 * u * u - 0.012 * u,
            0.034 - L * (0.12 * u + 0.86 * u * u) + 0.02 * Math.sin(u * 3.1),
            side *
              (0.034 +
                0.062 * Math.sin(Math.min(1, u * 1.35) * 1.57) -
                0.018 * u * u),
          ]
        : [
            -0.02 + 0.035 * u,
            0.026 + 0.03 * Math.sin(u * 2.4),
            side * (0.036 + L * u),
          ]
    const width = (u: number) =>
      (trim.ears === "lop" ? 0.036 : 0.03) *
      Math.pow(Math.sin(Math.PI * Math.min(0.992, 0.12 + u * 0.88)), 0.5) *
      (trim.ears === "lop" ? lerpWidth(u) : 1)
    appendGrid(
      data,
      14,
      6,
      (u, v) => {
        const c = centre(u)
        const w = (v * 2 - 1) * width(u)
        const cup = (1 - (v * 2 - 1) ** 2) * width(u) * 0.55
        return trim.ears === "lop"
          ? frame.toWorld([
              c[0] - w * side * 0.76 + cup * 0.4,
              c[1] + w * 0.12,
              c[2] + side * cup * 0.8 + w * 0.65,
            ])
          : frame.toWorld([
              c[0] + w * 0.35 - cup * 0.8,
              c[1] + w * side * -1,
              c[2],
            ])
      },
      (u, v) => [1, u, v, PART.ear],
      0.92
    )
    // Walk in from the side to find the eyelid, then seat the eyeball in it.
    let reach = 0.09
    for (let i = 0; i < 24; i++)
      reach -= build.skull.distance(0.05, 0.012, reach) * 0.8
    appendSphere(
      data,
      frame.toWorld([0.05, 0.012, side * (reach - 0.0065)]),
      0.0118 * head.scale,
      [1, 0, 0, PART.eye]
    )

    if (trim.horns > 0) {
      const H = trim.horns
      const spine = (u: number): V3 => [
        -0.012 - H * (0.25 * u + 0.62 * u * u),
        0.05 + H * (0.82 * u - 0.36 * u * u),
        side * (0.02 + 0.03 * u + H * 0.22 * u * u),
      ]
      appendGrid(
        data,
        12,
        8,
        (u, v) => {
          const c = spine(u)
          const r =
            0.0135 * Math.pow(1 - u * 0.93, 0.7) * (1 + 0.05 * Math.sin(u * 52))
          const a = v * Math.PI * 2 * side
          return frame.toWorld([
            c[0] + Math.cos(a) * r * 1.3,
            c[1] + Math.cos(a) * r * 0.35,
            c[2] + Math.sin(a) * r,
          ])
        },
        (u) => [1, u, 0, PART.horn]
      )
    }
    if (trim.tag) {
      const c = centre(trim.ears === "lop" ? 0.5 : 0.48)
      appendGrid(
        data,
        1,
        1,
        (u, v) => {
          const du = (u - 0.5) * 0.062
          const dv = (v - 0.5) * 0.05
          return trim.ears === "lop"
            ? frame.toWorld([
                c[0] + 0.02 - dv * 0.55 * side,
                c[1] - du,
                c[2] + side * 0.03 + dv * 0.83,
              ])
            : frame.toWorld([c[0] + 0.012, c[1] - du - 0.018, c[2] + dv * side])
        },
        (u, v) => [1, u, v, PART.tag]
      )
    }
  }
  const o = frame.toWorld([0, 0, 0])
  const axis = (p: V3) => {
    const q = frame.toWorld(p)
    return [q[0] - o[0], q[1] - o[1], q[2] - o[2], 0]
  }
  // Column-major head-to-body matrix.
  const headMatrix = [
    ...axis([1, 0, 0]),
    ...axis([0, 1, 0]),
    ...axis([0, 0, 1]),
    ...o,
    1,
  ]
  return { data, headMatrix }
}

const lerpWidth = (u: number) =>
  0.72 + 0.62 * Math.sin(Math.min(1, u * 1.15) * Math.PI * 0.72)

export type AnimalSpec =
  | ({ species: "goat" } & GoatSpec)
  | { species: "sheep"; grazing: boolean; cell: number }
  | { species: "cow"; cell: number }
  | { species: "cat"; cell: number }

type MeshArrays = {
  position: Float32Array
  normal: Float32Array
  mask: Float32Array
  ao: Float32Array
  index: Uint32Array
  /** Bones and their pull, four to a vertex, for animals that walk. */
  joints?: Uint8Array
  weights?: Float32Array
}

export type AnimalMesh = {
  body: MeshArrays
  /** A coarse twin casts the shadow and stands in at a distance. */
  caster?: MeshArrays
  pivot: [number, number, number]
  headMatrix: number[]
  /** Joints for the small movements of an animal at rest. */
  rig?: { knees: V3[]; tail: V3 }
}

const pack = (data: SculptData): MeshArrays => ({
  position: new Float32Array(data.position),
  normal: new Float32Array(data.normal),
  mask: new Float32Array(data.mask),
  ao: new Float32Array(data.ao),
  index: new Uint32Array(data.index),
})

export function buildAnimal(spec: AnimalSpec): AnimalMesh {
  if (spec.species === "cat") {
    const cat = sculptCat(spec.cell)
    const bare = sculptCat(spec.cell * 1.75, true)
    return {
      body: { ...pack(cat.data), joints: cat.joints, weights: cat.weights },
      caster: {
        ...pack(bare.data),
        joints: bare.joints,
        weights: bare.weights,
      },
      pivot: [0, 0, 0],
      headMatrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
    }
  }
  let build: Build
  let trim: Trim
  if (spec.species === "goat") {
    build = goatBuild(spec)
    trim = {
      ears: spec.ears,
      earLength: spec.ears === "lop" ? 0.215 : 0.115,
      horns: spec.horns,
      tag: true,
    }
  } else if (spec.species === "sheep") {
    build = sheepBuild(spec.grazing)
    trim = { ears: "erect", earLength: 0.1, horns: 0, tag: true }
  } else {
    build = cowBuild()
    trim = { ears: "lop", earLength: 0.13, horns: 0.05, tag: true }
  }
  const { data, headMatrix } = sculpt(build, trim, spec.cell)
  const caster = sculpt(build, trim, spec.cell * 2.4)
  return {
    body: pack(data),
    caster: pack(caster.data),
    pivot: [...build.neckBase],
    headMatrix,
    rig: { knees: build.knees, tail: build.tail.root },
  }
}

export const animalBuffers = (mesh: AnimalMesh) =>
  [mesh.body, mesh.caster].flatMap((m) =>
    Object.values(m ?? {}).map((a) => a.buffer as ArrayBuffer)
  )
