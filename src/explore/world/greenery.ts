import * as THREE from "three"

import type { SceneContext } from "@/scene/core"
import { patchMaterial } from "@/scene/core"
import { createRng, lerp, type Rng } from "@/scene/math"
import {
  bananaPlant,
  broadleafTree,
  coconutPalm,
  createTropicalPlants,
  foliageMaterial,
  forageClump,
  KIND,
  PlantBuilder,
  plantPatch,
  plantTrees,
  scatter,
  type Placement,
} from "@/scene/plants"
import { EAST_FENCE, groundHeight, SHADE_TREE, WEST_END } from "./site"

/** Lets the renderer skip instanced groups that are out of view. */
export function cullable<T extends THREE.Object3D>(root: T, slack = 1.5): T {
  root.traverse((node) => {
    if (!(node instanceof THREE.InstancedMesh)) return
    node.computeBoundingSphere()
    if (node.boundingSphere) node.boundingSphere.radius += slack
    node.frustumCulled = true
  })
  return root
}

/** Trees all the way round, in slices so only the visible ones are drawn. */
function createTreeRing(ctx: SceneContext, material: THREE.Material) {
  const group = new THREE.Group()
  const rng = createRng(301)
  const cards = Math.round(lerp(130, 270, ctx.detail))
  // The lowest lobes are undergrowth, so no crown hangs in the mist.
  const crown = (r: Rng) =>
    Array.from({ length: 10 }, (_, i) => {
      const low = i > 5
      const a = i * 2.4 + r()
      const spread = i === 0 ? 0 : lerp(0.6, low ? 2.3 : 1.45, r())
      return {
        c: new THREE.Vector3(
          Math.cos(a) * spread,
          low ? lerp(1, 1.7, r()) : lerp(2.7, 4.2, r()) + (i ? 0 : 0.4),
          Math.sin(a) * spread
        ),
        r: low ? lerp(0.8, 1.1, r()) : lerp(1.1, 1.55, r()),
      }
    })
  const kinds = [0, 1, 2].map((i) =>
    broadleafTree(ctx, 60 + i * 13, cards, crown)
  )
  const slices = 10
  const perSlice = Math.round(lerp(20, 36, ctx.detail))
  for (let s = 0; s < slices; s++) {
    const lists: Placement[][] = [[], [], []]
    for (let i = 0; i < perSlice; i++) {
      // Bearing 0 is north, where Merapi stands.
      let a = ((s + (i + rng() * 0.8) / perSlice) / slices) * Math.PI * 2
      if (a > Math.PI) a -= Math.PI * 2
      const south = Math.max(0, -Math.cos(a)) ** 0.5
      const d = lerp(lerp(52, 92, rng()), lerp(76, 112, rng()), south)
      // A dip in the canopy where Merapi stands.
      const gap = Math.exp(-(((a - 0.075) / 0.17) ** 2))
      lists[i % 3].push({
        x: Math.sin(a) * d,
        z: -Math.cos(a) * d,
        yaw: rng() * 6.28,
        scale: lerp(0.95, 1.7, rng()) * (1 - gap * 0.5),
        tone: rng(),
      })
    }
    lists.forEach((list, k) =>
      group.add(plantTrees(ctx, kinds[k], material, list, groundHeight))
    )
  }
  return group
}

/** Rough bark with a little moss, for every trunk close enough to touch. */
function barkMaterial(ctx: SceneContext) {
  const bark = ctx.bin.add(
    new THREE.MeshLambertMaterial({ side: THREE.DoubleSide })
  )
  return patchMaterial(ctx.uniforms, bark, {
    key: "bark",
    vertexPars: "varying vec3 vBark;",
    vertexTransform: "vBark = position;",
    fragmentPars: "varying vec3 vBark;",
    fragmentColor: /* glsl */ `
      float around = atan(vBark.z, vBark.x);
      float ridge = texture2D(tNoise, vec2(around * 0.42, vBark.y * 0.1)).g;
      float moss = texture2D(tNoise, vBark.xy * 0.35 + vBark.z * 0.2).r;
      diffuseColor.rgb = mix(vec3(0.07, 0.05, 0.035), vec3(0.27, 0.21, 0.155), ridge);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.16, 0.07), smoothstep(0.5, 0.75, moss) * 0.45);
      surfaceAO = mix(0.5, 1.0, smoothstep(0.0, 0.7, vBark.y)) * mix(1.0, 0.55, smoothstep(3.0, 5.0, vBark.y));`,
    fragmentNormal: "normal = bumpNormal(normal, ridge, 0.05);",
  })
}

