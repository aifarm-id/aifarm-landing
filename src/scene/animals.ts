import * as THREE from "three"

import { buildAnimal, type AnimalMesh, type AnimalSpec } from "./anatomy"
import { lerp, smoothstep } from "./math"
import {
  patchDepthMaterial,
  patchMaterial,
  type Bin,
  type SceneContext,
  type SurfacePatch,
} from "./core"

export type { AnimalSpec }

function toGeometry(source: AnimalMesh["body"]): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute(
    "position",
    new THREE.BufferAttribute(source.position, 3)
  )
  geometry.setAttribute("normal", new THREE.BufferAttribute(source.normal, 3))
  geometry.setAttribute("aMask", new THREE.BufferAttribute(source.mask, 4))
  geometry.setAttribute("aAO", new THREE.BufferAttribute(source.ao, 1))
  if (source.joints && source.weights) {
    geometry.setAttribute(
      "skinIndex",
      new THREE.BufferAttribute(source.joints, 4)
    )
    geometry.setAttribute(
      "skinWeight",
      new THREE.BufferAttribute(source.weights, 4)
    )
  }
  geometry.setIndex(new THREE.BufferAttribute(source.index, 1))
  return geometry
}

function toAnimalGeometry(bin: Bin, mesh: AnimalMesh) {
  const geometry = bin.add(toGeometry(mesh.body))
  if (mesh.caster) geometry.userData.caster = bin.add(toGeometry(mesh.caster))
  geometry.userData.pivot = new THREE.Vector3(...mesh.pivot)
  geometry.userData.headSpace = new THREE.Matrix4()
    .fromArray(mesh.headMatrix)
    .invert()
  geometry.userData.rig = mesh.rig
  return geometry
}

/** Sculpts the herd off the main thread; falls back to inline if workers fail. */
export async function sculptAnimals<K extends string>(
  bin: Bin,
  specs: Record<K, AnimalSpec>,
  signal: AbortSignal
): Promise<Record<K, THREE.BufferGeometry>> {
  const names = Object.keys(specs) as K[]
  // Finest meshes first, so the slow ones never start last.
  const queue = [...names].sort((a, b) => specs[a].cell - specs[b].cell)
  const out = {} as Record<K, THREE.BufferGeometry>
  const crew = Math.min(
    3,
    Math.max(1, (navigator.hardwareConcurrency || 4) - 1)
  )
  await Promise.all(
    Array.from({ length: crew }, () => {
      const bench = openBench(signal)
      return (async () => {
        for (
          let name = queue.shift();
          name && !signal.aborted;
          name = queue.shift()
        ) {
          const mesh = await bench.sculpt(specs[name])
          if (mesh) out[name] = toAnimalGeometry(bin, mesh)
        }
        bench.close()
      })()
    })
  )
  return out
}

/** One worker that sculpts an animal at a time, or this thread if it can't. */
function openBench(signal: AbortSignal) {
  let worker: Worker | null = null
  let settle: ((mesh: AnimalMesh | null) => void) | null = null
  const close = () => {
    worker?.terminate()
    worker = null
    settle?.(null)
    signal.removeEventListener("abort", close)
  }
  try {
    worker = new Worker(new URL("./sculpt.worker.ts", import.meta.url), {
      type: "module",
    })
    signal.addEventListener("abort", close, { once: true })
  } catch {
    // Workers blocked, for example by a strict content policy.
  }
  return {
    close,
    sculpt: (spec: AnimalSpec) =>
      new Promise<AnimalMesh | null>((resolve) => {
        if (!worker) return resolve(signal.aborted ? null : buildAnimal(spec))
        settle = resolve
        worker.onmessage = (event: MessageEvent<AnimalMesh>) =>
          resolve(event.data)
        worker.onerror = () => {
          worker?.terminate()
          worker = null
          resolve(signal.aborted ? null : buildAnimal(spec))
        }
        worker.postMessage(spec)
      }),
  }
}

export type Coat = {
  base: THREE.ColorRepresentation
  marking: THREE.ColorRepresentation
  /** 0 solid, 1 dark head and patches, 2 bay with dorsal stripe, 3 Ongole, 4 wool */
  pattern: 0 | 1 | 2 | 3 | 4
  seed: number
  scale?: number
}

