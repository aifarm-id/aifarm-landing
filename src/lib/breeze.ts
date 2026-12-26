/**
 * Brings the farm picture to life without a 3D engine. A small map, rendered
 * together with the picture, says how far away each spot is, what bends in the
 * wind, and where the sky and the animals' heads are; one shader does the rest.
 */

export type Breeze = {
  /** Shows what the image element has loaded, fading over from the last one. */
  show: () => void
  dispose: () => void
}

const MAP = "/scene/farm-motion.webp"
/** The phone picture's place within the full one, as [left, width]. */
const PHONE_CROP: Region = [749 / 1920, 873 / 1920]
const FADE = 0.9
/** Sharper than this the picture has nothing more to show. */
const MAX_HEIGHT = 900
/** How far the view turns towards the cursor, in radians. */
const TURN = { x: 0.032, y: 0.012 }

type Region = [left: number, width: number]

const VERTEX = `#version 300 es
in vec2 aCorner;
uniform vec4 uView;
uniform float uLife;
out vec2 vAt;
void main() {
  // Moves in a little, so there is some picture to spare when the view turns.
  vec2 corner = aCorner * vec2(0.5, -0.5) / (1.0 + 0.05 * uLife);
  vAt = uView.xy + (corner + 0.5) * uView.zw;
  gl_Position = vec4(aCorner, 0.0, 1.0);
}`

const FRAGMENT = `#version 300 es
precision highp float;
in vec2 vAt;
out vec4 color;
uniform sampler2D uFrom, uTo, uMap;
uniform float uFade, uTime, uLife;
uniform vec2 uRegion, uTurn;

const float ASPECT = 1920.0 / 713.0;
/** Half the size of the view, one metre in front of the camera that took it. */
const vec2 LENS = vec2(ASPECT, -1.0) * tan(radians(16.5));

/** How far it circles as it turns; at 1.0 it pivots on what is 6 m away. */
const float ORBIT = 1.15;

// The map holds three greyscale tiles, one above the other.
float map(float tile, vec2 at) {
  return texture(uMap, vec2(at.x, (clamp(at.y, 0.004, 0.996) + tile) / 3.0)).r;
}
float nearness(vec2 at) { return map(0.0, at); }
float skyAt(vec2 at) { return map(2.0, at) * (1.0 - smoothstep(0.02, 0.07, nearness(at))); }
vec3 picture(vec2 at) {
  vec2 uv = vec2((at.x - uRegion.x) / uRegion.y, at.y);
  return mix(texture(uFrom, uv).rgb, texture(uTo, uv).rgb, uFade);
}
vec3 cloudsAt(vec2 at, float drift) {
  vec2 moved = at - vec2(drift, 0.0);
  return picture(mix(at, moved, step(0.9, skyAt(moved))));
}

void main() {
  vec2 inside = smoothstep(0.0, 0.05, vAt) * smoothstep(1.0, 0.95, vAt);
  vec2 at = vec2(uRegion.x + vAt.x * uRegion.y, vAt.y);

  // The camera turns while circling the animals in front: those stay put and
  // everything behind them swings past, the further away the more.
  vec2 turn = uTurn * uLife;
  vec2 ray = (at * 2.0 - 1.0) * LENS;
  ray = (ray + turn) / (1.0 - dot(ray, turn));
  vec2 q = at;
  for (int i = 0; i < 5; i++)
    q = 0.5 + 0.5 * (ray - turn * ORBIT * nearness(q)) / LENS;
  float close = nearness(q);
  float size = min(close * 1.6, 1.0);

  // Gusts roll over the ground, so they are worked out in metres.
  float z = 6.0 / max(close, 0.06);
  float x = (q.x - 0.5) * 1.6 * z;
  float gust = 0.5 + 0.5 * sin(x * 0.35 + z * 0.22 - uTime * 0.95
    + 1.3 * sin(z * 0.17 + x * 0.11 + uTime * 0.23));
  gust *= 0.6 + 0.4 * sin(x * 0.13 - uTime * 0.37);
  float flutter = 0.6 * sin(x * 6.0 + z * 3.0 - uTime * 3.1)
    + 0.4 * sin(x * 11.0 + q.y * 90.0 + uTime * 4.3);
  float bend = map(1.0, q) * uLife;
  float sway = bend * mix(0.0005, 0.0026, size) * (gust + flutter * 0.24);
  q += vec2(-sway, sway * 0.3 * ASPECT) * inside;

  float beast = map(2.0, q) * smoothstep(0.16, 0.22, close) * uLife;
  float mood = q.x * 9.0;
  q += beast * size * inside * vec2(
    0.0042 * sin(uTime * 0.66 + mood) * sin(uTime * 0.29 + mood * 2.0),
    0.0017 * ASPECT * sin(uTime * 0.92 + mood * 1.7));

  vec3 col = picture(q);
  float sky = skyAt(q) * uLife;
  if (sky > 0.01) {
    // Two copies drift and take turns, so the clouds never reach an end.
    float a = fract(uTime * 0.025), b = fract(a + 0.5);
    vec3 drifting = mix(cloudsAt(q, (a - 0.5) * 0.011), cloudsAt(q, (b - 0.5) * 0.011), abs(a * 2.0 - 1.0));
    col = mix(col, drifting, sky);
  }
  col *= 1.0 + bend * (gust - 0.45) * 0.2 * size;
  color = vec4(col, 1.0);
}`

const load = async (src: string) => {
  const image = new Image()
  image.src = src
  await image.decode()
  return image
}