/** Trunks and forks for the trees that stand inside or right beside the farm. */
function createTrunks(
  ctx: SceneContext,
  bark: THREE.Material,
  trees: Placement[]
) {
  const b = new PlantBuilder()
  b.tube(
    (t) => [0.12 * Math.sin(t * 2.4), t * 3.4 - 0.2, 0.1 * t],
    (t) => lerp(0.2, 0.1, t) + 0.16 * Math.exp(-t * 14),
    8,
    9,
    KIND.bark
  )
  for (const [a, out, top] of [
    [0.4, 1.1, 4.2],
    [2.3, 1.2, 3.7],
    [4.4, 1.3, 3.9],
  ])
    b.tube(
      (t) => [
        0.11 + Math.cos(a) * out * t,
        lerp(2, top, t),
        0.06 + Math.sin(a) * out * t,
      ],
      (t) => lerp(0.085, 0.03, t),
      4,
      6,
      KIND.bark
    )
  const mesh = new THREE.InstancedMesh(b.build(ctx), bark, trees.length)
  const dummy = new THREE.Object3D()
  trees.forEach((tree, i) => {
    dummy.position.set(tree.x, groundHeight(tree.x, tree.z), tree.z)
    dummy.rotation.y = tree.yaw
    dummy.scale.setScalar(tree.scale)
    dummy.updateMatrix()
    mesh.setMatrixAt(i, dummy.matrix)
  })
  mesh.castShadow = true
  mesh.receiveShadow = true
  return ctx.bin.add(mesh)
}

/** The big old tree in the west pasture that the resting goats lie under. */
function createShadeTree(
  ctx: SceneContext,
  material: THREE.Material,
  bark: THREE.Material
) {
  const group = new THREE.Group()
  const { x, z } = SHADE_TREE
  const ground = groundHeight(x, z)
  const cards = Math.round(lerp(420, 1150, ctx.detail))
  const crown = broadleafTree(ctx, 7, cards, (rng) =>
    Array.from({ length: 17 }, (_, i) => {
      const a = i * 2.399
      const out = i === 0 ? 0 : 3.5 * Math.sqrt(i / 17) * lerp(0.85, 1.1, rng())
      return {
        c: new THREE.Vector3(
          Math.cos(a) * out,
          6.1 - out * 0.42 + rng() * 0.8,
          Math.sin(a) * out
        ),
        r: lerp(1.15, 1.6, rng()),
      }
    })
  )
  const leaves = plantTrees(
    ctx,
    crown,
    material,
    [{ x, z, yaw: 0.4, scale: 1, tone: 0.42, lift: 0 }],
    groundHeight
  )
  leaves.castShadow = true
  leaves.receiveShadow = true
  group.add(leaves)

  const limb = (
    from: THREE.Vector3,
    to: THREE.Vector3,
    r0: number,
    r1: number,
    flare = 0
  ) => {
    const bend = from.clone().lerp(to, 0.5)
    bend.y += from.distanceTo(to) * 0.08
    bend.x += (to.z - from.z) * 0.12
    const curve = new THREE.QuadraticBezierCurve3(from, bend, to)
    const geometry = ctx.bin.add(new THREE.TubeGeometry(curve, 14, 1, 14))
    const position = geometry.attributes.position
    const p = new THREE.Vector3()
    const c = new THREE.Vector3()
    for (let i = 0; i < position.count; i++) {
      const t = Math.floor(i / 15) / 14
      curve.getPointAt(t, c)
      p.fromBufferAttribute(position, i).sub(c)
      const angle = Math.atan2(p.z, p.x)
      const buttress =
        flare * Math.exp(-t * 9) * (0.6 + 0.4 * Math.cos(angle * 5 + 1))
      p.multiplyScalar(lerp(r0, r1, t) + buttress).add(c)
      position.setXYZ(i, p.x, p.y, p.z)
    }
    geometry.computeVertexNormals()
    const mesh = new THREE.Mesh(geometry, bark)
    mesh.castShadow = true
    mesh.receiveShadow = true
    mesh.position.set(x, ground, z)
    group.add(mesh)
  }
  const fork = new THREE.Vector3(0.12, 2.7, -0.08)
  limb(new THREE.Vector3(0, -0.15, 0), fork, 0.36, 0.25, 0.42)
  for (let i = 0; i < 6; i++) {
    const a = i * 1.047 + 0.3
    const out = 1.5 + (i % 3) * 0.75
    limb(
      fork.clone().setY(2.5 + (i % 2) * 0.16),
      new THREE.Vector3(Math.cos(a) * out, 5.5 - out * 0.32, Math.sin(a) * out),
      0.17,
      0.05
    )
  }
  return group
}

