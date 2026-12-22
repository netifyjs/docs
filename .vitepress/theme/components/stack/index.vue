<script lang="ts" setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'

import Trace from '#theme/components/trace/index.vue'
import type { Faces } from '#theme/types/faces/index'
import type { Layer } from '#theme/types/layer/index'
import { Isometric } from '#theme/utils/isometric/index'
import { Loop, type Parts, type Timeline } from '#theme/utils/loop/index'

/**
 * A note beside one slab
 */
type Note = {
  /**
   * Path naming the slab
   */
  readonly label: string
  /**
   * What a read looks like there
   */
  readonly detail: string
}

/**
 * Plan width of every slab
 */
const SIZE = 200

/**
 * How tall a slab is
 */
const THICK = 20

/**
 * Air between slabs
 */
const GAP = 30

/**
 * Where the notes' lines end
 */
const RAIL = 222

/**
 * One write on its way down, listed bottom first
 */
const NOTES: readonly Note[] = [
  { label: '/socket', detail: '00 0C 02 7B 22 6F 6B …' },
  { label: '/bytebuf', detail: 'pooled buffer, 15 bytes' },
  { label: '/codec', detail: 'one frame, packet id 2' },
  { label: '/pipeline', detail: 'Moved { x: 3, y: 9 }' },
  { label: '/handler', detail: 'context.write(reply)' },
]

/**
 * Slabs with their faces and notes worked out
 */
const LAYERS: readonly Layer[] = NOTES.map(
  (note: Note, index: number): Layer => ({
    label: note.label,
    detail: note.detail,
    faces: Isometric.box(0, 0, SIZE, index * (THICK + GAP), THICK),
    edge: Isometric.project(SIZE, 0, index * (THICK + GAP) + THICK / 2),
  }),
)

/**
 * Floor height of the logo tile
 */
const SUMMIT = NOTES.length * (THICK + GAP)

/**
 * Faces of the logo tile
 */
const TILE: Faces = Isometric.box(0, 0, SIZE, SUMMIT, THICK)

/**
 * Plan width of the raised key on the tile
 */
const KEY = 76

/**
 * How far the key stands proud of the tile
 */
const KEY_THICK = 16

/**
 * Faces of the key
 */
const KEY_FACES: Faces = Isometric.box(
  (SIZE - KEY) / 2,
  (SIZE - KEY) / 2,
  KEY,
  SUMMIT + THICK,
  KEY_THICK,
)

/**
 * Plan width of the logo on the key
 */
const MARK_SIZE = 44

/**
 * Lays the 18 unit mark flat across the key
 */
const MARK: string = Isometric.lid(
  (SIZE - MARK_SIZE) / 2,
  SUMMIT + THICK + KEY_THICK,
  MARK_SIZE / 18,
)

/**
 * Where the notes start
 */
const TOP = (LAYERS[LAYERS.length - 1]?.edge[1] ?? 0) - 24

/**
 * Where the notes end
 */
const BOTTOM = (LAYERS[0]?.edge[1] ?? 0) + 26

/**
 * Line the notes hang off
 */
const LINE = `M ${String(RAIL)} ${String(LAYERS[LAYERS.length - 1]?.edge[1] ?? 0)} V ${String(LAYERS[0]?.edge[1] ?? 0)}`

/**
 * Plan distance of each wire along the front edge
 */
const LANES: readonly number[] = [68, 84, 100, 116, 132]

/**
 * How far wires run past the stack
 */
const REACH = 210

/**
 * Wires into the logo
 */
const INPUTS: readonly string[] = LANES.map(
  (x: number): string =>
    `M ${Isometric.point(x, SIZE + REACH, SUMMIT + THICK)} L ${Isometric.point(x, (SIZE + KEY) / 2, SUMMIT + THICK)}`,
)

/**
 * Wires out of the socket
 */
const OUTPUTS: readonly string[] = LANES.map(
  (x: number): string =>
    `M ${Isometric.point(x, SIZE, THICK / 2)} L ${Isometric.point(x, SIZE + REACH, THICK / 2)}`,
)

