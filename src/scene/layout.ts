import { clamp01, smoothstep } from "./math"

/**
 * Where things are. Units are metres and north is -Z; `d` is distance north of
 * the origin, where the landing page's picture was taken. The left half of that
 * picture carries the headline, so the story sits to the right of centre.
 */

export const BARN = { x: 10.7, z: -26, yaw: -0.24, length: 11.6, depth: 5.4 }

/**
 * Inside the barn, in its own coordinates: a slatted floor on stilts, an aisle
 * down the middle, and a ramp up to the door in the west end.
 */
export const STALLS = {
  floor: 0.95,
  /** Half the width of the aisle. */
  aisle: 0.76,
  /** How far the ramp reaches out from the door. */
  ramp: 2.15,
  bays: 5,
  /** East of here the back row has no pens but an open corner for milking. */
  parlour: BARN.length * 0.3,
}

const FIELD_NEAR = 12.6
const FIELD_FAR = 47

export function fieldRightEdge(d: number) {
  return 0.35 + (d - 12) * 0.085
}

export function pathCenter(d: number) {
  return 0.95 + 4.3 * smoothstep(5, 23, d) + 0.22 * Math.sin(d * 0.55)
}

export function terrainHeight(x: number, z: number) {
  const d = -z
  const roll =
    0.1 * Math.sin(x * 0.42 + 1.3) * Math.cos(z * 0.31) +
    0.045 * Math.sin(x * 1.13 + z * 0.71)
  const rise = 0.95 * smoothstep(9, 27, d)
  const yard = yardMask(x, z)
  const far =
    smoothstep(50, 170, d) *
    (7.5 +
      3.6 * Math.sin(x * 0.021 + 0.8) +
      1.8 * Math.sin(x * 0.053 + d * 0.02))
  return rise + roll * (1 - yard * 0.85) * (1 - smoothstep(60, 120, d)) + far
}

/** Trodden earth around the barn. */
export function yardMask(x: number, z: number) {
  const dx = (x - BARN.x + 0.6) / 8.6
  const dz = (z - BARN.z - 2.2) / 5.2
  return 1 - smoothstep(0.55, 1.1, Math.sqrt(dx * dx + dz * dz))
}

/** Ploughed soil under the corn. */
export function fieldMask(x: number, z: number) {
  const d = -z
  const side = 1 - smoothstep(-0.25, 0.35, x - fieldRightEdge(d))
  const near = smoothstep(FIELD_NEAR - 0.8, FIELD_NEAR + 0.1, d)
  const far = 1 - smoothstep(FIELD_FAR, FIELD_FAR + 3, d)
  return side * near * far
}

/** Two wheel ruts leading up to the barn. */
export function pathMask(x: number, z: number) {
  const d = -z
  if (d > 25 || d < -16) return 0
  const off = Math.abs(x - pathCenter(d))
  const rut = 1 - smoothstep(0.1, 0.34, Math.abs(off - 0.46))
  const bed = (1 - smoothstep(0.55, 0.95, off)) * 0.38
  return clamp01(Math.max(rut, bed)) * (1 - smoothstep(21, 25, d))
}

export const FIELD = {
  near: FIELD_NEAR,
  far: FIELD_FAR,
  rowSpacing: 0.78,
  plantSpacing: 0.3,
}

/** World space to barn-local coordinates (floor plan only). */
export function worldToBarn(x: number, z: number): [number, number] {
  const c = Math.cos(BARN.yaw)
  const s = Math.sin(BARN.yaw)
  const [dx, dz] = [x - BARN.x, z - BARN.z]
  return [dx * c - dz * s, dx * s + dz * c]
}

/** Barn-local coordinates to world space (floor plan only). */
export function barnToWorld(lx: number, lz: number): [number, number] {
  const c = Math.cos(BARN.yaw)
  const s = Math.sin(BARN.yaw)
  return [BARN.x + lx * c + lz * s, BARN.z - lx * s + lz * c]
}
