import {
  BARN,
  barnToWorld,
  fieldMask,
  fieldRightEdge,
  pathCenter,
  pathMask,
  STALLS,
  terrainHeight,
  worldToBarn,
  yardMask,
} from "@/scene/layout"
import { clamp01, lerp, smoothstep } from "@/scene/math"

/**
 * The full farm plan. Adds everything around and behind the picture's view north
 * in scene/layout.ts: a sales pen, a shade tree, the gate, the village lane and
 * the rice paddies beyond.
 */

export const LANE = { z: 15.9 }
export const GATE = { x: pathCenter(-13.4), z: 13.4, half: 1.9 }
export const EAST_FENCE = 21
export const WEST_END = -25.5
export const PEN = { x: 14.4, z: -6.6, hx: 3.8, hz: 3.2 }
export const SHADE_TREE = { x: -11.5, z: -1.5 }
export const CORN_ROWS = 34

const PADDY_START = 19.2
export const PADDY = {
  start: PADDY_START,
  end: 64,
  west: -56,
  east: 56,
  water: -0.4,
  /** Bunds, the raised mud walls between plots. */
  rows: [PADDY_START, 33, 47, 64],
  cols: [-56, -40, -24, -8, 8, 24, 40, 56],
}

const bundAt = (x: number, z: number) => {
  let near = 9
  for (const row of PADDY.rows) near = Math.min(near, Math.abs(z - row))
  for (const col of PADDY.cols) near = Math.min(near, Math.abs(x - col))
  return 1 - smoothstep(0.2, 0.62, near)
}

export function groundHeight(x: number, z: number) {
  let h = terrainHeight(x, z)
  if (z > 10) {
    h = lerp(h, 0.03, smoothstep(11, 14.4, z))
    const inside =
      smoothstep(17.7, 19.1, z) *
      (1 - smoothstep(PADDY.end, PADDY.end + 1.5, z)) *
      (1 - smoothstep(PADDY.east, PADDY.east + 1.5, Math.abs(x)))
    if (inside > 0) h = lerp(h, lerp(-0.64, -0.2, bundAt(x, z)), inside)
  }
  return h
}

const HALF = BARN.length / 2
const BARN_GROUND = terrainHeight(BARN.x, BARN.z + 1)

/** Whether somewhere is within the barn's walls. */
export function isIndoors(x: number, z: number) {
  const [lx, lz] = worldToBarn(x, z)
  return Math.abs(lx) < HALF && Math.abs(lz) < BARN.depth / 2
}

/** Where feet go: the ground, or the ramp and floor of the barn above it. */
export function footing(x: number, z: number) {
  const ground = groundHeight(x, z)
  const [lx, lz] = worldToBarn(x, z)
  const inward = lx + HALF
  if (inward < -STALLS.ramp || lx > HALF) return ground
  if (inward >= 0)
    return Math.abs(lz) < BARN.depth / 2 ? BARN_GROUND + STALLS.floor : ground
  if (Math.abs(lz) > STALLS.aisle) return ground
  const ramp = BARN_GROUND + STALLS.floor * (1 + inward / STALLS.ramp)
  return Math.max(ground, ramp)
}

/** The nearest spot on the barn floor that isn't inside a pen. */
export function aisleSpot(x: number, z: number): [number, number] {
  const [lx, lz] = worldToBarn(x, z)
  const open = lx > STALLS.parlour + 0.5 ? -1.35 : -0.4
  return barnToWorld(
    Math.max(-HALF, Math.min(HALF - 0.5, lx)),
    Math.max(open, Math.min(0.4, lz))
  )
}

/** Trodden earth from the yard round the corner to the foot of the ramp. */
const approach = (x: number, z: number) => {
  const [lx, lz] = worldToBarn(x, z)
  if (lx > -HALF + 1 || lx < -11 || lz < -3 || lz > 6) return 0
  const foot = -HALF - STALLS.ramp
  const t = clamp01((lz - 0.2) / 3.8)
  const line = lerp(foot - 0.3, -HALF - 0.6, t * t)
  const off = Math.hypot(lx - line, Math.min(0, lz + 0.3))
  return (1 - smoothstep(0.35, 1.25, off)) * (1 - smoothstep(3.6, 5.6, lz))
}

