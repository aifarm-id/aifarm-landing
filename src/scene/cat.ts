import * as THREE from "three"

import { CAT_BONES, PAW } from "./cat-anatomy"
import { createCoat, createCoatUniforms } from "./cat-coat"
import type { SceneContext } from "./core"
import { clamp01, lerp, smoothstep } from "./math"

/**
 * An orange tabby of generous build. Its walk, trot and sit are worked out from
 * where each paw should be, so the paws don't skate; the belly follows on a spring.
 */

/** Sculpted units to metres. */
export const CAT_SCALE = 0.37

/** What the cat is doing; the behaviour code sets it, `pose` acts it out. */
export type CatPose = {
  /** Metres a second along its nose. */
  speed: number
  /** Radians a second, anticlockwise from above. */
  turning: number
  /** 0 on its feet, 1 sitting. */
  sit: number
  /** 0 relaxed, 1 straight up with a hook at the tip: a friendly cat. */
  tailUp: number
  /** Where it looks, from straight ahead. */
  lookYaw: number
  lookPitch: number
  /** 1 is eyes shut. */
  blink: number
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const ease = (t: number) => t * t * (3 - 2 * t)

type Point = { x: number; y: number }
const turned = (x: number, y: number, a: number): Point => ({
  x: x * Math.cos(a) - y * Math.sin(a),
  y: x * Math.sin(a) + y * Math.cos(a),
})

const boneAt = (name: string) => {
  const bone = CAT_BONES.find((one) => one.name === name)
  if (!bone) throw new Error(`No bone called ${name}`)
  return bone.at
}

/** Everything one leg needs: lengths and rest angles read off the skeleton. */
function planLeg(kind: "front" | "hind", side: "L" | "R") {
  const [hx, hy] = boneAt(`${kind}${side}1`)
  const [kx, ky] = boneAt(`${kind}${side}2`)
  const [wx, wy] = boneAt(`${kind}${side}3`)
  const [px, py] = PAW[kind]
  const hind = kind === "hind"
  return {
    names: [1, 2, 3].map((n) => `${kind}${side}${n}`),
    hind,
    /** Turning this way about the upright points the knee outwards. */
    side: side === "L" ? -1 : 1,
    body: boneAt(hind ? "pelvis" : "chest"),
    joint: { x: hx, y: hy },
    upper: Math.hypot(kx - hx, ky - hy),
    lower: Math.hypot(wx - kx, wy - ky),
    upperAngle: Math.atan2(ky - hy, kx - hx),
    lowerAngle: Math.atan2(wy - ky, wx - kx),
    foot: { x: px - wx, y: py - wy },
    /** Knees point forwards, elbows back. */
    bend: hind ? 1 : -1,
    /** Footfall order: left hind, left fore, right hind, right fore. */
    walk: { hindL: 0, frontL: 0.25, hindR: 0.5, frontR: 0.75 }[
      `${kind}${side}`
    ],
    /** Trotting moves diagonal pairs together. */
    trot: { hindL: 0, frontL: 0.5, hindR: 0.5, frontR: 1 }[`${kind}${side}`],
    stand: { x: px, y: py, foot: 0 },
    sit: hind
      ? { x: 0.15, y: 0.034, foot: 1.16 }
      : { x: 0.37, y: py, foot: 0.06 },
  }
}

const TAIL = {
  /** Height angles per segment, root to tip. */
  easy: [-0.4, -0.5, -0.32, 0, 0.36, 0.62, 0.8],
  up: [0.95, 1.3, 1.46, 1.52, 1.5, 1.2, 0.55],
  sit: [-0.52, -0.36, -0.02, 0, 0, 0, 0.04],
  /** Sitting, it wraps the tail around its feet. */
  wrap: [0.9, 1.5, 2.2, 2.75, 3.05, 3.3, 3.55],
}

/** The dark patch where it meets the ground, which shadow maps are too coarse for. */
function createContact(ctx: SceneContext) {
  const contact = new THREE.Mesh(
    ctx.bin.add(new THREE.PlaneGeometry(1, 1)),
    ctx.bin.add(
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
        vertexShader:
          "varying vec2 at; void main() { at = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
        fragmentShader:
          "varying vec2 at; void main() { float r = clamp(1.0 - length(at), 0.0, 1.0); gl_FragColor = vec4(0.0, 0.0, 0.0, r * r * (3.0 - 2.0 * r) * 0.62); }",
      })
    )
  )
  contact.rotation.x = -Math.PI / 2
  contact.position.y = 0.04
  return contact
}

