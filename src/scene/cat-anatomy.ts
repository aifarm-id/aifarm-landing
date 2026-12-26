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
 * The farm cat as pure geometry, with a skeleton so it can walk and sit. Runs in
 * a worker, so nothing in here may touch the DOM or three.js.
 *
 * It is sculpted at goat size, where the sculpting kit works best, and scaled
 * down in the scene: 0.75 units at the shoulder is about 28 cm.
 */

export const CAT_PART = {
  coat: 0,
  ear: 1,
  whisker: 2,
  eye: 3,
  upperLid: 4,
  lowerLid: 5,
} as const

export const CAT_HEAD: V3 = [0.6, 0.86, 0]

const TAIL_START: V3 = [-0.52, 0.66, 0]
const TAIL_STEP = 0.121
const TAIL_BONES = 7
const tailAt = (i: number): V3 => [
  TAIL_START[0] - TAIL_STEP * i,
  TAIL_START[1],
  0,
]

const FRONT = { z: 0.138, s: [0.36, 0.58], e: [0.26, 0.38], w: [0.335, 0.135] }
const HIND = { z: 0.178, s: [-0.36, 0.58], e: [-0.25, 0.38], w: [-0.44, 0.19] }
/** The ball of each paw, which is what touches down. */
export const PAW = { front: [0.375, 0.03], hind: [-0.405, 0.03] } as const

export type CatBone = {
  name: string
  parent: number
  at: V3
  /** The stretch of body it carries, for weighting the skin. */
  to: V3
  from: V3
  r: number
}

function buildBones(): CatBone[] {
  const bones: CatBone[] = []
  const add = (
    name: string,
    parent: string | null,
    at: V3,
    from: V3,
    to: V3,
    r: number
  ) =>
    void bones.push({
      name,
      parent: parent ? bones.findIndex((b) => b.name === parent) : -1,
      at,
      from,
      to,
      r,
    })
  add("pelvis", null, [-0.36, 0.62, 0], [-0.4, 0.57, 0], [-0.24, 0.57, 0], 0.2)
  add("spine", "pelvis", [-0.02, 0.64, 0], [-0.1, 0.6, 0], [0.08, 0.6, 0], 0.2)
  add("chest", "spine", [0.24, 0.63, 0], [0.18, 0.6, 0], [0.36, 0.58, 0], 0.19)
  add("neck", "chest", [0.41, 0.69, 0], [0.43, 0.7, 0], [0.5, 0.77, 0], 0.15)
  add("head", "neck", [0.53, 0.82, 0], CAT_HEAD, [0.7, 0.81, 0], 0.17)
  // Loose belly, which sways a beat behind everything else.
  add("belly", "spine", [-0.05, 0.6, 0], [0, 0.36, 0], [-0.24, 0.34, 0], 0.14)
  for (const [side, mark] of [
    [1, "L"],
    [-1, "R"],
  ] as const) {
    const ear: V3 = [CAT_HEAD[0] - 0.03, CAT_HEAD[1] + 0.1, 0.106 * side]
    add(`ear${mark}`, "head", ear, ear, ear, -1)
    for (const [kind, leg, body] of [
      ["front", FRONT, "chest"],
      ["hind", HIND, "pelvis"],
    ] as const) {
      const z = leg.z * side
      const at = (p: readonly number[]): V3 => [p[0], p[1], z]
      const [px, py] = PAW[kind]
      const hip = kind === "hind"
      // The shoulder blade and haunch belong mostly to the body they lie on.
      const top: V3 = hip ? [-0.28, 0.4, z] : [0.31, 0.44, z]
      add(`${kind}${mark}1`, body, at(leg.s), top, at(leg.e), 0.04)
      add(
        `${kind}${mark}2`,
        `${kind}${mark}1`,
        at(leg.e),
        at(leg.e),
        at(leg.w),
        0.045
      )
      add(
        `${kind}${mark}3`,
        `${kind}${mark}2`,
        at(leg.w),
        at(leg.w),
        [px + 0.05, py, z],
        0.04
      )
    }
  }
  for (let i = 0; i < TAIL_BONES; i++)
    add(
      `tail${i}`,
      i ? `tail${i - 1}` : "pelvis",
      tailAt(i),
      tailAt(i),
      tailAt(i + 1),
      0.036
    )
  return bones
}

export const CAT_BONES = buildBones()