/** The breeds on the farm, named once so markings match their records. */
export const COATS = {
  etawa: { base: "#d2cabb", marking: "#4a2413", pattern: 1, seed: 0.17 },
  saanen: { base: "#d6ccba", marking: "#cdb48a", pattern: 0, seed: 0.4 },
  bay: { base: "#7a4526", marking: "#1d120c", pattern: 2, seed: 0.63 },
  wool: { base: "#d2c7b0", marking: "#b79f80", pattern: 4, seed: 0.2 },
  ongole: { base: "#cbc4b9", marking: "#5b5650", pattern: 3, seed: 0.8 },
} satisfies Record<string, Coat>

export type Habits = {
  kind: "goat" | "sheep" | "cow"
  /** Head down in the grass, rather than up and about. */
  grazing?: boolean
  /** How much it fidgets: kids more, animals at the feed barrier less. */
  lively?: number
}

/** Everything about an animal that moves while its hooves stay put. */
type Limbs = {
  /** Head pitch and yaw. */
  move: { value: THREE.Vector2 }
  /** Lift of the left and right ear. */
  ears: { value: THREE.Vector2 }
  /** Tail swing sideways, and lift. */
  tail: { value: THREE.Vector2 }
  /** Jaw opening, and slide sideways. */
  jaw: { value: THREE.Vector2 }
  /** Weight shifted forwards, down and sideways over the hooves. */
  shift: { value: THREE.Vector3 }
  /** How far each hoof is off the ground. */
  legs: { value: THREE.Vector4 }
}

export type AnimalMotion = {
  mesh: THREE.Mesh
  move: THREE.Vector2
  limbs: Limbs
  phase: number
  habits: Habits
  /** 1 while it is up and looking around. */
  headUp: number
}

