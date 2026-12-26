import * as THREE from "three"

import { BARN, STALLS, terrainHeight } from "./layout"
import { lerp } from "./math"

/**
 * Shared foundations for the 3D farm: seeded randomness, a GPU-baked noise
 * atlas, one set of lighting/atmosphere uniforms, and a small material patcher
 * so every surface sits in the same light and the same haze.
 */

/** Direction from the world towards the sun: low, from the left of the frame. */
export const SUN_DIRECTION = new THREE.Vector3(-0.8, 0.44, 0.3).normalize()

export type LightRig = {
  zenith: THREE.Color
  mid: THREE.Color
  horizon: THREE.Color
  horizonSun: THREE.Color
  sun: THREE.Color
  sunIntensity: number
  skyFill: THREE.Color
  groundFill: THREE.Color
  fillIntensity: number
  cloudLit: THREE.Color
  cloudShade: THREE.Color
  cloudAmount: number
  hazeDensity: number
  lamp: number
  night: number
  exposure: number
}

const srgb = (r: number, g: number, b: number) =>
  new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace)

/** Light theme: a clear morning, an hour after sunrise on Merapi's south side. */
export const MORNING: LightRig = {
  zenith: srgb(72, 128, 192),
  mid: srgb(142, 186, 220),
  horizon: srgb(219, 229, 231),
  horizonSun: srgb(255, 238, 208),
  sun: srgb(255, 226, 180),
  sunIntensity: 5.4,
  skyFill: srgb(186, 212, 238),
  groundFill: srgb(120, 116, 74),
  fillIntensity: 1.55,
  cloudLit: srgb(255, 250, 240),
  cloudShade: srgb(196, 210, 224),
  cloudAmount: 1,
  hazeDensity: 0.0052,
  lamp: 0,
  night: 0,
  exposure: 0.86,
}

/** Dark theme: blue hour, barn lamps on for the evening milking. */
export const DUSK: LightRig = {
  zenith: srgb(14, 30, 48),
  mid: srgb(36, 70, 92),
  horizon: srgb(88, 116, 128),
  horizonSun: srgb(206, 140, 104),
  sun: srgb(150, 186, 222),
  sunIntensity: 1.7,
  skyFill: srgb(104, 142, 170),
  groundFill: srgb(46, 58, 52),
  fillIntensity: 1.25,
  cloudLit: srgb(98, 88, 98),
  cloudShade: srgb(38, 60, 80),
  cloudAmount: 0.85,
  hazeDensity: 0.0075,
  lamp: 1,
  night: 1,
  exposure: 1.4,
}

export function cloneRig(rig: LightRig): LightRig {
  const out = { ...rig }
  for (const key of Object.keys(out) as (keyof LightRig)[]) {
    const value = out[key]
    if (value instanceof THREE.Color) (out[key] as THREE.Color) = value.clone()
  }
  return out
}

export function mixRig(out: LightRig, a: LightRig, b: LightRig, t: number) {
  for (const key of Object.keys(out) as (keyof LightRig)[]) {
    const target = out[key]
    if (target instanceof THREE.Color) {
      target.copy(a[key] as THREE.Color).lerp(b[key] as THREE.Color, t)
    } else {
      ;(out[key] as number) = lerp(a[key] as number, b[key] as number, t)
    }
  }
}

export const LAMP_COUNT = 3

export function createUniforms(noise: THREE.Texture) {
  return {
    tNoise: { value: noise },
    uTime: { value: 0 },
    uWind: { value: 1 },
    uSunDir: { value: SUN_DIRECTION.clone() },
    uSunColor: { value: new THREE.Color() },
    uZenith: { value: new THREE.Color() },
    uMid: { value: new THREE.Color() },
    uHorizon: { value: new THREE.Color() },
    uHorizonSun: { value: new THREE.Color() },
    uCloudLit: { value: new THREE.Color() },
    uCloudShade: { value: new THREE.Color() },
    uCloudAmount: { value: 1 },
    uHaze: { value: 0.01 },
    uNight: { value: 0 },
    uLamp: { value: 0 },
    /** How far the visitor is into the barn, from 0 to 1. */
    uIndoors: { value: 0 },
    uLampPos: {
      value: Array.from({ length: LAMP_COUNT }, () => new THREE.Vector3()),
    },
  }
}

