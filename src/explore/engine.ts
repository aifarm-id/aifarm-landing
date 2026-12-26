import * as THREE from "three"

import { createBarn, createFarmyard } from "@/scene/barn"
import { BARN, terrainHeight, worldToBarn } from "@/scene/layout"
import { createAmbientLife } from "@/scene/life"
import { smoothstep } from "@/scene/math"
import { bakeClouds, createSkyDome, createVolcano } from "@/scene/sky"
import {
  createGovernor,
  createStage,
  createStepper,
  readDevice,
} from "@/scene/stage"
import { createStalls, type StallWords } from "@/scene/stalls"
import { STOPS, type AnimalRecord, type StopId } from "./stops"
import { createWalker, hitGround } from "./walker"
import { createCrops } from "./world/crops"
import { createGreenery, cullable } from "./world/greenery"
import { createSiteTerrain, paintSite } from "./world/ground"
import { createFarmCat } from "./world/cat"
import { createHerd, MILK_LOG } from "./world/herd"
import { createMeadow } from "./world/meadow"
import { aisleSpot, footing, groundHeight, isIndoors } from "./world/site"
import { createPaddies, createYard } from "./world/yard"

export type FarmWalk = {
  setDark: (dark: boolean) => void
  /** Repaints the signs inside the barn. */
  setSigns: (words: StallWords) => void
  visit: (id: StopId) => void
  /** Asks the cat to come over. */
  callCat: () => void
  /** Thumb stick, each axis from -1 to 1; y points forward. */
  setStick: (x: number, y: number) => void
  dispose: () => void
}

type Options = {
  host: HTMLElement
  /** Floating labels, positioned over their stop on every frame. */
  markers: Map<StopId, HTMLElement>
  dark: boolean
  signs: StallWords
  /** Skip glides and soften the wind for people who prefer less motion. */
  calm: boolean
  /** Start at this stop instead of gliding in from the landing page's view. */
  start: StopId | null
  onProgress: (done: number) => void
  onReady: () => void
  onStop: (id: StopId | null) => void
  onRecord: (record: AnimalRecord) => void
  onCat: () => void
  /** The visitor has worked out the controls. */
  onMoved: () => void
}

const MOVES: Record<string, [x: number, z: number, turn: number]> = {
  KeyW: [0, 1, 0],
  ArrowUp: [0, 1, 0],
  KeyS: [0, -1, 0],
  ArrowDown: [0, -1, 0],
  KeyA: [-1, 0, 0],
  KeyD: [1, 0, 0],
  KeyQ: [0, 0, -1],
  ArrowLeft: [0, 0, -1],
  KeyE: [0, 0, 1],
  ArrowRight: [0, 0, 1],
}

/** Vertical lens angle: natural on desktops, taller on upright phones. */
function lensFor(aspect: number) {
  if (aspect < 1) return Math.min(72, 56 + (1 - aspect) * 26)
  const widest = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(50)) / aspect)
  return Math.min(56, THREE.MathUtils.radToDeg(widest))
}

