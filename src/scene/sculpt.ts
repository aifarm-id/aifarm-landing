/**
 * A tiny sculpting kit: bodies are described as smoothly blended rounded cones
 * and ellipsoids, then skinned with surface nets. Normals and ambient occlusion
 * come straight from the distance field, so modest meshes still shade cleanly.
 */

export type Vec3 = readonly [number, number, number]

type Prim = {
  kind: 0 | 1
  a: Vec3
  b: Vec3
  ra: number
  rb: number
  /** ellipsoid radii */
  r: Vec3
  /** ellipsoid pitch around Z */
  cos: number
  sin: number
}

export class Shape {
  private prims: Prim[] = []
  private low = [1e3, 1e3, 1e3]
  private high = [-1e3, -1e3, -1e3]
  readonly blend: number

  constructor(blend: number) {
    this.blend = blend
  }

  cone(a: Vec3, b: Vec3, ra: number, rb: number) {
    this.prims.push({ kind: 0, a, b, ra, rb, r: [0, 0, 0], cos: 1, sin: 0 })
    this.grow(a, [ra, ra, ra])
    this.grow(b, [rb, rb, rb])
    return this
  }

  ellipsoid(c: Vec3, r: Vec3, pitch = 0) {
    const cos = Math.cos(pitch)
    const sin = Math.sin(pitch)
    this.prims.push({ kind: 1, a: c, b: c, ra: 0, rb: 0, r, cos, sin })
    this.grow(c, [
      Math.hypot(r[0] * cos, r[1] * sin),
      Math.hypot(r[0] * sin, r[1] * cos),
      r[2],
    ])
    return this
  }

  private grow(c: Vec3, r: Vec3) {
    for (let i = 0; i < 3; i++) {
      this.low[i] = Math.min(this.low[i], c[i] - r[i])
      this.high[i] = Math.max(this.high[i], c[i] + r[i])
    }
  }

  /** A cheap lower bound on `distance`, for skipping limbs that are far away. */
  bound(x: number, y: number, z: number): number {
    const dx = Math.max(this.low[0] - x, 0, x - this.high[0])
    const dy = Math.max(this.low[1] - y, 0, y - this.high[1])
    const dz = Math.max(this.low[2] - z, 0, z - this.high[2])
    return Math.sqrt(dx * dx + dy * dy + dz * dz) * 0.8 - this.blend * 0.5
  }

  /** Blends this shape into a running distance `d`. */
  join(d: number, blend: number, x: number, y: number, z: number): number {
    if (this.bound(x, y, z) >= d + blend) return d
    return smin(d, this.distance(x, y, z), blend)
  }

  distance(x: number, y: number, z: number): number {
    let d = 1e3
    const k = this.blend
    for (const p of this.prims) {
      let e: number
      if (p.kind === 0) {
        const bx = p.b[0] - p.a[0]
        const by = p.b[1] - p.a[1]
        const bz = p.b[2] - p.a[2]
        const px = x - p.a[0]
        const py = y - p.a[1]
        const pz = z - p.a[2]
        let h = (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)
        h = h < 0 ? 0 : h > 1 ? 1 : h
        const qx = px - bx * h
        const qy = py - by * h
        const qz = pz - bz * h
        e = Math.sqrt(qx * qx + qy * qy + qz * qz) - (p.ra + (p.rb - p.ra) * h)
      } else {
        const ox = x - p.a[0]
        const oy = y - p.a[1]
        const qx = ox * p.cos + oy * p.sin
        const qy = -ox * p.sin + oy * p.cos
        const qz = z - p.a[2]
        const ux = qx / p.r[0]
        const uy = qy / p.r[1]
        const uz = qz / p.r[2]
        const k0 = Math.sqrt(ux * ux + uy * uy + uz * uz)
        const vx = ux / p.r[0]
        const vy = uy / p.r[1]
        const vz = uz / p.r[2]
        const k1 = Math.sqrt(vx * vx + vy * vy + vz * vz)
        e = k1 > 1e-6 ? (k0 * (k0 - 1)) / k1 : -Math.min(...p.r)
      }
      d = smin(d, e, k)
    }
    return d
  }
}

export function smin(a: number, b: number, k: number): number {
  const h = Math.max(k - Math.abs(a - b), 0) / k
  return Math.min(a, b) - h * h * k * 0.25
}

export type Field = (x: number, y: number, z: number) => number

/** Extra per-vertex masks: [follows head, udder/skin, muzzle, part id]. */
export type Mask = (x: number, y: number, z: number) => Vec4
export type Vec4 = [number, number, number, number]

