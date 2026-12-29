<script lang="ts" setup>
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
</script>

<template>
  <div class="segments" role="group" :aria-label="props.label">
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
  display: flex;
  border: 1px solid var(--nf-line-strong);
}

.option {
  height: 34px;
  padding: 0 14px;
  color: var(--nf-muted);
  font-size: 13px;
}

.option + .option {
  border-left: 1px solid var(--nf-line-strong);
}

.option:hover {
  color: var(--nf-fg);
}

.option.on {
  background: var(--nf-chip);
  color: var(--nf-fg);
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