export async function createFarmWalk(
  options: Options,
  signal: AbortSignal
): Promise<FarmWalk | null> {
  const { host, markers } = options
  const { compact, detail } = readDevice()
  // The signs are painted with the site's own typeface.
  await document.fonts?.load("600 76px 'Inter Variable'").catch(() => [])
  if (signal.aborted) return null
  const stage = createStage({
    dark: options.dark,
    detail,
    shadow: {
      size: compact ? 2048 : 4096,
      target: [-1.5, 0, -14],
      distance: 90,
      box: [-37, 37, 27, -27],
      far: 190,
    },
  })
  const { renderer, canvas, scene, ctx, light, sun } = stage
  sun.shadow.normalBias = 0.035
  ctx.uniforms.uWind.value = options.calm ? 0.35 : 1
  const camera = new THREE.PerspectiveCamera(56, 1, 0.14, 1400)
  const step = createStepper(signal)

  let done = 0
  const advance = async () => {
    options.onProgress(++done / 12)
    return await step()
  }
  const quit = () => {
    stage.dispose()
    return null
  }

  const walker = createWalker({ calm: options.calm })
  const herdReady = createHerd(ctx, { calm: options.calm }, signal)
  const catReady = createFarmCat(
    ctx,
    { calm: options.calm, obstacles: walker.obstacles },
    signal
  )
  const clouds = bakeClouds(renderer, ctx)
  scene.add(createSkyDome(ctx, clouds.texture), createVolcano(ctx))
  if (await advance()) return quit()
  const maps = await paintSite(ctx, step)
  if (!maps || (await advance())) return quit()
  scene.add(createSiteTerrain(ctx, maps))
  if (await advance()) return quit()
  const meadow = createMeadow(ctx, maps)
  scene.add(meadow.mesh)
  if (await advance()) return quit()
  const crops = createCrops(ctx)
  scene.add(crops.mesh)
  if (await advance()) return quit()
  const greenery = createGreenery(ctx)
  // Leaves are slow to draw, so whatever stands in front of them goes first.
  greenery.traverse((plant) => (plant.renderOrder = 4))
  scene.add(greenery)
  if (await advance()) return quit()
  const farmyard = createFarmyard(ctx)
  const stalls = createStalls(ctx, {
    log: MILK_LOG,
    words: options.signs,
    milkCan: farmyard.milkCan,
  })
  scene.add(cullable(createBarn(ctx)), stalls.group, farmyard.group)
  if (await advance()) return quit()
  scene.add(createYard(ctx), createPaddies(ctx, clouds.texture))
  if (await advance()) return quit()
  scene.add(createAmbientLife(ctx))
  const herd = await herdReady
  const cat = await catReady
  if (!herd || !cat || (await advance())) return quit()
  scene.add(herd.group, cat.group)
  light.metal = farmyard.metal
  light.reflect()
  if (await advance()) return quit()

  walker.obstacles.push(...herd.obstacles)

  // A ring on the grass shows where a click will take you.
  const ring = new THREE.Mesh(
    ctx.bin.add(new THREE.RingGeometry(0.2, 0.27, 40)),
    ctx.bin.add(
      new THREE.MeshBasicMaterial({
        color: "#ffffff",
        transparent: true,
        opacity: 0,
        depthTest: false,
        toneMapped: false,
      })
    )
  )
  ring.rotation.x = -Math.PI / 2
  ring.renderOrder = 20
  scene.add(ring)

  const density = Math.min(window.devicePixelRatio, compact ? 1.75 : 1.5)
  let width = 1
  let height = 1
  let lens = 56
  const resize = () => {
    width = host.clientWidth || 1
    height = host.clientHeight || 1
    // The larger the window, the softer it may get before anyone can tell.
    const softest = Math.sqrt(1e6 / (width * height))
    renderer.setPixelRatio(
      Math.max(
        THREE.MathUtils.clamp(softest, 0.55, 0.7),
        density * governor.quality
      )
    )
    renderer.setSize(width, height)
    camera.aspect = width / height
    lens = lensFor(camera.aspect)
    // Cards cover the lower half of an upright phone; lift the scene over them.
    if (camera.aspect < 0.8)
      camera.setViewOffset(width, height, 0, height * 0.13, width, height)
    else camera.clearViewOffset()
    camera.updateProjectionMatrix()
  }

  // The moment the landing page's picture was taken.
  let time = 6.5
  let frameIndex = 0
  const draw = () => {
    ctx.uniforms.uTime.value = time
    farmyard.update(time)
    camera.updateMatrixWorld()
    meadow.update(camera)
    crops.update(camera)
    // Shadows follow the animals and the corn at a fraction of the frame rate.
    if (frameIndex++ % 5 === 0) renderer.shadowMap.needsUpdate = true
    renderer.render(scene, camera)
  }
  const governor = createGovernor({
    renderer,
    draw,
    resize,
    struggling: () => void meadow.shorten(),
    // Large and very dense screens begin a little softer, then sharpen up.
    start: Math.sqrt(1.4e6 / (host.clientWidth * host.clientHeight)) / density,
  })

  // Things a click cannot pass through, as boxes in their own space.
  const barnBox = new THREE.Box3(
    new THREE.Vector3(-BARN.length / 2 - 0.8, 0, -BARN.depth / 2 - 0.8),
    new THREE.Vector3(BARN.length / 2 + 0.8, 4.7, BARN.depth / 2 + 0.8)
  )
  const barnEave = terrainHeight(BARN.x, BARN.z + 1) + 3.4
  const toBarn = new THREE.Matrix4()
    .makeRotationY(BARN.yaw)
    .setPosition(BARN.x, terrainHeight(BARN.x, BARN.z + 1), BARN.z)
    .invert()
  const localRay = new THREE.Ray()
  const blocked = new THREE.Vector3()
  const barnDistance = (ray: THREE.Ray) => {
    localRay.copy(ray).applyMatrix4(toBarn)
    const hit = localRay.intersectBox(barnBox, blocked)
    return hit ? hit.distanceTo(localRay.origin) : Infinity
  }

  /** From the ramp one can see, and click, straight through the door. */
  const atDoor = () => {
    const [lx, lz] = worldToBarn(camera.position.x, camera.position.z)
    return lx < 0 && Math.abs(lz) < 1.2
  }

  const caster = new THREE.Raycaster()
  const ndc = new THREE.Vector2()
  const aim = (x: number, y: number) => {
    const box = canvas.getBoundingClientRect()
    ndc.set(
      ((x - box.left) / box.width) * 2 - 1,
      1 - ((y - box.top) / box.height) * 2
    )
    caster.setFromCamera(ndc, camera)
    const { x: ex, z: ez } = camera.position
    const within = isIndoors(ex, ez)
    const barn = within || atDoor() ? Infinity : barnDistance(caster.ray)
    if (cat.pick(caster.ray) < barn)
      return { cat: true, record: null, ground: null }
    // The barn's own goats show over the feed barrier, but not through walls.
    const inFront = worldToBarn(ex, ez)[1] > 0
    const found = herd.pick(caster.ray)
    if (found && (found.away < barn || (found.housed && inFront)))
      return { cat: false, record: found.record, ground: null }
    const ground = hitGround(caster.ray)
    if (!ground || ground.distanceTo(caster.ray.origin) > barn)
      return { cat: false, record: null, ground: null }
    if (isIndoors(ground.x, ground.z)) {
      const [x, z] = aisleSpot(ground.x, ground.z)
      ground.set(x, footing(x, z), z)
    }
    return { cat: false, record: null, ground }
  }

  const held = new Set<string>()
  const stick = { x: 0, y: 0 }
  const input = { x: 0, z: 0, turn: 0, fast: false }
  const readInput = () => {
    input.x = stick.x
    input.z = stick.y
    input.turn = 0
    for (const code of held) {
      const move = MOVES[code]
      if (!move) continue
      input.x += move[0]
      input.z += move[1]
      input.turn += move[2]
    }
    input.fast = held.has("ShiftLeft") || held.has("ShiftRight")
  }

  let moved = false
  const noteMoved = () => {
    if (moved) return
    moved = true
    options.onMoved()
  }

  const visit = (id: StopId) => {
    const stop = STOPS.find((one) => one.id === id)
    if (!stop) return
    held.clear()
    walker.visit(stop)
    noteMoved()
  }

  const pointers = new Map<number, { x: number; y: number }>()
  let press: { x: number; y: number; at: number; drag: boolean } | null = null
  let pinch = 0
  const hover = { x: 0, y: 0, fresh: false, inside: false }

  const onDown = (event: PointerEvent) => {
    canvas.setPointerCapture(event.pointerId)
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
    if (pointers.size === 1)
      press = {
        x: event.clientX,
        y: event.clientY,
        at: event.timeStamp,
        drag: false,
      }
    else press = null
    pinch = 0
  }
  const onMove = (event: PointerEvent) => {
    hover.x = event.clientX
    hover.y = event.clientY
    hover.inside = event.pointerType === "mouse"
    hover.fresh = true
    const last = pointers.get(event.pointerId)
    if (!last) return
    const dx = event.clientX - last.x
    const dy = event.clientY - last.y
    last.x = event.clientX
    last.y = event.clientY
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()]
      const spread = Math.hypot(a.x - b.x, a.y - b.y)
      if (pinch) walker.zoomBy(pinch / spread)
      pinch = spread
      return
    }
    if (!press) return
    if (Math.hypot(event.clientX - press.x, event.clientY - press.y) > 7)
      press.drag = true
    if (!press.drag) return
    // The scene follows the finger, as in street-level maps.
    const scale = THREE.MathUtils.degToRad(camera.fov) / height
    const gain = event.pointerType === "touch" ? 1.5 : 1.15
    walker.look(-dx * scale * gain, dy * scale * gain)
    noteMoved()
  }
  const onUp = (event: PointerEvent) => {
    pointers.delete(event.pointerId)
    pinch = 0
    const tap = press && !press.drag && event.timeStamp - press.at < 450
    press = null
    if (!tap || event.type !== "pointerup" || event.button !== 0) return
    const { cat, record, ground } = aim(event.clientX, event.clientY)
    if (cat) options.onCat()
    else if (record) options.onRecord(record)
    else if (ground) {
      walker.walkTo(ground.x, ground.z)
      noteMoved()
    }
  }
  const onLeave = () => (hover.inside = false)
  const onWheel = (event: WheelEvent) => {
    event.preventDefault()
    walker.zoomBy(Math.exp(event.deltaY * 0.0011))
  }
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return
    const digit = /^Digit([1-9])$/.exec(event.code)
    const stop = digit && STOPS[Number(digit[1]) - 1]
    if (stop) {
      visit(stop.id)
      return
    }
    if (!(event.code in MOVES) && !event.code.startsWith("Shift")) return
    if (event.code.startsWith("Arrow")) event.preventDefault()
    held.add(event.code)
    if (event.code in MOVES) noteMoved()
  }
  const onKeyUp = (event: KeyboardEvent) => held.delete(event.code)
  const release = () => held.clear()

  canvas.style.touchAction = "none"
  canvas.style.cursor = "grab"
  const controls = new AbortController()
  const listen = { signal: controls.signal }
  canvas.addEventListener("pointerdown", onDown, listen)
  canvas.addEventListener("pointermove", onMove, listen)
  canvas.addEventListener("pointerup", onUp, listen)
  canvas.addEventListener("pointercancel", onUp, listen)
  canvas.addEventListener("pointerleave", onLeave, listen)
  canvas.addEventListener("wheel", onWheel, { ...listen, passive: false })
  window.addEventListener("keydown", onKeyDown, listen)
  window.addEventListener("keyup", onKeyUp, listen)
  window.addEventListener("blur", release, listen)

  let near: StopId | null = null
  const watchStops = () => {
    if (walker.flying) return
    const { x, z } = walker.position
    const within = isIndoors(x, z)
    let found: StopId | null = within ? "inside" : null
    let best = Infinity
    for (const stop of STOPS) {
      if (within || stop.id === "inside") continue
      const away = Math.hypot(x - stop.stand[0], z - stop.stand[1])
      // A little slack, so standing on the edge doesn't flicker the card.
      const reach = stop.radius + (stop.id === near ? 1 : 0)
      if (away < reach && away < best) {
        best = away
        found = stop.id
      }
    }
    if (found === near) return
    near = found
    options.onStop(near)
  }

  const anchor = new THREE.Vector3()
  const anchors = STOPS.map((stop) => {
    const [x, h, z] = stop.marker
    return { id: stop.id, at: new THREE.Vector3(x, groundHeight(x, z) + h, z) }
  })
  const sight = new THREE.Ray()
  const placeMarkers = () => {
    const within = isIndoors(camera.position.x, camera.position.z)
    for (const { id, at } of anchors) {
      const element = markers.get(id)
      if (!element) continue
      const away = at.distanceTo(camera.position)
      anchor.copy(at).project(camera)
      sight.origin.copy(camera.position)
      sight.direction.subVectors(at, camera.position).normalize()
      const shown =
        id !== near &&
        !walker.flying &&
        anchor.z < 1 &&
        Math.abs(anchor.x) < 1.05 &&
        Math.abs(anchor.y) < 1.05 &&
        !within &&
        (id === "barn" || barnDistance(sight) > away)
      element.toggleAttribute("data-shown", shown)
      if (!shown) continue
      const x = ((anchor.x + 1) / 2) * width
      // Never behind the logo or the buttons along the top.
      const y = Math.max(124, ((1 - anchor.y) / 2) * height)
      const scale = Math.max(0.78, Math.min(1, 1.12 - away / 90))
      element.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -100%) scale(${scale.toFixed(3)})`
      element.style.zIndex = String(100 - Math.round(away))
    }
  }

  const ringMaterial = ring.material as THREE.MeshBasicMaterial
  const showRing = (dt: number) => {
    let want = 0
    if (walker.target) {
      ring.position.set(
        walker.target.x,
        footing(walker.target.x, walker.target.z) + 0.03,
        walker.target.z
      )
      want = 0.85
    } else if (hover.inside && !press?.drag && !walker.flying) {
      if (hover.fresh) {
        const { cat, record, ground } = aim(hover.x, hover.y)
        canvas.style.cursor =
          cat || record ? "pointer" : ground ? "none" : "grab"
        ring.visible = ground !== null
        if (ground) ring.position.copy(ground).setY(ground.y + 0.03)
        hover.fresh = false
      }
      want = ring.visible ? 0.55 : 0
    }
    if (press?.drag) canvas.style.cursor = "grabbing"
    if (walker.target) ring.visible = true
    ringMaterial.opacity += (want - ringMaterial.opacity) * Math.min(1, dt * 14)
    const away = ring.position.distanceTo(camera.position)
    ring.scale.setScalar(Math.max(1, away / 7))
  }

  // Pick up from the picture the landing page shows, then walk in.
  const first = STOPS.find((stop) => stop.id === options.start)
  if (first) {
    const flat = createWalker({ calm: true })
    flat.visit(first)
    walker.place(first.stand[0], first.stand[1], 1.62, flat.yaw, 0)
    walker.visit(first, 0.01)
  } else walker.place(0, 0, 2.3, 0.02, -0.07, 0.6)

  // Stepping in out of the sun, it takes the eyes a moment.
  let shade = 0
  const adjustEyes = (dt: number) => {
    const [lx, lz] = worldToBarn(camera.position.x, camera.position.z)
    const past = BARN.length / 2
    const deep =
      Math.abs(lz) < BARN.depth / 2 && lx < past
        ? smoothstep(-past - 0.7, -past + 1.1, lx)
        : 0
    const under = camera.position.y < barnEave ? deep : 0
    shade += (under - shade) * (1 - Math.exp(-dt * 3.2))
    if (Math.abs(under - shade) < 0.002) shade = under
    light.shade(shade)
  }

  host.appendChild(canvas)
  resize()
  walker.update(0, input, camera, lens)
  adjustEyes(9)
  herd.update(time, 0, camera.position, 1)
  await renderer.compileAsync(scene, camera)
  if (signal.aborted) {
    controls.abort()
    return quit()
  }
  options.onProgress(1)
  draw()
  options.onReady()

  let raf = 0
  let last = performance.now()
  const frame = (now: number) => {
    raf = 0
    // Smooth is enough on a 120 Hz display; the time goes into detail instead.
    if (now - last < 10.5) return schedule()
    const dt = Math.min((now - last) / 1000, 0.05)
    last = now
    time += dt
    readInput()
    walker.update(dt, input, camera, lens)
    if (walker.flying || walker.target || input.x || input.z) hover.fresh = true
    const widened = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / 0.53
    herd.update(time, dt, camera.position, widened)
    cat.update(time, dt, camera, canvas.height)
    light.tick(dt)
    adjustEyes(dt)
    watchStops()
    showRing(dt)
    governor.tick(now)
    draw()
    placeMarkers()
    schedule()
  }
  const schedule = () => {
    if (raf || stage.disposed || document.hidden) return
    raf = requestAnimationFrame(frame)
  }
  const wake = () => {
    last = performance.now()
    governor.rest()
    release()
    schedule()
  }
  document.addEventListener("visibilitychange", wake, listen)
  const observer = new ResizeObserver(() => {
    resize()
    draw()
  })
  observer.observe(host)
  schedule()

  const walk: FarmWalk = {
    setDark: (dark) => void light.setDark(dark),
    setSigns: stalls.write,
    visit,
    callCat: () => cat.call(),
    setStick(x, y) {
      stick.x = x
      stick.y = y
      if (x || y) noteMoved()
    },
    dispose() {
      cancelAnimationFrame(raf)
      controls.abort()
      observer.disconnect()
      stage.dispose()
    },
  }
  if (!first) walker.visit(STOPS[0], options.calm ? undefined : 3.1)
  return walk
}