export type SculptData = {
  position: number[]
  normal: number[]
  mask: number[]
  ao: number[]
  index: number[]
}

export const emptySculpt = (): SculptData => ({
  position: [],
  normal: [],
  mask: [],
  ao: [],
  index: [],
})

export function surfaceNets(
  field: Field,
  min: Vec3,
  max: Vec3,
  cell: number,
  mask: Mask
): SculptData {
  const nx = Math.ceil((max[0] - min[0]) / cell) + 1
  const ny = Math.ceil((max[1] - min[1]) / cell) + 1
  const nz = Math.ceil((max[2] - min[2]) / cell) + 1
  const grid = new Float32Array(nx * ny * nz).fill(1)
  const at = (i: number, j: number, k: number) => i + nx * (j + ny * k)

  // Only blocks near the surface are sampled finely, halving down to points.
  const sample = (bi: number, bj: number, bk: number, size: number) => {
    const c = field(
      min[0] + (bi + size / 2) * cell,
      min[1] + (bj + size / 2) * cell,
      min[2] + (bk + size / 2) * cell
    )
    const skip = Math.abs(c) > (Math.sqrt(3) * size * cell * 0.5 + 0.03) * 1.35
    const ek = Math.min(bk + size, nz)
    const ej = Math.min(bj + size, ny)
    const ei = Math.min(bi + size, nx)
    if (!skip && size > 3) {
      const half = size / 2
      for (let k = bk; k < ek; k += half)
        for (let j = bj; j < ej; j += half)
          for (let i = bi; i < ei; i += half) sample(i, j, k, half)
      return
    }
    for (let k = bk; k < ek; k++)
      for (let j = bj; j < ej; j++)
        for (let i = bi; i < ei; i++)
          grid[at(i, j, k)] = skip
            ? c
            : field(min[0] + i * cell, min[1] + j * cell, min[2] + k * cell)
  }
  for (let k = 0; k < nz; k += 12)
    for (let j = 0; j < ny; j += 12)
      for (let i = 0; i < nx; i += 12) sample(i, j, k, 12)

  const out = emptySculpt()
  const vertexAt = new Int32Array(nx * ny * nz).fill(-1)
  const corners = [
    0,
    1,
    nx,
    nx + 1,
    nx * ny,
    nx * ny + 1,
    nx * ny + nx,
    nx * ny + nx + 1,
  ]
  const edges = [
    [0, 1],
    [2, 3],
    [4, 5],
    [6, 7],
    [0, 2],
    [1, 3],
    [4, 6],
    [5, 7],
    [0, 4],
    [1, 5],
    [2, 6],
    [3, 7],
  ]
  let next = 0
  for (let k = 0; k < nz - 1; k++) {
    for (let j = 0; j < ny - 1; j++) {
      for (let i = 0; i < nx - 1; i++) {
        const base = at(i, j, k)
        let sign = 0
        for (let c = 0; c < 8; c++)
          if (grid[base + corners[c]] < 0) sign |= 1 << c
        if (sign === 0 || sign === 255) continue
        let sx = 0
        let sy = 0
        let sz = 0
        let hits = 0
        for (const [e0, e1] of edges) {
          const inside0 = (sign >> e0) & 1
          const inside1 = (sign >> e1) & 1
          if (inside0 === inside1) continue
          const g0 = grid[base + corners[e0]]
          const g1 = grid[base + corners[e1]]
          const t = g0 / (g0 - g1)
          sx += (e0 & 1) + ((e1 & 1) - (e0 & 1)) * t
          sy += ((e0 >> 1) & 1) + (((e1 >> 1) & 1) - ((e0 >> 1) & 1)) * t
          sz += ((e0 >> 2) & 1) + (((e1 >> 2) & 1) - ((e0 >> 2) & 1)) * t
          hits++
        }
        let x = min[0] + (i + sx / hits) * cell
        let y = min[1] + (j + sy / hits) * cell
        let z = min[2] + (k + sz / hits) * cell
        // Gradient, plus one Newton step to pull the vertex onto the surface.
        const e = 0.004
        const d1 = field(x + e, y - e, z - e)
        const d2 = field(x - e, y - e, z + e)
        const d3 = field(x - e, y + e, z - e)
        const d4 = field(x + e, y + e, z + e)
        let gx = d1 - d2 - d3 + d4
        let gy = -d1 - d2 + d3 + d4
        let gz = -d1 + d2 - d3 + d4
        const len = Math.hypot(gx, gy, gz) || 1
        gx /= len
        gy /= len
        gz /= len
        const off = (d1 + d2 + d3 + d4) * 0.25
        const pull = Math.max(-cell * 0.6, Math.min(cell * 0.6, off))
        x -= gx * pull
        y -= gy * pull
        z -= gz * pull
        let occ = 0
        for (const [step, weight] of [
          [0.025, 9],
          [0.07, 4.5],
          [0.15, 2],
        ]) {
          const d = field(x + gx * step, y + gy * step, z + gz * step)
          occ += Math.max(0, step - d) * weight
        }
        vertexAt[base] = next++
        out.position.push(x, y, z)
        out.normal.push(gx, gy, gz)
        out.ao.push(Math.max(0.12, 1 - occ))
        out.mask.push(...mask(x, y, z))
      }
    }
  }

  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return
    if (flip) out.index.push(a, b, c, a, c, d)
    else out.index.push(a, c, b, a, d, c)
  }
  const sx = 1
  const sy = nx
  const sz = nx * ny
  for (let k = 1; k < nz - 1; k++) {
    for (let j = 1; j < ny - 1; j++) {
      for (let i = 1; i < nx - 1; i++) {
        const p = at(i, j, k)
        const inside = grid[p] < 0
        if (inside !== grid[p + sx] < 0)
          quad(
            vertexAt[p],
            vertexAt[p - sy],
            vertexAt[p - sy - sz],
            vertexAt[p - sz],
            inside
          )
        if (inside !== grid[p + sy] < 0)
          quad(
            vertexAt[p],
            vertexAt[p - sz],
            vertexAt[p - sx - sz],
            vertexAt[p - sx],
            inside
          )
        if (inside !== grid[p + sz] < 0)
          quad(
            vertexAt[p],
            vertexAt[p - sx],
            vertexAt[p - sx - sy],
            vertexAt[p - sy],
            inside
          )
      }
    }
  }
  return out
}

