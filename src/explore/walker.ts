import * as THREE from "three"

import { BARN, barnToWorld, STALLS, worldToBarn } from "@/scene/layout"
import { clamp01, lerp, smoothstep } from "@/scene/math"
import type { Stop } from "./stops"
import {
  footing,
  isIndoors,
  keepInside,
  OBSTACLES,
  type Obstacle,
} from "./world/site"

const EYE = 1.62
const BODY = 0.3
const WALK = 2.5
const RUN = 5.6
const PITCH_LIMIT = 1.15

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)

type Flight = {
  t: number
  duration: number
  path: THREE.Curve<THREE.Vector3>
  /** Set on winding paths, where the eyes follow the way ahead. */
  heading: number | null
  yaw: [number, number]
  pitch: [number, number]
  lens: number
  arc: number
}

const headingOf = (way: THREE.Vector3) => Math.atan2(way.x, -way.z)

/** Corners between two places when one of them is inside the barn. */
function throughDoor(from: THREE.Vector3, to: THREE.Vector3) {
  const inside = isIndoors(from.x, from.z)
  if (inside === isIndoors(to.x, to.z)) return []
  const outer = inside ? to : from
  const [lx, lz] = worldToBarn(outer.x, outer.z)
  const door = -BARN.length / 2
  const foot = door - STALLS.ramp
  const corners: [number, number][] = [[door + 0.3, 0]]
  const onRamp = lx > foot - 0.9 && Math.abs(lz) < STALLS.aisle
  if (!onRamp) corners.push([foot - 0.6, 0.1])
  if (!onRamp && lz > 2.5) corners.push([foot + 0.2, 4])
  const way = corners.map(([x, z]) => {
    const [wx, wz] = barnToWorld(x, z)
    return new THREE.Vector3(wx, footing(wx, wz) + EYE, wz)
  })
  return inside ? way : way.reverse()
}

/**
 * The visitor: where they stand, where they look, and what stops them.
 * Yaw 0 faces north (-Z) and grows clockwise, towards the barn.
 */