export function createGreenery(ctx: SceneContext): THREE.Group {
  const group = new THREE.Group()
  const leaves = foliageMaterial(ctx)
  const bark = barkMaterial(ctx)
  group.add(
    createTreeRing(ctx, leaves),
    createShadeTree(ctx, leaves, bark),
    createTropicalPlants(ctx)
  )

  // Village trees and palms close enough to read as individuals.
  const near = broadleafTree(ctx, 86, Math.round(lerp(130, 260, ctx.detail)))
  const trees = [
    { x: 16.4, z: -34.5, yaw: 1, scale: 1.25, tone: 0.45 },
    { x: 24.5, z: -35, yaw: 2, scale: 1.4, tone: 0.7 },
    { x: 10.5, z: -39, yaw: 4, scale: 1.2, tone: 0.3 },
    { x: 27, z: -22, yaw: 0.4, scale: 1.3, tone: 0.55 },
    { x: 29.5, z: -9, yaw: 3, scale: 1.5, tone: 0.35 },
    { x: 27.5, z: 5, yaw: 5, scale: 1.2, tone: 0.62 },
    { x: -33, z: -12, yaw: 2.2, scale: 1.4, tone: 0.5 },
    { x: -31.5, z: 2, yaw: 0.9, scale: 1.25, tone: 0.3 },
    { x: -33, z: 11, yaw: 4.4, scale: 1.45, tone: 0.65 },
  ].map((tree) => ({ ...tree, lift: 0.25 }))
  group.add(
    createTrunks(ctx, bark, trees),
    plantTrees(ctx, near, leaves, trees, groundHeight),
    scatter(
      ctx,
      coconutPalm(ctx, 21),
      plantPatch("palm", 0.05),
      [
        { x: -5.2, z: 18.3, yaw: 1.9, scale: 0.92, tone: 0.5 },
        { x: 7.6, z: 18.4, yaw: 4.2, scale: 1.02, tone: 0.3 },
        { x: 24.3, z: 12.2, yaw: 0.8, scale: 1, tone: 0.7 },
        { x: -28.5, z: 9, yaw: 3.4, scale: 1.06, tone: 0.45 },
        { x: 25.2, z: -15, yaw: 5.4, scale: 0.96, tone: 0.6 },
        { x: -17, z: 34, yaw: 2.4, scale: 1, tone: 0.4 },
        { x: 24.4, z: 47, yaw: 5.9, scale: 1.05, tone: 0.55 },
      ],
      true,
      false,
      groundHeight
    ),
    scatter(
      ctx,
      bananaPlant(ctx, 9),
      plantPatch("banana", 0.12),
      [
        { x: 18.9, z: 11.6, yaw: 2, scale: 1.05, tone: 0.5 },
        { x: 17.2, z: 12.2, yaw: 4.6, scale: 0.86, tone: 0.75 },
        { x: -23.6, z: 11.2, yaw: 0.6, scale: 1.1, tone: 0.35 },
        { x: -24.4, z: -9.6, yaw: 3.1, scale: 1.15, tone: 0.6 },
        { x: 19.6, z: -12.6, yaw: 1.2, scale: 1, tone: 0.45 },
      ],
      true,
      true,
      groundHeight
    )
  )

  // Elephant grass as a living fence along the edges nobody mows.
  const rng = createRng(77)
  const hedge: Placement[] = []
  const run = (
    count: number,
    at: (t: number) => [number, number],
    size: [number, number]
  ) => {
    for (let i = 0; i < count; i++) {
      const [x, z] = at((i + rng() * 0.9) / count)
      hedge.push({
        x: x + (rng() - 0.5) * 0.9,
        z: z + (rng() - 0.5) * 0.9,
        yaw: rng() * 6.28,
        scale: lerp(size[0], size[1], rng()),
        tone: rng(),
      })
    }
  }
  const thick = lerp(0.6, 1, ctx.detail)
  run(
    Math.round(64 * thick),
    (t) => [EAST_FENCE + 1, lerp(12, -30, t)],
    [0.7, 1.4]
  )
  run(
    Math.round(42 * thick),
    (t) => [WEST_END - 1.2, lerp(13, -12, t)],
    [0.9, 1.6]
  )
  run(Math.round(36 * thick), (t) => [lerp(WEST_END, 2, t), -48.2], [1, 1.7])
  run(
    Math.round(16 * thick),
    (t) => [lerp(4.8, 5.4, t), lerp(-31.5, -46, t)],
    [0.8, 1.5]
  )
  const clump = forageClump(ctx, 34, 3)
  const hedgePatch = plantPatch("forage", 0.35)
  const half = Math.ceil(hedge.length / 3)
  for (let i = 0; i < hedge.length; i += half)
    group.add(
      scatter(
        ctx,
        clump,
        hedgePatch,
        hedge.slice(i, i + half),
        false,
        true,
        groundHeight
      )
    )
  return cullable(group)
}
