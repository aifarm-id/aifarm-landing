import * as THREE from "three"

import {
  patchDepthMaterial,
  patchMaterial,
  type SceneContext,
} from "@/scene/core"
import { FIELD, fieldRightEdge } from "@/scene/layout"
import { createRng, lerp } from "@/scene/math"
import { cornPlant, plantPatch } from "@/scene/plants"
import { CORN_ROWS, groundHeight } from "./site"

/** Tall enough that walking the rows feels like walking rows. */
const HEIGHT = 1.24
/** Fine plants up to the first distance, lighter ones up to the second. */
const NEAR = 6.5
const MIDDLE = 17

export type Crops = {
  mesh: THREE.Group
  update: (camera: THREE.PerspectiveCamera) => void
}

/** The whole corn field, re-sorted by distance as the visitor moves. */
export function createCrops(ctx: SceneContext): Crops {
  const rng = createRng(45)
  const step = lerp(0.42, FIELD.plantSpacing, ctx.detail)
  const matrices: number[] = []
  const tones: number[] = []
  const dummy = new THREE.Object3D()
  for (let row = 0; row < CORN_ROWS; row++) {
    for (let d = FIELD.near; d < FIELD.far; d += step) {
      if (rng() < 0.035) continue
      const x =
        fieldRightEdge(d) - 0.3 - row * FIELD.rowSpacing + (rng() - 0.5) * 0.07
      const z = -d - (rng() - 0.5) * 0.1
      const vigour =
        0.5 + 0.5 * Math.sin(x * 0.33 + 0.8) * Math.cos(d * 0.21 + x * 0.12)
      const lean = (rng() - 0.5) * 0.12
      dummy.position.set(x, groundHeight(x, z) - 0.03, z)
      dummy.rotation.set(lean, rng() * Math.PI * 2, lean * 0.6)
      dummy.scale.setScalar(
        HEIGHT * lerp(0.86, 1.1, vigour) * lerp(0.93, 1.06, rng())
      )
      dummy.updateMatrix()
      matrices.push(...dummy.matrix.elements)
      tones.push(rng())
    }
  }
  const total = tones.length
  const source = new Float32Array(matrices)

  const patch = plantPatch("corn", 0.55)
  const material = ctx.bin.add(
    new THREE.MeshLambertMaterial({ side: THREE.DoubleSide })
  )
  patchMaterial(ctx.uniforms, material, patch)
  const depth = ctx.bin.add(patchDepthMaterial(ctx.uniforms, patch))
  const group = new THREE.Group()
  // All three share a seed, so a plant keeps its posture as it changes level.
  const levels = [
    cornPlant(ctx, 11, true),
    cornPlant(ctx, 11, false, 11),
    cornPlant(ctx, 31, false),
  ].map((geometry) => {
    const tone = new THREE.InstancedBufferAttribute(new Float32Array(total), 1)
    tone.setUsage(THREE.DynamicDrawUsage)
    geometry.setAttribute("aTone", tone)
    const mesh = new THREE.InstancedMesh(geometry, material, total)
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    mesh.customDepthMaterial = depth
    mesh.castShadow = true
    mesh.receiveShadow = true
    mesh.frustumCulled = false
    ctx.bin.add(mesh)
    group.add(mesh)
    return { mesh, tone }
  })

  const frustum = new THREE.Frustum()
  const matrix = new THREE.Matrix4()
  // Wide enough to keep plants whose shadows reach into the picture.
  const sphere = new THREE.Sphere(new THREE.Vector3(), 3.4)
  const lastPosition = new THREE.Vector3(1e9, 0, 0)
  const lastFacing = new THREE.Quaternion()
  let lastLens = 0
  return {
    mesh: group,
    update(camera) {
      if (
        camera.position.distanceToSquared(lastPosition) < 0.02 &&
        Math.abs(camera.quaternion.dot(lastFacing)) > 0.99995 &&
        camera.fov === lastLens
      )
        return
      lastPosition.copy(camera.position)
      lastFacing.copy(camera.quaternion)
      lastLens = camera.fov
      matrix.multiplyMatrices(
        camera.projectionMatrix,
        camera.matrixWorldInverse
      )
      frustum.setFromProjectionMatrix(matrix)
      const counts = [0, 0, 0]
      for (let i = 0; i < total; i++) {
        const at = i * 16
        const x = source[at + 12]
        const y = source[at + 13]
        const z = source[at + 14]
        sphere.center.set(x, y + 1, z)
        if (!frustum.intersectsSphere(sphere)) continue
        const away = Math.hypot(x - camera.position.x, z - camera.position.z)
        // Leaves part for whoever is pushing through them.
        if (away < 0.42) continue
        const level = away < NEAR ? 0 : away < MIDDLE ? 1 : 2
        const n = counts[level]++
        const { mesh, tone } = levels[level]
        mesh.instanceMatrix.array.set(source.subarray(at, at + 16), n * 16)
        tone.array[n] = tones[i]
      }
      levels.forEach(({ mesh, tone }, i) => {
        mesh.count = counts[i]
        mesh.visible = counts[i] > 0
        mesh.instanceMatrix.clearUpdateRanges()
        mesh.instanceMatrix.addUpdateRange(0, counts[i] * 16)
        mesh.instanceMatrix.needsUpdate = true
        tone.clearUpdateRanges()
        tone.addUpdateRange(0, counts[i])
        tone.needsUpdate = true
      })
    },
  }
}
