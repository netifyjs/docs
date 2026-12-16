<script lang="ts" setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'

import type { Faces } from '#theme/types/faces/index'
import type { Layer } from '#theme/types/layer/index'
import { Isometric } from '#theme/utils/isometric/index'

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
 * Path the write follows down the notes' rail
 */
const CLIMB = `M ${String(RAIL)} ${String(LAYERS[LAYERS.length - 1]?.edge[1] ?? 0)} V ${String(LAYERS[0]?.edge[1] ?? 0)}`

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
    class="stack"
    :class="{ wide }"
    :viewBox="wide ? '-190 -290 600 500' : '-190 -290 380 500'"
    role="img"
    aria-label="A write passing down Netify's layers, from handler to socket"
    :style="{ '--n': LAYERS.length }"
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
      <path :d="CLIMB" />
      <circle class="read" r="3">
        <animateMotion
          :path="CLIMB"
          dur="2.8s"
          begin="1.41s"
          repeatCount="indefinite"
          keyPoints="0;1;1"
          keyTimes="0;0.23;1"
          calcMode="linear"
        />
        <animate
          attributeName="opacity"
          values="1;1;0;0"
          keyTimes="0;0.23;0.26;1"
          dur="2.8s"
          begin="1.41s"
          repeatCount="indefinite"
        />
      </circle>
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
      </g>
      <g v-if="wide" class="note">
        <path
          class="leader"
          :d="`M ${String(layer.edge[0] + 8)} ${String(layer.edge[1])} H ${String(RAIL)}`"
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
  --face-edge: #262626;
  --face-lit: #fafafa;
  --face-ink: #5a5a5a;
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

.tile .top {
  stroke: var(--face-lit);
  stroke-opacity: 0.55;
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
  animation: halo 3.2s ease-in-out infinite;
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
  animation: twinkle 3.2s ease-in-out infinite;
}

.rail path,
.leader {
  fill: none;
  stroke: var(--face-edge);
  stroke-width: 1;
}

.rail path {
  stroke-dasharray: 2 3;
  stroke: var(--face-ink);
}

.read {
  fill: var(--face-lit);
}

.note text {
  font-family: var(--vp-font-family-mono);
  paint-order: stroke;
  stroke: var(--vp-c-bg);
  stroke-width: 6px;
  stroke-linejoin: round;
}

.path {
  fill: var(--face-lit);
  font-size: 14px;
}

.detail {
  fill: var(--face-ink);
  font-size: 12.5px;
}

.layer,
.tile {
  --beat: 2.8s;
  --at: calc(1s + (var(--n) - var(--i)) * 0.16s);

  animation:
    settle 0.9s calc(var(--i) * 0.09s) cubic-bezier(0.2, 0.8, 0.2, 1) backwards,
    breathe 5.6s 1s ease-in-out infinite;
}

.lift {
  animation: ripple var(--beat) var(--at) cubic-bezier(0.3, 0.7, 0.3, 1)
    infinite;
}

.tile {
  animation: settle 0.9s calc(var(--i) * 0.09s) cubic-bezier(0.2, 0.8, 0.2, 1)
    backwards;
}

.tile .lift {
  animation: none;
}

.layer .top {
  animation: flash var(--beat) var(--at) infinite;
}

.leader {
  animation: wire var(--beat) var(--at) infinite;
}

.detail {
  animation: ink var(--beat) var(--at) infinite;
}

.tile .glow {
  animation: pulse var(--beat) var(--at) infinite;
}

@keyframes halo {
  50% {
    opacity: 0.6;
  }
}

@keyframes twinkle {
  50% {
    opacity: 0.14;
  }
}

@keyframes settle {
  from {
    opacity: 0;
    transform: translateY(-28px);
  }
}

@keyframes breathe {
  0%,
  100% {
    transform: translateY(0);
  }

  50% {
    transform: translateY(calc((var(--n) - var(--i)) * 3px));
  }
}

@keyframes ripple {
  0%,
  30%,
  100% {
    transform: translateY(0);
  }

  9% {
    transform: translateY(-7px);
  }
}

@keyframes flash {
  0%,
  30%,
  100% {
    fill: var(--face-top);
    stroke: var(--face-edge);
  }

  9% {
    fill: color-mix(in srgb, var(--face-lit) 9%, var(--face-top));
    stroke: color-mix(in srgb, var(--face-lit) 70%, var(--face-edge));
  }
}

@keyframes wire {
  0%,
  30%,
  100% {
    stroke: var(--face-edge);
  }

  9% {
    stroke: var(--face-lit);
  }
}

@keyframes ink {
  0%,
  30%,
  100% {
    fill: var(--face-ink);
  }

  9% {
    fill: var(--face-lit);
  }
}

@keyframes pulse {
  0%,
  40%,
  100% {
    opacity: 0.15;
  }

  10% {
    opacity: 0.55;
  }
}

@media (prefers-reduced-motion: reduce) {
  .layer,
  .tile,
  .lift,
  .layer .top,
  .leader,
  .detail,
  .tile .glow,
  .key .halo,
  .dot {
    animation: none;
  }

  .read {
    display: none;
  }
}
</style>
