import * as THREE from "three"

import {
  bakeNoise,
  Bin,
  cloneRig,
  createUniforms,
  DUSK,
  mixRig,
  MORNING,
  SUN_DIRECTION,
  type LightRig,
  type SceneContext,
} from "./core"
import { smoothstep } from "./math"
import { createReflectionBaker } from "./sky"

/**
 * The stage the farm stands on: a renderer, one sun, the morning and dusk light
 * rigs, and a governor that trades pixels for speed.
 */

export function readDevice() {
  const compact = window.matchMedia("(max-width: 767px)").matches
  const cores = navigator.hardwareConcurrency || 4
  return { compact, detail: compact ? 0.35 : cores <= 4 ? 0.6 : 1 }
}

export type StageOptions = {
  dark: boolean
  detail: number
  shadow: {
    size: number
    target: [number, number, number]
    distance: number
    /** left, right, top, bottom of the lit area, in metres */
    box: [number, number, number, number]
    far: number
  }
}

export type Stage = ReturnType<typeof createStage>

export function createStage(options: StageOptions) {
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: "high-performance",
  })
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.shadowMap.autoUpdate = false
  const canvas = renderer.domElement
  canvas.style.display = "block"

  const bin = new Bin()
  const noise = bin.add(bakeNoise(renderer))
  const uniforms = createUniforms(noise.texture)
  const ctx: SceneContext = {
    uniforms,
    bin,
    detail: options.detail,
  }

  const scene = new THREE.Scene()
  const hemisphere = new THREE.HemisphereLight()
  const sun = new THREE.DirectionalLight()
  sun.castShadow = true
  scene.add(hemisphere, sun, sun.target)

  const { size, target, distance, box, far } = options.shadow
  sun.shadow.mapSize.set(size, size)
  sun.shadow.bias = -0.0006
  sun.shadow.normalBias = 0.022
  sun.shadow.radius = 2.2
  const [left, right, top, bottom] = box
  Object.assign(sun.shadow.camera, { left, right, top, bottom, near: 1, far })
  sun.target.position.set(...target)
  sun.position
    .copy(sun.target.position)
    .addScaledVector(SUN_DIRECTION, distance)

  const reflections = createReflectionBaker(renderer, ctx)

  const rig = cloneRig(options.dark ? DUSK : MORNING)
  /** Eyes open up in the shade and close again in the sun. */
  let eyes = 1
  const apply = (r: LightRig) => {
    renderer.toneMappingExposure = r.exposure * eyes
    uniforms.uZenith.value.copy(r.zenith)
    uniforms.uMid.value.copy(r.mid)
    uniforms.uHorizon.value.copy(r.horizon)
    uniforms.uHorizonSun.value.copy(r.horizonSun)
    uniforms.uCloudLit.value.copy(r.cloudLit)
    uniforms.uCloudShade.value.copy(r.cloudShade)
    uniforms.uCloudAmount.value = r.cloudAmount
    uniforms.uSunColor.value.copy(r.sun).multiplyScalar(r.sunIntensity)
    uniforms.uHaze.value = r.hazeDensity
    uniforms.uNight.value = r.night
    uniforms.uLamp.value = r.lamp
    sun.color.copy(r.sun)
    sun.intensity = r.sunIntensity
    hemisphere.color.copy(r.skyFill)
    hemisphere.groundColor.copy(r.groundFill)
    hemisphere.intensity = r.fillIntensity
  }
  apply(rig)

  let from = cloneRig(rig)
  let to = options.dark ? DUSK : MORNING
  let t = 1
  const light = {
    /** Steel mirrors the sky, so it gets a fresh reflection when light changes. */
    metal: null as THREE.MeshStandardMaterial | null,
    get settled() {
      return t >= 1
    },
    /** How far the visitor is out of the daylight, from 0 to 1. */
    shade(amount: number) {
      uniforms.uIndoors.value = amount
      // The barn lamps already do this job after sunset.
      eyes = 1 + amount * (1.05 - 0.85 * rig.night)
      renderer.toneMappingExposure = rig.exposure * eyes
    },
    reflect() {
      if (light.metal) light.metal.envMap = reflections.bake()
    },
    setDark(dark: boolean) {
      const next = dark ? DUSK : MORNING
      if (next === to) return false
      from = cloneRig(rig)
      to = next
      t = 0
      return true
    },
    tick(dt: number) {
      if (t >= 1) return
      t = Math.min(1, t + dt / 1.1)
      mixRig(rig, from, to, smoothstep(0, 1, t))
      apply(rig)
      if (t === 1) light.reflect()
    },
  }

  let disposed = false
  return {
    renderer,
    canvas,
    scene,
    ctx,
    sun,
    light,
    get disposed() {
      return disposed
    },
    dispose() {
      if (disposed) return
      disposed = true
      reflections.dispose()
      bin.dispose()
      sun.shadow.dispose()
      renderer.dispose()
      canvas.remove()
    },
  }
}

/** Lets the browser breathe between build steps; true when it should stop. */
export function createStepper(signal: AbortSignal) {
  return async () => {
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
    return signal.aborted
  }
}

/** A steady 60 Hz frame takes 16.7 ms; past this, some are being missed. */
const SLOW = 19.5
const FLOOR = 0.5

/**
 * Resolution governor. Watches how evenly frames arrive and trades pixels for
 * smoothness, then buys them back while there is room. `struggling` runs when
 * even the lowest resolution is too slow.
 */
export function createGovernor(options: {
  renderer: THREE.WebGLRenderer
  draw: () => void
  resize: () => void
  struggling: () => void
  /** Resolution to begin at, from 0.5 to 1. */
  start: number
}) {
  const gl = options.renderer.getContext()
  const probe = new Uint8Array(4)
  const flush = () =>
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, probe)
  /** One fully finished frame: tells a slow GPU from a slow display. */
  const cost = () => {
    flush()
    const start = performance.now()
    options.draw()
    flush()
    return performance.now() - start
  }

  let last = 0
  let frames = 0
  let total = 0
  let calm = 0
  let skip = 2
  /** Known to be too much for this machine; tried again after a while. */
  let ceiling = 1.01
  let patience = 0
  const change = (quality: number) => {
    governor.quality = quality
    options.resize()
    calm = 0
    skip = 1
  }
  const governor = {
    quality: Math.min(1, Math.max(FLOOR, options.start)),
    /** Call after a pause, so the gap doesn't count as a slow frame. */
    rest() {
      last = 0
      frames = 0
      total = 0
    },
    tick(now: number) {
      if (last) {
        frames++
        total += now - last
      }
      last = now
      if (total < 900) return
      const mean = total / frames
      frames = 0
      total = 0
      if (skip > 0) {
        skip--
        return
      }
      const { quality } = governor
      if (mean > SLOW) {
        // A 30 Hz display or a battery saver is slow without being busy.
        if (cost() < mean * 0.6) return
        if (quality <= FLOOR) options.struggling()
        else {
          ceiling = quality
          patience = 25
          change(Math.max(FLOOR, quality * Math.max(0.75, 17 / mean)))
        }
        return
      }
      if (patience > 0 && --patience === 0) ceiling = 1.01
      if (++calm < 3 || quality >= 1) return
      const next = Math.min(1, quality * 1.12)
      if (next < ceiling) change(next)
    },
  }
  return governor
}
