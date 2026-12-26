import * as THREE from "three"

import { CAT_EYE, CAT_EYEBALL, CAT_HEAD, EYE_RADIUS } from "./cat-anatomy"
import { patchMaterial, type SceneContext } from "./core"
import { createRng } from "./math"

/**
 * An orange tabby's coat. The skin is painted in the shader, and up close the fur
 * stands off it: the same body drawn again in thin layers, each a little further
 * out, keeping only the pixels where a hair is still that long.
 */

export type CoatUniforms = {
  /** 1 is eyes shut. */
  uBlink: { value: number }
  /** How much of the fur is drawn as layers, so the skin can darken under it. */
  uFluff: { value: number }
  uLayers: { value: number }
  tFur: { value: THREE.Data3DTexture }
}

const NOISE = 64

/** Random specks through a volume, so hairs have no seams wherever they grow. */
export function createCoatUniforms(ctx: SceneContext): CoatUniforms {
  const random = createRng(9)
  const data = new Uint8Array(NOISE ** 3 * 2)
  for (let i = 0; i < data.length; i++) data[i] = random() * 256
  const fur = ctx.bin.add(new THREE.Data3DTexture(data, NOISE, NOISE, NOISE))
  fur.format = THREE.RGFormat
  fur.wrapS = fur.wrapT = fur.wrapR = THREE.RepeatWrapping
  fur.magFilter = THREE.LinearFilter
  fur.minFilter = THREE.LinearMipmapLinearFilter
  fur.generateMipmaps = true
  fur.needsUpdate = true
  return {
    uBlink: { value: 0 },
    uFluff: { value: 0 },
    uLayers: { value: 1 },
    tFur: { value: fur },
  }
}

const vec3 = (p: readonly number[]) =>
  `vec3(${p.map((v) => v.toFixed(4)).join(", ")})`

const FUR_GLSL = /* glsl */ `
  uniform float uBlink, uFluff, uLayers;
  varying vec3 vRest; varying vec3 vRestN; varying vec4 vMask; varying float vAO;
  varying float vShell, vFur;
  const vec3 HEAD = ${vec3(CAT_HEAD)};
  const vec3 EYE = ${vec3(CAT_EYE)};
  const vec3 BALL = ${vec3(CAT_EYEBALL)};

  // Which way the coat lies: back along the flanks, down the legs and chest, and
  // away from the nose all over the face.
  vec3 furFlow(vec3 p, vec3 n, float onHead, float onTail) {
    vec3 d = mix(vec3(-1.0, -0.4, 0.0), vec3(-0.2, -1.0, 0.0),
      max(smoothstep(0.34, 0.2, p.y), smoothstep(0.36, 0.5, p.x)));
    d = mix(d, vec3(-1.0, 0.0, 0.0), onTail);
    d = mix(d, normalize(p - HEAD - vec3(0.2, -0.03, 0.0)), onHead);
    d -= n * dot(n, d);
    return d / max(length(d), 0.2);
  }
  // Lips turned up at the corners.
  float lipAt(float z) {
    return -0.075 - 0.017 * sin(min(z / 0.05, 1.0) * 2.1) + 0.03 * smoothstep(0.036, 0.07, z);
  }
  float furLength(vec3 p, vec3 n, float onHead, float onTail) {
    float len = mix(0.022, 0.042, smoothstep(0.2, -0.7, n.y) * smoothstep(0.2, 0.3, p.y));
    len = mix(len, 0.044, smoothstep(0.36, 0.52, p.x) * smoothstep(0.36, 0.5, p.y));
    len = mix(len, 0.011, smoothstep(0.26, 0.14, p.y));
    len *= smoothstep(0.0, 0.035, p.y);
    len = mix(len, 0.042, onTail);
    vec3 hp = p - HEAD;
    float face = smoothstep(0.02, 0.16, hp.x);
    len = mix(len, mix(0.026, 0.005, face) + 0.02 * smoothstep(0.08, 0.15, abs(hp.z)) * smoothstep(0.02, -0.06, hp.y), onHead);
    vec3 m = vec3(1.0, 1.0, hp.z < 0.0 ? -1.0 : 1.0);
    len *= mix(1.0, smoothstep(0.034, 0.066, length(hp - EYE * m)), onHead);
    float lips = smoothstep(0.003, 0.014, abs(hp.y - lipAt(abs(hp.z)))) + smoothstep(0.07, 0.08, abs(hp.z)) + smoothstep(0.11, 0.08, hp.x);
    len *= mix(1.0, min(lips, 1.0), onHead);
    len *= mix(1.0, smoothstep(0.022, 0.034, length((hp - vec3(0.212, -0.026, 0.0)) * vec3(0.7, 1.1, 1.0))), onHead);
    return len;
  }`

