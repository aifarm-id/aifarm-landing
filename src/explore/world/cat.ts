import * as THREE from "three"

import { sculptAnimals } from "@/scene/animals"
import { CAT_SCALE, createCat, type CatPose } from "@/scene/cat"
import type { SceneContext } from "@/scene/core"
import { barnToWorld, fieldMask } from "@/scene/layout"
import { createPathfinder, type Spot } from "./paths"
import {
  footing,
  groundZone,
  isBlocked,
  keepInside,
  type Obstacle,
} from "./site"

const WALK = 0.62
const TROT = 1.9
/** Room it keeps from posts, walls and hooves. */
const BODY = 0.17

/** Its first stroll: between the goats, out to where visitors arrive. */
const ENTRANCE: Spot[] = [
  { x: 2.66, z: -8.4 },
  { x: 2.62, z: -7.3 },
  { x: 2.2, z: -6.55 },
]
/** Corners of the farm it likes to check on. */
const HAUNTS: Spot[] = [
  { x: 1.2, z: -6 },
  { x: 7, z: -17.6 },
  { x: 11, z: -19.4 },
  { x: 8.6, z: -5.6 },
  { x: 1, z: 3 },
  { x: -9.5, z: -2.6 },
  { x: 1, z: 11.6 },
  { x: 1.5, z: 15.8 },
  { x: 3, z: -13.4 },
  // Up the ramp, where the mice are.
  ...[-3.6, 0.6, 4.4].map((along) => {
    const [x, z] = barnToWorld(along, -0.1)
    return { x, z }
  }),
]

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const clamp = (v: number, most: number) => Math.max(-most, Math.min(most, v))
const between = (a: number, b: number) => a + Math.random() * (b - a)

export type FarmCat = NonNullable<Awaited<ReturnType<typeof createFarmCat>>>

