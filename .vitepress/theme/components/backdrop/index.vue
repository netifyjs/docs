<script lang="ts" setup>
import {
  useElementSize,
  useElementVisibility,
  usePreferredReducedMotion,
  useRafFn,
} from '@vueuse/core'
import { useData } from 'vitepress'
import { computed, nextTick, onMounted, ref, watch } from 'vue'

import { Floor, type Inks } from '#theme/utils/floor/index'
import { Isometric } from '#theme/utils/isometric/index'

/**
 * What the floor sits under
 */
type BackdropProps = {
  /**
   * The drawing on top, or null
   */
  readonly above: SVGSVGElement | null
  /**
   * Writes that have left it
   */
  readonly writes: number
}

/**
 * Settings from the parent
 */
const props = defineProps<BackdropProps>()

/**
 * Middle of the bottom slab's floor
 */
const MIDDLE = Isometric.project(100, 100, 0)

/**
 * The canvas
 */
const canvas = ref<HTMLCanvasElement | null>(null)

/**
 * Colours for the current theme, or null
 */
const inks = ref<Inks | null>(null)

/**
 * Canvas pixels in a page pixel
 */
const density = ref<number>(1)

/**
 * Time on the clock
 */
let seconds = 0

/**
 * What gets painted
 */
const floor = new Floor()

/**
 * Room the canvas takes up
 */
const size = useElementSize(canvas)

/**
 * Whether any of it is on screen
 */
const visible = useElementVisibility(canvas)

/**
 * How much movement the reader wants
 */
const movement = usePreferredReducedMotion()

/**
 * Site data from VitePress
 */
const site = useData()

/**
 * Whether it should be moving
 */
const moving = computed<boolean>(
  (): boolean => visible.value && movement.value !== 'reduce',
)

/**
 * Picks the colours up from the stylesheet
 */
const recolour = (): void => {
  if (canvas.value === null) return

  const style = getComputedStyle(canvas.value)
  inks.value = {
    still: style.getPropertyValue('--still').trim(),
    lit: style.getPropertyValue('--lit').trim(),
  }
}

/**
 * Paints the current frame
 */
const paint = (): void => {
  const context = canvas.value?.getContext('2d') ?? null
  if (context === null || inks.value === null) return

  floor.draw(context, inks.value, density.value, seconds)
}

/**
 * Lines the floor up with the drawing
 */
const fit = (): void => {
  const matrix = props.above?.getScreenCTM() ?? null
  if (canvas.value === null || matrix === null) return

  const box = canvas.value.getBoundingClientRect()
  const middle = new DOMPoint(MIDDLE[0], MIDDLE[1]).matrixTransform(matrix)
  density.value = Math.min(window.devicePixelRatio, 2)
  canvas.value.width = Math.round(box.width * density.value)
  canvas.value.height = Math.round(box.height * density.value)
  floor.place({
    x: middle.x - box.left,
    y: middle.y - box.top,
    scale: matrix.a,
    width: box.width,
    height: box.height,
  })
  paint()
}

/**
 * Moves the ripples on
 */
const clock = useRafFn(
  ({ delta }: { readonly delta: number }): void => {
    seconds += Math.min(delta, 50) / 1000
    paint()
  },
  { immediate: false, fpsLimit: 40 },
)

watch(moving, (now: boolean): void => {
  if (now) clock.resume()
  else clock.pause()
})
watch([size.width, size.height, (): SVGSVGElement | null => props.above], fit, {
  flush: 'post',
})
watch(
  (): number => props.writes,
  (): void => floor.pulse(seconds),
)
watch(site.isDark, async (): Promise<void> => {
  await nextTick()
  recolour()
  paint()
})
onMounted((): void => {
  recolour()
  fit()
})
</script>

<template>
  <canvas
    ref="canvas"
    class="backdrop"
    :class="{ ready: inks !== null }"
    aria-hidden="true"
  />
</template>

<style scoped>
.backdrop {
  --still: #8f8f8f;
  --lit: var(--nf-fg);

  position: absolute;
  inset: 0 0 auto;
  width: 100%;
  height: calc(100% + 96px);
  opacity: 0;
  pointer-events: none;
  mask-composite: intersect;
  mask-image:
    linear-gradient(to right, transparent 36%, #000 56%),
    linear-gradient(to top, transparent, #000 180px);
  transition: opacity 1.2s ease-out;
}

.backdrop.ready {
  opacity: 1;
}

html.dark .backdrop {
  --still: #b4b4b4;
}

@media (max-width: 960px) {
  .backdrop {
    mask-image:
      linear-gradient(to bottom, transparent 38%, #000 52%),
      linear-gradient(to top, transparent, #000 180px);
  }
}

@media (prefers-reduced-motion: reduce) {
  .backdrop {
    transition: none;
  }
}
</style>