const ANIMAL_VERTEX_PARS = /* glsl */ `
attribute vec4 aMask;
attribute float aAO;
uniform vec3 uPivot, uTailRoot, uShift;
uniform vec2 uMove, uEars, uTail, uJaw, uKneeY;
uniform vec4 uKneeX, uLegs;
uniform float uBreath;
uniform mat4 uHeadSpace;
varying vec3 vRest;
varying vec3 vRestN;
varying vec3 vAxisX;
varying vec3 vAxisY;
varying vec4 vMask;
varying float vAO;
mat3 headTurn(float w) {
  float a = uMove.x * w, b = uMove.y * w;
  float ca = cos(a), sa = sin(a), cb = cos(b), sb = sin(b);
  mat3 pitch = mat3(ca, sa, 0.0, -sa, ca, 0.0, 0.0, 0.0, 1.0);
  mat3 yaw = mat3(cb, 0.0, -sb, 0.0, 1.0, 0.0, sb, 0.0, cb);
  return yaw * pitch;
}
mat2 turn2(float a) { return mat2(cos(a), sin(a), -sin(a), cos(a)); }

// Moves a point of the resting body, and its normal, to where they are now.
void enliven(inout vec3 p, inout vec3 n) {
  vec3 rest = p;
  bool hide = aMask.w < 0.5;
  if (aMask.x > 0.6) {
    mat3 toHead = mat3(uHeadSpace);
    vec3 hp = (uHeadSpace * vec4(rest, 1.0)).xyz;
    vec3 slip = vec3(0.0);
    if (hide) {
      // Below the line of the mouth the jaw swings open and grinds sideways.
      float jaw = smoothstep(0.006, -0.012, hp.y + 0.083 + (hp.x - 0.15) * 0.42) * smoothstep(0.02, 0.1, hp.x);
      slip = vec3(-0.12, -1.0, 0.0) * uJaw.x * jaw * hp.x / 0.17 + vec3(0.0, 0.0, uJaw.y * jaw);
    } else if (aMask.w < 1.5 || aMask.w > 3.5) {
      // Ears lift from the root; the tag rides along halfway down.
      float along = aMask.w < 1.5 ? aMask.y : 0.5;
      float lift = (hp.z > 0.0 ? uEars.x : uEars.y) * along * along;
      slip = vec3(-0.35, 1.0, sign(hp.z) * 0.45) * lift;
    }
    p += transpose(toHead) * slip / dot(toHead[0], toHead[0]);
  }
  mat3 posed = headTurn(aMask.x);
  p = uPivot + posed * (p - uPivot);
  n = posed * n;

  if (hide && aMask.z > 0.0) {
    mat2 swing = turn2(uTail.x * aMask.z), lift = turn2(uTail.y * aMask.z);
    p -= uTailRoot;
    p.yz = swing * p.yz; n.yz = swing * n.yz;
    p.xy = lift * p.xy; n.xy = lift * n.xy;
    p += uTailRoot;
  }

  // One leg at a time comes up: the knee rises and the cannon folds under it.
  float hind = step(rest.x, 0.0), right = step(rest.z, 0.0);
  float raised = hind > 0.5 ? (right > 0.5 ? uLegs.w : uLegs.z) : (right > 0.5 ? uLegs.y : uLegs.x);
  float kneeY = hind > 0.5 ? uKneeY.y : uKneeY.x;
  if (hide && raised > 0.0 && aMask.x < 0.05) {
    float kneeX = hind > 0.5 ? (right > 0.5 ? uKneeX.w : uKneeX.z) : (right > 0.5 ? uKneeX.y : uKneeX.x);
    float below = smoothstep(kneeY * 1.12, kneeY * 0.88, rest.y);
    // The belly beside the leg stays out of it.
    float leg = smoothstep(kneeY * 2.0, kneeY, rest.y) * (1.0 - aMask.y)
      * smoothstep(kneeY * 0.85, kneeY * 0.4, abs(rest.x - kneeX)) * smoothstep(0.0, kneeY * 0.2, abs(rest.z));
    mat2 fold = turn2((hind > 0.5 ? 0.34 : -0.85) * raised * below);
    vec2 knee = vec2(kneeX, kneeY);
    p.xy = knee + fold * (p.xy - knee);
    n.xy = fold * n.xy;
    p.xy += vec2(hind > 0.5 ? 0.02 : 0.1, hind > 0.5 ? 0.24 : 0.12) * kneeY * raised * leg;
  }

  // The hooves stay where they are while the body leans over them.
  float top = kneeY * 2.4;
  float height = clamp(rest.y / top, 0.0, 1.0);
  float breath = sin(uTime * uBreath + uPivot.y * 9.0) * 0.011 * top;
  p += n * breath * (1.0 - aMask.x) * step(aMask.w, 0.5) * smoothstep(0.62, 0.9, rest.y / top) * smoothstep(0.2, 0.7, abs(rest.z) / (0.24 * top));
  p += vec3(uShift.x, uShift.y, uShift.z) * height;
}
`

const flat = () => ({ value: new THREE.Vector2() })

