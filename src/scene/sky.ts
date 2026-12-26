import * as THREE from "three"

import { ATMOSPHERE_GLSL, renderFullscreen, type SceneContext } from "./core"
import { clamp01, createRng, lerp, smoothstep } from "./math"

/**
 * Half the bearing covered by one cloud bake, mirrored beyond it. A quarter
 * turn repeats seamlessly all the way round.
 */
const CLOUD_AZIMUTH = (Math.PI / 2).toFixed(6)
const CLOUD_ELEVATION = 0.72

/**
 * Ray-marches a cumulus deck once into a texture. Stores sunlit and ambient
 * scattering separately so one bake serves both the morning and dusk rigs.
 */
export function bakeClouds(
  renderer: THREE.WebGLRenderer,
  ctx: SceneContext
): THREE.WebGLRenderTarget {
  const high = ctx.detail > 0.7
  const target = new THREE.WebGLRenderTarget(
    high ? 1536 : 768,
    high ? 512 : 256,
    {
      depthBuffer: false,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      wrapS: THREE.MirroredRepeatWrapping,
    }
  )
  const material = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: {
      tNoise: ctx.uniforms.tNoise,
      uSunDir: ctx.uniforms.uSunDir,
    },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: /* glsl */ `
      precision highp float;
      varying vec2 vUv;
      uniform sampler2D tNoise;
      uniform vec3 uSunDir;
      float noise3(vec3 p) {
        float s = floor(p.y), f = fract(p.y);
        f = f * f * (3.0 - 2.0 * f);
        vec2 a = p.xz + s * vec2(0.37, 0.61);
        return mix(textureLod(tNoise, a, 0.0).g, textureLod(tNoise, a + vec2(0.37, 0.61), 0.0).g, f);
      }
      float density(vec3 p) {
        float h = (p.y - 1.1) / 1.0;
        if (h < 0.0 || h > 1.0) return 0.0;
        float cover = textureLod(tNoise, p.xz * 0.028 + vec2(0.13, 0.52), 0.0).r;
        float lump = textureLod(tNoise, p.xz * 0.11 + vec2(0.7, 0.2), 0.0).r;
        float mass = smoothstep(0.52, 0.78, cover * 0.72 + lump * 0.34);
        float top = mix(0.18, 1.0, mass);
        float profile = smoothstep(0.0, 0.1, h) * (1.0 - smoothstep(top * 0.45, top, h));
        float billow = noise3(p * vec3(0.16, 3.2, 0.16));
        float wisps = noise3(p * vec3(0.52, 7.0, 0.52) + 3.7);
        return clamp(mass * profile * 1.7 - billow * 0.55 - wisps * 0.24, 0.0, 1.0);
      }
      void main() {
        float az = (vUv.x * 2.0 - 1.0) * ${CLOUD_AZIMUTH};
        float el = vUv.y * ${CLOUD_ELEVATION.toFixed(3)} + 0.012;
        vec3 rd = vec3(sin(az) * cos(el), sin(el), -cos(az) * cos(el));
        float t0 = 1.1 / rd.y, t1 = 2.1 / rd.y;
        t1 = min(t1, t0 + 14.0);
        const int STEPS = 64;
        float dt = (t1 - t0) / float(STEPS);
        float jitter = textureLod(tNoise, vUv * vec2(3.0, 1.0), 0.0).a * 0.7;
        float trans = 1.0, lit = 0.0, amb = 0.0;
        for (int i = 0; i < STEPS; i++) {
          vec3 p = rd * (t0 + (float(i) + jitter) * dt);
          float d = density(p);
          if (d > 0.004) {
            float shade = 0.0;
            for (int j = 1; j <= 5; j++) shade += density(p + uSunDir * float(j) * 0.11);
            float a = 1.0 - exp(-d * dt * 7.0);
            float light = exp(-shade * 0.62) * (1.0 - exp(-d * 9.0) * 0.3) + exp(-shade * 0.12) * 0.22;
            lit += trans * a * light;
            amb += trans * a * mix(0.55, 1.0, clamp((p.y - 1.1) / 0.9, 0.0, 1.0));
            trans *= 1.0 - a;
            if (trans < 0.02) break;
          }
        }
        float distanceFade = smoothstep(46.0, 13.0, t0) * smoothstep(0.012, 0.06, el) * smoothstep(1.0, 0.75, vUv.y);
        gl_FragColor = vec4(lit, amb, 0.0, 1.0 - trans) * distanceFade;
      }`,
  })
  renderFullscreen(renderer, material, target)
  material.dispose()
  return ctx.bin.add(target)
}

