<script lang="ts" setup>
import { withBase } from 'vitepress'
import { computed, ref } from 'vue'

import Intro from '#theme/components/intro/index.vue'
import Segments from '#theme/components/segments/index.vue'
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
 * How the open test was run
 */
const setup = computed<string>(
  (): string =>
    (multi.value && hasCores.value
      ? test.value?.coreDetail
      : test.value?.detail) ?? '',
)
</script>

<template>
  <section class="benchmarks">
    <Intro>
      <template #title>
        <template v-if="claim !== null">
          {{ claim.lead
          }}<template v-if="claim.tail !== ''">, {{ claim.tail }}</template>
        </template>
        <template v-else>Throughput against other servers</template>
      </template>
      {{ setup }}, median of three runs. You can
      <a :href="withBase('/scaling/performance#running-it')"
        >run it&nbsp;yourself</a
      >.
    </Intro>

    <div class="results">
      <div class="bar">
        <Segments
          label="Test"
          :options="TESTS.map((item: Test): string => item.label)"
          :picked="active"
          @pick="active = $event"
        />
        <Segments
          v-if="hasRuntimes"
          label="Runtime"
          :options="['Bun', 'Node']"
          :picked="runtime === 'bun' ? 0 : 1"
          @pick="runtime = $event === 0 ? 'bun' : 'node'"
        />
        <Segments
          v-if="hasCores"
          label="Cores"
          :options="['1 core', '4 cores']"
          :picked="multi ? 1 : 0"
          @pick="multi = $event === 1"
        />
        <span class="unit">{{ test?.unit }}, higher is better</span>
      </div>

      <div class="table">
        <div class="row header" aria-hidden="true">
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
            v-for="row in rows"
            :key="`${row.name}:${row.runtime}`"
            class="row"
            :class="{ ours: row.name === 'netify' }"
          >
            <span class="name"
              >{{ row.name === 'netify' ? 'Netify' : row.name }}
              <small>{{ RuntimeLabel.of(row.runtime) }}</small></span
            >
            <span class="track">
              <span class="fill" :style="{ '--width': width(row.value) }" />
            </span>
            <span class="value">{{
              Math.round(row.value).toLocaleString('en-GB')
            }}</span>
            <span class="times">{{
              row.name === 'netify'
                ? '—'
                : `${(factor(row.value) ?? 0).toFixed(1)}×`
            }}</span>
          </li>
        </ol>
      </div>
    </div>
  </section>
</template>

<style scoped>
.results {
  padding: 32px var(--gutter, 0) 40px;
}

.bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px 16px;
}

.unit {
  margin-left: auto;
  color: var(--nf-faint);
  font-size: 13px;
}

.table {
  margin-top: 20px;
  font-size: 14px;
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
  border-bottom: 1px solid var(--nf-line);
}

.rows .row:last-child {
  border-bottom: 0;
}

.row.header {
  height: 36px;
  border-bottom-color: var(--nf-line-strong);
  color: var(--nf-faint);
  font-size: 13px;
}

.name {
  display: flex;
  width: 160px;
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
  font-size: 12px;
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
  height: 10px;
  flex: 1 1 auto;
}

.fill {
  position: absolute;
  inset: 0 auto 0 0;
  width: var(--width);
  background: var(--nf-bar);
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

.ours .fill {
  background: var(--nf-fg);
}

@media (max-width: 720px) {
  .times {
    display: none;
  }

  .name {
    width: 122px;
  }

  .value {
    width: 72px;
  }

  .unit {
    margin-left: 0;
  }
}
</style>
