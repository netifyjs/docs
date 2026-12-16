<script lang="ts" setup>
import { ArrowRight } from 'lucide-vue-next'
import { withBase } from 'vitepress'
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'

import { data, type Measurement } from '#theme/results/index.data'
import { RuntimeLabel } from '#theme/utils/runtime/index'

/**
 * One test you can switch to
 */
type Test = {
  /**
   * Tab label
   */
  readonly label: string

  /**
   * What was measured
   */
  readonly detail: string

  /**
   * Unit after netify's value
   */
  readonly unit: string

  /**
   * The rows, fastest first
   */
  readonly rows: readonly Measurement[]

  /**
   * The same test on several cores, fastest first, empty if not measured
   */
  readonly coreRows: readonly Measurement[]

  /**
   * What was measured on several cores
   */
  readonly coreDetail: string
}

/**
 * Raw APIs with no framework on top, left out so only frameworks are compared
 */
const RAW: ReadonlySet<string> = new Set<string>([
  'Bun.listen',
  'Bun.serve',
  'node:net',
  'node:http',
  'node:dgram',
  'Bun.udpSocket',
  'ws',
  'uWebSockets.js',
])

/**
 * Sorts frameworks fastest first, leaving out raw APIs
 * @param rows the results
 */
const sorted = (rows: readonly Measurement[] = []): readonly Measurement[] =>
  rows
    .filter((row: Measurement): boolean => !RAW.has(row.name))
    .sort(
      (first: Measurement, second: Measurement): number =>
        second.value - first.value,
    )

/**
 * Every test that has results
 */
const TESTS: readonly Test[] = [
  {
    label: 'TCP',
    detail: '64 clients, 32 framed messages each',
    unit: 'msg/s',
    rows: sorted(data.tcp?.echo),
    coreRows: sorted(data.tcpcores?.echo),
    coreDetail: '160 clients, 32 framed messages each',
  },
  {
    label: 'UDP',
    detail: '64 sockets, 32 datagrams each',
    unit: 'msg/s',
    rows: sorted(data.udp?.echo),
    coreRows: [],
    coreDetail: '',
  },
  {
    label: 'HTTP',
    detail: '64 connections, 16 pipelined requests each',
    unit: 'req/s',
    rows: sorted(data.http?.echo),
    coreRows: sorted(data.httpcores?.echo),
    coreDetail: '160 connections, 16 pipelined requests each',
  },
  {
    label: 'WebSocket',
    detail: '64 clients, 32 messages each',
    unit: 'msg/s',
    rows: sorted(data.websocket?.echo),
    coreRows: sorted(data.websocketcores?.echo),
    coreDetail: '160 clients, 32 messages each',
  },
  {
    label: 'Broadcast',
    detail: 'One room of 1,000 clients',
    unit: 'deliveries/s',
    rows: sorted(data.websocket?.broadcast),
    coreRows: [],
    coreDetail: '',
  },
].filter((test: Test): boolean =>
  test.rows.some((row: Measurement): boolean => row.name !== 'netify'),
)

/**
 * Keeps rival rows and the chosen netify runtime
 * @param all every measured row
 * @param selected netify runtime to show
 */
const forRuntime = (
  all: readonly Measurement[],
  selected: 'bun' | 'node',
): readonly Measurement[] =>
  all.filter(
    (row: Measurement): boolean =>
      row.name !== 'netify' || row.runtime === selected,
  )

/**
 * Height that fits the test with the most rows
 */
const ROWS_HEIGHT = `${String(
  Math.max(
    ...TESTS.map((item: Test): number =>
      Math.max(
        forRuntime(item.rows, 'bun').length,
        forRuntime(item.rows, 'node').length,
        forRuntime(item.coreRows, 'bun').length,
        forRuntime(item.coreRows, 'node').length,
      ),
    ),
  ) * 44,
)}px`

/**
 * Factors a scale step can take
 */
const STEPS: readonly number[] = [1, 2, 2.5, 5, 10]

/**
 * Runs behind each figure
 */
const RUNS = 3

/**
 * A fact in the line beside the title
 */
type Fact = {
  /**
   * Words before the number
   */
  readonly before: string

  /**
   * The number, or empty
   */
  readonly figure: string

  /**
   * Words after the number
   */
  readonly after: string
}

/**
 * The chart's axis
 */
type Scale = {
  /**
   * Value at the right edge
   */
  readonly max: number

  /**
   * Values marked along the top
   */
  readonly ticks: readonly number[]
}

/**
 * The two lines of the title, or null
 */
type Claim = {
  /**
   * Against the nearest rival
   */
  readonly lead: string

  /**
   * Against the slowest, or empty
   */
  readonly tail: string
}

/**
 * The open test
 */