export async function createBreeze(
  host: HTMLElement,
  image: HTMLImageElement,
  signal: AbortSignal
): Promise<Breeze | null> {
  const [map] = await Promise.all([load(MAP), image.decode()])
  if (signal.aborted) return null

  const canvas = document.createElement("canvas")
  canvas.className = "absolute inset-0 size-full"
  const gl = canvas.getContext("webgl2", {
    alpha: false,
    antialias: false,
    powerPreference: "low-power",
  })
  if (!gl) return null

  const program = gl.createProgram()
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ] as const) {
    const shader = gl.createShader(type)
    if (!shader) return null
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
  }
  gl.linkProgram(program)
  // Let the driver compile in the background instead of holding up the page.
  const background = gl.getExtension("KHR_parallel_shader_compile")
  while (
    background &&
    !gl.getProgramParameter(program, background.COMPLETION_STATUS_KHR)
  ) {
    await new Promise((resolve) => setTimeout(resolve, 20))
    if (signal.aborted || gl.isContextLost()) return null
  }
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.warn("Farm motion is off:", gl.getProgramInfoLog(program))
    return null
  }
  gl.useProgram(program)
  const at = (name: string) => gl.getUniformLocation(program, name)
  const uniforms = {
    view: at("uView"),
    fade: at("uFade"),
    time: at("uTime"),
    life: at("uLife"),
    region: at("uRegion"),
    turn: at("uTurn"),
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 3, -1, -1, 3]),
    gl.STATIC_DRAW
  )
  const corner = gl.getAttribLocation(program, "aCorner")
  gl.enableVertexAttribArray(corner)
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0)

  const upload = (unit: number, source: HTMLImageElement) => {
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source)
  }
  gl.uniform1i(at("uMap"), 2)
  upload(2, map)

  let region: Region = [0, 1]
  let shown = ""
  /** Texture unit the picture is fading to. */
  let front = 1
  let fade = 1
  const show = () => {
    if (!image.complete || !image.naturalWidth || image.currentSrc === shown)
      return
    const phone = image.naturalWidth < image.naturalHeight * 2
    const next: Region = phone ? PHONE_CROP : [0, 1]
    const sameCrop = shown !== "" && next[0] === region[0]
    shown = image.currentSrc
    region = next
    front = 1 - front
    upload(front, image)
    gl.uniform1i(at("uFrom"), 1 - front)
    gl.uniform1i(at("uTo"), front)
    gl.uniform2f(uniforms.region, ...region)
    fade = sameCrop ? 0 : 1
    resize()
  }

  /** Repeats the image's own `object-fit: cover` on the canvas. */
  const resize = () => {
    const { clientWidth: w, clientHeight: h } = host
    if (!w || !h || !image.naturalWidth) return
    const density = Math.min(window.devicePixelRatio, 2, MAX_HEIGHT / h)
    canvas.width = Math.round(w * density)
    canvas.height = Math.round(h * density)
    gl.viewport(0, 0, canvas.width, canvas.height)
    const scale = Math.max(w / image.naturalWidth, h / image.naturalHeight)
    const sw = w / (image.naturalWidth * scale)
    const sh = h / (image.naturalHeight * scale)
    const [px, py] = getComputedStyle(image)
      .objectPosition.split(" ")
      .map((part) => parseFloat(part) / 100)
    gl.uniform4f(uniforms.view, (1 - sw) * px, (1 - sh) * py, sw, sh)
  }

  const pointer = { x: 0, y: 0 }
  const lean = { x: 0, y: 0 }
  let time = 0
  let last = 0
  let raf = 0
  let visible = true
  const draw = () => {
    // Without a mouse, the viewpoint drifts a little by itself.
    const idle = Math.sin(time * 0.13) * 0.25
    gl.uniform2f(
      uniforms.turn,
      (lean.x + idle) * TURN.x,
      -(lean.y + idle * 0.3) * TURN.y
    )
    gl.uniform1f(uniforms.time, time)
    gl.uniform1f(uniforms.fade, fade * fade * (3 - 2 * fade))
    // Starts exactly as the picture underneath, then the wind picks up.
    gl.uniform1f(uniforms.life, Math.min(1, time / 2.5) ** 2)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  const frame = (now: number) => {
    raf = 0
    const moving =
      fade < 1 ||
      Math.abs(pointer.x - lean.x) + Math.abs(pointer.y - lean.y) > 0.01
    // Half the frames are plenty for a breeze, and kinder to batteries.
    if (now - last > (moving ? 10 : 28)) {
      const dt = last ? Math.min((now - last) / 1000, 0.1) : 0
      last = now
      time += dt
      fade = Math.min(1, fade + dt / FADE)
      const follow = 1 - Math.exp(-dt * 2.6)
      lean.x += (pointer.x - lean.x) * follow
      lean.y += (pointer.y - lean.y) * follow
      draw()
    }
    schedule()
  }
  const schedule = () => {
    if (!raf && visible && !document.hidden && !signal.aborted)
      raf = requestAnimationFrame(frame)
  }
  const wake = () => {
    last = 0
    schedule()
  }

  const controls = new AbortController()
  const listen = { signal: controls.signal, passive: true }
  window.addEventListener(
    "pointermove",
    (event) => {
      if (event.pointerType === "touch") return
      pointer.x = (event.clientX / window.innerWidth) * 2 - 1
      pointer.y = (event.clientY / window.innerHeight) * 2 - 1
    },
    listen
  )
  document.addEventListener("visibilitychange", wake, listen)
  const sizes = new ResizeObserver(() => {
    resize()
    draw()
  })
  const sight = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    wake()
  })

  show()
  draw()
  host.append(canvas)
  sizes.observe(host)
  sight.observe(host)
  schedule()

  return {
    show,
    dispose() {
      cancelAnimationFrame(raf)
      controls.abort()
      sizes.disconnect()
      sight.disconnect()
      canvas.remove()
      gl.getExtension("WEBGL_lose_context")?.loseContext()
    },
  }
}