export type SceneUniforms = ReturnType<typeof createUniforms>

const glf = (v: number) => v.toFixed(4)
const vec = (...v: number[]) => `vec${v.length}(${v.map(glf).join(", ")})`

/**
 * Sunlight in the dusty air of the barn. It comes in by the door, over the
 * boards of the west end, and through the feed barrier. Seen along the light
 * each opening is a box, so how much of it a line of sight crosses is exact.
 */
const beams = (() => {
  const c = Math.cos(BARN.yaw)
  const s = Math.sin(BARN.yaw)
  const { x, y, z } = SUN_DIRECTION
  const sun = [x * c - z * s, y, x * s + z * c]
  return {
    turn: [c, s],
    from: [BARN.x, terrainHeight(BARN.x, BARN.z + 1), BARN.z],
    west: [sun[1] / -sun[0], sun[2] / -sun[0]],
    south: [sun[0] / sun[2], sun[1] / sun[2]],
  }
})()

export const INDOORS_GLSL = /* glsl */ `
uniform float uIndoors;
const float HALF_LENGTH = ${glf(BARN.length / 2)};
const float HALF_DEPTH = ${glf(BARN.depth / 2)};
const vec3 DOOR_LOW = ${vec(0, STALLS.floor, -STALLS.aisle)}, DOOR_HIGH = ${vec(20, 2.3, STALLS.aisle)};
const vec3 GAP_LOW = ${vec(0, 2.3, -BARN.depth / 2)}, GAP_HIGH = ${vec(20, 2.86, 1.5)};
const vec3 BARRIER_LOW = ${vec(0, STALLS.floor + 0.44, -BARN.length / 2)}, BARRIER_HIGH = ${vec(20, 1.65, BARN.length / 2)};

vec3 toBarn(vec3 p) {
  p -= ${vec(...beams.from)};
  vec2 turn = ${vec(...beams.turn)};
  return vec3(p.x * turn.x - p.z * turn.y, p.y, p.x * turn.y + p.z * turn.x);
}
/** Slides a point back along the light: (distance in, where it came through). */
vec3 fromWest(vec3 p) {
  float inward = p.x + HALF_LENGTH;
  return vec3(inward, p.yz + ${vec(...beams.west)} * inward);
}
vec3 fromSouth(vec3 p) {
  float inward = HALF_DEPTH - p.z;
  vec2 at = p.xy + ${vec(...beams.south)} * inward;
  return vec3(inward, at.y, at.x);
}
float within(vec3 p, vec3 low, vec3 high) {
  vec3 q = smoothstep(low - 0.03, low + 0.03, p) * smoothstep(high + 0.03, high - 0.03, p);
  return q.x * q.y * q.z;
}
/** 1 for whatever stands between the walls, 0 for the farm outside. */
float housed(vec3 world) {
  vec3 p = toBarn(world);
  vec3 q = smoothstep(vec3(HALF_LENGTH + 0.1, 3.4, HALF_DEPTH + 0.1), vec3(HALF_LENGTH - 0.2, 2.6, HALF_DEPTH - 0.4), vec3(abs(p.x), p.y - 1.0, abs(p.z)));
  return q.x * q.y * q.z * step(0.5, p.y);
}
/** Whether a point in the barn's own space is in the sun. */
float sunlitInside(vec3 p) {
  vec3 west = fromWest(p);
  return min(1.0, within(west, DOOR_LOW, DOOR_HIGH) + within(west, GAP_LOW, GAP_HIGH)
    + within(fromSouth(p), BARRIER_LOW, BARRIER_HIGH));
}
/** The share of the way from a to b that lies within a box. */
float crossing(vec3 a, vec3 b, vec3 low, vec3 high) {
  vec3 way = b - a + 1e-5;
  vec3 t0 = (low - a) / way, t1 = (high - a) / way;
  vec3 enter = min(t0, t1), leave = max(t0, t1);
  return max(0.0, min(min(leave.x, leave.y), min(leave.z, 1.0)) - max(max(enter.x, enter.y), max(enter.z, 0.0)));
}
`

