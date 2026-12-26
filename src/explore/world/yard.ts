import * as THREE from "three"

import { Carpenter, signTexture, STRAW, WHITE } from "@/scene/barn"
import { ATMOSPHERE_GLSL, patchMaterial, type SceneContext } from "@/scene/core"
import { createRng, lerp } from "@/scene/math"
import {
  PlantBuilder,
  plantPatch,
  scatter,
  type Placement,
} from "@/scene/plants"
import { CLOUD_GLSL } from "@/scene/sky"
import { cullable } from "./greenery"
import { EAST_FENCE, GATE, groundHeight, PADDY, PEN, WEST_END } from "./site"

const at = (x: number, z: number, h: number) =>
  new THREE.Vector3(x, groundHeight(x, z) + h, z)

/** Split rails between posts, sagging a little like the ones by the barn. */
function railFence(
  c: Carpenter,
  points: [number, number][],
  heights: number[],
  post: number,
  seed: number
) {
  const rng = createRng(seed)
  points.forEach(([x, z], i) => {
    c.pole(
      at(x, z, -0.2),
      at(x + (rng() - 0.5) * 0.06, z, post + rng() * 0.08),
      0.058,
      0.048
    )
    const next = points[i + 1]
    if (!next) return
    for (const h of heights)
      c.pole(
        at(x, z, h + (rng() - 0.5) * 0.06),
        at(next[0], next[1], h + (rng() - 0.5) * 0.06),
        0.036,
        0.03
      )
  })
}

const between = (
  a: [number, number],
  b: [number, number],
  spacing: number
): [number, number][] => {
  const n = Math.max(
    1,
    Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / spacing)
  )
  return Array.from({ length: n + 1 }, (_, i) => [
    lerp(a[0], b[0], i / n),
    lerp(a[1], b[1], i / n),
  ])
}