export const CLOUD_GLSL = /* glsl */ `
uniform sampler2D tClouds;
uniform vec3 uCloudLit;
uniform vec3 uCloudShade;
uniform float uCloudAmount;
vec4 cloudLayer(vec3 dir) {
  float az = atan(dir.x, -dir.z);
  float el = asin(clamp(dir.y, -1.0, 1.0));
  if (el < 0.0) return vec4(0.0);
  vec2 uv = vec2((az / ${CLOUD_AZIMUTH}) * 0.5 + 0.5 - uTime * 0.0006, el / ${CLOUD_ELEVATION.toFixed(3)});
  // Ragged edges: the bake is soft, so fray it where it thins out.
  // The bearing jumps by a whole turn due south; its slope must not.
  vec2 at = uv * vec2(5.0, 1.6);
  vec2 dx = dFdx(at), dy = dFdy(at);
  vec2 fray = textureGrad(tNoise, at, dx - round(dx), dy - round(dy)).rg - 0.5;
  vec4 c = texture2D(tClouds, uv + fray * vec2(0.012, 0.07));
  c *= smoothstep(0.0, 0.55, c.a + fray.g * 0.5 + fray.r * 0.4);
  vec3 col = uCloudLit * c.r * 1.35 + uCloudShade * c.g * 0.85;
  return vec4(col, c.a) * uCloudAmount;
}
`