const LID_GLSL = /* glsl */ `
  // A lid lies on the eyeball, from its edge (t = 0) back under the brow.
  void lidAt(float s, float t, float upper, float side, out vec3 at, out vec3 out3) {
    vec3 ahead = normalize(vec3(0.9, 0.05, 0.44));
    vec3 aside = normalize(vec3(-ahead.z, 0.0, ahead.x));
    vec3 above = cross(aside, ahead);
    float across = s * 1.3;
    float q = across / 0.8;
    float gap = pow(max(0.0, 1.0 - q * q), 0.62);
    float slant = 0.09 * clamp(q, -1.4, 1.4) * (1.0 - 1.9 * uBlink);
    float shut = slant - 0.3 * gap;
    float edge = upper > 0.5 ? mix(slant + 0.5 * gap, shut - 0.03, uBlink) : mix(slant - 0.6 * gap, shut, uBlink);
    float el = mix(edge, upper > 0.5 ? 1.5 : -1.5, t);
    out3 = cos(el) * (cos(across) * ahead + sin(across) * aside) + sin(el) * above;
    at = out3 * ${EYE_RADIUS.toFixed(4)} * (1.035 + 0.06 * exp(-pow(t * 5.0 - 0.7, 2.0)));
    vec3 mirror = vec3(1.0, 1.0, side);
    at = HEAD + BALL * mirror + at * mirror;
    out3 *= mirror;
  }`

const PAINT_GLSL = /* glsl */ `
  float stripe(float at, float width) {
    float d = abs(fract(at) - 0.5);
    return smoothstep(width, width * 0.45, d);
  }
  const vec3 LINER = vec3(0.05, 0.022, 0.014);`

