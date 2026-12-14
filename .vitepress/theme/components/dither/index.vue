<script lang="ts" setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'

/**
 * Seconds the motion takes to ease in
 */
const EASE_IN = 4

/**
 * Draws a full screen triangle
 */
const VERTEX = `
attribute vec2 position;
void main() { gl_Position = vec4(position, 0.0, 1.0); }
`

/**
 * A wide ring dropping in from the top right, dithered into 3 pixel dots that stream along it
 */
const FRAGMENT = `
precision highp float;
uniform vec2 size;
uniform float time;
uniform float dark;

const float pitch = 3.0;

float bayer2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }

float hash(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

void main() {
  vec2 pixel = vec2(floor(gl_FragCoord.x), size.y - 1.0 - floor(gl_FragCoord.y));
  vec2 cell = floor(pixel / pitch);
  vec2 inside = mod(pixel, pitch);
  if (inside.x > pitch - 1.5 || inside.y > pitch - 1.5) discard;

  vec2 at = cell * pitch;
  vec2 uv = at / size;

  float breathe = 1.0 + 0.012 * sin(time * 0.35);
  vec2 centre = vec2(0.86, -0.42) * size;
  vec2 radii = vec2(0.46, 0.78) * size * breathe;
  vec2 n = (at - centre) / radii;
  float r = length(n);
  float angle = atan(n.y, n.x);

  float flow = noise(vec2(angle * 52.0 - time * 1.8, r * 14.0 - time * 0.4));
  float shimmer = noise(vec2(angle * 140.0 + time * 2.6, 3.0));

  float v = exp(-pow((r - 1.0) * 26.0, 2.0)) * 1.1 * (0.85 + 0.3 * shimmer);
  v += r > 1.0
    ? exp(-pow((r - 1.0) * 5.5, 2.0)) * 0.42 * (0.7 + 0.6 * flow)
    : exp(-pow((1.0 - r) * 9.0, 2.0)) * 0.12 * (0.7 + 0.6 * flow);

  float fade = clamp((uv.x - 0.34) / 0.36, 0.0, 1.0) * clamp(1.0 - (uv.y - 0.55) / 0.4, 0.0, 1.0);
  v *= fade;

  float seed = hash(cell * 1.37);
  float star = step(1.0 - 0.0016 * (0.35 + fade), seed) * step(-0.2, sin(time * (1.0 + seed * 2.0) + hash(cell) * 40.0));

  float lit = max(step(bayer4(cell) + 0.03, v), star);
  if (lit < 0.5) discard;
  gl_FragColor = vec4(vec3(dark), 1.0);
}
`

/**
 * The canvas, one pixel per CSS pixel
 */
const canvas = ref<HTMLCanvasElement | null>(null)

/**
 * Stops everything on unmount
 */
let stop: (() => void) | null = null

/**
 * Compiles one shader stage, or null if it fails
 * @param gl the context
 * @param type vertex or fragment
 * @param source the GLSL
 * @returns The shader, or null
 */
const compile = (
  gl: WebGLRenderingContext,
  type: number,
  source: string,
): WebGLShader | null => {
  const shader = gl.createShader(type)
  if (shader === null) return null
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (gl.getShaderParameter(shader, gl.COMPILE_STATUS) === true) return shader

  gl.deleteShader(shader)
  return null
}

/**
 * Sets up WebGL and runs the animation, returning a function that stops it
 * @param element the canvas
 * @returns The stop function, or null without WebGL
 */
const start = (element: HTMLCanvasElement): (() => void) | null => {
  const gl = element.getContext('webgl', {
    /**
     * Pixels stay hard edged
     */
    antialias: false,
    /**
     * The fragment shader writes premultiplied colour
     */
    premultipliedAlpha: true,
  })
  if (gl === null) return null

  const vertex = compile(gl, gl.VERTEX_SHADER, VERTEX)
  const fragment = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT)
  const program = gl.createProgram()
  if (vertex === null || fragment === null) return null
  gl.attachShader(program, vertex)
  gl.attachShader(program, fragment)
  gl.linkProgram(program)
  if (gl.getProgramParameter(program, gl.LINK_STATUS) !== true) return null
  gl.useProgram(program)

  const buffer = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 3, -1, -1, 3]),
    gl.STATIC_DRAW,
  )
  const position = gl.getAttribLocation(program, 'position')
  gl.enableVertexAttribArray(position)
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0)

  const size = gl.getUniformLocation(program, 'size')
  const time = gl.getUniformLocation(program, 'time')
  const dark = gl.getUniformLocation(program, 'dark')
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  let elapsed = 0
  let previous: number | null = null
  let began: number | null = null
  let frame = 0
  let visible = true

  const resize = (): void => {
    const parent = element.parentElement
    const width = Math.max(1, parent?.clientWidth ?? 1)
    const height = Math.max(1, parent?.clientHeight ?? 1)
    element.width = width
    element.height = height
    element.style.width = `${String(width)}px`
    element.style.height = `${String(height)}px`
    gl.viewport(0, 0, width, height)
    gl.uniform2f(size, width, height)
  }

  const render = (): void => {
    gl.uniform1f(time, elapsed)
    gl.uniform1f(
      dark,
      document.documentElement.classList.contains('dark') ? 1 : 0,
    )
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  const tick = (now: number): void => {
    began ??= now
    const ease = Math.min(1, (now - began) / (EASE_IN * 1000))
    const step = previous === null ? 0 : Math.min(now - previous, 100)
    elapsed += (step / 1000) * ease * ease * (3 - 2 * ease)
    previous = now
    render()
    frame = requestAnimationFrame(tick)
  }

  const play = (): void => {
    cancelAnimationFrame(frame)
    previous = null
    if (still || !visible) {
      render()
      return
    }

    frame = requestAnimationFrame(tick)
  }

  const resizes = new ResizeObserver((): void => {
    resize()
    render()
  })
  if (element.parentElement !== null) resizes.observe(element.parentElement)
  const views = new IntersectionObserver(([entry]): void => {
    visible = entry?.isIntersecting ?? true
    play()
  })
  views.observe(element)
  const themes = new MutationObserver(render)
  themes.observe(document.documentElement, {
    /**
     * The dark class lives here
     */
    attributeFilter: ['class'],
  })

  resize()
  play()
  return (): void => {
    cancelAnimationFrame(frame)
    resizes.disconnect()
    views.disconnect()
    themes.disconnect()
    gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
}

onMounted(() => {
  if (canvas.value !== null) stop = start(canvas.value)
})

onBeforeUnmount(() => {
  stop?.()
})
</script>

<template>
  <canvas ref="canvas" class="dither" aria-hidden="true" />
</template>

<style scoped>
.dither {
  position: absolute;
  top: 0;
  left: 0;
  image-rendering: pixelated;
}
</style>