export function createAnimal(
  ctx: SceneContext,
  geometry: THREE.BufferGeometry,
  coat: Coat,
  phase: number,
  habits: Habits
): AnimalMotion {
  const limbs: Limbs = {
    move: flat(),
    ears: flat(),
    tail: flat(),
    jaw: flat(),
    shift: { value: new THREE.Vector3() },
    legs: { value: new THREE.Vector4() },
  }
  const { knees, tail } = geometry.userData.rig as NonNullable<
    AnimalMesh["rig"]
  >
  const patch: SurfacePatch = {
    key: "animal",
    uniforms: {
      uPivot: { value: geometry.userData.pivot },
      uHeadSpace: { value: geometry.userData.headSpace },
      uMove: limbs.move,
      uEars: limbs.ears,
      uTail: limbs.tail,
      uJaw: limbs.jaw,
      uShift: limbs.shift,
      uLegs: limbs.legs,
      uTailRoot: { value: new THREE.Vector3(...tail) },
      uKneeX: { value: new THREE.Vector4(...knees.map((knee) => knee[0])) },
      uKneeY: { value: new THREE.Vector2(knees[0][1], knees[2][1]) },
      uBreath: { value: habits.kind === "cow" ? 1.5 : 2.3 },
      uCoatA: { value: new THREE.Color(coat.base) },
      uCoatB: { value: new THREE.Color(coat.marking) },
      uPattern: { value: coat.pattern },
      uSeed: { value: coat.seed },
      uSize: { value: coat.scale ?? 1 },
    },
    vertexPars: ANIMAL_VERTEX_PARS,
    vertexNormal: /* glsl */ `
      vRestN = objectNormal;
      vec3 livePoint = position;
      enliven(livePoint, objectNormal);
      mat3 posed = headTurn(aMask.x);
      vAxisX = normalMatrix * posed[0];
      vAxisY = normalMatrix * posed[1];`,
    vertexTransform: /* glsl */ `
      vRest = position; vMask = aMask; vAO = aAO;
      transformed = livePoint;`,
    fragmentPars: /* glsl */ `
      uniform vec3 uCoatA; uniform vec3 uCoatB;
      uniform float uPattern; uniform float uSeed; uniform float uSize;
      uniform mat4 uHeadSpace;
      varying vec3 vRest; varying vec3 vRestN; varying vec3 vAxisX; varying vec3 vAxisY; varying vec4 vMask; varying float vAO;
      vec2 hairSpace(vec3 p) {
        vec2 q = abs(vRestN.y) > 0.72 ? p.xz : p.xy;
        return mat2(0.93, 0.36, -0.36, 0.93) * q;
      }
      float woolField(vec3 p) {
        return texture2D(tNoise, p.xy * vec2(1.25, 1.5) + p.z * 0.9 + uSeed).b * 0.7
          + texture2D(tNoise, p.xy * 2.6 + p.z * 1.7).g * 0.3;
      }
      float hairCoarse(vec3 p) { return texture2D(tNoise, hairSpace(p) * vec2(2.1, 10.0)).g; }
      float hairField(vec3 p, float coarse) {
        return coarse * 0.5 + texture2D(tNoise, hairSpace(p) * vec2(4.2, 24.0)).g * 0.5;
      }`,
    fragmentColor: /* glsl */ `
      vec3 rp = vRest / uSize;
      float part = floor(vMask.w + 0.5);
      float blot = texture2D(tNoise, rp.xy * 0.31 + rp.z * 0.23 + uSeed).r;
      float mott = texture2D(tNoise, rp.xy * 1.9 + rp.z * 1.1 + uSeed).g;
      float coarseHair = hairCoarse(rp);
      float hair = hairField(rp, coarseHair);
      vec3 coat = uCoatA;
      float mark = 0.0;
      if (uPattern < 0.5) {
        coat *= mix(vec3(1.0), vec3(0.95, 0.86, 0.7), smoothstep(0.6, 0.78, rp.y) * 0.5 * mott);
      } else if (uPattern < 1.5) {
        mark = smoothstep(0.34, 0.4, vMask.x + (blot - 0.5) * 0.9 + (hair - 0.5) * 0.16);
        mark = max(mark, smoothstep(0.615, 0.64, blot + (hair - 0.5) * 0.07) * step(vMask.x, 0.3));
      } else if (uPattern < 2.5) {
        float spine = smoothstep(0.035, 0.018, abs(rp.z) + (hair - 0.5) * 0.02) * smoothstep(0.6, 0.7, rp.y) * smoothstep(0.7, 0.9, vRestN.y);
        float legs = smoothstep(0.34, 0.24, rp.y + (mott - 0.5) * 0.1);
        mark = max(spine, legs * 0.85) * step(vMask.x, 0.4) + smoothstep(0.93, 1.0, vMask.x) * 0.35 * mott;
        coat *= mix(0.78, 1.2, smoothstep(0.35, 0.7, rp.y));
      } else if (uPattern < 3.5) {
        mark = smoothstep(0.55, 0.85, rp.x * 0.75 + rp.y * 0.55 + (mott - 0.5) * 0.35) * 0.5;
        mark += smoothstep(0.56, 0.5, rp.y / 1.0) * step(rp.x, -0.76) * 1.0;
      } else {
        mark = smoothstep(0.42, 0.62, vMask.x) * 0.25;
        hair = woolField(rp);
        coat *= 1.08 - 0.26 * hair;
      }
      vec3 hp = (uHeadSpace * vec4(vRest, 1.0)).xyz;
      float onHead = smoothstep(0.75, 0.95, vMask.x) * step(part, 0.5);
      float slope = hp.y + hp.x * 0.42;
      if (uPattern > 0.5 && uPattern < 2.5) {
        // White blaze from poll to nose, with an uneven hairline.
        float blaze = smoothstep(0.016, 0.009, abs(hp.z + 0.002) + (hair - 0.5) * 0.012 - hp.x * 0.035)
          * smoothstep(-0.02, 0.012, slope) * smoothstep(-0.02, 0.03, hp.x);
        mark *= 1.0 - blaze * onHead;
      }
      coat = mix(coat, uCoatB, clamp(mark, 0.0, 1.0));
      coat *= uPattern > 3.5 ? 1.0 : (0.8 + 0.4 * hair) * (0.92 + 0.16 * mott);
      // Everyday dirt on the legs and belly.
      float muddy = smoothstep(0.3, 0.02, rp.y) * 0.5 + smoothstep(-0.4, -0.95, vRestN.y) * 0.2;
      coat = mix(coat, vec3(0.15, 0.095, 0.052), muddy * (0.45 + 0.6 * mott));
      vec3 skin = vec3(0.6, 0.3, 0.23);
      coat = mix(coat, skin * (0.85 + 0.3 * mott), vMask.y * step(part, 0.5) * 0.88);
      {
        // Face: bare nose, nostrils, mouth line and dark eyelids.
        vec3 nose = mix(vec3(0.055, 0.042, 0.04), skin * 0.8, step(uPattern, 0.5) * 0.8);
        coat = mix(coat, nose, smoothstep(0.155, 0.178, hp.x) * smoothstep(-0.1, -0.075, hp.y) * onHead * 0.8);
        float nostril = smoothstep(0.0095, 0.0045, length((hp - vec3(0.18, -0.062, 0.012 * sign(hp.z))) * vec3(0.8, 1.35, 1.0)));
        float mouth = smoothstep(0.0032, 0.0012, abs(hp.y + 0.083 + (hp.x - 0.15) * 0.42)) * smoothstep(0.085, 0.11, hp.x);
        float lid = smoothstep(0.021, 0.014, length((hp.xy - vec2(0.051, 0.012)) * vec2(0.82, 1.15)));
        coat *= 1.0 - onHead * clamp(nostril * 0.95 + mouth * 0.75 + lid * 0.72, 0.0, 0.95);
      }
      coat = mix(coat, vec3(0.045, 0.036, 0.03), smoothstep(0.045, 0.034, rp.y) * step(part, 0.5));
      surfaceAO = vAO * mix(0.5, 1.0, smoothstep(-0.9, 0.35, vRestN.y));
      float partRough = 0.86;
      if (part > 0.5) {
        if (part < 1.5) {
          vec3 outer = mix(uCoatA, uCoatB, step(0.5, uPattern) * step(uPattern, 1.5));
          vec3 inner = mix(skin * 0.95, outer, 0.18 + 0.4 * smoothstep(0.32, 0.5, abs(vMask.z - 0.5)));
          coat = outer * (0.72 + 0.5 * hair);
          coat = mix(coat, inner, gl_FrontFacing ? 1.0 : 0.0);
        } else if (part < 2.5) {
          coat = mix(vec3(0.2, 0.15, 0.1), vec3(0.065, 0.05, 0.04), vMask.y) * (0.8 + 0.4 * sin(vMask.y * 60.0) * 0.4);
          partRough = 0.5;
        } else if (part < 3.5) {
          coat = vec3(0.02, 0.012, 0.007);
          partRough = 0.07;
          surfaceAO = 0.8;
        } else {
          vec2 tuv = vMask.yz;
          coat = vec3(0.95, 0.62, 0.03);
          vec2 inset = (tuv - vec2(0.36, 0.16)) / vec2(0.56, 0.68);
          if (all(greaterThan(inset, vec2(0.0))) && all(lessThan(inset, vec2(1.0)))) {
            float bit = texture2D(tNoise, (floor(inset * 7.0) + 0.5 + uSeed * 90.0) / 512.0).a;
            coat = mix(vec3(0.92), vec3(0.015), step(0.5, bit));
          }
          partRough = 0.38;
        }
      }
      diffuseColor.rgb = coat;`,
    fragmentRoughness: "roughnessFactor = partRough;",
    fragmentNormal: /* glsl */ `
      if (part < 0.5) {
        // Hair relief, differentiated along the coat and turned into view space.
        vec3 ax = normalize(vAxisX), ay = normalize(vAxisY), az = cross(ax, ay);
        bool top = abs(vRestN.y) > 0.72;
        vec2 grad;
        if (uPattern > 3.5) {
          grad = vec2(woolField(rp + vec3(0.012, 0.0, 0.0)) - hair, woolField(rp + vec3(0.0, 0.012, 0.012)) - hair) * -0.7 * (1.0 - vMask.x);
        } else {
          vec2 q = hairSpace(rp);
          grad = vec2(texture2D(tNoise, (q + vec2(0.003, 0.0)) * vec2(2.1, 10.0)).g,
                      texture2D(tNoise, (q + vec2(0.0, 0.003)) * vec2(2.1, 10.0)).g) - coarseHair;
          grad *= 0.34;
        }
        normal = normalize(normal - ax * grad.x - (top ? az : ay) * grad.y);
      }`,
    fragmentLight: /* glsl */ `
      if (part < 1.5) {
        // Backlit hair glows at grazing angles.
        float rim = pow(1.0 - clamp(dot(geometryNormal, geometryViewDir), 0.0, 1.0), 3.0);
        float facing = clamp(dot(geometryNormal, directLight.direction) * 0.6 + 0.4, 0.0, 1.0);
        reflectedLight.directDiffuse += directLight.color * BRDF_Lambert(sqrt(diffuseColor.rgb)) * rim * facing * 0.5;
      }
      if (part > 0.5 && part < 1.5) {
        reflectedLight.directDiffuse += directLight.color * BRDF_Lambert(vec3(0.62, 0.2, 0.1))
          * clamp(dot(-geometryNormal, directLight.direction), 0.0, 1.0) * 0.55;
      }`,
  }
  const material = ctx.bin.add(
    new THREE.MeshStandardMaterial({
      side: THREE.DoubleSide,
      metalness: 0,
      roughness: 0.86,
      envMapIntensity: 0.55,
    })
  )
  patchMaterial(ctx.uniforms, material, patch)
  const mesh = new THREE.Mesh(geometry, material)
  mesh.receiveShadow = true
  mesh.frustumCulled = false
  const caster = new THREE.Mesh(
    geometry.userData.caster as THREE.BufferGeometry,
    ctx.bin.add(
      new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })
    )
  )
  caster.castShadow = true
  caster.frustumCulled = false
  // It only exists for the shadow map; the picture itself skips its triangles.
  caster.onBeforeRender = () => caster.geometry.setDrawRange(0, 0)
  caster.onAfterRender = () => caster.geometry.setDrawRange(0, Infinity)
  mesh.add(caster)
  caster.customDepthMaterial = ctx.bin.add(
    patchDepthMaterial(ctx.uniforms, {
      key: "animal",
      uniforms: patch.uniforms,
      vertexPars: ANIMAL_VERTEX_PARS,
      vertexTransform:
        "vec3 unusedNormal = vec3(0.0); enliven(transformed, unusedNormal);",
    })
  )
  return { mesh, move: limbs.move.value, limbs, phase, habits, headUp: 1 }
}

