<script lang="ts" setup>
import { type Box } from '#theme/types/box/index'

/**
 * What the marker needs from its list
 */
type MarkerProps = {
  /**
   * The picked item's box, or null
   */
  readonly box: Box | null
}

/**
 * Settings from the parent
 */
const props = defineProps<MarkerProps>()
</script>

<template>
  <span
    v-if="props.box !== null"
    class="marker"
    aria-hidden="true"
    :style="{
      width: `${String(props.box.width)}px`,
      height: `${String(props.box.height)}px`,
      transform: `translate(${String(props.box.x)}px, ${String(props.box.y)}px)`,
    }"
  />
</template>

<style scoped>
.marker {
  position: absolute;
  z-index: -1;
  top: 0;
  left: 0;
  display: block;
  box-sizing: border-box;
  pointer-events: none;
  transition:
    transform 0.35s cubic-bezier(0.22, 1, 0.36, 1),
    width 0.35s cubic-bezier(0.22, 1, 0.36, 1),
    height 0.35s cubic-bezier(0.22, 1, 0.36, 1);
}

@media (prefers-reduced-motion: reduce) {
  .marker {
    transition: none;
  }
}
</style>
