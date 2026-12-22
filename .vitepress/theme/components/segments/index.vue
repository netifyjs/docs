<script lang="ts" setup>
import { ref, watch } from 'vue'

import Marker from '#theme/components/marker/index.vue'
import { Spot } from '#theme/utils/spot/index'

/**
 * A row of options with one picked
 */
type SegmentsProps = {
  /**
   * Name for screen readers
   */
  readonly label: string
  /**
   * What each option says
   */
  readonly options: readonly string[]
  /**
   * Place of the picked option
   */
  readonly picked: number
}

/**
 * Settings from the parent
 */
const props = defineProps<SegmentsProps>()

const emit = defineEmits<{
  /**
   * Someone picked an option
   */
  (event: 'pick', index: number): void
}>()

/**
 * The row of options
 */
const root = ref<HTMLElement | null>(null)

/**
 * Where the picked option sits
 */
const spot = Spot.follow((): HTMLElement | null => root.value, '.on')

/**
 * The picked option's box, or null
 */
const box = spot.box

watch(
  (): number => props.picked,
  (): void => {
    void spot.refresh()
  },
)
</script>

<template>
  <div
    ref="root"
    class="segments"
    :class="{ tracked: box !== null }"
    role="group"
    :aria-label="props.label"
  >
    <Marker class="pill" :box="box" />
    <button
      v-for="(option, index) in props.options"
      :key="option"
      type="button"
      class="option"
      :class="{ on: index === props.picked }"
      :aria-pressed="index === props.picked"
      @click="emit('pick', index)"
    >
      {{ option }}
    </button>
  </div>
</template>

<style scoped>
.segments {
  position: relative;
  display: flex;
  border: 1px solid var(--nf-edge);
  isolation: isolate;
}

.pill {
  background: var(--nf-chip);
  box-shadow: inset 0 0 0 1px var(--nf-faint);
}

.option {
  height: 34px;
  padding: 0 14px;
  color: var(--nf-muted);
  font-family: var(--vp-font-family-mono);
  font-size: 12px;
  transition: color 0.2s;
}

.option + .option {
  border-left: 1px solid var(--nf-edge);
}

.option:hover {
  color: var(--nf-fg);
}

.option.on {
  background: var(--nf-chip);
  color: var(--nf-fg);
}

.tracked .option.on {
  background: none;
}

.option:focus-visible {
  outline: 1px solid var(--nf-fg);
  outline-offset: 2px;
}

@media (max-width: 420px) {
  .option {
    padding: 0 10px;
  }
}
</style>