/** Sky gradient and aerial perspective, shared so distance always melts into sky. */
export const ATMOSPHERE_GLSL = /* glsl */ `
uniform sampler2D tNoise;
uniform float uTime;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uZenith;
uniform vec3 uMid;
uniform vec3 uHorizon;
uniform vec3 uHorizonSun;
uniform float uHaze;
uniform float uNight;
uniform float uLamp;
uniform vec3 uLampPos[${LAMP_COUNT}];
${INDOORS_GLSL}
vec3 horizonColor(vec3 dir) {
  float towardSun = dot(normalize(dir.xz + 1e-5), normalize(uSunDir.xz));
  return mix(uHorizon, uHorizonSun, pow(clamp(towardSun * 0.5 + 0.5, 0.0, 1.0), 3.0) * 0.85);
}

vec3 skyGradient(vec3 dir) {
  float h = max(dir.y, 0.0);
  vec3 low = mix(horizonColor(dir), uMid, smoothstep(0.0, 0.2, h));
  vec3 col = mix(low, uZenith, smoothstep(0.08, 0.72, h));
  float s = max(dot(dir, uSunDir), 0.0);
  col += uHorizonSun * (pow(s, 6.0) * 0.16 + pow(s, 64.0) * 0.3) * (1.0 - uNight * 0.75);
  return col;
}

float hazeAmount(vec3 wpos, float d) {
  float falloff = exp(-max(wpos.y, 0.0) * 0.035);
  return (1.0 - exp(-max(d - 9.0, 0.0) * uHaze * falloff)) * 0.94;
}

vec3 sunbeams(vec3 wpos) {
  vec3 dir = wpos - cameraPosition;
  float d = length(dir);
  vec3 a = toBarn(cameraPosition), b = toBarn(wpos);
  vec3 west = fromWest(a), westTo = fromWest(b);
  float lit = crossing(west, westTo, DOOR_LOW, DOOR_HIGH) + crossing(west, westTo, GAP_LOW, GAP_HIGH)
    + crossing(fromSouth(a), fromSouth(b), BARRIER_LOW, BARRIER_HIGH);
  // Dust shines most when looking towards the light.
  float facing = pow(dot(dir / d, uSunDir) * 0.5 + 0.5, 3.0);
  return uSunColor * lit * d * mix(0.007, 0.036, facing) * uIndoors * (1.0 - uNight);
}

vec3 applyHaze(vec3 col, vec3 wpos) {
  vec3 v = wpos - cameraPosition;
  float d = length(v);
  return mix(col, horizonColor(v / d), hazeAmount(wpos, d));
}
`

export type SurfacePatch = {
  /** Distinguishes compiled programs; one key per distinct GLSL body. */
  key: string
  uniforms?: Record<string, THREE.IUniform>
  vertexPars?: string
  vertexNormal?: string
  vertexTransform?: string
  fragmentPars?: string
  /** Runs after base colour; may edit `diffuseColor` and `surfaceAO`. */
  fragmentColor?: string
  /** Runs after normals; may edit `normal`. */
  fragmentNormal?: string
  /** Runs after roughness/metalness on standard materials. */
  fragmentRoughness?: string
  /** Runs after lighting; may edit `reflectedLight` and `totalEmissiveRadiance`. */
  fragmentLight?: string
  /**
   * Evaluates haze and lamp light per vertex. Right for anything with small
   * triangles that covers a lot of the screen (grass, crops, terrain).
   */
  vertexAir?: boolean
  /** Grass and leaves: busy enough to hide the cheaper, dithered shadow edge. */
  foliage?: boolean
  /** Surfaces the barn lamps can never reach, such as the top of its roof. */
  noLamps?: boolean
}

