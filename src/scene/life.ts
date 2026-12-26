import * as THREE from "three"

import { ATMOSPHERE_GLSL, type SceneContext } from "./core"
import { terrainHeight } from "./layout"
import { createRng, lerp } from "./math"

/** Small moving things that make the still air feel inhabited. */
export function createAmbientLife(ctx: SceneContext): THREE.Group {
  const group = new THREE.Group()
  group.add(createBirds(ctx), createFireflies(ctx))
  return group
}

/** A loose flock crossing in front of the volcano by day. */
function createBirds(ctx: SceneContext) {
  const rng = createRng(17)
  const count = 9
  const geometry = ctx.bin.add(new THREE.InstancedBufferGeometry())
  // Two swept wings and a sliver of body; x is wingspan, z is flight direction.
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(
      [
        0, 0, 0.12, 0.26, 0, 0.1, 0, 0, -0.1, 0.26, 0, 0.1, 0.52, 0, -0.08,
        0.16, 0, -0.06, 0, 0, 0.12, 0, 0, -0.1, -0.26, 0, 0.1, -0.26, 0, 0.1,
        -0.16, 0, -0.06, -0.52, 0, -0.08, 0, 0, 0.24, 0.035, 0, 0, 0, 0, -0.26,
        0, 0, 0.24, 0, 0, -0.26, -0.035, 0, 0,
      ],
      3
    )
  )
  const seeds = new Float32Array(count * 4)
  for (let i = 0; i < count; i++) {
    seeds.set(
      [
        i * 2.6 + rng() * 3,
        rng() * 5 - Math.abs(i - 4) * 0.5,
        rng() * 12,
        rng(),
      ],
      i * 4
    )
  }
  geometry.setAttribute("aBird", new THREE.InstancedBufferAttribute(seeds, 4))
  geometry.instanceCount = count
  const material = ctx.bin.add(
    new THREE.ShaderMaterial({
      uniforms: ctx.uniforms,
      side: THREE.DoubleSide,
      transparent: true,
      vertexShader: /* glsl */ `
        attribute vec4 aBird;
        uniform float uTime;
        varying vec3 vW;
        void main() {
          float travel = mod(uTime * 5.2 + 58.0, 210.0) - 100.0;
          float glide = smoothstep(-0.2, 0.5, sin(uTime * 0.7 + aBird.w * 6.0));
          float flap = sin(uTime * (8.5 + aBird.w * 2.0) + aBird.w * 40.0) * mix(0.85, 0.12, glide);
          vec3 p = position * 1.7;
          p.y += abs(position.x) * flap * 1.6;
          vec3 center = vec3(travel - aBird.x, 21.0 + aBird.y + sin(uTime * 0.5 + aBird.w * 9.0) * 0.6, -118.0 - aBird.z);
          vW = center + vec3(p.z, p.y, -p.x);
          gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vW;
        ${ATMOSPHERE_GLSL}
        void main() {
          gl_FragColor = vec4(applyHaze(vec3(0.03, 0.032, 0.036), vW), 1.0 - uNight);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    })
  )
  const mesh = new THREE.Mesh(geometry, material)
  mesh.frustumCulled = false
  mesh.renderOrder = 10
  return mesh
}

/** Fireflies over the wet edge of the field, only after sunset. */
function createFireflies(ctx: SceneContext) {
  const rng = createRng(23)
  const count = Math.round(lerp(16, 34, ctx.detail))
  const position = new Float32Array(count * 3)
  const seed = new Float32Array(count)
  for (let i = 0; i < count; i++) {
    const d = lerp(6.5, 17, rng())
    const x = lerp(-0.12, 0.5, rng()) * d
    position.set([x, terrainHeight(x, -d) + lerp(0.25, 1.25, rng()), -d], i * 3)
    seed[i] = rng()
  }
  const geometry = ctx.bin.add(new THREE.BufferGeometry())
  geometry.setAttribute("position", new THREE.BufferAttribute(position, 3))
  geometry.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1))
  const material = ctx.bin.add(
    new THREE.ShaderMaterial({
      uniforms: ctx.uniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute float aSeed;
        uniform float uTime; uniform float uNight;
        varying float vGlow;
        void main() {
          vec3 p = position;
          float t = uTime * 0.35 + aSeed * 60.0;
          p += vec3(sin(t * 1.3) * 0.5, sin(t * 2.1) * 0.22, cos(t) * 0.4);
          vGlow = pow(max(0.0, sin(uTime * (0.8 + aSeed * 0.7) + aSeed * 50.0)), 5.0) * uNight;
          vec4 mv = viewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = projectionMatrix[1][1] * 34.0 / -mv.z * step(0.004, vGlow);
        }`,
      fragmentShader: /* glsl */ `
        varying float vGlow;
        void main() {
          float r = length(gl_PointCoord - 0.5) * 2.0;
          float a = exp(-r * r * 9.0) + exp(-r * r * 70.0) * 1.6;
          gl_FragColor = vec4(vec3(0.82, 0.95, 0.34) * a * vGlow * (1.0 - smoothstep(0.8, 1.0, r)), 0.0);
        }`,
    })
  )
  const points = new THREE.Points(geometry, material)
  points.frustumCulled = false
  points.renderOrder = 11
  return points
}