/** Oyen, who has no ear tag and goes where it likes. */
export async function createFarmCat(
  ctx: SceneContext,
  options: {
    calm: boolean
    /** Shared with the visitor, so it fills up as the farm is built. */
    obstacles: Obstacle[]
  },
  signal: AbortSignal
) {
  const { calm, obstacles } = options
  const { cat: geometry } = await sculptAnimals(
    ctx.bin,
    { cat: { species: "cat", cell: ctx.detail > 0.5 ? 0.0125 : 0.0165 } },
    signal
  )
  if (signal.aborted) return null
  const { group, pose, groom } = createCat(ctx, geometry)

  const rest = ENTRANCE[ENTRANCE.length - 1]
  const at: Spot = calm ? { ...rest } : { x: 2.85, z: -10.2 }
  /** 0 faces east, growing anticlockwise from above. */
  let heading = calm ? -2.2 : -Math.PI / 2
  const route: Spot[] = calm ? [] : [...ENTRANCE]
  let pace = WALK
  let sitting = calm
  let restFor = calm ? Infinity : 0
  /** Heading over to the visitor, by itself or because it was called. */
  let visiting = !calm
  /** Turning to face the visitor before it sits down. */
  let greeting = false
  let shy = 25
  let still = 0
  let gazeFor = 0
  let blinkIn = 3
  const gaze = { yaw: 0, pitch: 0 }
  const state: CatPose = {
    speed: 0,
    turning: 0,
    sit: calm ? 1 : 0,
    tailUp: 0,
    lookYaw: 0,
    lookPitch: 0,
    blink: 0,
  }
  const eye = new THREE.Vector3()
  const lastEye = new THREE.Vector3()
  /** Which way the visitor looks, and how much of it they see. */
  const view = { yaw: 0, pitch: 0, half: 0.45, aspect: 1.6 }

  const free = (x: number, z: number) => {
    const [ix, iz] = keepInside(x, z)
    if (Math.abs(ix - x) + Math.abs(iz - z) > 0.01) return false
    return fieldMask(x, z) < 0.15 && !isBlocked(obstacles, x, z, BODY)
  }
  const paths = createPathfinder(free)
  /** A straight line it can walk; how well trodden it is, or null. */
  const survey = (to: Spot) => {
    const length = Math.hypot(to.x - at.x, to.z - at.z)
    const steps = Math.ceil(length / 0.16)
    let trodden = 0
    for (let i = 1; i <= steps; i++) {
      const x = at.x + ((to.x - at.x) * i) / steps
      const z = at.z + ((to.z - at.z) * i) / steps
      // It may already be brushing something; only what lies ahead counts.
      if (!free(x, z) && !(i < 3 && steps > 3)) return null
      const [, track, yard] = groundZone(x, z)
      trodden += Math.max(track, yard) / steps
    }
    return trodden
  }
  const wander = (towards: Spot, avoid?: Spot): Spot | null => {
    let best: Spot | null = null
    let bestScore = -Infinity
    for (let i = 0; i < 28; i++) {
      const a = between(-Math.PI, Math.PI)
      const reach = between(1.4, 7.5)
      const to = {
        x: at.x + Math.cos(a) * reach,
        z: at.z + Math.sin(a) * reach,
      }
      const trodden = survey(to)
      if (trodden === null) continue
      const gap = Math.hypot(to.x - towards.x, to.z - towards.z)
      let score = trodden * 1.3 - gap * 0.3 + Math.random() * 0.8
      if (avoid) score += Math.hypot(to.x - avoid.x, to.z - avoid.z) * 0.6
      if (score > bestScore) {
        bestScore = score
        best = to
      }
    }
    return best
  }

  let haunt = HAUNTS[0]
  /**
   * The best place to sit in front of the visitor: on the ground they can see,
   * clear of the cards along the bottom, with nothing standing in between.
   */
  const meetingPlace = (): Spot | null => {
    const spots: (Spot & { cost: number })[] = []
    // Cards cover the lower half of an upright phone.
    const lowest = view.aspect < 0.8 ? 0.52 : 0.72
    for (let out = 1.7; out < 6; out += 0.36)
      for (let turn = -0.9; turn < 0.95; turn += 0.15) {
        const x = eye.x + Math.sin(view.yaw + turn) * out
        const z = eye.z - Math.cos(view.yaw + turn) * out
        if (!free(x, z)) continue
        // From the middle of the picture (0) to its edges (1).
        const down =
          Math.tan(Math.min(1.4, Math.atan2(1.5, out) + view.pitch)) /
          Math.tan(view.half)
        const across = Math.tan(turn) / Math.tan(view.half) / view.aspect
        const cost =
          Math.abs(down - 0.5) +
          Math.max(0, down - lowest) * 8 +
          Math.abs(across - 0.1) * 0.6 +
          Math.max(0, Math.abs(across) - 0.8) * 8 +
          Math.max(0, -across - 0.25) * 2
        spots.push({ x, z, cost })
      }
    spots.sort((a, b) => a.cost - b.cost)
    return spots.find((one) => paths.clear(eye, one)) ?? spots[0] ?? null
  }

  const settle = (seconds: number, sit: boolean) => {
    route.length = 0
    sitting = sit
    restFor = seconds
  }
  const setOff = (to: Spot | Spot[], speed: number) => {
    route.length = 0
    route.push(...[to].flat())
    greeting = false
    pace = speed
    sitting = false
  }

  const decide = () => {
    const away = Math.hypot(eye.x - at.x, eye.z - at.z)
    if (visiting) {
      const spot = meetingPlace()
      const gap = spot ? Math.hypot(spot.x - at.x, spot.z - at.z) : 0
      const way = spot && gap > 0.5 ? paths.find(at, spot) : null
      if (way) return setOff(way, gap > 4 ? TROT : WALK * 1.3)
      visiting = false
      greeting = true
      shy = 45
      return settle(between(10, 16), true)
    }
    if (
      Math.hypot(haunt.x - at.x, haunt.z - at.z) < 2.6 ||
      Math.random() < 0.08
    )
      haunt = HAUNTS[Math.floor(Math.random() * HAUNTS.length)]
    if (Math.random() < 0.25) {
      const way = paths.find(at, haunt)
      if (way) return setOff(way, WALK)
    }
    // It likes to be seen, so half its strolls cross the visitor's view.
    const company = Math.random() < (away > 11 ? 0.75 : 0.5)
    const ahead = view.yaw + between(-0.5, 0.5)
    const to = wander(
      company
        ? { x: eye.x + Math.sin(ahead) * 5.5, z: eye.z - Math.cos(ahead) * 5.5 }
        : haunt
    )
    if (to) setOff(to, away > 16 || Math.random() < 0.15 ? TROT : WALK)
    else settle(2, false)
  }

  const look = (dt: number, away: number, time: number) => {
    gazeFor -= dt
    const height = group.position.y + (0.87 + 0.1 * state.sit) * CAT_SCALE
    const toYou = wrap(Math.atan2(-(eye.z - at.z), eye.x - at.x) - heading)
    const noticed = away < 7 && Math.abs(toYou) < 2
    if (noticed && (visiting || state.sit > 0.4 || away < 3)) {
      gaze.yaw = clamp(toYou, 1.15)
      gaze.pitch = clamp(Math.atan2(eye.y - height, away), 0.72)
      // Now and then something in the grass is more interesting.
      if (gazeFor < -7) gazeFor = between(1, 2.4)
      if (gazeFor > 0) {
        gaze.yaw = clamp(Math.sin(time * 0.7) * 1.4, 1)
        gaze.pitch = -0.18
      }
    } else if (gazeFor <= 0) {
      gazeFor = between(1.2, 4)
      gaze.yaw = route.length ? between(-0.35, 0.35) : between(-0.95, 0.95)
      gaze.pitch = between(-0.3, 0.12)
    }
    const follow = 1 - Math.exp(-dt * 4.5)
    state.lookYaw += (gaze.yaw - state.lookYaw) * follow
    state.lookPitch += (gaze.pitch - state.lookPitch) * follow

    // Blinks are quick; the slow one, saved for company, is how cats smile.
    blinkIn -= dt
    const slow = noticed && state.sit > 0.8
    const length = slow ? 1.7 : 0.16
    if (blinkIn < -length) blinkIn = slow ? between(4, 7) : between(2, 6)
    state.blink = blinkIn < 0 ? Math.sin((-blinkIn / length) * Math.PI) : 0
  }

  const stand = () => {
    const y = footing(at.x, at.z)
    const [fx, fz] = [Math.cos(heading) * 0.16, -Math.sin(heading) * 0.16]
    const slope = footing(at.x + fx, at.z + fz) - footing(at.x - fx, at.z - fz)
    group.position.set(at.x, y, at.z)
    group.rotation.set(0, heading, Math.atan2(slope, 0.32))
  }

  stand()
  pose(state, 0, 0.016)
  const middle = new THREE.Vector3()
  const nearest = new THREE.Vector3()

  return {
    group,
    /** `sharpness` is the height of the picture in real pixels. */
    update(
      time: number,
      dt: number,
      camera: THREE.PerspectiveCamera,
      sharpness: number
    ) {
      eye.copy(camera.position)
      camera.getWorldDirection(middle)
      view.yaw = Math.atan2(middle.x, -middle.z)
      view.pitch = Math.asin(middle.y)
      view.half = THREE.MathUtils.degToRad(camera.fov / 2)
      view.aspect = camera.aspect
      const away = Math.hypot(eye.x - at.x, eye.z - at.z)
      const moved = Math.hypot(eye.x - lastEye.x, eye.z - lastEye.z)
      still = moved < 0.4 * dt ? still + dt : 0
      lastEye.copy(eye)
      shy -= dt

      if (away < 0.8 && eye.y - group.position.y < 2.2 && !calm) {
        // Nearly trodden on: get out from under those feet.
        if (!route.length || pace !== TROT) {
          const to = wander(haunt, { x: eye.x, z: eye.z })
          if (to) setOff(to, TROT)
          visiting = false
          shy = 12
        }
      } else if (!route.length) {
        restFor -= dt
        if (!visiting && shy < 0 && still > 3 && away > 3.2 && away < 12)
          visiting = !calm
        if (restFor <= 0 || (visiting && restFor < Infinity && shy < 0))
          decide()
      }

      const target = route[0]
      let speed = 0
      let turning = 0
      // It gets up before it goes anywhere.
      if (target && state.sit < 0.12) {
        const dx = target.x - at.x
        const dz = target.z - at.z
        const left = Math.hypot(dx, dz)
        const off = wrap(Math.atan2(-dz, dx) - heading)
        turning = clamp(off * 4.5, pace > 1 ? 4.4 : 2.7)
        const last = route.length === 1
        speed =
          pace *
          Math.max(0.12, Math.cos(clamp(off * 1.15, 1.5))) *
          (last ? Math.min(1, 0.22 + left / (pace * 0.7)) : 1)
        if (left < (last ? 0.07 : 0.3)) {
          route.shift()
          if (!route.length) {
            if (visiting && away < 8) {
              visiting = false
              greeting = true
              shy = 45
              settle(between(10, 16), true)
            } else if (Math.random() < 0.55) settle(between(6, 14), true)
            else settle(between(0.4, 2.2), false)
          }
        }
      }
      if (greeting && !target) {
        const off = wrap(Math.atan2(-(eye.z - at.z), eye.x - at.x) - heading)
        turning = clamp(off * 3.5, 2.3)
        if (Math.abs(off) < 0.3) greeting = false
      }
      const quicken = 1 - Math.exp(-dt * 6)
      state.speed += (speed - state.speed) * quicken
      state.turning += (turning - state.turning) * (1 - Math.exp(-dt * 9))
      if (!target && state.speed < 0.02) state.speed = 0
      heading = wrap(heading + state.turning * dt)
      at.x += Math.cos(heading) * state.speed * dt
      at.z -= Math.sin(heading) * state.speed * dt

      const down = sitting && !target && !greeting && state.speed < 0.08
      state.sit = Math.min(1, Math.max(0, state.sit + (down ? dt : -dt * 1.5)))
      const flag = visiting || (away < 3 && state.sit < 0.5) ? 1 : 0
      state.tailUp += (flag - state.tailUp) * (1 - Math.exp(-dt * 2.2))
      look(dt, away, time)
      groom(sharpness / (2 * Math.tan(view.half) * Math.max(0.4, away)))
      stand()
      if (away < 60) pose(state, time, dt)
    },
    /** Comes over, eventually: it is a cat, but it likes company. */
    call() {
      if (calm) return
      visiting = true
      shy = 0
      restFor = Math.min(restFor, 0.35)
      if (route.length) route.length = 0
    },
    /** How far along the ray it is, or Infinity. */
    pick(ray: THREE.Ray) {
      middle.copy(group.position)
      middle.y += 0.2
      ray.closestPointToPoint(middle, nearest)
      const away = ray.origin.distanceTo(middle)
      // A small animal, so allow a wider miss when it is far off.
      const near = 0.24 + away * 0.012
      return nearest.distanceTo(middle) < near && away < 22 ? away : Infinity
    },
  }
}
