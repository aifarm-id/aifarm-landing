import * as THREE from "three"

import { patchMaterial, type SceneContext } from "@/scene/core"
import { GROUND_SURFACE, PASTURE_GLSL } from "@/scene/ground"
import { lerp } from "@/scene/math"
import { groundHeight, groundZone, PADDY } from "./site"

/** The square of land around the visitor that carries painted detail. */
const SITE = { x: -51, z: -61, size: 98 }

export const SITE_GLSL = /* glsl */ `
uniform sampler2D tZone;
uniform sampler2D tHeight;
vec2 siteUv(vec2 p) { return (p - vec2(${SITE.x}.0, ${SITE.z}.0)) / ${SITE.size}.0; }
`

export type SiteMaps = {
  uniforms: Record<"tZone" | "tHeight", THREE.IUniform<THREE.Texture>>
}

/** Paints ground zones and heights into textures, a slice at a time. */
export async function paintSite(
  ctx: SceneContext,
  pause: () => Promise<boolean>
): Promise<SiteMaps | null> {
  const zoneSize = ctx.detail > 0.5 ? 896 : 512
  const zones = new Uint8Array(zoneSize * zoneSize * 4)
  let slice = performance.now()
  for (let j = 0; j < zoneSize; j++) {
    const z = SITE.z + ((j + 0.5) / zoneSize) * SITE.size
    for (let i = 0; i < zoneSize; i++) {
      const x = SITE.x + ((i + 0.5) / zoneSize) * SITE.size
      const zone = groundZone(x, z)
      const at = (j * zoneSize + i) * 4
      for (let c = 0; c < 4; c++) zones[at + c] = Math.round(zone[c] * 255)
    }
    if (performance.now() - slice > 24) {
      if (await pause()) return null
      slice = performance.now()
    }
  }
  const heightSize = 256
  const heights = new Uint16Array(heightSize * heightSize)
  for (let j = 0; j < heightSize; j++)
    for (let i = 0; i < heightSize; i++)
      heights[j * heightSize + i] = THREE.DataUtils.toHalfFloat(
        groundHeight(
          SITE.x + ((i + 0.5) / heightSize) * SITE.size,
          SITE.z + ((j + 0.5) / heightSize) * SITE.size
        )
      )
  const texture = (
    data: Uint8Array | Uint16Array,
    size: number,
    format: THREE.PixelFormat,
    type: THREE.TextureDataType
  ) => {
    const map = ctx.bin.add(
      new THREE.DataTexture(data, size, size, format, type)
    )
    map.minFilter = map.magFilter = THREE.LinearFilter
    map.needsUpdate = true
    return map
  }
  return {
    uniforms: {
      tZone: {
        value: texture(
          zones,
          zoneSize,
          THREE.RGBAFormat,
          THREE.UnsignedByteType
        ),
      },
      tHeight: {
        value: texture(
          heights,
          heightSize,
          THREE.RedFormat,
          THREE.HalfFloatType
        ),
      },
    },
  }
}

/** Grid lines: even over the farm, stretching out towards the horizon. */
function gridLines(
  from: number,
  to: number,
  step: number,
  edges: number[],
  far: number
) {
  const lines: number[] = []
  for (let v = from; v <= to; v += step) lines.push(v)
  for (const e of edges)
    for (const o of [-0.62, -0.2, 0.2, 0.62]) lines.push(e + o)
  let grow = step
  for (let v = from; v > -far;) lines.push((v -= grow *= 1.16))
  grow = step
  for (let v = to; v < far;) lines.push((v += grow *= 1.16))
  lines.sort((a, b) => a - b)
  return lines.filter((v, i) => i === 0 || v - lines[i - 1] > 0.05)
}

export function createSiteTerrain(
  ctx: SceneContext,
  maps: SiteMaps
): THREE.Mesh {
  const step = lerp(0.9, 0.55, ctx.detail)
  const xs = gridLines(-28, 24, step, PADDY.cols, 340)
  const zs = gridLines(-48, 20, step, PADDY.rows, 340)
  const w = xs.length
  const position = new Float32Array(w * zs.length * 3)
  const normal = new Float32Array(w * zs.length * 3)
  const n = new THREE.Vector3()
  let v = 0
  for (const z of zs) {
    for (const x of xs) {
      const e = 0.12
      n.set(
        groundHeight(x - e, z) - groundHeight(x + e, z),
        2 * e,
        groundHeight(x, z - e) - groundHeight(x, z + e)
      ).normalize()
      position.set([x, groundHeight(x, z), z], v)
      normal.set([n.x, n.y, n.z], v)
      v += 3
    }
  }
  const index: number[] = []
  for (let j = 0; j < zs.length - 1; j++)
    for (let i = 0; i < w - 1; i++) {
      const a = j * w + i
      index.push(a, a + w, a + 1, a + 1, a + w, a + w + 1)
    }
  const geometry = ctx.bin.add(new THREE.BufferGeometry())
  geometry.setAttribute("position", new THREE.BufferAttribute(position, 3))
  geometry.setAttribute("normal", new THREE.BufferAttribute(normal, 3))
  geometry.setIndex(index)

  const material = ctx.bin.add(new THREE.MeshLambertMaterial())
  patchMaterial(ctx.uniforms, material, {
    key: "site-terrain",
    uniforms: maps.uniforms,
    fragmentPars: `${SITE_GLSL}\n${PASTURE_GLSL}`,
    fragmentColor: /* glsl */ `
      vec3 vZone = texture2D(tZone, siteUv(vWPos.xz)).rgb;
      vec3 vPasture = pastureColor(vWPos.xz);
      ${GROUND_SURFACE.fragmentColor}`,
    fragmentNormal: GROUND_SURFACE.fragmentNormal,
  })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.receiveShadow = true
  mesh.frustumCulled = false
  mesh.renderOrder = 5
  return mesh
}