/** Footpath from the main track over to the sales pen. */
const trail = (x: number, z: number) => {
  if (x < 0.4 || x > PEN.x - PEN.hx + 0.4) return 0
  const line = -4.6 - 1.5 * smoothstep(1, 10, x) + 0.18 * Math.sin(x * 0.9)
  return (1 - smoothstep(0.2, 0.55, Math.abs(z - line))) * 0.82
}

const lane = (z: number) => {
  const off = Math.abs(z - LANE.z)
  const rut = 1 - smoothstep(0.12, 0.42, Math.abs(off - 0.72))
  const bed = (1 - smoothstep(1, 1.5, off)) * 0.6
  return Math.max(rut, bed)
}

const roundedBox = (dx: number, dz: number, hx: number, hz: number) => {
  const qx = Math.max(0, Math.abs(dx) - hx)
  const qz = Math.max(0, Math.abs(dz) - hz)
  return Math.hypot(qx, qz)
}

/** [ploughed soil, track, trodden earth, grass height (0.5 is grazed pasture)] */
export function groundZone(
  x: number,
  z: number
): [number, number, number, number] {
  const d = -z
  const cornWest = fieldRightEdge(d) - CORN_ROWS * 0.78 - 0.2
  const field = fieldMask(x, z) * smoothstep(-0.5, 0.2, x - cornWest)
  const track = Math.max(
    pathMask(x, z) * (1 - smoothstep(14, 14.8, z)),
    trail(x, z),
    lane(z)
  )
  const pen =
    1 -
    smoothstep(
      0,
      1.1,
      roundedBox(x - PEN.x, z - PEN.z, PEN.hx - 0.5, PEN.hz - 0.5)
    )
  const gate =
    1 - smoothstep(0.4, 2.6, Math.hypot(x - GATE.x, (z - GATE.z) * 0.9))
  const shade =
    1 - smoothstep(0.8, 3.4, Math.hypot(x - SHADE_TREE.x, z - SHADE_TREE.z))
  const yard = Math.max(
    yardMask(x, z),
    pen * 0.86,
    gate * 0.5,
    shade * 0.62,
    approach(x, z) * 0.94
  )

  let grass = 0.5
  if (d > 12 && d < 48) {
    const east = Math.abs(x - fieldRightEdge(d) - 0.55)
    const west = Math.abs(x - cornWest + 0.7)
    grass += (1 - smoothstep(0, 1.1, Math.min(east, west))) * 0.42
  }
  // Fence lines never get grazed right up to the posts.
  if (z > 11 && z < 15 && Math.abs(x - GATE.x) > GATE.half)
    grass += (1 - smoothstep(0, 0.7, Math.abs(z - GATE.z))) * 0.28
  if (z > PEN.z - 20 && z < 13)
    grass += (1 - smoothstep(0, 0.7, Math.abs(x - EAST_FENCE))) * 0.3
  if (z > 17.4) {
    const bank = 1 - smoothstep(18.2, 18.9, z)
    grass = Math.max(bank * 0.6, bundAt(x, z) > 0.45 ? 0.42 : 0)
    if (z > PADDY.end + 1 || Math.abs(x) > PADDY.east + 1) grass = 0.55
  }
  return [field, clamp01(track), yard, clamp01(grass)]
}

export type Obstacle =
  | { x: number; z: number; r: number }
  | { x: number; z: number; hx: number; hz: number; yaw: number }

const barnBox = (lx: number, lz: number, hx: number, hz: number): Obstacle => {
  const [x, z] = barnToWorld(lx, lz)
  return { x, z, hx, hz, yaw: BARN.yaw }
}

const SOUTH_FENCE: [number, number][] = [
  [WEST_END, GATE.x - GATE.half],
  [GATE.x + GATE.half, EAST_FENCE],
]

