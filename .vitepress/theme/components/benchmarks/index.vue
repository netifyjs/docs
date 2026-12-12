<script lang="ts" setup>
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
 * A headline multiplier
 */
type Stat = {
  /**
   * How many times, like 22x
   */
  readonly times: string

  /**
   * What it's against
   */
  readonly text: string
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
 * @returns A sorted copy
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
].filter((test: Test): boolean => test.rows.length > 1)

/**
 * How many times faster netify was than a framework, rounded down
 * @param rows one test's rows
 * @param rival the framework
 * @param text what the stat says
 * @returns The stat, or null without both results
 */
const versus = (
  rows: readonly Measurement[] | undefined,
  rival: string,
  text: string,
): Stat | null => {
  const ours = rows?.find((row: Measurement): boolean => row.name === 'netify')
  const theirs = rows?.find((row: Measurement): boolean => row.name === rival)
  if (ours === undefined || theirs === undefined || theirs.value <= 0) {
    return null
  }

  const ratio = ours.value / theirs.value
  const times =
    ratio < 10
      ? (Math.floor(ratio * 10) / 10).toFixed(1)
      : String(Math.floor(ratio))
  return { times: `${times}x`, text }
}

/**
 * Height that fits the test with the most rows, so switching doesn't move the page
 */
const ROWS_HEIGHT = `${String(
  Math.max(
    ...TESTS.map((item: Test): number =>
      Math.max(item.rows.length, item.coreRows.length),
    ),
  ) * 52,
)}px`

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
 * Headline multipliers for the core count on show
 */
const stats = computed<readonly Stat[]>(() =>
  [
    multi.value
      ? versus(data.tcpcores?.echo, 'Netty', "Netty's TCP echo on 4 cores")
      : versus(data.tcp?.echo, 'Netty', "Netty's TCP echo on 1 core"),
    versus(data.websocket?.broadcast, 'Colyseus', 'the broadcasts of Colyseus'),
  ].filter((stat: Stat | null): stat is Stat => stat !== null),
)

/**
 * Whether the open test has multi-core results
 */
const hasCores = computed<boolean>(() => (test.value?.coreRows.length ?? 0) > 1)

/**
 * The rows on show, single or multi-core
 */
const rows = computed<readonly Measurement[]>(() =>
  multi.value && hasCores.value
    ? (test.value?.coreRows ?? [])
    : (test.value?.rows ?? []),
)

/**
 * The open test's fastest value
 */
const best = computed<number>(() => rows.value[0]?.value ?? 1)

/**
 * A value with thousands separators
 * @param value the measurement
 * @returns The value as it's shown
 */
const grouped = (value: number): string =>
  Math.round(value).toLocaleString('en-GB')

/**
 * A bar's width as a share of the fastest
 * @param value the measurement
 * @returns A CSS width
 */
const width = (value: number): string =>
  `${String(Math.max(1.5, (value / best.value) * 100))}%`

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
    <div class="intro">
      <p class="label">Benchmarks</p>
      <h2 class="title">Throughput against<br />other servers</h2>
    </div>

    <div class="stats">
      <div v-for="stat in stats" :key="stat.text" class="stat">
        <span class="times">{{ stat.times }}</span>
        <span class="text">{{ stat.text }}</span>
      </div>
    </div>

    <div ref="chart" class="chart" :class="{ shown }">
      <div class="toolbar">
        <div class="tabs" role="tablist">
          <button
            v-for="(item, index) in TESTS"
            :key="item.label"
            type="button"
            role="tab"
            class="tab"
            :class="{ active: index === active }"
            :aria-selected="index === active"
            @click="active = index"
          >
            {{ item.label }}
          </button>
        </div>
        <div v-if="hasCores" class="tabs cores">
          <button
            type="button"
            class="tab"
            :class="{ active: !multi }"
            @click="multi = false"
          >
            1 core
          </button>
          <button
            type="button"
            class="tab"
            :class="{ active: multi }"
            @click="multi = true"
          >
            4 cores
          </button>
        </div>
        <span v-if="test !== undefined" class="unit">{{ test.unit }}</span>
      </div>

      <ol
        v-if="test !== undefined"
        class="rows"
        :style="{ height: ROWS_HEIGHT }"
      >
        <li
          v-for="(row, index) in rows"
          :key="row.name"
          class="row"
          :class="{ ours: row.name === 'netify' }"
          :style="{ '--delay': `${String(index * 60)}ms` }"
        >
          <span class="name">
            {{ row.name === 'netify' ? 'Netify' : row.name
            }}<small>{{ RuntimeLabel.of(row.runtime) }}</small>
          </span>
          <span class="track">
            <span class="bar" :style="{ '--width': width(row.value) }" />
          </span>
          <span class="value">{{ grouped(row.value) }}</span>
        </li>
      </ol>

      <p class="note">
        {{ multi && hasCores ? test?.coreDetail : test?.detail }}. Each figure
        is the median of three runs.
        <a :href="withBase('/scaling/performance#running-it')"
          >Run it yourself</a
        >
      </p>
    </div>
  </section>