const LAMP_GLSL = /* glsl */ `
if (uLamp > 0.001) {
  for (int li = 0; li < ${LAMP_COUNT}; li++) {
    vec3 toLamp = uLampPos[li] - vWPos;
    float ld2 = dot(toLamp, toLamp);
    vec3 lampDir = normalize((viewMatrix * vec4(toLamp, 0.0)).xyz);
    float wrap = clamp(dot(geometryNormal, lampDir) * 0.75 + 0.25, 0.0, 1.0);
    float reach = clamp(1.0 - ld2 / 210.0, 0.0, 1.0);
    reflectedLight.directDiffuse += vec3(1.0, 0.56, 0.2) * uLamp * 17.0
      * reach * reach / (1.0 + ld2) * wrap * BRDF_Lambert(diffuseColor.rgb) * surfaceAO;
  }
}
`

const VERTEX_AIR_GLSL = /* glsl */ `
{
  vec3 toEye = vWPos - cameraPosition;
  float eyeDistance = length(toEye);
  vAir = vec4(horizonColor(toEye / eyeDistance), hazeAmount(vWPos, eyeDistance));
  vLampLight = vec3(0.0);
  if (uLamp > 0.001) {
    for (int li = 0; li < ${LAMP_COUNT}; li++) {
      vec3 toLamp = uLampPos[li] - vWPos;
      float ld2 = dot(toLamp, toLamp);
      float reach = clamp(1.0 - ld2 / 210.0, 0.0, 1.0);
      vLampLight += vec3(1.0, 0.56, 0.2) * uLamp * 11.0 * reach * reach / (1.0 + ld2);
    }
  }
}
`

/** Screen-space bump: one height sample instead of three. */
const BUMP_GLSL = /* glsl */ `
vec3 bumpNormal(vec3 n, float height, float amount) {
  vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition);
  vec3 r1 = cross(py, n), r2 = cross(n, px);
  float det = dot(px, r1);
  vec3 grad = sign(det) * (dFdx(height) * r1 + dFdy(height) * r2);
  return normalize(abs(det) * n - amount * grad);
}
`

/**
 * Three softens shadow edges with a per-pixel dither. Grass and leaves hide it,
 * but on smooth hides and walls it shows as a grid of dots. This takes the same
 * softness from nine fixed samples weighted as a 5x5 tent, so edges stay even.
 */
const EVEN_SHADOW_GLSL = /* glsl */ `
#if defined( USE_SHADOWMAP ) && defined( SHADOWMAP_TYPE_PCF )
float evenShadow(sampler2DShadow map, vec2 size, float intensity, float bias, float radius, vec4 coord) {
  vec3 at = coord.xyz / coord.w;
  at.z += bias;
  if (at.x < 0.0 || at.x > 1.0 || at.y < 0.0 || at.y > 1.0 || at.z > 1.0) return 1.0;
  vec2 texel = at.xy * size;
  vec2 base = floor(texel + 0.5);
  vec2 f = texel + 0.5 - base;
  base -= 0.5;
  vec2 w0 = 4.0 - 3.0 * f, w2 = 1.0 + 3.0 * f;
  const float w1 = 7.0;
  vec2 p0 = (base + (3.0 - 2.0 * f) / w0 - 2.0) / size;
  vec2 p1 = (base + (3.0 + f) / w1) / size;
  vec2 p2 = (base + f / w2 + 2.0) / size;
  float lit =
    w0.y * (w0.x * texture(map, vec3(p0.x, p0.y, at.z)) + w1 * texture(map, vec3(p1.x, p0.y, at.z)) + w2.x * texture(map, vec3(p2.x, p0.y, at.z))) +
    w1 * (w0.x * texture(map, vec3(p0.x, p1.y, at.z)) + w1 * texture(map, vec3(p1.x, p1.y, at.z)) + w2.x * texture(map, vec3(p2.x, p1.y, at.z))) +
    w2.y * (w0.x * texture(map, vec3(p0.x, p2.y, at.z)) + w1 * texture(map, vec3(p1.x, p2.y, at.z)) + w2.x * texture(map, vec3(p2.x, p2.y, at.z)));
  return mix(1.0, lit / 144.0, intensity);
}
#define getShadow evenShadow
#endif
`

