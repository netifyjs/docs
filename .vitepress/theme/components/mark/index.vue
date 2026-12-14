<script lang="ts" setup>
/**
 * How big the mark is
 */
type MarkProps = {
  /**
   * Width and height in pixels
   */
  readonly size?: number
}

/**
 * Size from the parent, 18 pixels by default
 */
const props = withDefaults(defineProps<MarkProps>(), {
  /**
   * Fits beside 15 pixel text
   */
  size: 18,
})
</script>

<template>
  <svg
    class="mark"
    :width="props.size"
    :height="props.size"
    viewBox="0 0 18 18"
    aria-hidden="true"
  >
    <rect x="1" y="1" width="6" height="6" fill="currentColor" />
    <rect x="11" y="11" width="6" height="6" fill="currentColor" />
    <rect
      x="11.6"
      y="1.6"
      width="4.8"
      height="4.8"
      fill="none"
      stroke="currentColor"
      stroke-width="1.2"
    />
    <rect
      x="1.6"
      y="11.6"
      width="4.8"
      height="4.8"
      fill="none"
      stroke="currentColor"
      stroke-width="1.2"
    />
  </svg>
</template>