const TURN = Math.PI * 2
/** A random number from -1 to 1 that is always the same for the same `n`. */
const chance = (n: number) => {
  const v = Math.sin(n * 127.1 + 11.7) * 43758.5453
  return (v - Math.floor(v)) * 2 - 1
}
/** Holds still, then moves on to another random place: a glance, not a sway. */
const linger = (t: number, hold: number, quick: number, seed: number) => {
  const n = Math.floor(t / hold)
  const on = smoothstep(1 - quick / hold, 1, t / hold - n)
  return lerp(chance(n + seed), chance(n + 1 + seed), on)
}
/** Something it does every so often: runs from 0 to 1, and is 0 in between. */
const spell = (t: number, every: number, length: number, seed: number) => {
  const n = Math.floor(t / every)
  const start = (chance(n + seed) * 0.5 + 0.5) * (every - length)
  const p = (t - n * every - start) / length
  return p > 0 && p < 1 ? p : 0
}
const swell = (p: number) => Math.sin(p * Math.PI)

/**
 * What a contented animal does all day: chews, glances about, flicks its ears
 * and tail, breathes, leans from one side to the other and picks up a hoof.
 * `calm` leaves only the slow parts, for visitors who prefer less motion.
 */
export function animateAnimal(
  animal: AnimalMotion,
  time: number,
  calm = false
) {
  const { limbs, habits, phase } = animal
  const { kind, grazing = false, lively = 1 } = habits
  const t = time * (0.85 + lively * 0.15) + phase * 7.3
  const seed = phase * 91
  const cow = kind === "cow"
  const size = cow ? 1.7 : 1
  const fuss = calm ? 0 : lively

  // Grazers look up now and then, still chewing.
  const up = grazing ? spell(t, 21, 6.5, seed + 1) : 0.5
  animal.headUp = grazing
    ? smoothstep(0, 0.16, up) * smoothstep(1, 0.86, up)
    : 1
  if (calm && grazing) animal.headUp = 0
  const down = 1 - animal.headUp

  const glance = linger(t, cow ? 5.2 : 3.7, cow ? 1.1 : 0.55, seed)
  const tilt = linger(t, 4.6, 0.7, seed + 40)
  const tug = grazing ? spell(t, 2.6, 0.7, seed + 7) : 0
  limbs.move.value.set(
    animal.headUp *
      (grazing ? 1.08 + 0.07 * tilt : (cow ? 0.05 : 0.085) * tilt * lively) +
      down * (0.035 * Math.sin(t * 2.1) + 0.17 * swell(tug)),
    lerp((cow ? 0.2 : 0.3) * lively, 0.17, down) * glance +
      0.03 * Math.sin(t * 0.6) +
      down * 0.05 * Math.sin(tug * TURN)
  )

  // Chewing goes round rather than up and down, and stops for a while.
  const chewing =
    down * 0.7 +
    animal.headUp * smoothstep(-0.5, -0.2, linger(t, 7, 0.6, seed + 80))
  const bite = t * TURN * (cow ? 0.95 : lerp(1.5, 2.3, down))
  limbs.jaw.value
    .set(0.011 * (1 - Math.cos(bite)), 0.0125 * Math.sin(bite))
    .multiplyScalar(chewing * (calm ? 0.5 : 1))

  const flick = (offset: number) => {
    const p = spell(t, 4.4, 0.55, seed + offset)
    return (
      0.055 * swell(p) * Math.abs(Math.sin(p * TURN * 1.5)) * fuss +
      0.012 * Math.sin(t * 0.9 + offset)
    )
  }
  limbs.ears.value.set(flick(13), flick(29))

  // Goats wag short and fast; cattle swing the whole tail at flies.
  const wag = spell(t, cow ? 6 : 5, cow ? 3.2 : 1.5, seed + 51)
  limbs.tail.value.set(
    (cow
      ? 0.1 * Math.sin(t * 1.1) + 0.62 * swell(wag) * Math.sin(wag * TURN * 2)
      : (kind === "sheep" ? 0.45 : 0.85) *
        swell(wag) *
        Math.sin(wag * TURN * 6)) * (calm ? 0.2 : 1),
    kind === "goat" ? -0.3 * swell(wag) * fuss : 0
  )

  // It takes the weight off a leg before picking it up.
  const n = Math.floor(t / 7.5)
  const lift = calm ? 0 : swell(spell(t, 7.5, 1.1, seed + 23))
  const which = Math.floor((chance(n + seed + 61) * 0.5 + 0.5) * 3.999)
  const raised = smoothstep(0.25, 0.9, lift) * Math.min(1.1, lively)
  limbs.legs.value.set(0, 0, 0, 0).setComponent(which, raised)
  const away = which % 2 ? 1 : -1
  limbs.shift.value.set(
    0.018 * linger(t, 8.3, 1.8, seed + 5) * size,
    (-0.006 * lift - 0.004 * (0.5 + 0.5 * Math.sin(t * 0.8))) * size,
    (0.021 * linger(t, 6.1, 1.5, seed + 9) * (1 - lift) + 0.026 * away * lift) *
      size *
      (calm ? 0.4 : 1)
  )
}
