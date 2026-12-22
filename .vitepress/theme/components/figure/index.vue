<script lang="ts" setup>
import {
  TransitionPresets,
  usePreferredReducedMotion,
  useTransition,
} from '@vueuse/core'
import { computed } from 'vue'

/**
 * What the figure shows
 */
type FigureProps = {
  /**
   * The measurement
   */
  readonly value: number
}

/**
 * Settings from the parent
 */
const props = defineProps<FigureProps>()

/**
 * How much movement the reader asked for
 */
const movement = usePreferredReducedMotion()

/**
 * The number on screen, rolling between measurements
 */
const shown = useTransition((): number => props.value, {
  /**
   * Milliseconds a roll takes
   */
  duration: 600,
  /**
   * Fast at first
   */
  transition: TransitionPresets.easeOutCubic,
  /**
   * Whether to jump straight there
   */
  disabled: computed<boolean>((): boolean => movement.value === 'reduce'),
})
</script>

<template>
  <span>{{ Math.round(shown).toLocaleString('en-GB') }}</span>
</template>
