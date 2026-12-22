<script lang="ts" setup>
import { ref } from 'vue'

import Trace from '#theme/components/trace/index.vue'
import { Loop, type Parts, type Timeline } from '#theme/utils/loop/index'

/**
 * A line from the middle outwards
 */
type Spoke = {
  /**
   * Its path
   */
  readonly path: string
  /**
   * The core it belongs to
   */
  readonly core: number
}

/**
 * How many cores there are
 */
const CORES = 8

/**
 * Connections each core can show
 */
const SLOTS = 11

/**
 * Degrees each core covers, gap included
 */
const SWEEP = 360 / CORES

/**
 * Degrees between connections
 */
const STEP = 3.4

/**
 * Middle of the ring
 */
const CENTRE: readonly [number, number] = [170, 95]

/**
 * A point on a circle around the middle
 * @param angle degrees clockwise from the top
 * @param radius distance out
 */
const around = (angle: number, radius: number): string => {
  const turn = ((angle - 90) * Math.PI) / 180
  const x = CENTRE[0] + radius * Math.cos(turn)
  const y = CENTRE[1] + radius * Math.sin(turn)
  return `${x.toFixed(2)} ${y.toFixed(2)}`
}

/**
 * Every connection around the ring
 */
const TICKS: readonly Spoke[] = Array.from(
  { length: CORES * SLOTS },
  (_value: unknown, index: number): Spoke => {
    const core = Math.floor(index / SLOTS)
    const angle = core * SWEEP + ((index % SLOTS) - (SLOTS - 1) / 2) * STEP
    return {
      path: `M ${around(angle, 66)} L ${around(angle, 82)}`,
      core,
    }
  },
)

/**
 * The way to each core
 */
const SPOKES: readonly Spoke[] = Array.from(
  { length: CORES },
  (_value: unknown, core: number): Spoke => ({
    path: `M ${around(core * SWEEP, 28)} L ${around(core * SWEEP, 60)}`,
    core,
  }),
)

/**
 * The drawing
 */
const root = ref<SVGSVGElement | null>(null)

/**
 * Hands connections out evenly until every core is full
 * @param timeline running order
 * @param parts finds pieces of the drawing
 */
const score = (timeline: Timeline, parts: Parts): void => {
  const ticks = parts('.tick')
  const spokes = parts('.spoke')

  timeline.set(ticks, { opacity: 0.22 })

  Array.from({ length: SLOTS }).forEach((_value: unknown, slot: number) => {
    spokes.forEach((spoke: SVGElement, core: number): void => {
      const start = slot * 0.44 + core * 0.055
      timeline
        .fromTo(
          spoke,
          { '--head': 0 },
          { '--head': 1.7, duration: 0.38, ease: 'power1.out' },
          start,
        )
        .fromTo(
          ticks[core * SLOTS + slot] ?? [],
          { opacity: 1, strokeWidth: 3.4 },
          {
            strokeWidth: 2,
            opacity: 0.82,
            duration: 0.5,
            ease: 'power2.out',
            immediateRender: false,
          },
          start + 0.24,
        )
    })
  })

  timeline.to(
    ticks,
    {
      opacity: 0.22,
      duration: 0.7,
      ease: 'power2.inOut',
      stagger: { each: 0.006, from: 'start' },
    },
    '+=0.9',
  )
}

Loop.play(root, score)
</script>

<template>
  <svg ref="root" class="cores" viewBox="0 0 340 190" aria-hidden="true">
    <path v-for="tick in TICKS" :key="tick.path" class="tick" :d="tick.path" />
    <path
      v-for="spoke in SPOKES"
      :key="spoke.path"
      class="wire"
      :d="spoke.path"
    />
    <Trace
      v-for="spoke in SPOKES"
      :key="spoke.path"
      class="spoke"
      :path="spoke.path"
      :tail="0.7"
    />
    <circle class="hub" :cx="CENTRE[0]" :cy="CENTRE[1]" r="21" />
    <text class="count" :x="CENTRE[0]" :y="CENTRE[1]">{{ CORES }}</text>
  </svg>
</template>

<style scoped>
.tick {
  stroke: var(--nf-fg);
  stroke-linecap: round;
  stroke-width: 2;
  opacity: 0.82;
}

.wire,
.hub {
  fill: none;
  stroke: var(--nf-rule);
  stroke-width: 1.25;
}

.hub {
  stroke: var(--nf-fg);
}

.count {
  fill: var(--nf-fg);
  font-size: 16px;
  font-weight: 500;
  dominant-baseline: central;
  text-anchor: middle;
}
</style>
