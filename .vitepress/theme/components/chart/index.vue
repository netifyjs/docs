<script lang="ts" setup>
import { computed } from 'vue'

import { data, type Measurement, type Results } from '#theme/results/index.data'
import { RuntimeLabel } from '#theme/utils/runtime/index'

/**
 * What the chart shows
 */
type ChartProps = {
  /**
   * Results group, like tcp or tcpcores
   */
  readonly group: keyof Results
  /**
   * Heading above the bars
   */
  readonly title: string
  /**
   * Echo or broadcast results
   */
  readonly kind?: 'echo' | 'broadcast'
  /**
   * Unit after each value
   */
  readonly unit?: string
  /**
   * Raw APIs to show as baselines
   */
  readonly baselines?: readonly string[]
  /**
   * Line under the heading
   */
  readonly caption?: string
}

const props = withDefaults(defineProps<ChartProps>(), {
  kind: 'echo',
  unit: 'msg/s',
  baselines: (): readonly string[] => [],
  caption: '',
})

/**
 * Raw APIs with no framework on top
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
 * Frameworks plus any baselines asked for, fastest first
 */
const rows = computed<readonly Measurement[]>(() =>
  (data[props.group]?.[props.kind] ?? [])
    .filter(
      (row: Measurement): boolean =>
        !RAW.has(row.name) || props.baselines.includes(row.name),
    )
    .toSorted(
      (first: Measurement, second: Measurement): number =>
        second.value - first.value,
    ),
)

/**
 * Fastest value on show
 */
const best = computed<number>(() => rows.value[0]?.value ?? 1)

/**
 * Whether any striped rows are on show
 */
const hasBaselines = computed<boolean>(() =>
  rows.value.some((row: Measurement): boolean => RAW.has(row.name)),
)

/**
 * A value with thousands separators
 * @param value the measurement
 */
const grouped = (value: number): string =>
  Math.round(value).toLocaleString('en-GB')

/**
 * Bar width as a share of the fastest
 * @param value the measurement
 */
const width = (value: number): string =>
  `${String(Math.max(1.5, (value / best.value) * 100))}%`
</script>

<template>
  <figure class="chart">
    <header class="head">
      <div>
        <p class="title">{{ props.title }}</p>
        <p v-if="props.caption !== ''" class="caption">{{ props.caption }}</p>
      </div>
      <span class="unit">{{ props.unit }}</span>
    </header>

    <ol class="rows">
      <li
        v-for="row in rows"
        :key="`${row.name}:${row.runtime}`"
        class="row"
        :class="{
          ours: row.name === 'netify',
          baseline: RAW.has(row.name),
        }"
      >
        <span class="name">
          {{ row.name === 'netify' ? 'Netify' : row.name }}
          <small>{{ RuntimeLabel.of(row.runtime) }}</small>
        </span>
        <span class="track">
          <span class="bar" :style="{ '--width': width(row.value) }" />
        </span>
        <span class="value">{{ grouped(row.value) }}</span>
      </li>
    </ol>

    <footer class="foot">
      <span class="key"><i class="swatch" />Framework</span>
      <span v-if="hasBaselines" class="key"
        ><i class="swatch striped" />Raw API, for reference</span
      >
      <span class="median">Median of three runs</span>
    </footer>
  </figure>
</template>

<style scoped>
.chart {
  margin: 24px 0 32px;
  overflow: hidden;
  border: 1px solid var(--nf-line-strong);
  background: var(--nf-surface);
}

.head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding: 18px 22px 14px;
  border-bottom: 1px solid var(--nf-line);
}

.title {
  margin: 0;
  color: var(--nf-fg);
  font-size: 15px;
  font-weight: 600;
  line-height: 1.4;
}

.caption {
  margin: 2px 0 0;
  color: var(--nf-muted);
  font-size: 13px;
  line-height: 1.5;
}

.unit {
  flex: none;
  color: var(--nf-faint);
  font-size: 13px;
}

.rows {
  margin: 0;
  padding: 8px 10px;
  list-style: none;
}

.row {
  display: grid;
  grid-template-columns: 168px minmax(0, 1fr) 92px;
  align-items: center;
  gap: 14px;
  height: 42px;
  margin: 0;
  padding: 0 12px;
}

.name {
  display: flex;
  overflow: hidden;
  align-items: baseline;
  gap: 7px;
  color: var(--nf-muted);
  font-size: 14px;
  white-space: nowrap;
}

.name small {
  color: var(--nf-faint);
  font-size: 11px;
}

.track {
  position: relative;
  height: 10px;
}

.bar {
  position: absolute;
  inset: 0 auto 0 0;
  width: var(--width);
  background: var(--nf-bar);
}

.value {
  color: var(--nf-muted);
  font-size: 13px;
  text-align: right;
  font-variant-numeric: tabular-nums;
}

.ours .name,
.ours .value {
  color: var(--nf-fg);
  font-weight: 600;
}

.ours .name small {
  color: var(--nf-muted);
  font-weight: 500;
}

.ours .bar {
  background: var(--nf-fg);
}

.baseline .bar,
.swatch.striped {
  background: repeating-linear-gradient(
    -45deg,
    var(--nf-bar) 0 4px,
    transparent 4px 7px
  );
}

.foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 18px;
  padding: 11px 22px 13px;
  border-top: 1px solid var(--nf-line);
  color: var(--nf-faint);
  font-size: 12px;
}

.key {
  display: inline-flex;
  align-items: center;
  gap: 7px;
}

.swatch {
  display: inline-block;
  width: 18px;
  height: 8px;
  background: var(--nf-bar);
}

.median {
  margin-left: auto;
}

@media (max-width: 640px) {
  .head {
    padding: 14px 14px 12px;
  }

  .rows {
    padding: 6px 4px;
  }

  .row {
    grid-template-columns: 112px minmax(0, 1fr) 74px;
    gap: 8px;
    padding: 0 10px;
  }

  .name small {
    display: none;
  }

  .ours .name small {
    display: inline;
  }

  .foot {
    padding: 10px 14px 12px;
  }

  .median {
    margin-left: 0;
  }
}
</style>