export function createCoat(
  ctx: SceneContext,
  uniforms: CoatUniforms,
  /** Draws the fur's layers rather than the cat itself. */
  layers: boolean
) {
  const material = ctx.bin.add(
    new THREE.MeshStandardMaterial({
      side: layers ? THREE.FrontSide : THREE.DoubleSide,
      metalness: 0,
      roughness: 0.84,
      envMapIntensity: 0.55,
      alphaTest: layers ? 0.5 : 0,
      alphaToCoverage: layers,
    })
  )
  if (layers) {
    // Soft edges are written as transparency, which must not reach the canvas:
    // the page behind it would show through.
    material.blending = THREE.CustomBlending
    material.blendSrc = THREE.OneFactor
    material.blendDst = THREE.ZeroFactor
    material.blendSrcAlpha = THREE.OneFactor
    material.blendDstAlpha = THREE.OneFactor
  }
  return patchMaterial(ctx.uniforms, material, {
    key: layers ? "cat-fur" : "cat",
    uniforms,
    vertexPars: `
      attribute vec4 aMask; attribute float aAO;
      ${FUR_GLSL}
      ${LID_GLSL}`,
    vertexNormal: /* glsl */ `
      vRest = position; vRestN = objectNormal; vMask = aMask; vAO = aAO;
      if (aMask.w > 3.5) {
        lidAt(aMask.y, aMask.z, step(aMask.w, 4.5), sign(position.z), vRest, vRestN);
        objectNormal = vRestN;
      }`,
    vertexTransform: /* glsl */ `
      transformed = vRest;
      {
        float onHead = smoothstep(0.3, 0.8, aMask.x);
        float onTail = aMask.w < 0.5 ? smoothstep(0.0, 0.06, aMask.z) : 0.0;
        vFur = aMask.w < 0.5 ? furLength(position, vRestN, onHead, onTail)
          : aMask.w < 1.5 ? 0.013 * smoothstep(0.0, 0.1, aMask.y) : 0.0;
        vShell = 0.0;
        ${
          layers
            ? `vShell = float(gl_InstanceID + 1) / uLayers;
        transformed += vRestN * vFur * vShell * 0.85 + furFlow(position, vRestN, onHead, onTail) * vFur * vShell * vShell * 0.8;`
            : ""
        }
        // Breathing.
        transformed += vRestN * sin(uTime * 2.1) * 0.006
          * smoothstep(0.2, 0.4, position.y) * smoothstep(-0.5, -0.1, position.x) * smoothstep(0.42, 0.2, position.x);
      }`,
    fragmentPars: `
      uniform highp sampler3D tFur;
      ${FUR_GLSL}
      ${PAINT_GLSL}`,
    fragmentColor: /* glsl */ `
      vec3 rp = vRest;
      vec2 hairs = texture(tFur, rp * 3.4).rg;
      vec2 tuft = texture(tFur, rp * 0.85 + 0.31).rg;
      ${
        layers
          ? `// Hairs end at different heights, in tufts.
      float tufted = mix(0.05, 0.36, smoothstep(0.008, 0.035, vFur));
      float grown = (mix(hairs.r, tuft.r, tufted) - 0.5) * 2.3 + 0.5;
      float left = grown - mix(-0.12, 0.84, vShell);
      if (left < -0.12 || vFur < 0.003) discard;
      diffuseColor.a = 0.5 + left * 3.0;`
          : ""
      }
      float part = floor(vMask.w + 0.5);
      float hair = hairs.r * 0.6 + tuft.r * 0.4;
      float onHead = smoothstep(0.3, 0.8, vMask.x);
      float onTail = part < 0.5 ? step(0.001, vMask.z) : 0.0;
      vec3 hp = rp - HEAD;
      // Hairs carry their colour past the edge of a marking.
      if (part < 0.5)
        rp += furFlow(rp, vRestN, onHead, onTail) * (hairs.g - 0.5) * (0.012 + vFur * 1.1);
      vec3 mp = rp - HEAD;
      float blot = texture2D(tNoise, rp.xy * 0.42 + rp.z * 0.3 + 0.37).r;
      float mott = texture2D(tNoise, rp.xy * 1.6 + rp.z * 1.1).g;
      vec3 orange = mix(vec3(0.66, 0.17, 0.01), vec3(0.82, 0.31, 0.045), mott * 0.7 + hairs.g * 0.3);
      vec3 rust = vec3(0.34, 0.056, 0.004);
      vec3 cream = mix(vec3(0.8, 0.64, 0.45), vec3(0.84, 0.76, 0.64), hairs.g);

      // Mackerel tabby: bands that taper down the flanks, bars on the legs and
      // rings round the tail.
      float body = (1.0 - onHead) * (1.0 - onTail);
      float lean = (rp.y - 0.55) * (0.5 + rp.x * 1.4);
      float bands = stripe(rp.x * 8.6 + lean * 1.8 + (blot - 0.5) * 2.4, 0.34 * smoothstep(0.24, 0.72, rp.y) + 0.03)
        * smoothstep(0.3, 0.46, rp.y) * smoothstep(0.24, 0.5, mott + rp.y * 0.24);
      float spine = smoothstep(0.075, 0.03, abs(rp.z)) * smoothstep(0.66, 0.74, rp.y);
      float bars = stripe(rp.y * 11.0 + rp.x * 2.0, 0.27) * smoothstep(0.42, 0.34, rp.y) * smoothstep(0.1, 0.17, rp.y) * 0.8;
      float mark = max(max(bands, spine), bars) * body;
      mark = max(mark, max(stripe(vMask.z * 6.5 + 0.2 + (hairs.g - 0.5) * 0.12, 0.3) * 0.85, smoothstep(0.86, 0.94, vMask.z)) * onTail);

      // The M on its forehead, and lines sweeping back from the eyes.
      float brow = smoothstep(0.045, 0.075, mp.y) * smoothstep(-0.16, -0.03, mp.x);
      float lines = stripe(abs(mp.z) * 15.5 + 0.5 + (mp.y - 0.1) * 2.6, 0.22) * brow;
      float cheek = stripe(mp.y * 11.0 + mp.x * 5.0 + 0.2, 0.24) * smoothstep(0.1, 0.135, abs(mp.z)) * smoothstep(0.09, -0.02, mp.x);
      mark = max(mark, max(lines, cheek * 0.85) * onHead);
      vec3 coat = mix(orange, rust, clamp(mark, 0.0, 1.0) * 0.78);

      // Cream below: belly, bib, chin, muzzle and four socks.
      float pale = smoothstep(-0.3, -0.75, vRestN.y) * smoothstep(0.52, 0.4, rp.y);
      pale = max(pale, smoothstep(0.42, 0.5, rp.x) * smoothstep(0.76, 0.62, rp.y - (rp.x - 0.45) * 0.35) * (1.0 - onHead));
      pale = max(pale, smoothstep(0.115, 0.085, rp.y) * (1.0 - onTail));
      float muzzle = length((mp - vec3(0.176, -0.07, 0.0)) * vec3(1.0, 1.15, 0.86));
      pale = max(pale, smoothstep(0.105, 0.075, muzzle) * onHead);
      pale = max(pale, smoothstep(-0.095, -0.14, mp.y) * smoothstep(-0.02, 0.05, mp.x) * onHead);
      pale = clamp(pale, 0.0, 1.0) * (1.0 - onTail);
      coat = mix(coat, cream, pale * 0.95);

      vec3 mirror = vec3(1.0, 1.0, hp.z < 0.0 ? -1.0 : 1.0);
      if (part < 0.5) {
        // Pale fur round the eyes, and a dark line running down from the corner.
        vec3 around = (mp - EYE * mirror) * vec3(0.8, 1.1, 0.95);
        float near = length(around);
        coat = mix(coat, cream, smoothstep(0.075, 0.05, near) * onHead * mix(0.5, 0.25, smoothstep(-0.02, 0.03, around.y)));
        vec3 tear = hp - vec3(0.166, 0.012, 0.043) * mirror;
        coat = mix(coat, LINER * 2.0, smoothstep(0.011, 0.004, length(tear * vec3(0.6, 0.7, 1.5))) * onHead * 0.6);
        // The mouth, below a line down from the nose.
        float mz = abs(hp.z);
        float lip = lipAt(mz);
        float mouth = max(smoothstep(0.0042, 0.001, abs(hp.y - lip)) * smoothstep(0.072, 0.056, mz),
          smoothstep(0.0032, 0.001, mz) * step(hp.y, -0.036) * step(-0.077, hp.y));
        coat = mix(coat, vec3(0.11, 0.035, 0.026), mouth * smoothstep(0.06, 0.1, hp.x) * onHead * 0.85);
        // Rows of specks that the whiskers grow from.
        vec2 pad = vec2(mz * 38.0 + floor(hp.y * 66.0) * 0.4, hp.y * 66.0);
        float speck = smoothstep(0.3, 0.12, length((fract(pad) - 0.5) * vec2(0.8, 1.0)));
        coat *= 1.0 - speck * smoothstep(0.034, 0.042, mz) * smoothstep(0.082, 0.07, mz) * smoothstep(-0.082, -0.074, hp.y)
          * smoothstep(-0.03, -0.038, hp.y) * smoothstep(0.1, 0.13, hp.x) * onHead * 0.5;
        // Pink nose leather: wide on top, notched below, with a freckle or two.
        vec2 np = vec2(mz, hp.y + 0.021);
        float leather = max(np.x - 0.0255 + max(0.0, -np.y) * 0.95, max(np.y - 0.011, -np.y - 0.021));
        float onNose = smoothstep(0.003, -0.002, leather) * smoothstep(0.17, 0.185, hp.x) * onHead;
        vec3 pink = vec3(0.66, 0.24, 0.19) * (0.9 + 0.2 * hairs.g);
        pink = mix(pink, LINER * 1.4, smoothstep(0.0038, 0.0024, length(hp.zy - vec2(0.012, -0.014)))
          + smoothstep(0.003, 0.0018, length(hp.zy - vec2(-0.015, -0.019))));
        pink = mix(pink, vec3(0.05, 0.012, 0.01), smoothstep(0.0066, 0.004, length((np - vec2(0.0125, -0.0085)) * vec2(0.75, 1.25))));
        coat = mix(coat, pink, onNose);
        // Grooves between its toes.
        float leg = rp.x > 0.0 ? 0.138 : 0.178;
        float toe = abs(fract((abs(rp.z) - leg) / 0.027) - 0.5) - 0.5;
        float groove = smoothstep(0.13, 0.02, abs(toe)) * smoothstep(0.052, 0.04, abs(abs(rp.z) - leg)) * smoothstep(0.052, 0.03, rp.y)
          * smoothstep(0.0, 0.03, rp.x > 0.0 ? rp.x - 0.4 : rp.x + 0.37);
        coat *= 1.0 - groove * 0.6 * (1.0 - onTail);
      }
      surfaceAO = mix(vAO, 1.0, 0.35 * pale) * mix(0.62, 1.0, smoothstep(-0.9, 0.3, vRestN.y));
      float partRough = 0.84;
      float shine = 0.0;
      if (part < 0.5) {
        ${
          layers
            ? `// Light sinks into the coat, so hairs darken towards their roots.
        coat *= mix(1.0, mix(mix(0.55, 0.78, pale), 1.12, vShell) * (0.86 + 0.28 * hairs.g), smoothstep(0.003, 0.02, vFur));`
            : `coat *= mix(0.88 + 0.24 * hair, mix(0.55, 0.78, pale), uFluff * smoothstep(0.004, 0.02, vFur));`
        }
      } else if (part < 1.5) {
        float edge = smoothstep(0.26, 0.47, abs(vMask.z - 0.5));
        vec3 inner = mix(vec3(0.74, 0.33, 0.25), cream, max(edge, smoothstep(0.62, 0.95, vMask.y)) * 0.75);
        vec3 outer = mix(orange, rust, 0.15 + 0.5 * vMask.y) * (0.82 + 0.36 * hair);
        coat = ${layers ? "outer * mix(0.7, 1.1, vShell)" : "gl_FrontFacing ? inner * (0.5 + 0.5 * smoothstep(0.0, 0.5, vMask.y)) : outer"};
      } else if (part < 2.5) {
        coat = mix(vec3(0.95), cream, vMask.z);
        partRough = 0.5;
      } else if (part < 3.5) {
        // Amber eyes. The pupil is a slit by day and wide open at dusk.
        vec3 out3 = normalize(hp - BALL * mirror);
        vec3 gaze = normalize(vec3(0.92, 0.05, 0.37) * mirror);
        vec3 flat3 = normalize(vec3(-gaze.z, 0.0, gaze.x));
        float u = dot(out3, flat3) / 0.74, v = dot(out3, cross(flat3, gaze)) / 0.74;
        float ring = length(vec2(u, v));
        float spoke = texture2D(tNoise, vec2(atan(v, u) * 0.9, ring * 0.12)).g;
        float fibre = texture2D(tNoise, vec2(atan(v, u) * 3.2, ring * 0.3 + 0.5)).g;
        vec3 iris = mix(vec3(0.62, 0.56, 0.06), vec3(0.86, 0.36, 0.015), smoothstep(0.25, 0.75, ring + (spoke - 0.5) * 0.5));
        iris *= 0.62 + 0.8 * fibre;
        iris *= 1.0 - 0.55 * smoothstep(0.74, 1.0, ring);
        float pupil = length(vec2(u / mix(0.4, 0.64, uNight), v / 0.7));
        coat = mix(iris, vec3(0.004), smoothstep(1.06, 0.94, pupil));
        coat = mix(coat, vec3(0.03, 0.014, 0.01), smoothstep(0.96, 1.06, ring));
        // The upper lid throws a little shade.
        coat *= mix(0.45, 1.0, smoothstep(0.72, 0.36, v));
        partRough = 0.045;
        surfaceAO = 0.95;
        shine = smoothstep(1.08, 0.8, pupil) * uNight;
      } else {
        float t = vMask.z;
        coat = mix(cream, mix(orange, rust, part < 4.5 ? 0.25 : 0.0), smoothstep(0.08, part < 4.5 ? 0.3 : 0.6, t) * (part < 4.5 ? 0.85 : 0.45)) * (0.78 + 0.3 * hair);
        coat = mix(LINER, coat, smoothstep(0.075, 0.14, t));
        partRough = mix(0.4, 0.84, smoothstep(0.05, 0.12, t));
        surfaceAO = 0.9;
      }
      diffuseColor.rgb = coat;`,
    fragmentRoughness: "roughnessFactor = partRough;",
    fragmentNormal: layers
      ? "normal = normalize(normal + (viewMatrix * vec4(hairs.rgr - 0.5, 0.0)).xyz * 0.5 * smoothstep(0.0, 0.03, vFur));"
      : /* glsl */ `
      if (part < 0.5) normal = bumpNormal(normal, hair, 0.0011 * (1.0 - uFluff));
      // Lids are mirrored, not turned, so one pair faces the other way.
      if (part > 3.5) normal *= faceDirection;`,
    fragmentLight: /* glsl */ `
      // At dusk its eyes catch the light when it looks your way.
      totalEmissiveRadiance += vec3(0.62, 0.78, 0.2) * shine * smoothstep(0.7, 0.97, dot(geometryNormal, geometryViewDir));
      if (part > 2.5 && part < 3.5) {
        // The open sky, mirrored as a point of light high in each eye.
        vec3 sky = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz + vec3(-0.45, 0.0, 0.35));
        float glint = smoothstep(0.989, 0.9935, dot(geometryNormal, normalize(geometryViewDir + sky * 0.62)));
        totalEmissiveRadiance += mix(vec3(0.9, 0.95, 1.0), vec3(0.16, 0.2, 0.26), uNight) * glint;
      }
      if (part < 1.5) {
        // Backlit fur glows at grazing angles.
        float rim = pow(1.0 - clamp(dot(geometryNormal, geometryViewDir), 0.0, 1.0), 3.0);
        float facing = clamp(dot(geometryNormal, directLight.direction) * 0.6 + 0.4, 0.0, 1.0);
        reflectedLight.directDiffuse += directLight.color * BRDF_Lambert(sqrt(diffuseColor.rgb)) * rim * facing * ${layers ? "0.5 * vShell" : "0.6 * (1.0 - uFluff)"};
      }
      if (part > 0.5 && part < 1.5)
        reflectedLight.directDiffuse += directLight.color * BRDF_Lambert(vec3(0.7, 0.24, 0.12))
          * clamp(dot(-geometryNormal, directLight.direction), 0.0, 1.0) * 0.6;`,
  })
}