export function patchMaterial<T extends THREE.Material>(
  uniforms: SceneUniforms,
  material: T,
  patch: SurfacePatch
): T {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, patch.uniforms)
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
varying vec3 vWPos;
uniform float uWind;
${ATMOSPHERE_GLSL}
${patch.vertexAir ? "varying vec4 vAir; varying vec3 vLampLight;" : ""}
${patch.vertexPars ?? ""}`
      )
      .replace(
        "#include <beginnormal_vertex>",
        `#include <beginnormal_vertex>\n${patch.vertexNormal ?? ""}`
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>\n${patch.vertexTransform ?? ""}`
      )
      .replace(
        "#include <project_vertex>",
        `#include <project_vertex>
vec4 patchedWorld = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
patchedWorld = instanceMatrix * patchedWorld;
#endif
vWPos = (modelMatrix * patchedWorld).xyz;
${patch.vertexAir ? VERTEX_AIR_GLSL : ""}`
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
varying vec3 vWPos;
${ATMOSPHERE_GLSL}
${patch.vertexAir ? "varying vec4 vAir; varying vec3 vLampLight;" : ""}
${patch.fragmentPars ?? ""}`
      )
      .replace(
        "#include <shadowmap_pars_fragment>",
        `#include <shadowmap_pars_fragment>\n${patch.foliage ? "" : EVEN_SHADOW_GLSL}`
      )
      .replace(
        "#include <clipping_planes_pars_fragment>",
        `#include <clipping_planes_pars_fragment>\n${BUMP_GLSL}`
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
float surfaceAO = 1.0;
${patch.fragmentColor ?? ""}`
      )
      .replace(
        "#include <metalnessmap_fragment>",
        `#include <metalnessmap_fragment>\n${patch.fragmentRoughness ?? ""}`
      )
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>\n${patch.fragmentNormal ?? ""}`
      )
      .replace(
        "#include <lights_fragment_end>",
        `#include <lights_fragment_end>
reflectedLight.indirectDiffuse *= surfaceAO;
reflectedLight.directDiffuse *= mix(1.0, surfaceAO, 0.35);
if (uIndoors > 0.01) {
  // Daylight in here has bounced off a good deal of timber and straw.
  float bounce = housed(vWPos) * uIndoors * (1.0 - uNight);
  reflectedLight.indirectDiffuse *= mix(vec3(1.0), vec3(1.75, 1.3, 0.86), bounce);
}
${
  patch.noLamps
    ? ""
    : patch.vertexAir
      ? "reflectedLight.directDiffuse += vLampLight * BRDF_Lambert(diffuseColor.rgb) * surfaceAO;"
      : LAMP_GLSL
}
${patch.fragmentLight ?? ""}`
      )
      .replace(
        "#include <opaque_fragment>",
        `outgoingLight = ${
          patch.vertexAir
            ? "mix(outgoingLight, vAir.rgb, vAir.a)"
            : "applyHaze(outgoingLight, vWPos)"
        };
if (uIndoors > 0.01) outgoingLight += sunbeams(vWPos);
#include <opaque_fragment>`
      )
  }
  material.customProgramCacheKey = () => patch.key
  return material
}