const active = ref<number>(0)

/**
 * The open test's details
 */
const test = computed<Test | undefined>(() => TESTS[active.value])

/**
 * Whether the multi-core results are showing
 */
const multi = ref<boolean>(false)

/**
 * Netify runtime on show
 */
const runtime = ref<'bun' | 'node'>('bun')

/**
 * Whether the open test has multi-core results
 */
const hasCores = computed<boolean>(
  () =>
    test.value?.coreRows.some(
      (row: Measurement): boolean => row.name !== 'netify',
    ) ?? false,
)

/**
 * Unfiltered rows for the open test and core count
 */
const pool = computed<readonly Measurement[]>(() =>
  multi.value && hasCores.value
    ? (test.value?.coreRows ?? [])
    : (test.value?.rows ?? []),
)

/**
 * Whether both Bun and Node results exist for the open test
 */
const hasRuntimes = computed<boolean>(() => {
  const seen = new Set<string>(
    pool.value
      .filter((row: Measurement): boolean => row.name === 'netify')
      .map((row: Measurement): string => row.runtime),
  )
  return seen.has('bun') && seen.has('node')
})

/**
 * The rows on show for the chosen runtime
 */
const rows = computed<readonly Measurement[]>(() =>
  hasRuntimes.value ? forRuntime(pool.value, runtime.value) : pool.value,
)

/**
 * Netify's figure in the rows on show, or null
 */
const ours = computed<number | null>(
  () =>
    rows.value.find((row: Measurement): boolean => row.name === 'netify')
      ?.value ?? null,
)

/**
 * A value with thousands separators
 * @param value the measurement
 */
const grouped = (value: number): string =>
  Math.round(value).toLocaleString('en-GB')

/**
 * A value cut short for the axis
 * @param value the tick
 */
const short = (value: number): string => {
  if (value >= 1_000_000) return `${String(value / 1_000_000)}M`
  if (value >= 1_000) return `${String(value / 1_000)}k`
  return String(value)
}

/**
 * How many times faster Netify is, or null
 * @param value the other server's figure
 */
const factor = (value: number): number | null =>
  ours.value === null || value <= 0 ? null : ours.value / value

/**
 * A factor for the title
 * @param value how many times faster
 */
const rounded = (value: number): string =>
  value < 10 ? value.toFixed(1) : String(Math.round(value))

/**
 * Axis that fits the fastest figure
 */
const scale = computed<Scale>(() => {
  const top = rows.value[0]?.value ?? 1
  const rough = top / 3
  const power = 10 ** Math.floor(Math.log10(rough))
  const step =
    STEPS.map((step: number): number => step * power).find(
      (candidate: number): boolean => candidate >= rough,
    ) ?? power * 10
  const max = Math.ceil(top / step) * step
  const ticks = Array.from(
    { length: Math.round(max / step) + 1 },
    (_value: unknown, index: number): number => index * step,
  )
  return { max, ticks }
})

/**
 * A bar's width on the axis
 * @param value the measurement
 */
const width = (value: number): string =>
  `${String(Math.max(0.8, (value / scale.value.max) * 100))}%`

/**
 * Netify against the nearest and slowest rivals, or null
 */
const claim = computed<Claim | null>(() => {
  const rivals = rows.value.filter(
    (row: Measurement): boolean => row.name !== 'netify',
  )
  const nearest = rivals[0]
  const slowest = rivals[rivals.length - 1]
  if (nearest === undefined || slowest === undefined) return null

  const ahead = factor(nearest.value)
  if (ahead === null || ahead <= 1) return null

  const behind = factor(slowest.value) ?? 0
  return {
    lead: `${rounded(ahead)}× ${nearest.name}’s throughput`,
    tail: slowest === nearest ? '' : `${rounded(behind)}× ${slowest.name}’s`,
  }
})

/**
 * The setup for the open test, then the run count
 */
const facts = computed<readonly Fact[]>(() => {
  const detail =
    multi.value && hasCores.value ? test.value?.coreDetail : test.value?.detail
  const parts = (detail ?? '').split(', ').map((part: string): Fact => {
    const match = /^([\d,]+) (.*)$/.exec(part)
    return match === null
      ? { before: part, figure: '', after: '' }
      : { before: '', figure: match[1] ?? '', after: match[2] ?? '' }
  })
  return [
    ...parts,
    { before: 'median of', figure: String(RUNS), after: 'runs' },
  ]
})

/**
 * What the table is showing
 */
const caption = computed<string>(() =>
  [
    test.value?.label ?? '',
    RuntimeLabel.of(
      rows.value.find((row: Measurement): boolean => row.name === 'netify')
        ?.runtime ?? runtime.value,
    ),
    multi.value && hasCores.value ? '4 cores' : '1 core',
  ].join(' · '),
)