/**
 * Front edge of a slab's lid, left to right
 * @param lid height of the lid
 */
const rim = (lid: number): string =>
  `M ${Isometric.point(0, SIZE, lid)} L ${Isometric.point(SIZE, SIZE, lid)} L ${Isometric.point(SIZE, 0, lid)}`

/**
 * Front edge of every slab, bottom first
 */
const RIMS: readonly string[] = NOTES.map(
  (_note: Note, index: number): string => rim(index * (THICK + GAP) + THICK),
)

/**
 * Front edge of the logo tile
 */
const CROWN: string = rim(SUMMIT + THICK)

/**
 * The drawing
 */
const root = ref<SVGSVGElement | null>(null)

defineExpose({ root })

/**
 * Tells the parent what the write is up to
 */
const emit = defineEmits<{ (event: 'leave'): void }>()

/**
 * Takes a write in at the top and out through the socket
 * @param timeline running order
 * @param parts finds pieces of the drawing
 */
const score = (timeline: Timeline, parts: Parts): void => {
  const run = { '--head': 1.4 }
  const wait = { '--head': 0 }
  const lanes = { each: 0.13, from: 'center' } as const

  const enter = (start: number): void => {
    timeline
      .fromTo(
        parts('.input'),
        wait,
        { ...run, duration: 1.4, ease: 'power1.in', stagger: lanes },
        start,
      )
      .to(
        parts('.halo'),
        { opacity: 1, duration: 0.3, ease: 'power2.out' },
        start + 1.05,
      )
      .to(
        parts('.halo'),
        { opacity: 0.35, duration: 1.3, ease: 'power2.inOut' },
        start + 1.4,
      )
      .fromTo(
        parts('.crown'),
        wait,
        { ...run, duration: 1.2, ease: 'power2.inOut' },
        start + 1.15,
      )
  }

  const fall = (start: number): void => {
    const top = LAYERS.length - 1
    LAYERS.forEach((_layer: Layer, turn: number): void => {
      const index = top - turn
      const at = start + turn * 0.3
      timeline
        .to(
          parts('.lift')[index] ?? [],
          { y: 6, duration: 0.28, ease: 'power2.out' },
          at,
        )
        .to(
          parts('.lift')[index] ?? [],
          { y: 0, duration: 1, ease: 'elastic.out(1, 0.55)' },
          at + 0.28,
        )
        .fromTo(
          parts('.rim')[index] ?? [],
          wait,
          { ...run, duration: 1.1, ease: 'power1.inOut' },
          at,
        )
        .fromTo(
          parts('.lead')[index] ?? [],
          wait,
          { '--head': 1.9, duration: 0.6, ease: 'none' },
          at + 0.8,
        )
        .to(
          parts('.detail')[index] ?? [],
          { opacity: 1, duration: 0.2 },
          at + 1.05,
        )
        .to(
          parts('.detail')[index] ?? [],
          { opacity: 0.7, duration: 0.9 },
          at + 1.7,
        )
    })
  }

  const leave = (start: number): void => {
    timeline
      .call((): void => emit('leave'), [], start)
      .fromTo(
        parts('.output'),
        wait,
        { ...run, duration: 1.5, ease: 'power1.out', stagger: lanes },
        start,
      )
  }

  enter(0)
  fall(1.45)
  enter(2.9)
  leave(3)
  fall(4.35)
  leave(5.9)
  timeline.set({}, {}, 5.8)
}

Loop.play(root, score)

/**
 * Narrow screens that leave the notes out
 */
const NARROW = '(max-width: 640px)'

/**
 * Whether the notes fit
 */
const wide = ref<boolean>(true)

/**
 * Watches the screen width, or null
 */
let query: MediaQueryList | null = null

/**
 * Picks up a change in screen width
 * @param event the media query change
 */
const resize = (event: MediaQueryListEvent | MediaQueryList): void => {
  wide.value = !event.matches
}

onMounted((): void => {
  query = window.matchMedia(NARROW)
  resize(query)
  query.addEventListener('change', resize)
})