/** Things a visitor cannot walk through. Animals add their own. */
export const OBSTACLES: Obstacle[] = [
  // The barn: pens with the trough in front, pens behind, and the end wall.
  barnBox(0, (STALLS.aisle + 3.45) / 2, HALF + 0.2, (3.45 - STALLS.aisle) / 2),
  barnBox(
    (STALLS.parlour - HALF - 0.17) / 2,
    -(STALLS.aisle + 2.95) / 2,
    (STALLS.parlour + HALF + 0.23) / 2,
    (2.95 - STALLS.aisle) / 2
  ),
  barnBox(HALF + 0.1, 0, 0.14, BARN.depth / 2 + 0.25),
  // Milking stand, feed sacks and cans in the open corner.
  barnBox((STALLS.parlour + HALF) / 2, -2.38, 1.3, 0.57),
  barnBox(STALLS.parlour + 0.32, -1.5, 0.3, 0.42),
  barnBox(HALF - 0.28, -1.22, 0.24, 0.4),
  // Handrails along the ramp.
  barnBox(-HALF - STALLS.ramp / 2, STALLS.aisle + 0.07, STALLS.ramp / 2, 0.06),
  barnBox(-HALF - STALLS.ramp / 2, -STALLS.aisle - 0.07, STALLS.ramp / 2, 0.06),
  barnBox(BARN.length / 2 - 1.2, BARN.depth / 2 + 1.8, 1.3, 0.35),
  { x: 8.5, z: -20.4, hx: 1.65, hz: 1, yaw: -0.2 },
  { x: 11.48, z: -16.95, hx: 5.25, hz: 0.14, yaw: -0.078 },
  { x: 4.05, z: -11, hx: 0.82, hz: 0.48, yaw: -0.35 },
  { x: 0.78, z: -12.5, r: 0.16 },
  { x: PEN.x, z: PEN.z, hx: PEN.hx + 0.1, hz: PEN.hz + 0.1, yaw: 0 },
  { x: SHADE_TREE.x, z: SHADE_TREE.z, r: 0.55 },
  {
    x: EAST_FENCE,
    z: (GATE.z - 30) / 2,
    hx: 0.14,
    hz: (GATE.z + 30) / 2,
    yaw: 0,
  },
  ...SOUTH_FENCE.map(([a, b]) => ({
    x: (a + b) / 2,
    z: GATE.z,
    hx: (b - a) / 2,
    hz: 0.14,
    yaw: 0,
  })),
]

/** Whether something `body` wide at this spot would touch anything solid. */
export function isBlocked(
  obstacles: Obstacle[],
  x: number,
  z: number,
  body: number
) {
  return obstacles.some((o) => {
    const dx = x - o.x
    const dz = z - o.z
    const reach = body + ("r" in o ? o.r : o.hx + o.hz)
    if (Math.abs(dx) > reach || Math.abs(dz) > reach) return false
    if ("r" in o) return Math.hypot(dx, dz) < reach
    const c = Math.cos(o.yaw)
    const s = Math.sin(o.yaw)
    return (
      Math.abs(dx * c - dz * s) < o.hx + body &&
      Math.abs(dx * s + dz * c) < o.hz + body
    )
  })
}

/** Where people may stand, as a union of [west, east, north, south] boxes. */
const WALKABLE: [number, number, number, number][] = [
  [WEST_END, EAST_FENCE, -25.5, GATE.z],
  [-34, 34, GATE.z - 0.6, 17.2],
  [WEST_END, 3.6, -45, -25],
  [17.4, EAST_FENCE, -31, -25],
]

/** Nearest place inside the farm. */
export function keepInside(x: number, z: number): [number, number] {
  const [lx, lz] = worldToBarn(x, z)
  const room = lx > STALLS.parlour ? BARN.depth / 2 : STALLS.aisle + 0.4
  if (lx > -HALF - STALLS.ramp - 1 && lx < HALF && Math.abs(lz) < room)
    return [x, z]
  let best: [number, number] = [x, z]
  let bestD = Infinity
  for (const [w, e, n, s] of WALKABLE) {
    const cx = Math.min(e, Math.max(w, x))
    const cz = Math.min(s, Math.max(n, z))
    const d = (cx - x) ** 2 + (cz - z) ** 2
    if (d < bestD) {
      bestD = d
      best = [cx, cz]
    }
  }
  return best
}
