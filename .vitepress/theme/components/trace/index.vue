<script lang="ts" setup>
/**
 * What the light follows
 */
type TraceProps = {
  /**
   * Its path
   */
  readonly path: string
  /**
   * Length of its tail, as a share of the path
   */
  readonly tail?: number
}

/**
 * Settings from the parent
 */
const props = withDefaults(defineProps<TraceProps>(), {
  /**
   * About a third of the way
   */
  tail: 0.35,
})

/**
 * Tail lengths, faintest first
 */
const LAYERS: readonly number[] = [1, 0.8, 0.62, 0.46, 0.32, 0.2, 0.08]
</script>

<template>
  <g class="trace">
    <path
      v-for="share in LAYERS"
      :key="share"
      :d="props.path"
      pathLength="1"
      :style="{ '--tail': props.tail * share }"
    />
  </g>
</template>

<style scoped>
.trace {
  --head: 0;
}

path {
  fill: none;
  stroke: var(--nf-fg);
  stroke-dasharray: calc(var(--tail) * 1px) 3px;
  stroke-dashoffset: calc((var(--tail) - var(--head)) * 1px);
  stroke-opacity: 0.22;
  stroke-width: var(--trace-width, 1.5);
}

path:last-child {
  stroke-opacity: 1;
}
</style>
