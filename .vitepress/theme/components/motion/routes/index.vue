<script lang="ts" setup>
import { ref } from 'vue'

import Trace from '#theme/components/trace/index.vue'
import { Loop, type Parts, type Timeline } from '#theme/utils/loop/index'

/**
 * A handler at the end of a curve
 */
type Target = {
  /**
   * Packet it handles
   */
  readonly name: string
  /**
   * Its height in the drawing
   */
  readonly y: number
  /**
   * The curve to it
   */
  readonly path: string
}

/**
 * Where packets come in
 */
const ENTRY = 'M -24 95 H 96'

/**
 * Handlers, top to bottom
 */
const TARGETS: readonly Target[] = [
  { name: 'Move', y: 35 },
  { name: 'Chat', y: 95 },
  { name: 'Join', y: 155 },
].map(
  (target: Omit<Target, 'path'>): Target => ({
    ...target,
    path: `M 120 95 C 190 95, 176 ${String(target.y)}, 252 ${String(target.y)}`,
  }),
)

/**
 * Which handler each packet goes to
 */
const ORDER: readonly number[] = [0, 2, 1, 0, 1, 2]

/**
 * Seconds between packets
 */
const BEAT = 0.95

/**
 * The drawing
 */
const root = ref<SVGSVGElement | null>(null)

/**
 * Sends each packet through the hub to its handler
 * @param timeline running order
 * @param parts finds pieces of the drawing
 */
const score = (timeline: Timeline, parts: Parts): void => {
  const entries = parts('.entry')
  const packets = parts('.packet')
  const rings = parts('.ring')
  const dots = parts('.dot')
  const names = parts('.name')
  const hub = parts('.wave')

  ORDER.forEach((target: number, index: number): void => {
    const start = index * BEAT
    timeline
      .fromTo(
        entries[index] ?? [],
        { '--head': 0 },
        { '--head': 1.6, duration: 0.8, ease: 'power1.in' },
        start,
      )
      .fromTo(
        hub,
        { scale: 1, opacity: 0.7, transformOrigin: '50% 50%' },
        { scale: 1.9, opacity: 0, duration: 0.7, ease: 'power2.out' },
        start + 0.6,
      )
      .fromTo(
        packets[index] ?? [],
        { '--head': 0 },
        { '--head': 1.4, duration: 1.15, ease: 'power2.out' },
        start + 0.64,
      )
      .fromTo(
        rings[target] ?? [],
        { scale: 1, opacity: 0.9, transformOrigin: '50% 50%' },
        { scale: 3.4, opacity: 0, duration: 0.9, ease: 'power2.out' },
        start + 1.12,
      )
      .to(
        [dots[target] ?? [], names[target] ?? []],
        { opacity: 1, duration: 0.15 },
        start + 1.1,
      )
      .to(
        [dots[target] ?? [], names[target] ?? []],
        { opacity: 0.7, duration: 0.6 },
        start + 1.35,
      )
  })
}

Loop.play(root, score)
</script>

<template>
  <svg ref="root" class="routes" viewBox="0 0 340 190" aria-hidden="true">
    <path class="wire" :d="ENTRY" />
    <path
      v-for="target in TARGETS"
      :key="target.name"
      class="wire"
      :d="target.path"
    />
    <Trace
      v-for="(_target, index) in ORDER"
      :key="`entry-${String(index)}`"
      class="entry"
      :path="ENTRY"
      :tail="0.6"
    />
    <Trace
      v-for="(target, index) in ORDER"
      :key="`packet-${String(index)}`"
      class="packet"
      :path="TARGETS[target]?.path ?? ''"
      :tail="0.4"
    />
    <circle class="wave" cx="108" cy="95" r="12" />
    <circle class="hub" cx="108" cy="95" r="12" />
    <circle class="core" cx="108" cy="95" r="3" />
    <g v-for="target in TARGETS" :key="target.name">
      <circle class="ring" cx="256" :cy="target.y" r="4" />
      <circle class="dot" cx="256" :cy="target.y" r="4" />
      <text class="name" x="272" :y="target.y">{{ target.name }}</text>
    </g>
  </svg>
</template>

<style scoped>
.wire,
.hub,
.wave,
.ring {
  fill: none;
  stroke: var(--nf-rule);
  stroke-width: 1.25;
}

.hub {
  fill: var(--nf-surface);
  stroke: var(--nf-fg);
}

.wave,
.ring {
  stroke: var(--nf-fg);
  opacity: 0;
}

.core,
.dot,
.name {
  fill: var(--nf-fg);
}

.dot,
.name {
  opacity: 0.7;
}

.name {
  font-size: 13px;
  dominant-baseline: central;
}
</style>