export function createWalker(options: { calm: boolean }) {
  const obstacles: Obstacle[] = [...OBSTACLES]
  const position = { x: 0, z: 0 }
  const velocity = { x: 0, z: 0 }
  let yaw = 0
  let pitch = 0
  let turnYaw = 0
  let turnPitch = 0
  /** Extra height over the ground; walking always settles it back to zero. */
  let lift = 0
  let ground = footing(0, 0)
  let zoom = 1
  let zoomTo = 1
  let target: { x: number; z: number; stuck: number } | null = null
  let flight: Flight | null = null
  const spot = new THREE.Vector3()

  /** Pushes the visitor out of anything solid, sliding along its edge. */
  const settle = () => {
    for (let pass = 0; pass < 3; pass++) {
      for (const o of obstacles) {
        const dx = position.x - o.x
        const dz = position.z - o.z
        if ("r" in o) {
          const d = Math.hypot(dx, dz)
          const reach = o.r + BODY
          if (d >= reach) continue
          const push = d > 1e-4 ? reach / d : 0
          position.x = o.x + (push ? dx * push : reach)
          position.z = o.z + (push ? dz * push : 0)
          continue
        }
        const c = Math.cos(o.yaw)
        const s = Math.sin(o.yaw)
        const lx = dx * c - dz * s
        const lz = dx * s + dz * c
        const ox = o.hx + BODY - Math.abs(lx)
        const oz = o.hz + BODY - Math.abs(lz)
        if (ox <= 0 || oz <= 0) continue
        let nx = lx
        let nz = lz
        if (ox < oz) nx = (Math.sign(lx) || 1) * (o.hx + BODY)
        else nz = (Math.sign(lz) || 1) * (o.hz + BODY)
        position.x = o.x + nx * c + nz * s
        position.z = o.z - nx * s + nz * c
      }
      const [x, z] = keepInside(position.x, position.z)
      position.x = x
      position.z = z
    }
  }

  const walker = {
    obstacles,
    position,
    get yaw() {
      return yaw
    },
    get flying() {
      return flight !== null
    },
    get target() {
      return target
    },
    /** Drops the visitor somewhere at once. */
    place(
      x: number,
      z: number,
      height: number,
      facing: number,
      tilt: number,
      lens = 1
    ) {
      flight = null
      target = null
      position.x = x
      position.z = z
      ground = footing(x, z)
      lift = height - EYE
      yaw = turnYaw = facing
      pitch = turnPitch = tilt
      zoom = lens
      zoomTo = 1
      velocity.x = velocity.z = 0
    },
    look(dx: number, dy: number) {
      if (flight) return
      turnYaw += dx
      turnPitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, turnPitch + dy))
    },
    zoomBy(factor: number) {
      zoomTo = Math.max(0.42, Math.min(1, zoomTo * factor))
    },
    walkTo(x: number, z: number) {
      if (flight) return
      const [tx, tz] = keepInside(x, z)
      target = { x: tx, z: tz, stuck: 0 }
    },
    /** Glides to a stop, or simply appears there when motion is unwelcome. */
    visit(stop: Stop, duration?: number) {
      const [x, z] = stop.stand
      const [lx, lh, lz] = stop.look
      const eye = footing(x, z) + EYE
      const facing = Math.atan2(lx - x, -(lz - z))
      const tilt = Math.atan2(
        footing(lx, lz) + lh - eye,
        Math.hypot(lx - x, lz - z)
      )
      target = null
      zoomTo = 1
      velocity.x = velocity.z = 0
      if (options.calm) {
        walker.place(x, z, EYE, facing, tilt)
        return
      }
      const from = new THREE.Vector3(
        position.x,
        ground + EYE + lift,
        position.z
      )
      const to = new THREE.Vector3(x, eye, z)
      const corners = throughDoor(from, to)
      if (corners.length) {
        const path = new THREE.CatmullRomCurve3(
          [from, ...corners, to],
          false,
          "centripetal"
        )
        // Which way the last stretch leads, counting every turn on the way.
        const tangent = new THREE.Vector3()
        let last = yaw
        for (let i = 0; i <= 40; i++)
          last += wrap(headingOf(path.getTangentAt(i / 40, tangent)) - last)
        const length = path.getLength()
        flight = {
          t: 0,
          duration: Math.max(1.4, Math.min(3.6, 0.9 + length * 0.105)),
          path,
          heading: yaw,
          yaw: [yaw, last + wrap(facing - last)],
          pitch: [pitch, tilt],
          lens: zoom,
          arc: 0,
        }
        return
      }
      const away = Math.hypot(x - position.x, z - position.z)
      const indoors = isIndoors(x, z)
      // Glide over the barn rather than through it.
      let crosses = false
      for (let i = 1; i < 12 && !indoors; i++) {
        const px = lerp(position.x, x, i / 12)
        const pz = lerp(position.z, z, i / 12)
        if (Math.hypot(px - BARN.x, (pz - BARN.z) * 1.6) < BARN.length / 2 + 1)
          crosses = true
      }
      flight = {
        t: 0,
        duration: duration ?? Math.max(1, Math.min(3.1, 0.7 + away * 0.09)),
        path: new THREE.LineCurve3(from, to),
        heading: null,
        yaw: [yaw, yaw + wrap(facing - yaw)],
        pitch: [pitch, tilt],
        lens: zoom,
        arc: indoors ? 0 : crosses ? 6.5 : Math.min(2.6, away * 0.11),
      }
    },
    update(
      dt: number,
      input: { x: number; z: number; turn: number; fast: boolean },
      camera: THREE.PerspectiveCamera,
      lens: number
    ) {
      if (flight) {
        flight.t = Math.min(1, flight.t + dt / flight.duration)
        const k = ease(flight.t)
        flight.path.getPointAt(k, spot)
        position.x = spot.x
        position.z = spot.z
        ground = footing(position.x, position.z)
        const y = spot.y + Math.sin(Math.PI * k) * flight.arc
        lift = y - ground - EYE
        if (flight.heading === null) yaw = lerp(flight.yaw[0], flight.yaw[1], k)
        else {
          const ahead = headingOf(flight.path.getTangentAt(k, spot))
          flight.heading += wrap(ahead - flight.heading)
          yaw = lerp(flight.yaw[0], flight.heading, smoothstep(0, 0.3, k))
          yaw = lerp(yaw, flight.yaw[1], smoothstep(0.74, 1, k))
        }
        turnYaw = yaw
        pitch = turnPitch =
          lerp(flight.pitch[0], flight.pitch[1], k) -
          Math.sin(Math.PI * k) * flight.arc * 0.035
        zoom = lerp(flight.lens, 1, k)
        if (flight.t === 1) {
          flight = null
          lift = 0
          yaw = turnYaw = wrap(yaw)
        }
      } else {
        turnYaw += input.turn * dt * 1.7
        const smooth = 1 - Math.exp(-dt * 16)
        yaw += (turnYaw - yaw) * smooth
        pitch += (turnPitch - pitch) * smooth
        zoom += (zoomTo - zoom) * (1 - Math.exp(-dt * 9))

        const push = Math.min(1, Math.hypot(input.x, input.z))
        let wantX = 0
        let wantZ = 0
        if (push > 0.02) {
          target = null
          const speed = (input.fast ? RUN : WALK) * push
          const n = Math.hypot(input.x, input.z)
          const [fx, fz] = [Math.sin(yaw), -Math.cos(yaw)]
          wantX = ((fx * input.z - fz * input.x) / n) * speed
          wantZ = ((fz * input.z + fx * input.x) / n) * speed
        } else if (target) {
          const dx = target.x - position.x
          const dz = target.z - position.z
          const d = Math.hypot(dx, dz)
          if (d < 0.12 || target.stuck > 0.45) target = null
          else {
            const speed = Math.min(d * 3 + 0.4, d > 9 ? RUN * 0.8 : WALK * 1.25)
            wantX = (dx / d) * speed
            wantZ = (dz / d) * speed
          }
        }
        const grip = 1 - Math.exp(-dt * 9)
        velocity.x += (wantX - velocity.x) * grip
        velocity.z += (wantZ - velocity.z) * grip
        const bx = position.x
        const bz = position.z
        position.x += velocity.x * dt
        position.z += velocity.z * dt
        if (Math.abs(velocity.x) + Math.abs(velocity.z) > 1e-3) settle()
        if (target) {
          const moved = Math.hypot(position.x - bx, position.z - bz)
          const meant = Math.hypot(velocity.x, velocity.z) * dt
          if (moved < meant * 0.35) target.stuck += dt
        }
        ground += (footing(position.x, position.z) - ground) * clamp01(dt * 12)
        lift *= Math.exp(-dt * 3.2)
      }
      camera.position.set(position.x, ground + EYE + lift, position.z)
      camera.rotation.set(pitch, -yaw, 0, "YXZ")
      const fov = lens * zoom
      if (Math.abs(camera.fov - fov) > 0.01) {
        camera.fov = fov
        camera.updateProjectionMatrix()
      }
    },
  }
  return walker
}

/** Where a ray meets the ground or the barn floor, or null if it never does. */
export function hitGround(ray: THREE.Ray, reach = 40): THREE.Vector3 | null {
  const p = new THREE.Vector3()
  let before = 0
  for (let t = 0.5; t < reach; t += 0.15 + t * 0.03) {
    ray.at(t, p)
    if (p.y > footing(p.x, p.z)) {
      before = t
      continue
    }
    let a = before
    let b = t
    for (let i = 0; i < 10; i++) {
      const m = (a + b) / 2
      ray.at(m, p)
      if (p.y > footing(p.x, p.z)) a = m
      else b = m
    }
    return p.setY(footing(p.x, p.z))
  }
  return null
}
