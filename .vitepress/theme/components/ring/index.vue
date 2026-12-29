<script lang="ts" setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'

import { type Circle } from '#theme/types/circle/index'
import { Dither } from '#theme/utils/dither/index'

/**
 * Where the ring goes
 */
type RingProps = {
  /**
   * Places it for a canvas size
   */
  readonly place: (width: number, height: number) => Circle
}

/**
 * Settings from the parent
 */
const props = defineProps<RingProps>()

/**
 * The canvas
 */
const canvas = ref<HTMLCanvasElement | null>(null)

/**
 * Spots changes in size, or null
 */
let observer: ResizeObserver | null = null

/**
 * Draws the ring at the current size
 */
const paint = (): void => {
  if (canvas.value === null) return

  const { clientWidth, clientHeight } = canvas.value
  Dither.paint(canvas.value, props.place(clientWidth, clientHeight))
}

onMounted((): void => {
  if (canvas.value === null) return

  observer = new ResizeObserver(paint)
  observer.observe(canvas.value)
})

onBeforeUnmount((): void => {
  observer?.disconnect()
})
</script>

<template>
  <canvas ref="canvas" class="ring" aria-hidden="true" />
</template>

<style scoped>
.ring {
  position: absolute;
  z-index: -1;
  inset: 0;
  width: 100%;
  height: 100%;
  filter: invert(1);
  pointer-events: none;
}

.dark .ring {
  filter: none;
}
</style>