/** Appends a parametric sheet or tube to an existing sculpt. */
export function appendGrid(
  data: SculptData,
  rows: number,
  cols: number,
  point: (u: number, v: number) => Vec3,
  mask: (u: number, v: number) => Vec4,
  ao = 1
) {
  const start = data.position.length / 3
  const e = 0.01
  for (let i = 0; i <= rows; i++) {
    for (let j = 0; j <= cols; j++) {
      const u = i / rows
      const v = j / cols
      const p = point(u, v)
      const u1 = point(Math.min(1, u + e), v)
      const u0 = point(Math.max(0, u - e), v)
      const v1 = point(u, Math.min(1, v + e))
      const v0 = point(u, Math.max(0, v - e))
      const ax = u1[0] - u0[0]
      const ay = u1[1] - u0[1]
      const az = u1[2] - u0[2]
      const bx = v1[0] - v0[0]
      const by = v1[1] - v0[1]
      const bz = v1[2] - v0[2]
      const nx = ay * bz - az * by
      const ny = az * bx - ax * bz
      const nz = ax * by - ay * bx
      const len = Math.hypot(nx, ny, nz)
      data.position.push(p[0], p[1], p[2])
      if (len > 1e-12) data.normal.push(nx / len, ny / len, nz / len)
      else data.normal.push(0, 1, 0)
      data.mask.push(...mask(u, v))
      data.ao.push(ao)
    }
  }
  const stride = cols + 1
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) {
      const a = start + i * stride + j
      data.index.push(a, a + stride, a + 1, a + 1, a + stride, a + stride + 1)
    }
  }
}

export function appendSphere(
  data: SculptData,
  center: Vec3,
  radius: number,
  mask: Vec4
) {
  appendGrid(
    data,
    8,
    12,
    (u, v) => {
      const th = u * Math.PI
      const ph = v * Math.PI * 2
      return [
        center[0] + radius * Math.sin(th) * Math.cos(ph),
        center[1] + radius * Math.cos(th),
        center[2] - radius * Math.sin(th) * Math.sin(ph),
      ]
    },
    () => mask
  )
  // Poles have no usable tangent frame; aim every normal outward instead.
  const total = data.position.length / 3
  for (let i = total - 9 * 13; i < total; i++) {
    data.normal[i * 3] = (data.position[i * 3] - center[0]) / radius
    data.normal[i * 3 + 1] = (data.position[i * 3 + 1] - center[1]) / radius
    data.normal[i * 3 + 2] = (data.position[i * 3 + 2] - center[2]) / radius
  }
}