/** Depth material that repeats the vertex motion so shadows follow the surface. */
export function patchDepthMaterial(
  uniforms: SceneUniforms,
  patch: SurfacePatch
): THREE.MeshDepthMaterial {
  const material = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide })
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, patch.uniforms)
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
uniform sampler2D tNoise;
uniform float uTime;
uniform float uWind;
${patch.vertexPars ?? ""}`
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>\n${patch.vertexTransform ?? ""}`
      )
  }
  material.customProgramCacheKey = () => `${patch.key}-depth`
  return material
}

/**
 * Tileable noise atlas rendered once on the GPU.
 * R: broad fbm, G: fine fbm, B: cellular, A: per-texel grain.
 */
export function bakeNoise(renderer: THREE.WebGLRenderer, size = 512) {
  const target = new THREE.WebGLRenderTarget(size, size, {
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.RepeatWrapping,
    anisotropy: Math.min(4, renderer.capabilities.getMaxAnisotropy()),
  })
  const material = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: /* glsl */ `
      precision highp float;
      varying vec2 vUv;
      vec2 hash2(vec2 p, float per, float s) {
        p = mod(p, per) + s;
        vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
        q += dot(q, q.yzx + 33.33);
        return fract((q.xx + q.yz) * q.zy);
      }
      float gnoise(vec2 p, float per, float s) {
        vec2 i = floor(p), f = fract(p);
        vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
        vec2 a = hash2(i, per, s) * 2.0 - 1.0;
        vec2 b = hash2(i + vec2(1, 0), per, s) * 2.0 - 1.0;
        vec2 c = hash2(i + vec2(0, 1), per, s) * 2.0 - 1.0;
        vec2 d = hash2(i + vec2(1, 1), per, s) * 2.0 - 1.0;
        return mix(mix(dot(a, f), dot(b, f - vec2(1, 0)), u.x),
                   mix(dot(c, f - vec2(0, 1)), dot(d, f - vec2(1, 1)), u.x), u.y);
      }
      float fbm(vec2 p, float per, float s) {
        float a = 0.5, v = 0.0;
        for (int i = 0; i < 6; i++) {
          v += a * gnoise(p * per, per, s + float(i) * 17.0);
          per *= 2.0; a *= 0.5;
        }
        return v;
      }
      float cells(vec2 p, float per) {
        p *= per;
        vec2 i = floor(p), f = fract(p);
        float d = 1.0;
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
          vec2 o = vec2(x, y);
          d = min(d, length(o + hash2(i + o, per, 5.0) - f));
        }
        return d;
      }
      void main() {
        float broad = clamp(fbm(vUv, 5.0, 1.0) * 1.25 + 0.5, 0.0, 1.0);
        float fine = clamp(fbm(vUv, 22.0, 41.0) * 1.35 + 0.5, 0.0, 1.0);
        float cell = clamp(cells(vUv, 18.0), 0.0, 1.0);
        float grain = hash2(floor(vUv * ${size}.0), ${size}.0, 9.0).x;
        gl_FragColor = vec4(broad, fine, cell, grain);
      }`,
  })
  renderFullscreen(renderer, material, target)
  material.dispose()
  return target
}

export function renderFullscreen(
  renderer: THREE.WebGLRenderer,
  material: THREE.Material,
  target: THREE.WebGLRenderTarget
) {
  const scene = new THREE.Scene()
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material)
  quad.frustumCulled = false
  scene.add(quad)
  const previous = renderer.getRenderTarget()
  renderer.setRenderTarget(target)
  renderer.render(scene, new THREE.Camera())
  renderer.setRenderTarget(previous)
  quad.geometry.dispose()
}

/** Collects everything that needs an explicit dispose when the farm is left. */
export class Bin {
  private items: { dispose: () => void }[] = []

  add<T extends { dispose: () => void }>(item: T): T {
    this.items.push(item)
    return item
  }

  dispose() {
    for (const item of this.items) item.dispose()
    this.items = []
  }
}

export type SceneContext = {
  uniforms: SceneUniforms
  bin: Bin
  /** 1 on desktops, lower on phones and weak machines. */
  detail: number
}