// A tomcat's face: wide cheeks that run into a second chin.
const head = new Shape(0.04)
  .ellipsoid([-0.01, 0.01, 0], [0.17, 0.146, 0.176])
  .ellipsoid([0, -0.062, 0.112], [0.108, 0.094, 0.088])
  .ellipsoid([0, -0.062, -0.112], [0.108, 0.094, 0.088])
  .cone([0.082, 0.03, 0], [0.17, -0.016, 0], 0.056, 0.027)
  .ellipsoid([0.158, -0.056, 0.037], [0.054, 0.043, 0.047])
  .ellipsoid([0.158, -0.056, -0.037], [0.054, 0.043, 0.047])
  .ellipsoid([0.142, -0.102, 0], [0.046, 0.03, 0.044])
  .ellipsoid([0.05, -0.135, 0], [0.1, 0.05, 0.11])
const nose = new Shape(0.006)
  .ellipsoid([0.206, -0.02, 0], [0.014, 0.011, 0.024])
  .ellipsoid([0.207, -0.032, 0], [0.011, 0.012, 0.012])

const EYE_AIM: V3 = [0.847, 0.128, 0.516]
export const EYE_RADIUS = 0.054
/** Where the eyes meet the fur, from the middle of the head; mirrored in z. */
export const CAT_EYE = ((): V3 => {
  // Walk out from inside the skull until the surface turns up.
  let out = 0.06
  for (let i = 0; i < 40; i++)
    out -=
      head.distance(EYE_AIM[0] * out, EYE_AIM[1] * out, EYE_AIM[2] * out) * 0.7
  return [EYE_AIM[0] * out, EYE_AIM[1] * out, EYE_AIM[2] * out]
})()
/** Middle of the eyeball: sunk in, with a shallow dome left for the lids. */
export const CAT_EYEBALL = CAT_EYE.map(
  (v, i) => v - EYE_AIM[i] * (EYE_RADIUS - 0.012)
) as unknown as V3

// Built like a barrel, with a belly that hangs to below the elbows.
const torso = new Shape(0.08)
  .ellipsoid([0.24, 0.575, 0], [0.25, 0.232, 0.246])
  .ellipsoid([-0.06, 0.535, 0], [0.37, 0.28, 0.312])
  .ellipsoid([-0.09, 0.375, 0], [0.34, 0.232, 0.298])
  .ellipsoid([-0.32, 0.53, 0], [0.255, 0.242, 0.28])
  .cone([0.3, 0.715, 0], [-0.2, 0.74, 0], 0.056, 0.05)
const neck = new Shape(0.07)
  .cone([0.24, 0.66, 0], [0.55, 0.835, 0], 0.18, 0.166)
  .cone([0.38, 0.55, 0], [0.58, 0.74, 0], 0.135, 0.11)
const tail = new Shape(0.02)
  .cone(tailAt(-0.8), tailAt(1), 0.075, 0.056)
  .cone(tailAt(1), tailAt(5), 0.056, 0.056)
  .cone(tailAt(5), tailAt(6.7), 0.056, 0.034)

const limbs: { shape: Shape; blend: number }[] = []
for (const side of [1, -1]) {
  const at = (p: readonly number[], z: number, dz = 0): V3 => [
    p[0],
    p[1],
    (z + dz) * side,
  ]
  const toes = (paw: Shape, x: number, z: number) => {
    for (let i = 0; i < 4; i++) {
      const off = i - 1.5
      paw.ellipsoid(
        [x - 0.009 * off * off, 0.025, (z + off * 0.027) * side],
        [0.03, 0.024, 0.0155]
      )
    }
    return paw
  }
  const f = FRONT.z
  limbs.push(
    {
      blend: 0.06,
      shape: new Shape(0.03)
        .ellipsoid([0.345, 0.55, f * 1.12 * side], [0.11, 0.16, 0.075], 0.25)
        .cone(at([0.33, 0.5], f), at(FRONT.e, f), 0.1, 0.078)
        .cone(at(FRONT.e, f), at(FRONT.w, f), 0.075, 0.055),
    },
    {
      blend: 0.014,
      shape: toes(
        new Shape(0.01)
          .cone(at(FRONT.w, f), at([0.362, 0.05], f), 0.055, 0.052)
          .ellipsoid([0.38, 0.032, f * side], [0.066, 0.04, 0.057]),
        0.43,
        f
      ),
    }
  )
  const h = HIND.z
  limbs.push(
    {
      blend: 0.07,
      shape: new Shape(0.04)
        .ellipsoid([-0.33, 0.48, h * 1.05 * side], [0.165, 0.19, 0.098], -0.25)
        .cone(at([-0.32, 0.47], h), at(HIND.e, h), 0.125, 0.098)
        .cone(at(HIND.e, h), at(HIND.w, h), 0.088, 0.05),
    },
    {
      blend: 0.02,
      shape: toes(
        new Shape(0.01)
          .cone(at(HIND.w, h), at([-0.415, 0.047], h), 0.05, 0.048)
          .ellipsoid([-0.39, 0.032, h * side], [0.07, 0.04, 0.056]),
        -0.338,
        h
      ),
    }
  )
}

