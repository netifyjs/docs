<script lang="ts" setup>
import { ref } from 'vue'

import { Loop, type Parts, type Timeline } from '#theme/utils/loop/index'

/**
 * A line in the signal
 */
type Bar = {
  /**
   * Where it stands once framed
   */
  readonly x: number
  /**
   * How far it moves to get there
   */
  readonly shift: number
  /**
   * Its height once framed
   */
  readonly height: number
  /**
   * Its height as noise, as a share of that
   */
  readonly noise: number
  /**
   * Part of the packet it's in
   */
  readonly part: number
}

/**
 * A part of the packet
 */
type Part = {
  /**
   * What it's called
   */
  readonly name: string
  /**
   * How many lines it has
   */
  readonly count: number
  /**
   * How bright it is
   */
  readonly opacity: number
}

/**
 * The packet, start to end
 */
const PARTS: readonly Part[] = [
  { name: 'length', count: 9, opacity: 1 },
  { name: 'id', count: 5, opacity: 0.75 },
  { name: 'payload', count: 40, opacity: 0.4 },
]

/**
 * Space between lines
 */
const PITCH = 5

/**
 * Extra space between parts
 */
const GAP = 14

/**
 * Left edge of the drawing
 */
const LEFT = 23

/**
 * Middle of the drawing
 */
const MIDDLE = 92

/**
 * A steady pick between 0 and 1
 * @param seed any number
 */
const scatter = (seed: number): number => {
  const value = Math.sin(seed * 127.1) * 43758.5453
  return value - Math.floor(value)
}

/**
 * Every line, left to right
 */
const BARS: readonly Bar[] = PARTS.flatMap(
  (part: Part, order: number): readonly Bar[] => {
    const before = PARTS.slice(0, order).reduce(
      (total: number, earlier: Part): number => total + earlier.count,
      0,
    )
    return Array.from({ length: part.count }, (_value: unknown, at: number) => {
      const index = before + at
      const height = order === 2 ? 34 + 38 * scatter(Math.floor(at / 4)) : 84
      return {
        x: LEFT + index * PITCH + order * GAP,
        shift: GAP - order * GAP,
        height,
        noise: (6 + 62 * scatter(index + 40) ** 2) / height,
        part: order,
      }
    })
  },
)

/**
 * Middle of each part, for its name
 */
const CENTRES: readonly number[] = PARTS.map(
  (_part: Part, order: number): number => {
    const bars = BARS.filter((bar: Bar): boolean => bar.part === order)
    return ((bars[0]?.x ?? 0) + (bars[bars.length - 1]?.x ?? 0)) / 2
  },
)

/**
 * The drawing
 */
const root = ref<SVGSVGElement | null>(null)

/**
 * Noise in, then framed as the reader passes over
 * @param timeline running order
 * @param parts finds pieces of the drawing
 */
const score = (timeline: Timeline, parts: Parts): void => {
  const bars = parts('.bar')
  const each = 0.034

  timeline
    .set(bars, {
      x: (index: number): number => BARS[index]?.shift ?? 0,
      scaleY: (index: number): number => BARS[index]?.noise ?? 1,
      opacity: 0.4,
      transformOrigin: '50% 50%',
    })
    .set(parts('.name'), { opacity: 0, y: 4 })
    .to(bars, {
      scaleY: (index: number): number => 0.1 + 0.7 * scatter(index + 7),
      duration: 0.55,
      ease: 'sine.inOut',
      repeat: 1,
      yoyo: true,
      stagger: { each: 0.012, from: 'center' },
    })
    .fromTo(
      parts('.reader'),
      { x: -6, opacity: 0 },
      { x: 314, duration: bars.length * each, ease: 'none' },
      1.5,
    )
    .to(parts('.reader'), { opacity: 1, duration: 0.2 }, 1.5)
    .to(parts('.reader'), { opacity: 0, duration: 0.25 }, '>1.4')
    .to(
      bars,
      {
        x: 0,
        scaleY: 1,
        opacity: (index: number): number =>
          PARTS[BARS[index]?.part ?? 0]?.opacity ?? 1,
        duration: 0.7,
        ease: 'elastic.out(1, 0.62)',
        stagger: each,
      },
      1.52,
    )
    .to(
      parts('.name'),
      { opacity: 1, y: 0, duration: 0.5, ease: 'power3.out', stagger: 0.36 },
      1.9,
    )
    .to(
      parts('.name'),
      { opacity: 0, y: 4, duration: 0.4, ease: 'power2.in' },
      6.2,
    )
    .to(
      bars,
      {
        x: (index: number): number => BARS[index]?.shift ?? 0,
        scaleY: (index: number): number => BARS[index]?.noise ?? 1,
        opacity: 0.4,
        duration: 0.8,
        ease: 'power3.inOut',
        stagger: { each: 0.006, from: 'end' },
      },
      6.2,
    )
}

Loop.play(root, score)
</script>

<template>
  <svg ref="root" class="signal" viewBox="0 0 340 190" aria-hidden="true">
    <line
      v-for="bar in BARS"
      :key="bar.x"
      class="bar"
      :x1="bar.x"
      :x2="bar.x"
      :y1="MIDDLE - bar.height / 2"
      :y2="MIDDLE + bar.height / 2"
      :opacity="PARTS[bar.part]?.opacity"
    />
    <line class="reader" x1="16" x2="16" y1="34" y2="150" />
    <text
      v-for="(part, order) in PARTS"
      :key="part.name"
      class="name"
      :x="CENTRES[order]"
      y="166"
    >
      {{ part.name }}
    </text>
  </svg>
</template>

<style scoped>
.bar {
  stroke: var(--nf-fg);
  stroke-linecap: round;
  stroke-width: 2;
}

.reader {
  stroke: var(--nf-fg);
  stroke-width: 1.5;
  opacity: 0;
}

.name {
  fill: var(--nf-faint);
  font-size: 12px;
  text-anchor: middle;
}
</style>