</template>

<style scoped>
.benchmarks {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 0.42fr) minmax(0, 1fr);
  align-items: start;
  gap: 64px;
}

.intro {
  grid-column: 1 / -1;
}

.label {
  margin: 0;
  color: var(--nf-faint);
  font-family: var(--vp-font-family-mono);
  font-size: 12px;
  font-weight: 400;
  letter-spacing: 0.1em;
  text-transform: uppercase;
}

.title {
  margin: 14px 0 0;
  padding: 0;
  border: 0;
  color: var(--nf-fg);
  font-size: clamp(30px, 3.2vw, 46px);
  font-weight: 500;
  line-height: 1.15;
  letter-spacing: -0.03em;
}

.stats {
  display: flex;
  flex-direction: column;
}

.stat {
  display: flex;
  flex-direction: column;
  padding: 28px 0 32px;
  border-top: 1px solid var(--nf-line-strong);
}

.stat:last-child {
  border-bottom: 1px solid var(--nf-line-strong);
}

.times {
  color: var(--nf-fg);
  font-size: clamp(44px, 4.6vw, 64px);
  font-weight: 500;
  line-height: 1;
  letter-spacing: -0.04em;
}

.text {
  margin-top: 10px;
  color: var(--nf-muted);
  font-size: 16px;
}

.toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-bottom: 18px;
}

.toolbar .tabs {
  margin-bottom: 0;
}

.tabs {
  display: inline-flex;
  gap: 2px;
  margin-bottom: 18px;
  padding: 3px;
  border: 1px solid var(--nf-line-strong);
  border-radius: 0;
  background: var(--nf-surface);
}

.tab {
  padding: 5px 12px;
  border-radius: 0;
  color: var(--nf-muted);
  font-size: 13px;
  font-weight: 500;
  transition:
    background-color 0.15s,
    color 0.15s;
}

.tab:hover {
  color: var(--nf-fg);
}

.tab.active {
  box-shadow: inset 0 0 0 1px var(--nf-line-strong);
  color: var(--nf-fg);
}

.unit {
  align-self: center;
  margin-left: auto;
  padding: 3px 10px;
  border: 1px solid var(--nf-line-strong);
  border-radius: 0;
  color: var(--nf-muted);
  font-family: var(--vp-font-family-mono);
  font-size: 12px;
}

.rows {
  margin: 0;
  padding: 8px;
  border: 1px solid var(--nf-line-strong);
  border-radius: 0;
  list-style: none;
  box-sizing: content-box;
}

.row {
  display: grid;
  grid-template-columns: 200px minmax(0, 1fr) 110px;
  align-items: center;
  gap: 18px;
  height: 52px;
  padding: 0 16px;
  border-radius: 0;
}

.name {
  display: flex;
  overflow: hidden;
  align-items: baseline;
  gap: 8px;
  color: var(--nf-muted);
  font-family: var(--vp-font-family-mono);
  font-size: 15px;
  white-space: nowrap;
}

.name small {
  color: var(--nf-faint);
  font-size: 12px;
}

.ours .name,
.ours .value {
  color: var(--nf-fg);
  font-weight: 600;
}

.track {
  position: relative;
  height: 10px;
  border-radius: 0;
  background: var(--nf-line);
}

.bar {
  position: absolute;
  inset: 0 auto 0 0;
  width: 0;
  border-radius: inherit;
  background: var(--nf-faint);
  transition: width 0.9s cubic-bezier(0.22, 1, 0.36, 1) var(--delay);
}

.shown .bar {
  width: var(--width);
}

.ours .track {
  height: 14px;
}

.ours .bar {
  background: var(--nf-fg);
}

.value {
  color: var(--nf-muted);
  font-family: var(--vp-font-family-mono);
  font-size: 14px;
  text-align: right;
  font-variant-numeric: tabular-nums;
}

.note {
  margin: 18px 0 0;
  color: var(--nf-muted);
  font-size: 14px;
  line-height: 1.6;
}

.note a {
  color: var(--nf-fg);
  text-decoration: underline;
  text-underline-offset: 3px;
}

@media (max-width: 960px) {
  .benchmarks {
    grid-template-columns: minmax(0, 1fr);
  }

  .stats {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    column-gap: 24px;
  }

  .stat:last-child {
    border-bottom: 0;
  }

  .row {
    grid-template-columns: 104px minmax(0, 1fr) 82px;
    gap: 10px;
    padding: 0 10px;
  }

  .name {
    font-size: 14px;
  }

  .name small {
    display: none;
  }

  .value {
    font-size: 12.5px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .bar {
    transition: none;
  }
}
</style>