const skullField: Field = (x, y, z) => {
  const hx = x - CAT_HEAD[0]
  const hy = y - CAT_HEAD[1]
  const reach = Math.hypot(hx, hy, z) - 0.31
  if (reach > 0.1) return reach
  // The eyes push the face out a little, under the lids.
  const socket =
    Math.hypot(
      hx - CAT_EYEBALL[0],
      hy - CAT_EYEBALL[1],
      Math.abs(z) - CAT_EYEBALL[2]
    ) -
    EYE_RADIUS * 0.8
  const face = smin(head.distance(hx, hy, z), socket, 0.03)
  return smin(face, nose.distance(hx, hy, z), 0.008)
}

const field: Field = (x, y, z) => {
  let d = torso.distance(x, y, z)
  d = neck.join(d, 0.1, x, y, z)
  for (const limb of limbs) d = limb.shape.join(d, limb.blend, x, y, z)
  d = tail.join(d, 0.05, x, y, z)
  d = smin(d, skullField(x, y, z), 0.05)
  return Math.max(d, 0.002 - y)
}

/** [on the head, unused, how far along the tail, part] */
const mask = (x: number, y: number, z: number): Vec4 => [
  smoothstep(0.06, 0.005, skullField(x, y, z)),
  0,
  clamp01((TAIL_START[0] + 0.02 - x) / (TAIL_STEP * TAIL_BONES)),
  CAT_PART.coat,
]

/** Ears: cupped, with rounded tips, opening forwards and a little outwards. */
function earOf(side: number) {
  const turn = 0.68
  const open = [Math.cos(turn), Math.sin(turn) * side]
  const across = [-Math.sin(turn), Math.cos(turn) * side]
  /** From root (u = 0) to tip, and across from edge to edge (s = -1 to 1). */
  const ear = (u: number, s: number): V3 => {
    const half = 0.098 * Math.pow(Math.max(0, 1 - Math.pow(u, 1.55)), 0.62)
    const cup = (1 - s * s) * half * 0.74
    return [
      -0.022 + 0.004 * u + across[0] * s * half - open[0] * cup,
      0.094 + 0.12 * u - 0.036 * (1 - u) * s,
      side * (0.108 + 0.034 * u) + across[1] * s * half - open[1] * cup,
    ]
  }
  return { ear, open }
}

const onHead = (p: V3): V3 => [
  CAT_HEAD[0] + p[0],
  CAT_HEAD[1] + p[1],
  CAT_HEAD[2] + p[2],
]

/** The backs of the ears, facing outwards, for fur to grow on. */
function addEarBacks(data: SculptData) {
  for (const side of [1, -1]) {
    const { ear } = earOf(side)
    appendGrid(
      data,
      9,
      8,
      (u, v) => onHead(ear(u * 0.97, (1 - v * 2) * side)),
      (u, v) => [1, u, v, CAT_PART.ear],
      0.95
    )
  }
}