/**
 * The chart, watched so the bars grow once it's on screen
 */
const chart = ref<HTMLElement | null>(null)

/**
 * Set once the chart has scrolled into view
 */
const shown = ref<boolean>(false)

/**
 * Watches for the chart coming into view
 */
const observer = ref<IntersectionObserver | null>(null)

onMounted((): void => {
  if (chart.value === null || !('IntersectionObserver' in window)) {
    shown.value = true
    return
  }

  observer.value = new IntersectionObserver(
    (entries: IntersectionObserverEntry[]): void => {
      const visible = entries.some(
        (entry: IntersectionObserverEntry): boolean => entry.isIntersecting,
      )
      if (!visible) return

      shown.value = true
      observer.value?.disconnect()
    },
    {
      /**
       * Starts a little before it's fully in
       */
      threshold: 0.2,
    },
  )
  observer.value.observe(chart.value)
})

onBeforeUnmount((): void => {
  observer.value?.disconnect()
})
</script>

<template>
  <section class="benchmarks">
    <p class="label">Benchmarks</p>
    <div class="head">
      <h2 class="title">
        <template v-if="claim !== null">
          {{ claim.lead
          }}<span v-if="claim.tail !== ''" class="tail">{{ claim.tail }}</span>
        </template>
        <template v-else>Throughput against other servers</template>
      </h2>
      <p class="facts">
        <span v-for="fact in facts" :key="`${fact.before}${fact.figure}`">
          {{ fact.before }} <strong>{{ fact.figure }}</strong>
          {{ fact.after }}
        </span>
      </p>
    </div>

    <div class="box">
      <div class="bar">
        <div class="group" role="group" aria-label="Test">
          <button
            v-for="(item, index) in TESTS"
            :key="item.label"
            type="button"
            class="option"
            :class="{ on: index === active }"
            :aria-pressed="index === active"
            @click="active = index"
          >
            {{ item.label }}
          </button>
        </div>
        <div v-if="hasRuntimes" class="group" role="group" aria-label="Runtime">
          <button
            type="button"
            class="option"
            :class="{ on: runtime === 'bun' }"
            :aria-pressed="runtime === 'bun'"
            @click="runtime = 'bun'"
          >
            Bun
          </button>
          <button
            type="button"
            class="option"
            :class="{ on: runtime === 'node' }"
            :aria-pressed="runtime === 'node'"
            @click="runtime = 'node'"
          >
            Node
          </button>
        </div>
        <div v-if="hasCores" class="group" role="group" aria-label="Cores">
          <button
            type="button"
            class="option"
            :class="{ on: !multi }"
            :aria-pressed="!multi"
            @click="multi = false"
          >
            1 core
          </button>
          <button
            type="button"
            class="option"
            :class="{ on: multi }"
            :aria-pressed="multi"
            @click="multi = true"
          >
            4 cores
          </button>
        </div>
        <span class="unit">{{ test?.unit }} · higher is better</span>
      </div>

      <div ref="chart" class="table" :class="{ shown }">
        <div class="row header" aria-hidden="true">
          <span class="rank">#</span>
          <span class="name">Server</span>
          <span class="axis">
            <span v-for="tick in scale.ticks" :key="tick">{{
              short(tick)
            }}</span>
          </span>
          <span class="value">{{ test?.unit }}</span>
          <span class="times">Netify ×</span>
        </div>
        <ol class="rows" :style="{ minHeight: ROWS_HEIGHT }">
          <li
            v-for="(row, index) in rows"
            :key="`${row.name}:${row.runtime}`"
            class="row"
            :class="{ ours: row.name === 'netify' }"
            :style="{ '--delay': `${String(index * 60)}ms` }"
          >
            <span class="rank">{{ String(index + 1).padStart(2, '0') }}</span>
            <span class="name"
              >{{ row.name === 'netify' ? 'Netify' : row.name }}
              <small>{{ RuntimeLabel.of(row.runtime) }}</small></span
            >
            <span class="track">
              <span class="fill" :style="{ '--width': width(row.value) }" />
            </span>
            <span class="value">{{ grouped(row.value) }}</span>
            <span class="times">{{
              row.name === 'netify'
                ? '—'
                : `${(factor(row.value) ?? 0).toFixed(1)}×`
            }}</span>
          </li>
        </ol>
      </div>

      <div class="foot">
        <span>Showing {{ caption }}</span>
        <a class="run" :href="withBase('/scaling/performance#running-it')">
          Run it yourself <ArrowRight :size="13" />
        </a>
      </div>
    </div>
  </section>
</template>