onBeforeUnmount((): void => {
  query?.removeEventListener('change', resize)
})
</script>

<template>
  <svg
    ref="root"
    class="stack"
    :class="{ wide }"
    :viewBox="wide ? '-190 -290 600 500' : '-190 -290 380 500'"
    role="img"
    aria-label="A write passing down Netify's layers, from handler to socket"
  >
    <defs>
      <pattern
        id="stack-dots"
        width="6"
        height="6"
        patternUnits="userSpaceOnUse"
        patternTransform="matrix(0.866 0.5 -0.866 0.5 0 0)"
      >
        <circle cx="1.5" cy="1.5" r="1.1" class="dot" />
      </pattern>
      <linearGradient id="stack-key-side" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" class="sheen-top" />
        <stop offset="1" class="sheen-bottom" />
      </linearGradient>
      <linearGradient
        id="stack-fade-ramp"
        gradientUnits="userSpaceOnUse"
        x1="-262"
        y1="0"
        x2="-120"
        y2="0"
      >
        <stop offset="0" stop-color="#fff" stop-opacity="0" />
        <stop offset="1" stop-color="#fff" />
      </linearGradient>
      <mask
        id="stack-fade"
        maskUnits="userSpaceOnUse"
        x="-300"
        y="-320"
        width="600"
        height="600"
      >
        <rect
          x="-300"
          y="-320"
          width="600"
          height="600"
          fill="url(#stack-fade-ramp)"
        />
      </mask>
      <filter
        id="stack-glow-small"
        x="-50%"
        y="-50%"
        width="200%"
        height="200%"
      >
        <feGaussianBlur stdDeviation="6" />
      </filter>
      <filter id="stack-glow" x="-50%" y="-50%" width="200%" height="200%">
        <feGaussianBlur stdDeviation="14" />
      </filter>
    </defs>

    <g v-if="wide" class="rail">
      <rect
        class="clear"
        :x="RAIL + 1"
        :y="TOP"
        width="360"
        :height="BOTTOM - TOP"
      />
      <path :d="LINE" />
    </g>

    <g class="wires" mask="url(#stack-fade)">
      <path v-for="wire in OUTPUTS" :key="wire" class="wire" :d="wire" />
      <Trace v-for="wire in OUTPUTS" :key="wire" class="output" :path="wire" />
    </g>

    <g
      v-for="(layer, index) in LAYERS"
      :key="layer.label"
      class="layer"
      :style="{ '--i': index }"
    >
      <g class="lift">
        <polygon class="right" :points="layer.faces.right" />
        <polygon class="left" :points="layer.faces.left" />
        <polygon class="top" :points="layer.faces.top" />
        <Trace class="rim" :path="RIMS[index] ?? ''" />
      </g>
      <g v-if="wide" class="note">
        <path
          class="leader"
          :d="`M ${String(layer.edge[0] + 8)} ${String(layer.edge[1])} H ${String(RAIL)}`"
        />
        <Trace
          class="lead"
          :path="`M ${String(layer.edge[0] + 8)} ${String(layer.edge[1])} H ${String(RAIL)}`"
          :tail="0.8"
        />
        <text class="path" :x="RAIL + 14" :y="layer.edge[1] - 4">
          {{ layer.label }}
        </text>
        <text class="detail" :x="RAIL + 14" :y="layer.edge[1] + 14">
          {{ layer.detail }}
        </text>
      </g>
    </g>

    <g class="tile" :style="{ '--i': LAYERS.length }">
      <g class="lift">
        <polygon class="glow" :points="TILE.top" filter="url(#stack-glow)" />
        <polygon class="right" :points="TILE.right" />
        <polygon class="left" :points="TILE.left" />
        <polygon class="top" :points="TILE.top" />
        <polygon class="dots" :points="TILE.top" />
        <Trace class="crown" :path="CROWN" />
        <g class="wires" mask="url(#stack-fade)">
          <path v-for="wire in INPUTS" :key="wire" class="wire" :d="wire" />
          <Trace
            v-for="wire in INPUTS"
            :key="wire"
            class="input"
            :path="wire"
          />
        </g>
        <g class="key">
          <polygon
            class="halo"
            :points="KEY_FACES.top"
            filter="url(#stack-glow-small)"
          />
          <polygon class="side right" :points="KEY_FACES.right" />
          <polygon class="side left" :points="KEY_FACES.left" />
          <polygon class="top" :points="KEY_FACES.top" />
          <g class="mark" :transform="MARK">
            <rect x="1" y="1" width="6" height="6" />
            <rect x="11" y="11" width="6" height="6" />
            <rect class="hollow" x="11.6" y="1.6" width="4.8" height="4.8" />
            <rect class="hollow" x="1.6" y="11.6" width="4.8" height="4.8" />
          </g>
        </g>
      </g>
    </g>
  </svg>