/** The layers of the coat, drawn as copies of one body in a single call. */
function createFur(body: THREE.BufferGeometry, material: THREE.Material) {
  const layered = new THREE.InstancedBufferGeometry()
  for (const [name, attribute] of Object.entries(body.attributes))
    layered.setAttribute(name, attribute)
  layered.setIndex(body.index)
  layered.instanceCount = 1
  const fur = new THREE.SkinnedMesh(layered, material)
  fur.receiveShadow = true
  fur.visible = false
  return { fur, layered }
}

export type Cat = ReturnType<typeof createCat>

export function createCat(ctx: SceneContext, geometry: THREE.BufferGeometry) {
  const uniforms = createCoatUniforms(ctx)
  const mesh = new THREE.SkinnedMesh(geometry, createCoat(ctx, uniforms, false))
  const { fur, layered } = createFur(
    geometry.userData.caster as THREE.BufferGeometry,
    createCoat(ctx, uniforms, true)
  )
  ctx.bin.add(layered)
  const most = ctx.detail > 0.5 ? 12 : 8
  const bones = CAT_BONES.map((one) => {
    const bone = new THREE.Bone()
    bone.name = one.name
    bone.rotation.order = "YZX"
    return bone
  })
  CAT_BONES.forEach(({ parent, at }, i) => {
    const from = parent < 0 ? [0, 0, 0] : CAT_BONES[parent].at
    bones[i].position.set(at[0] - from[0], at[1] - from[1], at[2] - from[2])
    if (parent < 0) mesh.add(bones[i])
    else bones[parent].add(bones[i])
  })
  mesh.updateMatrixWorld(true)
  const skeleton = ctx.bin.add(new THREE.Skeleton(bones))
  mesh.bind(skeleton)
  fur.bind(skeleton, mesh.bindMatrix)
  mesh.castShadow = true
  mesh.receiveShadow = true
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(-0.1, 0.6, 0), 1.4)
  fur.boundingSphere = mesh.boundingSphere

  const contact = createContact(ctx)
  const group = new THREE.Group()
  group.add(mesh, fur, contact)
  group.scale.setScalar(CAT_SCALE)
  group.rotation.order = "YZX"

  const named = (name: string) =>
    bones[CAT_BONES.findIndex((b) => b.name === name)]
  const [pelvis, spine, chest, neck, head, belly, earL, earR] = [
    "pelvis",
    "spine",
    "chest",
    "neck",
    "head",
    "belly",
    "earL",
    "earR",
  ].map(named)
  const tail = TAIL.easy.map((_, i) => named(`tail${i}`))
  const legs = (["hind", "front"] as const).flatMap((kind) =>
    (["L", "R"] as const).map((side) => {
      const plan = planLeg(kind, side)
      return { ...plan, bones: plan.names.map(named) }
    })
  )

  let gait = 0
  let stepping = 0
  let trotting = 0
  /** How far the belly hangs off its place, sideways and up, and how fast. */
  const slack = { z: 0, y: 0, vz: 0, vy: 0 }
  const bellyAt = belly.position.clone()

  const rootTurn = new THREE.Quaternion()
  const parentTurn = new THREE.Quaternion()
  const wanted = new THREE.Quaternion()
  const angles = new THREE.Euler(0, 0, 0, "YZX")
  /** Points a bone by its angle to the body's own frame, whatever its parents do. */
  const aimBone = (bone: THREE.Bone, yaw: number, pitch: number) => {
    wanted.setFromEuler(angles.set(0, yaw, pitch))
    bone.quaternion.copy(parentTurn).invert().multiply(wanted)
    parentTurn.copy(wanted)
  }

  const pose = (state: CatPose, time: number, dt: number) => {
    const sit = ease(clamp01(state.sit))
    // Turning on the spot still takes steps.
    const pace = state.speed + Math.abs(state.turning) * 0.1
    const units = pace / CAT_SCALE
    const settle = Math.min(1, dt * 9)
    stepping += (smoothstep(0.02, 0.3, pace) * (1 - sit) - stepping) * settle
    trotting += (smoothstep(1, 1.5, pace) - trotting) * Math.min(1, dt * 4)
    const duty = lerp(0.63, 0.46, trotting)
    const reach =
      lerp(0.235, 0.31, trotting) * Math.min(1, 0.45 + 0.4 * units) * stepping
    if (reach > 0.01) gait = (gait + (units * duty * dt) / (2 * reach)) % 1
    const beat = gait * Math.PI * 2

    // Spine: a chain in the side plane, rising from rump to shoulder in a sit.
    const bob = Math.cos(beat * 2) * lerp(0.008, 0.024, trotting) * stepping
    const hips = {
      x: lerp(-0.36, -0.22, sit),
      // So heavy that it carries itself low.
      y: lerp(0.575 - 0.01 * stepping, 0.225, sit) + bob,
    }
    const pitch0 =
      0.72 * sit + Math.sin(beat * 2) * 0.012 * stepping * (1 - trotting)
    const pitch1 = pitch0 - 0.02 * sit
    const pitch2 = pitch1 - 0.5 * sit
    const curl = Math.max(-0.4, Math.min(0.4, state.turning * 0.14)) * (1 - sit)
    const sway = Math.sin(beat) * 0.055 * stepping
    pelvis.position.set(hips.x, hips.y, 0)
    pelvis.rotation.set(
      Math.sin(beat) * 0.06 * stepping,
      -curl * 0.5 + sway,
      pitch0
    )
    spine.rotation.set(0, curl * 0.75 - sway, pitch1 - pitch0)
    chest.rotation.set(0, curl * 0.75 - sway * 0.8, pitch2 - pitch1)

    // The belly swings after the hips and spreads when it has a floor to rest on.
    const swingTo = -Math.sin(beat) * 0.05 * stepping - state.turning * 0.012
    const bounceTo = -Math.cos(beat * 2) * 0.022 * stepping
    const tick = Math.min(dt, 0.033)
    slack.vz += ((swingTo - slack.z) * 170 - slack.vz * 7) * tick
    slack.vy += ((bounceTo - slack.y) * 230 - slack.vy * 8) * tick
    slack.z += slack.vz * tick
    slack.y += slack.vy * tick
    belly.position.set(
      bellyAt.x - 0.09 * sit,
      bellyAt.y + slack.y + 0.01 * sit,
      bellyAt.z + slack.z
    )
    belly.scale.set(1, 1 + 0.04 * sit, 1 + 0.18 * sit)

    const link = (a: readonly number[], b: readonly number[], angle: number) =>
      turned(b[0] - a[0], b[1] - a[1], angle)
    const [p0, p1, p2] = ["pelvis", "spine", "chest"].map(boneAt)
    const s1 = link(p0, p1, pitch0)
    const s2 = link(p1, p2, pitch1)
    const shoulders = { x: hips.x + s1.x + s2.x, y: hips.y + s1.y + s2.y }

    for (const leg of legs) {
      const tilt = leg.hind ? pitch0 : pitch2
      const base = leg.hind ? hips : shoulders
      const off = turned(
        leg.joint.x - leg.body[0],
        leg.joint.y - leg.body[1],
        tilt
      )
      const at = (gait + lerp(leg.walk, leg.trot, trotting) + 1) % 1
      let x: number
      let y = 0
      let foot: number
      if (at < duty) {
        const s = at / duty
        x = 1 - 2 * s
        foot = -0.55 * smoothstep(0.62, 1, s)
      } else {
        const q = (at - duty) / (1 - duty)
        x = -1 + 2 * ease(q)
        y = Math.sin(Math.PI * q) * lerp(0.075, 0.13, trotting)
        foot = lerp(-0.55, -1.05, smoothstep(0, 0.36, q))
        foot = lerp(foot, 0.2, smoothstep(0.36, 0.84, q))
        foot = lerp(foot, 0, smoothstep(0.84, 1, q))
      }
      const paw = {
        x: lerp(leg.stand.x, leg.sit.x, sit) + x * reach,
        y:
          lerp(leg.stand.y, leg.sit.y, sit) +
          y * stepping +
          (leg.hind ? Math.sin(Math.PI * sit) * 0.045 : 0),
      }
      const roll = lerp(leg.stand.foot, leg.sit.foot, sit) + foot * stepping

      const sole = turned(leg.foot.x, leg.foot.y, roll)
      const from = { x: base.x + off.x, y: base.y + off.y }
      const dx = paw.x - sole.x - from.x
      const dy = paw.y - sole.y - from.y
      const { upper, lower } = leg
      const away = Math.max(
        Math.abs(upper - lower) + 0.01,
        Math.min((upper + lower) * 0.997, Math.hypot(dx, dy))
      )
      const along = Math.atan2(dy, dx)
      const open = Math.acos(
        (upper * upper + away * away - lower * lower) / (2 * upper * away)
      )
      const first = along + leg.bend * open
      const second = Math.atan2(
        Math.sin(along) * away - Math.sin(first) * upper,
        Math.cos(along) * away - Math.cos(first) * upper
      )
      const a = first - leg.upperAngle
      const b = second - leg.lowerAngle
      // Thighs this round only fold outwards.
      const splay = leg.hind ? leg.side * 0.3 * sit : 0
      leg.bones[0].rotation.set(0, splay, wrap(a - tilt))
      leg.bones[1].rotation.set(0, 0, wrap(b - a))
      leg.bones[2].rotation.set(0, 0, wrap(roll - b))
    }

    // Head: steady while the body moves under it, turning ahead of the neck.
    rootTurn.setFromEuler(angles.set(0, curl, pitch2))
    parentTurn.copy(rootTurn)
    aimBone(
      neck,
      state.lookYaw * 0.42,
      0.06 + 0.2 * sit + state.lookPitch * 0.35
    )
    aimBone(head, state.lookYaw, state.lookPitch)
    const flick = (seed: number) =>
      Math.max(0, Math.sin(time * 0.83 + seed)) ** 40 * Math.sin(time * 38)
    earL.rotation.set(0.05 * state.lookYaw + flick(1) * 0.3, flick(1) * 0.2, 0)
    earR.rotation.set(0.05 * state.lookYaw - flick(4) * 0.3, flick(4) * 0.2, 0)

    // Tail: easy S while walking, up like a flag for friends, wrapped in a sit.
    parentTurn.setFromEuler(
      angles.set(pelvis.rotation.x, pelvis.rotation.y, pitch0)
    )
    tail.forEach((bone, i) => {
      const t = i / (tail.length - 1)
      const swing =
        Math.sin(time * 1.5 - t * 2.4) * 0.2 * t * (1 - sit * 0.75) -
        sway * 1.5 * t -
        curl * t
      const tip =
        Math.max(0, Math.sin(time * 0.62)) ** 6 *
        Math.max(0, t - 0.6) *
        (0.5 + 0.5 * Math.sin(time * 5)) *
        sit
      const lift = lerp(
        lerp(TAIL.easy[i], TAIL.up[i], ease(clamp01(state.tailUp))),
        TAIL.sit[i],
        // Down first, then round, so it never sweeps over the back.
        smoothstep(0, 0.6, sit)
      )
      aimBone(
        bone,
        TAIL.wrap[i] * smoothstep(0.35, 1, sit) + swing,
        -(lift + tip * 1.6)
      )
    })

    uniforms.uBlink.value = clamp01(state.blink)
    contact.position.x = lerp(-0.02, 0.04, sit)
    contact.scale.set(lerp(1.45, 1.15, sit), lerp(0.8, 1, sit), 1)
  }

  /** Grows as many layers of fur as can be told apart at this size. */
  const groom = (pixelsPerMetre: number) => {
    const layers = Math.min(most, Math.round(pixelsPerMetre * 0.026))
    fur.visible = layers > 1
    layered.instanceCount = Math.max(1, layers)
    uniforms.uLayers.value = Math.max(1, layers)
    uniforms.uFluff.value = fur.visible ? 1 : 0
  }

  return { group, pose, groom }
}