<style scoped>
.label {
  margin: 0;
  color: var(--nf-faint);
  font-family: var(--vp-font-family-mono);
  font-size: 12px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

.label::before {
  margin-right: 12px;
  padding: 3px 6px;
  border: 1px solid var(--nf-edge);
  color: var(--nf-fg);
  content: counter(section, decimal-leading-zero);
  letter-spacing: 0.04em;
}

.head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 24px 64px;
  margin-top: 18px;
}

.title {
  max-width: 620px;
  margin: 0;
  padding: 0;
  border: 0;
  color: var(--nf-fg);
  font-size: clamp(32px, 4.2vw, 48px);
  font-weight: 500;
  line-height: 1.05;
  letter-spacing: -0.037em;
}

.tail {
  display: block;
  color: var(--nf-dim);
}

.facts {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 28px;
  margin: 0;
  color: var(--nf-faint);
  font-family: var(--vp-font-family-mono);
  font-size: 12px;
}

.facts strong {
  color: var(--nf-fg);
  font-weight: 400;
}

.box {
  margin-top: 48px;
  border: 1px solid var(--nf-line-strong);
}

.bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px 20px;
  padding: 16px 20px;
  border-bottom: 1px solid var(--nf-line-strong);
  background: var(--nf-panel);
}

.group {
  display: flex;
  border: 1px solid var(--nf-edge);
}

.option {
  height: 34px;
  padding: 0 14px;
  color: var(--nf-muted);
  font-family: var(--vp-font-family-mono);
  font-size: 12px;
  transition:
    background-color 0.15s,
    color 0.15s;
}

.option + .option {
  border-left: 1px solid var(--nf-edge);
}

.option:hover {
  color: var(--nf-fg);
}

.option.on {
  background: var(--nf-fg);
  color: var(--nf-surface);
}

.option:focus-visible {
  outline: 1px solid var(--nf-fg);
  outline-offset: 2px;
}

.unit {
  margin-left: auto;
  color: var(--nf-dim);
  font-family: var(--vp-font-family-mono);
  font-size: 12px;
}

.table {
  padding: 8px 24px 4px;
  font-family: var(--vp-font-family-mono);
  font-size: 13px;
}

.rows {
  margin: 0;
  padding: 0;
  list-style: none;
}

.row {
  display: flex;
  height: 44px;
  align-items: center;
  gap: 16px;
  border-bottom: 1px solid var(--nf-chip);
}

.row.header {
  height: 32px;
  border-bottom-color: var(--nf-line-strong);
  color: var(--nf-dim);
  font-size: 11px;
  letter-spacing: 0.09em;
  text-transform: uppercase;
}

.rank {
  width: 22px;
  flex: none;
  color: var(--nf-dim);
}

.name {
  display: flex;
  width: 150px;
  flex: none;
  align-items: baseline;
  gap: 8px;
  overflow: hidden;
  color: var(--nf-lead);
  white-space: nowrap;
}

.header .name {
  color: inherit;
}

.name small {
  color: var(--nf-dim);
  font-size: 11px;
}

.axis {
  display: flex;
  min-width: 60px;
  flex: 1 1 auto;
  justify-content: space-between;
}

.track {
  position: relative;
  min-width: 60px;
  height: 8px;
  flex: 1 1 auto;
}

.fill {
  position: absolute;
  inset: 0 auto 0 0;
  width: 0;
  background: var(--nf-bar);
  transition: width 0.9s cubic-bezier(0.22, 1, 0.36, 1) var(--delay);
}

.shown .fill {
  width: var(--width);
}

.value {
  width: 92px;
  flex: none;
  color: var(--nf-muted);
  font-variant-numeric: tabular-nums;
  text-align: right;
}

.times {
  width: 64px;
  flex: none;
  color: var(--nf-faint);
  font-variant-numeric: tabular-nums;
  text-align: right;
}

.header .value,
.header .times {
  color: inherit;
}

.ours .name,
.ours .value,
.ours .times {
  color: var(--nf-fg);
}

.ours .track {
  height: 14px;
}

.ours .fill {
  background: var(--nf-fg);
}

.foot {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 12px 24px;
  padding: 16px 24px;
  border-top: 1px solid var(--nf-line-strong);
  color: var(--nf-dim);
  font-family: var(--vp-font-family-mono);
  font-size: 12px;
}

.run {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: var(--nf-fg);
  text-decoration: none;
  transition: opacity 0.15s;
}

.run:hover {
  opacity: 0.8;
}

@media (max-width: 720px) {
  .table {
    padding: 8px 16px 4px;
  }

  .rank,
  .times {
    display: none;
  }

  .name {
    width: 104px;
  }

  .value {
    width: 80px;
  }

  .unit {
    margin-left: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .fill {
    transition: none;
  }
}
</style>