</template>

<style scoped>
.stack {
  --face-top: #ffffff;
  --face-left: #f1f1f3;
  --face-right: #e6e6e9;
  --face-edge: #d4d4d8;
  --face-lit: #18181b;
  --face-ink: #a1a1aa;

  width: min(100%, 400px);
  height: auto;
  overflow: visible;
}

.stack.wide {
  width: min(100%, 600px);
}

html.dark .stack {
  --face-top: #0d0d0d;
  --face-left: #080808;
  --face-right: #040404;
  --face-edge: #434343;
  --face-lit: #fafafa;
  --face-ink: #878787;
}

polygon {
  stroke: var(--face-edge);
  stroke-linejoin: round;
  stroke-width: 1;
}

.top {
  fill: var(--face-top);
}

.left {
  fill: var(--face-left);
}

.right {
  fill: var(--face-right);
}

.glow {
  fill: var(--face-lit);
  stroke: none;
  opacity: 0.15;
}

.trace {
  --trace-width: 2.25;

  filter: drop-shadow(0 0 6px var(--nf-fg));
}

.tile .top {
  stroke: var(--face-lit);
  stroke-opacity: 0.7;
}

.key polygon {
  stroke: var(--face-lit);
  stroke-opacity: 0.85;
}

.key .side {
  fill: url('#stack-key-side');
}

.key .side.right {
  opacity: 0.7;
}

.sheen-top {
  stop-color: var(--face-lit);
  stop-opacity: 0.85;
}

.sheen-bottom {
  stop-color: var(--face-lit);
  stop-opacity: 0.15;
}

.key .halo {
  fill: var(--face-lit);
  stroke: none;
  opacity: 0.35;
}

.mark rect {
  fill: var(--face-lit);
}

.mark .hollow {
  fill: none;
  stroke: var(--face-lit);
  stroke-width: 1.2;
}

.dots {
  fill: url('#stack-dots');
  stroke: none;
}

.dot {
  fill: var(--face-lit);
  opacity: 0.4;
}

.clear {
  fill: var(--nf-surface);
}

.rail path,
.leader,
.wire {
  fill: none;
  stroke: var(--face-edge);
  stroke-width: 1;
}

.wire {
  stroke: color-mix(in srgb, var(--face-lit) 38%, var(--nf-surface));
}

.rail path {
  stroke-dasharray: 2 3;
  stroke: var(--face-ink);
}

.note text {
  font-family: var(--vp-font-family-mono);
  paint-order: stroke;
  stroke: var(--nf-surface);
  stroke-width: 6px;
  stroke-linejoin: round;
}

.path {
  fill: var(--face-lit);
  font-size: 14px;
}

.detail {
  fill: var(--face-lit);
  opacity: 0.7;
  font-size: 12.5px;
}

.layer,
.tile {
  animation: settle 0.9s calc(var(--i) * 0.08s) cubic-bezier(0.2, 0.8, 0.2, 1)
    backwards;
}

.wires {
  animation: appear 0.8s 0.9s ease-out backwards;
}

@keyframes appear {
  from {
    opacity: 0;
  }
}

@keyframes settle {
  from {
    opacity: 0;
    transform: translateY(-28px);
  }
}

@media (prefers-reduced-motion: reduce) {
  .layer,
  .tile,
  .wires {
    animation: none;
  }
}
</style>