export function createSkyDome(
  ctx: SceneContext,
  clouds: THREE.Texture
): THREE.Mesh {
  const geometry = ctx.bin.add(new THREE.SphereGeometry(850, 48, 32))
  const material = ctx.bin.add(
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: { ...ctx.uniforms, tClouds: { value: clouds } },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vDir;
        ${ATMOSPHERE_GLSL}
        ${CLOUD_GLSL}
        void main() {
          vec3 dir = normalize(vDir);
          vec3 col = skyGradient(dir);
          if (uNight > 0.01) {
            vec2 g = vec2(atan(dir.x, -dir.z), dir.y) * 150.0;
            vec2 cell = floor(g);
            float seed = texture2D(tNoise, (cell + 0.5) / 512.0).a;
            float star = smoothstep(0.985, 1.0, seed)
              * smoothstep(0.34, 0.0, length(fract(g) - 0.5))
              * smoothstep(0.1, 0.3, dir.y);
            star *= 0.65 + 0.35 * sin(uTime * 1.7 + seed * 900.0);
            col += vec3(0.75, 0.88, 1.0) * star * uNight * 0.7;
          }
          // The sun by day; the same light source reads as the moon at dusk.
          float disc = dot(dir, uSunDir);
          col += uSunColor * smoothstep(0.99972, 0.99984, disc) * mix(5.0, 1.1, uNight);
          col += uHorizonSun * pow(max(disc, 0.0), 900.0) * mix(0.9, 0.12, uNight);
          vec4 cl = cloudLayer(dir);
          col = col * (1.0 - cl.a) + cl.rgb;
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          gl_FragColor.rgb += (texture2D(tNoise, gl_FragCoord.xy / 512.0).a - 0.5) / 180.0;
        }`,
    })
  )
  const dome = new THREE.Mesh(geometry, material)
  dome.frustumCulled = false
  dome.renderOrder = 8
  return dome
}

/** Small CPU value noise, only used to carve the mountain. */
function createValueNoise(seed: number) {
  const rng = createRng(seed)
  const size = 256
  const table = Float32Array.from({ length: size * size }, () => rng())
  const at = (x: number, y: number) =>
    table[(((y % size) + size) % size) * size + (((x % size) + size) % size)]
  return (x: number, y: number) => {
    const ix = Math.floor(x)
    const iy = Math.floor(y)
    const fx = x - ix
    const fy = y - iy
    const ux = fx * fx * (3 - 2 * fx)
    const uy = fy * fy * (3 - 2 * fy)
    return lerp(
      lerp(at(ix, iy), at(ix + 1, iy), ux),
      lerp(at(ix, iy + 1), at(ix + 1, iy + 1), ux),
      uy
    )
  }
}

export const MERAPI = {
  azimuth: 0.076,
  distance: 640,
  height: 112,
  radius: 400,
}

/** Mount Merapi, the volcano north of Yogyakarta, with its thin gas plume. */
export function createVolcano(ctx: SceneContext): THREE.Group {
  const group = new THREE.Group()
  const { azimuth, distance, height, radius } = MERAPI
  group.position.set(
    Math.sin(azimuth) * distance,
    0,
    -Math.cos(azimuth) * distance
  )

  const noise = createValueNoise(77)
  const radial = 220
  const rings = 90
  const positions: number[] = []
  const indices: number[] = []
  const decay = 3.05

  const elevation = (theta: number, r: number) => {
    // Asymmetric flanks: the west side is steeper, the east shoulder is broader.
    const skew = 1 + 0.13 * Math.cos(theta - 0.35) + 0.05 * Math.sin(theta * 3)
    const rr = clamp01(r / skew)
    let h = (Math.exp(-decay * rr) - Math.exp(-decay)) / (1 - Math.exp(-decay))
    const wobble = noise(theta * 5 + 40, r * 7) * 2.6
    let ridges = 0
    let amp = 1
    let freq = 6.5
    for (let o = 0; o < 4; o++) {
      const n = noise(
        theta * freq + wobble + o * 31,
        r * (3.4 + o * 6.5) + o * 7
      )
      ridges += amp * (1 - Math.abs(n * 2 - 1))
      amp *= 0.52
      freq *= 2.05
    }
    const carve = Math.pow(r, 0.55) * Math.pow(1 - r, 1.1) * 0.17
    h += (ridges - 1.05) * carve
    // Blunt summit with the crater breached towards the south-west.
    const crater = 0.955 - 0.05 * smoothstep(-0.2, 0.9, Math.cos(theta - 2.0))
    const rim = noise(theta * 7, 3) * 0.018
    if (h > crater - 0.08) {
      h =
        crater -
        0.08 +
        (h - crater + 0.08) * 0.42 +
        rim * smoothstep(0.1, 0.02, r)
    }
    return h * height
  }

  for (let i = 0; i <= rings; i++) {
    const r = Math.pow(i / rings, 1.45)
    for (let j = 0; j <= radial; j++) {
      const theta = (j / radial) * Math.PI * 1.1 - Math.PI * 0.05
      positions.push(
        Math.cos(theta) * r * radius,
        elevation(theta, r) - 6,
        Math.sin(theta) * r * radius
      )
    }
  }
  const stride = radial + 1
  for (let i = 0; i < rings; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * stride + j
      indices.push(a, a + 1, a + stride, a + 1, a + stride + 1, a + stride)
    }
  }
  const geometry = ctx.bin.add(new THREE.BufferGeometry())
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3)
  )
  geometry.setIndex(indices)
  geometry.computeVertexNormals()

  const material = ctx.bin.add(
    new THREE.ShaderMaterial({
      uniforms: ctx.uniforms,
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        varying vec3 vN; varying vec3 vP; varying vec3 vW;
        void main() {
          vN = normal; vP = position;
          vW = (modelMatrix * vec4(position, 1.0)).xyz;
          gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vN; varying vec3 vP; varying vec3 vW;
        ${ATMOSPHERE_GLSL}
        void main() {
          vec3 n = normalize(vN);
          if (n.y < 0.0) n = -n;
          float h = clamp(vP.y / ${height.toFixed(1)}, 0.0, 1.0);
          float a = texture2D(tNoise, vP.xz * 0.006).r;
          float b = texture2D(tNoise, vP.xz * 0.03 + vP.y * 0.02).g;
          n = normalize(n + vec3(b - 0.5, 0.0, a - 0.5) * 0.55);
          vec3 forest = mix(vec3(0.035, 0.062, 0.03), vec3(0.075, 0.105, 0.045), b);
          vec3 rock = mix(vec3(0.13, 0.115, 0.105), vec3(0.24, 0.215, 0.195), b);
          vec3 albedo = mix(forest, rock, smoothstep(0.36, 0.66, h + (a - 0.5) * 0.34));
          float sun = max(dot(n, uSunDir), 0.0);
          vec3 col = albedo * (uSunColor * sun * 0.34 + mix(uHorizon, uMid, 0.6) * 0.62);
          vec3 dir = normalize(vW - cameraPosition);
          vec3 air = mix(horizonColor(dir), uMid, 0.62) * mix(0.92, 1.0, uNight);
          float drift = texture2D(tNoise, vec2(vP.x * 0.0022 - uTime * 0.0011, vP.y * 0.011)).r;
          float veil = smoothstep(0.42, 0.7, drift) * smoothstep(0.08, 0.24, h) * (1.0 - smoothstep(0.3, 0.52, h));
          float haze = mix(0.93, 0.34, smoothstep(0.0, 0.8, h));
          col = mix(col, air, haze);
          col = mix(col, mix(horizonColor(dir), uHorizonSun, 0.25) * mix(1.04, 0.8, uNight), veil * 0.62);
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          gl_FragColor.rgb += (texture2D(tNoise, gl_FragCoord.xy / 512.0).a - 0.5) / 180.0;
        }`,
    })
  )
  const mountain = new THREE.Mesh(geometry, material)
  mountain.renderOrder = 7
  group.add(mountain)

  const plumeGeometry = ctx.bin.add(new THREE.PlaneGeometry(190, 74))
  plumeGeometry.translate(82, 22, 0)
  const plumeMaterial = ctx.bin.add(
    new THREE.ShaderMaterial({
      uniforms: ctx.uniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        varying vec2 vUv; varying vec3 vW;
        void main() {
          vUv = uv;
          vW = (modelMatrix * vec4(position, 1.0)).xyz;
          gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vUv; varying vec3 vW;
        ${ATMOSPHERE_GLSL}
        void main() {
          float x = vUv.x;
          float center = 0.24 + 0.42 * (1.0 - exp(-x * 2.6));
          float width = mix(0.022, 0.24, pow(x, 0.75));
          vec2 flow = vec2(x * 1.15 - uTime * 0.007, vUv.y * 0.72);
          float n = texture2D(tNoise, flow).r;
          float m = texture2D(tNoise, flow * vec2(1.5, 2.1) + n * 0.12).r * 0.75
            + texture2D(tNoise, flow * 0.3 + n * 0.05).g * 0.25;
          float y = (vUv.y - center + (n - 0.5) * 0.22 * x) / width;
          float body = exp(-y * y * 1.6) * smoothstep(0.02, 0.07, x) * (1.0 - smoothstep(0.3, 0.98, x));
          float alpha = clamp(body * (0.42 + m * 0.95) - 0.16, 0.0, 1.0) * 0.78;
          vec3 dir = normalize(vW - cameraPosition);
          vec3 lit = mix(uMid, horizonColor(dir), 0.7) * 1.04 + uSunColor * 0.035;
          vec3 gas = mix(uMid * 0.82, lit, smoothstep(-1.0, 1.0, y + m));
          gas = mix(gas, vec3(dot(gas, vec3(0.3, 0.5, 0.2))), 0.6);
          gl_FragColor = vec4(gas, alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    })
  )
  const plume = new THREE.Mesh(plumeGeometry, plumeMaterial)
  plume.position.set(0, height * 0.86 - 6, 6)
  plume.rotation.y = -azimuth
  plume.renderOrder = 9
  group.add(plume)

  return group
}

/** Soft reflections for the stainless steel and the animals' eyes. */
export function createReflectionBaker(
  renderer: THREE.WebGLRenderer,
  ctx: SceneContext
) {
  const scene = new THREE.Scene()
  const geometry = ctx.bin.add(new THREE.SphereGeometry(50, 32, 24))
  const material = ctx.bin.add(
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: ctx.uniforms,
      vertexShader: `varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        varying vec3 vDir;
        ${ATMOSPHERE_GLSL}
        void main() {
          vec3 dir = normalize(vDir);
          vec3 sky = skyGradient(vec3(dir.x, max(dir.y, 0.0), dir.z));
          float s = max(dot(dir, uSunDir), 0.0);
          sky += uSunColor * pow(s, 220.0) * 3.0;
          vec3 ground = mix(vec3(0.07, 0.095, 0.03), vec3(0.05, 0.05, 0.03), smoothstep(-0.1, -0.7, dir.y)) * mix(2.6, 0.5, uNight);
          float treeline = 0.06 + 0.05 * sin(dir.x * 9.0) * sin(dir.z * 7.0);
          vec3 col = mix(ground * 0.55, sky, smoothstep(treeline - 0.02, treeline + 0.03, dir.y));
          col = mix(ground, col, smoothstep(-0.06, 0.0, dir.y));
          col += vec3(1.0, 0.55, 0.2) * uLamp * 1.2 * smoothstep(0.86, 1.0, dot(dir, normalize(vec3(0.5, 0.18, -0.6))));
          gl_FragColor = vec4(col, 1.0);
        }`,
    })
  )
  scene.add(new THREE.Mesh(geometry, material))
  const pmrem = ctx.bin.add(new THREE.PMREMGenerator(renderer))
  let current: THREE.WebGLRenderTarget | null = null
  return {
    bake(): THREE.Texture {
      const next = pmrem.fromScene(scene, 0.02, 0.1, 100)
      current?.dispose()
      current = next
      return next.texture
    },
    dispose() {
      current?.dispose()
      current = null
    },
  }
}