function bannerTexture(ctx: SceneContext) {
  const canvas = document.createElement("canvas")
  canvas.width = 1024
  canvas.height = 256
  const g = canvas.getContext("2d")
  if (g) {
    g.fillStyle = "#f6f7f4"
    g.fillRect(0, 0, 1024, 256)
    g.fillStyle = "#0f766e"
    g.fillRect(0, 0, 1024, 16)
    g.fillRect(0, 240, 1024, 16)
    g.save()
    // The QurbanFest symbol from components/brand.tsx.
    g.translate(120, 48)
    g.scale(2.5, 2.5)
    g.strokeStyle = "#0f766e"
    g.lineWidth = 12
    g.lineCap = "round"
    g.stroke(new Path2D("M 30.2 43.8 A 16 16 0 1 1 43.8 30.2"))
    g.beginPath()
    g.roundRect(41, 41, 17, 17, 6)
    g.fill()
    g.restore()
    g.font = "600 122px 'Inter Variable', system-ui, sans-serif"
    g.textBaseline = "middle"
    g.fillText("QurbanFest", 300, 134, 640)
  }
  const texture = ctx.bin.add(new THREE.CanvasTexture(canvas))
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

/** The gate on the village lane, the perimeter fence and the sales pen. */
export function createYard(ctx: SceneContext): THREE.Group {
  const group = new THREE.Group()
  const c = new Carpenter()
  const { x: gx, z: gz, half } = GATE

  railFence(
    c,
    between([WEST_END, gz], [gx - half, gz], 2.3),
    [0.42, 0.86],
    1.1,
    5
  )
  railFence(
    c,
    between([gx + half, gz], [EAST_FENCE, gz], 2.3),
    [0.42, 0.86],
    1.1,
    6
  )
  railFence(
    c,
    between([EAST_FENCE, gz], [EAST_FENCE, -30], 2.4),
    [0.42, 0.86],
    1.1,
    7
  )

  const ground = groundHeight(gx, gz)
  for (const side of [-1, 1]) {
    c.box([gx + side * half, ground + 1.5, gz], [0.19, 3.2, 0.19])
    c.box([gx + side * (half - 0.3), ground + 2.62, gz], [0.08, 0.72, 0.08], {
      rotate: [0, 0, side * 0.78],
    })
  }
  c.box([gx, ground + 3, gz], [half * 2 + 0.9, 0.2, 0.16])
  // The gate leaf stands open against the inside of the fence.
  const leaf = 1.75
  const swing = 1.32
  const along = (t: number, y: number): [number, number, number] => [
    gx + half - Math.cos(swing) * t,
    ground + y,
    gz - 0.12 - Math.sin(swing) * t,
  ]
  for (const y of [0.35, 0.65, 0.95, 1.22])
    c.box(along(leaf / 2, y), [leaf, 0.09, 0.03], { rotate: [0, -swing, 0] })
  for (const t of [0.06, leaf - 0.06])
    c.box(along(t, 0.78), [0.09, 1.02, 0.045], { rotate: [0, -swing, 0] })

  // Sales pen: bamboo rails close enough together for lambs.
  const [w, e, n, s] = [
    PEN.x - PEN.hx,
    PEN.x + PEN.hx,
    PEN.z - PEN.hz,
    PEN.z + PEN.hz,
  ]
  const corners: [number, number][] = [
    [w, n],
    [e, n],
    [e, s],
    [w, s],
    [w, n],
  ]
  for (let i = 0; i < 4; i++)
    railFence(
      c,
      between(corners[i], corners[i + 1], 1.9),
      [0.24, 0.52, 0.82, 1.1],
      1.24,
      20 + i
    )
  const span: [number, number] = [PEN.z - 1.9, PEN.z + 1.9]
  for (const z of span)
    c.pole(at(w - 0.1, z, -0.2), at(w - 0.1, z, 3.45), 0.055, 0.04)
  const penGround = groundHeight(PEN.x, PEN.z)
  for (const [x, z, r] of [
    [e - 0.8, n + 0.7, 0.2],
    [e - 0.7, n + 1.4, 1.3],
  ])
    c.box([x, penGround + 0.24, z], [0.98, 0.44, 0.5], {
      kind: STRAW,
      rotate: [0, r, 0],
    })
  // Water trough along the south rails.
  c.box([PEN.x + 0.6, penGround + 0.2, s - 0.42], [1.7, 0.05, 0.46], {
    kind: WHITE,
  })
  for (const dz of [-0.23, 0.23])
    c.box([PEN.x + 0.6, penGround + 0.32, s - 0.42 + dz], [1.7, 0.26, 0.04], {
      kind: WHITE,
    })
  for (const dx of [-0.85, 0.85])
    c.box([PEN.x + 0.6 + dx, penGround + 0.32, s - 0.42], [0.04, 0.26, 0.46], {
      kind: WHITE,
    })
  group.add(c.build(ctx))

  const board = new THREE.Mesh(
    ctx.bin.add(new THREE.BoxGeometry(2.1, 0.52, 0.04)),
    patchMaterial(
      ctx.uniforms,
      ctx.bin.add(new THREE.MeshLambertMaterial({ map: signTexture(ctx) })),
      { key: "site-sign" }
    )
  )
  board.position.set(gx, ground + 2.56, gz)
  board.castShadow = true
  group.add(board)

  const cloth = ctx.bin.add(new THREE.PlaneGeometry(3.7, 0.92, 24, 6))
  const fabric = patchMaterial(
    ctx.uniforms,
    ctx.bin.add(new THREE.MeshLambertMaterial({ map: bannerTexture(ctx) })),
    {
      key: "banner",
      vertexTransform: /* glsl */ `
        {
          float loose = 1.0 - pow(abs(position.x) / 1.85, 2.0);
          transformed.y -= loose * 0.05;
          transformed.z += sin(position.x * 2.6 - uTime * 2.1 + position.y) * 0.035 * loose * uWind;
        }`,
    }
  )
  for (const [turn, offset] of [
    [-Math.PI / 2, -0.012],
    [Math.PI / 2, 0.012],
  ]) {
    const banner = new THREE.Mesh(cloth, fabric)
    banner.position.set(w - 0.1 + offset, penGround + 2.82, PEN.z)
    banner.rotation.y = turn
    banner.castShadow = turn < 0
    banner.receiveShadow = true
    group.add(banner)
  }
  return group
}

/** One hill of young rice, a dozen upright leaves. */
function riceHill(ctx: SceneContext) {
  const rng = createRng(33)
  const b = new PlantBuilder()
  for (let i = 0; i < 11; i++) {
    const a = rng() * Math.PI * 2
    b.ribbon({
      origin: [Math.cos(a) * 0.03, 0, Math.sin(a) * 0.03],
      azimuth: a,
      length: lerp(0.34, 0.58, rng()),
      width: 0.02,
      rise: lerp(0.05, 0.3, rng()),
      droop: lerp(0.5, 1.3, rng()),
      segments: 2,
      fold: 0,
    })
  }
  return b.build(ctx)
}

/** Flooded rice terraces across the lane, mirroring the southern sky. */
export function createPaddies(
  ctx: SceneContext,
  clouds: THREE.Texture
): THREE.Group {
  const group = new THREE.Group()
  const width = PADDY.east - PADDY.west
  const length = PADDY.end - PADDY.start
  const plane = ctx.bin.add(new THREE.PlaneGeometry(width, length, 28, 12))
  plane.rotateX(-Math.PI / 2)
  const water = new THREE.Mesh(
    plane,
    ctx.bin.add(
      new THREE.ShaderMaterial({
        uniforms: { ...ctx.uniforms, tClouds: { value: clouds } },
        vertexShader: /* glsl */ `
          varying vec3 vW;
          void main() {
            vW = (modelMatrix * vec4(position, 1.0)).xyz;
            gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          varying vec3 vW;
          ${ATMOSPHERE_GLSL}
          ${CLOUD_GLSL}
          void main() {
            vec2 p = vW.xz;
            vec3 view = vW - cameraPosition;
            float d = length(view);
            view /= d;
            vec2 r = texture2D(tNoise, p * 0.11 + uTime * 0.006).rg
              + texture2D(tNoise, p * 0.37 - uTime * vec2(0.011, 0.007)).gr - 1.0;
            float calm = mix(0.07, 0.02, smoothstep(6.0, 50.0, d));
            vec3 n = normalize(vec3(r.x * calm, 1.0, r.y * calm));
            vec3 ref = reflect(view, n);
            ref.y = abs(ref.y);
            vec3 sky = skyGradient(ref);
            vec4 cl = cloudLayer(ref);
            // Silt and ripples keep the mirror from being as bright as the sky.
            sky = (sky * (1.0 - cl.a * 0.62) + cl.rgb * 0.62) * vec3(0.72, 0.78, 0.78);
            // The far tree line, upside down.
            float bearing = atan(ref.x, ref.z);
            float line = 0.085 + 0.05 * texture2D(tNoise, vec2(bearing * 0.7, 0.3)).r;
            vec3 light = uSunColor * 0.3 + mix(uHorizon, uMid, 0.6) * 0.62;
            sky = mix(vec3(0.05, 0.08, 0.03) * light + uHorizon * 0.05, sky, smoothstep(line - 0.012, line + 0.012, ref.y));
            float glint = pow(max(dot(ref, uSunDir), 0.0), 700.0);
            sky += uSunColor * glint * mix(3.0, 0.8, uNight);
            float fresnel = 0.05 + 0.8 * pow(1.0 - max(dot(-view, n), 0.0), 4.5);
            float silt = texture2D(tNoise, p * 0.23).r;
            vec3 mud = mix(vec3(0.075, 0.06, 0.034), vec3(0.13, 0.1, 0.06), silt) * light;
            vec3 col = mix(mud, sky, fresnel);
            // Past the modelled rows, rice becomes a colour that closes up
            // the flatter you look across it.
            float cover = smoothstep(31.0, 35.0, p.y) * (0.55 + 0.45 * texture2D(tNoise, p * 0.05).r);
            cover *= smoothstep(0.42, 0.06, -view.y);
            // Rows melt together before they get finer than the pixels.
            float comb = p.x * 11.0;
            float rows = 0.75 + 0.25 * sin(comb) * smoothstep(1.4, 0.3, fwidth(comb));
            vec3 rice = mix(vec3(0.07, 0.135, 0.022), vec3(0.15, 0.225, 0.04), texture2D(tNoise, p * 0.19).g) * rows;
            col = mix(col, rice * light * 1.25, cover);
            gl_FragColor = vec4(applyHaze(col, vW), 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      })
    )
  )
  water.position.set(
    (PADDY.east + PADDY.west) / 2,
    PADDY.water,
    (PADDY.start + PADDY.end) / 2
  )
  water.renderOrder = 6
  group.add(water)

  const rng = createRng(61)
  const hill = riceHill(ctx)
  const patch = plantPatch("forage", 0.5)
  const spacing = lerp(0.8, 0.52, ctx.detail)
  const slices = 5
  for (let i = 0; i < slices; i++) {
    const hills: Placement[] = []
    const from = lerp(-34, 36, i / slices)
    const to = lerp(-34, 36, (i + 1) / slices)
    for (let x = from; x < to; x += spacing)
      for (let z = 20; z < 32.6; z += 0.44) {
        const bund = PADDY.cols.some((col) => Math.abs(x - col) < 0.6)
        if (bund || rng() < 0.03) continue
        hills.push({
          x: x + (rng() - 0.5) * 0.07,
          z: z + (rng() - 0.5) * 0.07,
          yaw: rng() * 6.28,
          scale: lerp(0.8, 1.15, rng()),
          tone: lerp(0.4, 1, rng()),
        })
      }
    group.add(
      cullable(
        scatter(ctx, hill, patch, hills, false, false, (x, z) =>
          Math.max(groundHeight(x, z), PADDY.water - 0.06)
        )
      )
    )
  }
  return group
}