function addFace(data: SculptData) {
  const place = onHead
  /** A hair: a thin curved blade, wide enough to survive at a distance. */
  const hair = (
    path: (t: number) => V3,
    width: number,
    kind: number,
    part: number
  ) =>
    appendGrid(
      data,
      8,
      1,
      (u, v) => {
        const p = path(u)
        const w = (v - 0.5) * width * (1 - u * 0.85)
        return place([p[0] + w * 0.3, p[1] + w, p[2]])
      },
      (u) => [1, u, kind, part]
    )
  for (const side of [1, -1]) {
    const { ear, open } = earOf(side)
    appendGrid(
      data,
      14,
      10,
      // Mirrored so the inside is the front face on both ears.
      (u, v) => place(ear(u * 0.995, (v * 2 - 1) * side)),
      (u, v) => [1, u, v, CAT_PART.ear],
      0.95
    )
    // Long pale hairs that fan out of the ear.
    for (let i = 0; i < 13; i++) {
      const s = -0.72 + 1.2 * (i / 12)
      const root = ear(0.1 + 0.12 * (i % 3), s * side)
      const long = 0.075 + 0.03 * ((i * 7) % 5) * 0.25
      hair(
        (t) => [
          root[0] + open[0] * (0.004 + 0.034 * t),
          root[1] + long * t * (1 - 0.25 * t),
          root[2] + open[1] * (0.004 + 0.034 * t) + side * 0.03 * s * t,
        ],
        0.008,
        1,
        CAT_PART.whisker
      )
    }
    appendSphere(
      data,
      place([CAT_EYEBALL[0], CAT_EYEBALL[1], CAT_EYEBALL[2] * side]),
      EYE_RADIUS,
      [1, side, 0, CAT_PART.eye]
    )
    // Lids are drawn in place by the coat's shader, which also closes them.
    for (const part of [CAT_PART.upperLid, CAT_PART.lowerLid])
      appendGrid(
        data,
        8,
        20,
        () => place([CAT_EYEBALL[0], CAT_EYEBALL[1], CAT_EYEBALL[2] * side]),
        (u, v) => [1, (part === CAT_PART.upperLid ? v : 1 - v) * 2 - 1, u, part]
      )
    // Whiskers in three rows, and a few over each eye.
    for (let i = 0; i < 9; i++) {
      const row = i % 3
      const col = (i - row) / 3
      const root: V3 = [
        0.178 - col * 0.02,
        -0.04 - row * 0.015 - col * 0.002,
        side * (0.062 + col * 0.013),
      ]
      const long = 0.2 - 0.022 * col - 0.014 * row
      const rise = 0.075 - row * 0.05 + col * 0.012
      hair(
        (t) => [
          root[0] + (0.03 - 0.03 * col) * t - 0.075 * t * t,
          root[1] + rise * t - 0.09 * t * t,
          root[2] + side * long * t,
        ],
        0.0038,
        0,
        CAT_PART.whisker
      )
    }
    for (let i = 0; i < 3; i++)
      hair(
        (t) => [
          0.135 - 0.05 * t * t,
          0.086 + (0.12 - 0.016 * i) * t - 0.03 * t * t,
          side * (0.066 + i * 0.012 + (0.02 + 0.035 * i) * t),
        ],
        0.0036,
        0,
        CAT_PART.whisker
      )
  }
}

/** Ties every vertex to the few bones nearest to it. */
function weigh(data: SculptData) {
  const count = data.position.length / 3
  const joints = new Uint8Array(count * 4)
  const weights = new Float32Array(count * 4)
  const headBone = CAT_BONES.findIndex((b) => b.name === "head")
  const ears = ["earL", "earR"].map((name) =>
    CAT_BONES.findIndex((b) => b.name === name)
  )
  const pull = new Float64Array(CAT_BONES.length)
  for (let i = 0; i < count; i++) {
    const [x, y, z] = data.position.slice(i * 3, i * 3 + 3)
    const part = data.mask[i * 4 + 3]
    if (part !== CAT_PART.coat) {
      joints[i * 4] = part === CAT_PART.ear ? ears[z > 0 ? 0 : 1] : headBone
      weights[i * 4] = 1
      continue
    }
    CAT_BONES.forEach(({ from: a, to: b, r }, k) => {
      if (r < 0) return void (pull[k] = 0)
      const bx = b[0] - a[0]
      const by = b[1] - a[1]
      const bz = b[2] - a[2]
      const h = clamp01(
        ((x - a[0]) * bx + (y - a[1]) * by + (z - a[2]) * bz) /
          (bx * bx + by * by + bz * bz)
      )
      const away =
        Math.hypot(x - a[0] - bx * h, y - a[1] - by * h, z - a[2] - bz * h) - r
      pull[k] = 1 / (Math.max(0, away) + 0.022) ** 4
    })
    let total = 0
    for (let n = 0; n < 4; n++) {
      let best = 0
      for (let k = 1; k < pull.length; k++) if (pull[k] > pull[best]) best = k
      joints[i * 4 + n] = best
      weights[i * 4 + n] = pull[best]
      total += pull[best]
      pull[best] = 0
    }
    for (let n = 0; n < 4; n++) weights[i * 4 + n] /= total
  }
  return { joints, weights }
}

/** The whole cat, or just its body when `bare`: enough for fur and shadows. */
export function sculptCat(cell: number, bare = false) {
  const data = surfaceNets(
    field,
    [-1.45, -0.02, -0.4],
    [0.92, 1.08, 0.4],
    cell,
    mask
  )
  if (bare) addEarBacks(data)
  else addFace(data)
  return { data, ...weigh(data) }
}
