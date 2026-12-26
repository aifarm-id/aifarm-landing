import * as THREE from "three"

import { patchMaterial, type SceneContext } from "@/scene/core"
import { PASTURE_GLSL } from "@/scene/ground"
import { createRng, lerp } from "@/scene/math"
import { SITE_GLSL, type SiteMaps } from "./ground"
import { groundZone } from "./site"

/** One reusable square of meadow, laid over and over around the visitor. */
const PATCH = 2.5
/** Every blade is drawn within this distance; beyond it they thin by 1/d². */
const FULL = 5.2

/**
 * Levels of detail. Blades are sorted by rank, so a level is simply a shorter
 * run of the same buffer, and the shader decides per blade when it may show.
 */
const LEVELS = [
  { share: 1, shape: 0 },
  { share: 0.6, shape: 0 },
  { share: 0.36, shape: 1 },
  { share: 0.2, shape: 1 },
  { share: 0.11, shape: 2 },
  { share: 0.06, shape: 2 },
  { share: 0.03, shape: 2 },
  { share: 0.015, shape: 2 },
]
/** Triangles per blade, from a curved ribbon down to a single sliver. */
const SHAPES = [
  [0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4, 4, 5, 6],
  [0, 1, 4, 1, 5, 4, 4, 5, 6],
  [0, 1, 6],
]

export type Meadow = {
  mesh: THREE.Group
  update: (camera: THREE.PerspectiveCamera) => void
  /** Draws a smaller circle of grass, for machines that need the time back. */
  shorten: () => boolean
}

export function createMeadow(ctx: SceneContext, maps: SiteMaps): Meadow {
  const rng = createRng(2024)
  const density = lerp(230, 560, ctx.detail)
  const total = Math.round(PATCH * PATCH * density)
  let reach = lerp(30, 54, ctx.detail)
  const uReach = { value: reach }

  const rows = [0, 0.38, 0.72]
  const verts = total * 7
  const position = new Float32Array(verts * 3)
  const root = new Float32Array(verts * 2)
  const shape = new Float32Array(verts * 4)
  const tone = new Float32Array(verts * 2)
  let v = 0
  for (let i = 0; i < total; i++) {
    let x = (rng() - 0.5) * PATCH
    let z = (rng() - 0.5) * PATCH
    // Blades grow in tufts, not as an even lawn.
    if (rng() < 0.6) {
      const cell = 0.21
      const cx = Math.floor(x / cell)
      const cz = Math.floor(z / cell)
      const jx = Math.abs(Math.sin(cx * 127.1 + cz * 311.7) * 43758.5453) % 1
      const jz = Math.abs(Math.sin(cx * 269.5 + cz * 183.3) * 43758.5453) % 1
      x = lerp(x, (cx + jx) * cell, 0.6)
      z = lerp(z, (cz + jz) * cell, 0.6)
    }
    let height = lerp(0.055, 0.15, Math.pow(rng(), 1.4))
    if (rng() < 0.035) height *= 1.9
    const s = [
      rng() * Math.PI * 2,
      height,
      lerp(0.0058, 0.0112, rng()),
      lerp(0.25, 1.35, rng()),
    ]
    const t = [rng(), rng() < 0.006 ? 2 : rng() < 0.1 ? 1 : 0]
    const rank = (i + 0.5) / total
    for (let k = 0; k < 7; k++, v++) {
      const tip = k === 6
      position.set(
        [tip ? 0 : (k % 2) - 0.5, tip ? 1 : rows[k >> 1], rank],
        v * 3
      )
      root.set([x, z], v * 2)
      shape.set(s, v * 4)
      tone.set(t, v * 2)
    }
  }
  const shared = {
    position: new THREE.BufferAttribute(position, 3),
    normal: new THREE.BufferAttribute(new Float32Array(verts * 3), 3),
    aRoot: new THREE.BufferAttribute(root, 2),
    aShape: new THREE.BufferAttribute(shape, 4),
    aTone: new THREE.BufferAttribute(tone, 2),
  }

  const material = ctx.bin.add(
    new THREE.MeshLambertMaterial({ side: THREE.DoubleSide })
  )
  patchMaterial(ctx.uniforms, material, {
    key: "meadow",
    foliage: true,
    vertexAir: true,
    uniforms: { ...maps.uniforms, uReach },
    vertexPars: /* glsl */ `
      attribute vec2 aRoot; attribute vec4 aShape; attribute vec2 aTone; attribute vec3 aPatch;
      uniform float uReach;
      varying vec3 vBlade; varying vec3 vBladeColor;
      ${SITE_GLSL}
      ${PASTURE_GLSL}`,
    vertexNormal: /* glsl */ `
      float bladeAngle = aShape.x + aPatch.z;
      vec2 bladeDir = vec2(cos(bladeAngle), sin(bladeAngle));
      objectNormal = normalize(vec3(bladeDir.x * 0.42, 1.0, bladeDir.y * 0.42)
        + vec3(-bladeDir.y, 0.0, bladeDir.x) * position.x * 0.7);`,
    vertexTransform: /* glsl */ `
      {
        float t = position.y;
        float pc = cos(aPatch.z), ps = sin(aPatch.z);
        vec2 at = aPatch.xy + vec2(aRoot.x * pc - aRoot.y * ps, aRoot.x * ps + aRoot.y * pc);
        float away = distance(at, cameraPosition.xz);
        vec2 suv = siteUv(at);
        vec4 zone = texture2D(tZone, suv);
        // Thin out with distance, letting each blade shrink away, not pop.
        float keep = min(1.0, ${(FULL * FULL).toFixed(2)} / (away * away + 0.01));
        float alive = smoothstep(keep, keep * 0.72, position.z);
        float bare = max(zone.r, max(zone.g * 1.05, zone.b * 0.93));
        alive *= step(bare, fract(aTone.x * 7.31 + position.z * 13.7));
        alive *= smoothstep(uReach, uReach * 0.86, away) * smoothstep(0.25, 0.6, away);
        alive *= step(0.02, zone.a);
        vec2 edge = min(suv, 1.0 - suv);
        alive *= step(0.0, min(edge.x, edge.y));
        float wave = 0.5 + 0.5 * sin(at.x * 0.9 + 1.7 * sin(at.y * 0.6)) * cos(at.y * 0.8 + at.x * 0.35);
        float tall = max(0.0, zone.a - 0.5) * 2.0;
        float height = aShape.y * mix(0.75, 1.45, wave) * min(1.0, zone.a * 2.0)
          * (1.0 + tall * 3.0 * fract(aTone.x * 3.7)) * (1.0 - zone.g * 0.5 - zone.b * 0.4) * alive;
        float width = aShape.z * max(1.0, away / ${(FULL * 1.2).toFixed(2)}) * alive;

        float gust = texture2D(tNoise, at * 0.035 + vec2(-uTime * 0.035, uTime * 0.012)).r;
        float flutter = sin(uTime * 2.6 + aTone.x * 40.0 + at.x * 3.0) * 0.05;
        float push = (smoothstep(0.35, 0.75, gust) * 0.55 + flutter) * uWind;
        float bend = aShape.w * t;
        vec3 p = vec3(at.x, texture2D(tHeight, suv).r - 0.012, at.y);
        p.y += height * t * cos(bend * 0.72);
        p.xz += bladeDir * height * t * sin(bend * 0.72);
        p.xz += vec2(0.9, 0.28) * push * height * t * t;
        p.xz += vec2(-bladeDir.y, bladeDir.x) * position.x * width * (aTone.y > 1.5 ? mix(0.4, 1.35, step(0.7, t)) : 1.0 - t * t * 0.8);
        transformed = p;
        vBlade = vec3(t, aTone);
        vec3 blade = pastureColor(at) * mix(0.72, 1.42, aTone.x);
        blade = mix(blade, blade * vec3(1.35, 1.22, 0.85), t * 0.7);
        vBladeColor = mix(blade, vec3(0.42, 0.335, 0.16) * (0.7 + 0.5 * aTone.x), min(aTone.y, 1.0) * 0.8);
        if (aTone.y > 1.5) vBladeColor = mix(blade, aTone.x > 0.4 ? vec3(0.82, 0.8, 0.72) : vec3(0.8, 0.52, 0.06), smoothstep(0.6, 0.74, t));
      }`,
    fragmentPars: "varying vec3 vBlade; varying vec3 vBladeColor;",
    fragmentColor: /* glsl */ `
      diffuseColor.rgb = vBladeColor;
      surfaceAO = mix(0.26, 1.0, smoothstep(0.0, 0.85, vBlade.x));`,
    fragmentNormal: "normal = normalize(vNormal);",
    fragmentLight: /* glsl */ `
      float through = pow(clamp(dot(-geometryViewDir, directLight.direction) * 0.5 + 0.5, 0.0, 1.0), 2.0);
      reflectedLight.directDiffuse += directLight.color * BRDF_Lambert(diffuseColor.rgb * vec3(1.1, 1.2, 0.5))
        * (0.18 + through * 0.75) * vBlade.x;`,
  })

  const group = new THREE.Group()
  const capacity = 520
  const levels = LEVELS.map(({ share, shape: kind }) => {
    const count = Math.max(1, Math.round(total * share))
    const pattern = SHAPES[kind]
    const index = new Uint32Array(count * pattern.length)
    for (let i = 0; i < count; i++)
      for (let k = 0; k < pattern.length; k++)
        index[i * pattern.length + k] = i * 7 + pattern[k]
    const geometry = ctx.bin.add(new THREE.InstancedBufferGeometry())
    for (const [name, attribute] of Object.entries(shared))
      geometry.setAttribute(name, attribute)
    geometry.setIndex(new THREE.BufferAttribute(index, 1))
    const patches = new THREE.InstancedBufferAttribute(
      new Float32Array(capacity * 3),
      3
    )
    patches.setUsage(THREE.DynamicDrawUsage)
    geometry.setAttribute("aPatch", patches)
    geometry.instanceCount = 0
    const mesh = new THREE.Mesh(geometry, material)
    mesh.frustumCulled = false
    mesh.receiveShadow = true
    mesh.renderOrder = 2
    group.add(mesh)
    // Blades up to this rank are alive as close as `from`.
    return { mesh, geometry, patches, from: FULL / Math.sqrt(share) }
  })

  const covered = new Map<number, boolean>()
  const hasGrass = (i: number, k: number) => {
    const key = (i + 512) * 1024 + (k + 512)
    let known = covered.get(key)
    if (known === undefined) {
      known = false
      for (let a = 0; a < 16 && !known; a++) {
        const zone = groundZone(
          (i + ((a % 4) + 0.5) / 4) * PATCH,
          (k + ((a >> 2) + 0.5) / 4) * PATCH
        )
        known = zone[3] > 0.02 && Math.max(zone[0], zone[1], zone[2]) < 0.97
      }
      covered.set(key, known)
    }
    return known
  }

  const frustum = new THREE.Frustum()
  const matrix = new THREE.Matrix4()
  const sphere = new THREE.Sphere(new THREE.Vector3(), PATCH * 0.78 + 0.3)

  return {
    mesh: group,
    update(camera) {
      matrix.multiplyMatrices(
        camera.projectionMatrix,
        camera.matrixWorldInverse
      )
      frustum.setFromProjectionMatrix(matrix)
      const { x: cx, y: cy, z: cz } = camera.position
      const ci = Math.floor(cx / PATCH)
      const ck = Math.floor(cz / PATCH)
      const span = Math.ceil(reach / PATCH)
      const counts = levels.map(() => 0)
      sphere.center.y = cy - 1.4
      for (let k = ck - span; k <= ck + span; k++) {
        for (let i = ci - span; i <= ci + span; i++) {
          const x = (i + 0.5) * PATCH
          const z = (k + 0.5) * PATCH
          const nearest = Math.hypot(x - cx, z - cz) - PATCH * 0.71
          if (nearest > reach) continue
          sphere.center.x = x
          sphere.center.z = z
          // The land rolls by about a metre, so only the sides are trusted.
          sphere.center.y = nearest < 12 ? cy - 1.4 : Math.min(cy - 1, 0.6)
          if (!frustum.intersectsSphere(sphere)) continue
          if (!hasGrass(i, k)) continue
          let level = 0
          while (level < levels.length - 1 && nearest > levels[level + 1].from)
            level++
          const n = counts[level]
          if (n >= capacity) continue
          const turn = Math.abs((i * 73856093) ^ (k * 19349663)) % 4
          levels[level].patches.setXYZ(n, x, z, (turn * Math.PI) / 2)
          counts[level] = n + 1
        }
      }
      levels.forEach((level, i) => {
        level.geometry.instanceCount = counts[i]
        level.mesh.visible = counts[i] > 0
        level.patches.clearUpdateRanges()
        level.patches.addUpdateRange(0, counts[i] * 3)
        level.patches.needsUpdate = counts[i] > 0
      })
    },
    shorten() {
      if (reach < 20) return false
      reach *= 0.78
      uReach.value = reach
      return true
    },
  }
}
