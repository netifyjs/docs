<script lang="ts" setup>
import { ArrowRight, Check, Copy } from 'lucide-vue-next'
import { withBase } from 'vitepress'
import { computed, ref } from 'vue'

import Dither from '#theme/components/dither/index.vue'
import { data as release } from '#theme/release/index.data'
import { data as results } from '#theme/results/index.data'
import type { HeadlineStat } from '#theme/types/headline/index'
import { Headline } from '#theme/utils/headline/index'
import { LatestRelease } from '#theme/utils/release/index'

/**
 * A runtime the install box can show
 */
type Runtime = {
  /**
   * Which runtime it is
   */
  readonly name: 'bun' | 'node'
  /**
   * Runtime name for screen readers
   */
  readonly title: string
  /**
   * Package manager on the tab
   */
  readonly label: string
  /**
   * How you install on it
   */
  readonly command: string
}

/**
 * Runtimes in the install box
 */
const RUNTIMES: readonly Runtime[] = [
  {
    name: 'bun',
    title: 'Bun',
    label: 'bun',
    command: 'bun add @netifyjs/netify',
  },
  {
    name: 'node',
    title: 'Node.js',
    label: 'npm',
    command: 'npm install @netifyjs/netify',
  },
]

/**
 * Runtime picked in the install box
 */
const runtime = ref<Runtime['name']>('bun')

/**
 * Install command for the picked runtime
 */
const command = computed<string>(
  (): string =>
    RUNTIMES.find((option: Runtime): boolean => option.name === runtime.value)
      ?.command ?? 'bun add @netifyjs/netify',
)

/**
 * Figures in the strip at the bottom
 */
const STATS: readonly HeadlineStat[] = Headline.of(results)

/**
 * Latest version on npm, or null
 */
const version = LatestRelease.use(release.version)

/**
 * Whether the command was just copied
 */
const copied = ref<boolean>(false)

/**
 * Copies the install command
 */
const copy = async (): Promise<void> => {
  await navigator.clipboard.writeText(command.value)

  copied.value = true
  setTimeout(() => {
    copied.value = false
  }, 1500)
}
</script>

<template>
  <header class="hero">
    <div class="art" aria-hidden="true">
      <Dither />
    </div>

    <div class="inner">
      <a class="release" href="https://github.com/netifyjs/netify/releases">
        {{ version === null ? 'v1.0.0' : `v${version}` }}
        <span class="notes">Release notes <ArrowRight :size="12" /></span>
      </a>
      <h1 class="title">
        Raw sockets,<br class="break" />
        zero boilerplate
      </h1>
      <p class="lead">
        Build TCP, UDP, WebSocket and HTTP servers on Bun and Node.js with one
        pipeline. Frame your own wire protocol and run it across every core.
      </p>
      <div class="actions">
        <a class="start" :href="withBase('/guide/introduction')">
          Get started <ArrowRight :size="15" />
        </a>
        <div class="install">
          <div class="runtimes" role="group" aria-label="Package manager">
            <button
              v-for="option in RUNTIMES"
              :key="option.name"
              type="button"
              class="runtime"
              :class="{ active: runtime === option.name }"
              :aria-pressed="runtime === option.name"
              :title="option.title"
              @click="runtime = option.name"
            >
              {{ option.label }}
            </button>
          </div>
          <span class="command"
            ><span class="prompt">$</span> {{ command }}</span
          >
          <button
            type="button"
            class="copy"
            aria-label="Copy install command"
            @click="copy"
          >
            <Check v-if="copied" :size="15" />
            <Copy v-else :size="15" />
          </button>
        </div>
      </div>
      <p class="meta">
        <a href="https://github.com/netifyjs/netify">Open source</a>
        <span class="slash" aria-hidden="true">/</span>
        <span>TypeScript</span>
        <span class="slash" aria-hidden="true">/</span>
        <span>No runtime dependencies</span>
        <span class="slash" aria-hidden="true">/</span>
        <span>Bun 1.4 or Node.js 22.15</span>
      </p>

      <dl v-if="STATS.length > 0" class="stats">
        <div v-for="stat in STATS" :key="stat.text" class="stat">
          <dt class="text">{{ stat.text }}</dt>
          <dd class="value">
            {{ stat.value
            }}<span v-if="stat.unit !== ''" class="unit"> {{ stat.unit }}</span>
          </dd>
        </div>
      </dl>
    </div>
  </header>
</template>

<style scoped>
.hero {
  position: relative;
  overflow: hidden;
  border-bottom: 1px solid var(--nf-line);
}

.art {
  position: absolute;
  overflow: hidden;
  inset: 0;
}

.inner {
  position: relative;
  max-width: 1200px;
  box-sizing: border-box;
  margin: 0 auto;
  padding: 120px 32px 0;
}

.release {
  display: inline-flex;
  height: 28px;
  box-sizing: border-box;
  align-items: center;
  gap: 10px;
  padding: 0 4px 0 10px;
  border: 1px solid var(--nf-edge);
  background: color-mix(in srgb, var(--nf-surface) 60%, transparent);
  color: var(--nf-muted);
  font-family: var(--vp-font-family-mono);
  font-size: 12px;
  text-decoration: none;
  transition: border-color 0.15s;
}

.release:hover {
  border-color: var(--nf-faint);
}

.notes {
  display: flex;
  height: 20px;
  align-items: center;
  gap: 6px;
  padding: 0 8px;
  background: var(--nf-chip);
  color: var(--nf-fg);
}

.title {
  max-width: 760px;
  margin: 28px 0 0;
  color: var(--nf-fg);
  font-size: clamp(40px, 6vw, 76px);
  font-weight: 500;
  line-height: 1;
  letter-spacing: -0.04em;
}

.lead {
  max-width: 540px;
  margin: 28px 0 0;
  color: var(--nf-muted);
  font-size: 18px;
  line-height: 1.6;
  text-wrap: pretty;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 40px;
}

.start {
  display: flex;
  height: 46px;
  box-sizing: border-box;
  align-items: center;
  gap: 8px;
  padding: 0 20px;
  background: var(--nf-fg);
  color: var(--nf-surface);
  font-size: 15px;
  font-weight: 500;
  text-decoration: none;
  transition: opacity 0.15s;
}

.start:hover {
  opacity: 0.88;
}

.install {
  display: flex;
  height: 46px;
  box-sizing: border-box;
  align-items: center;
  border: 1px solid var(--nf-edge);
  background: color-mix(in srgb, var(--nf-surface) 70%, transparent);
}

.runtimes {
  display: flex;
  height: 100%;
  border-right: 1px solid var(--nf-edge);
}

.runtime {
  padding: 0 14px;
  color: var(--nf-faint);
  font-family: var(--vp-font-family-mono);
  font-size: 12px;
  transition: color 0.15s;
}

.runtime:hover {
  color: var(--nf-muted);
}

.runtime.active {
  box-shadow: inset 0 -1px 0 var(--nf-fg);
  color: var(--nf-fg);
}

.command {
  padding: 0 4px 0 16px;
  color: var(--nf-fg);
  font-family: var(--vp-font-family-mono);
  font-size: 14px;
  white-space: nowrap;
}

.prompt {
  color: var(--nf-dim);
}

.copy {
  display: flex;
  width: 32px;
  height: 32px;
  align-items: center;
  justify-content: center;
  margin: 0 6px 0 8px;
  color: var(--nf-faint);
  transition: color 0.15s;
}

.copy:hover {
  color: var(--nf-fg);
}

.runtime:focus-visible,
.copy:focus-visible {
  outline: 1px solid var(--nf-fg);
  outline-offset: -4px;
}

.meta {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 20px;
  margin: 28px 0 0;
  color: var(--nf-faint);
  font-family: var(--vp-font-family-mono);
  font-size: 12px;
}

.meta a {
  color: inherit;
  text-decoration: none;
}

.meta a:hover {
  color: var(--nf-fg);
}

.slash {
  color: var(--nf-slash);
}

.stats {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  margin: 104px 0 0;
  border-top: 1px solid var(--nf-line);
  background: color-mix(in srgb, var(--nf-surface) 75%, transparent);
}

.stat {
  display: flex;
  flex-direction: column-reverse;
  padding: 28px 24px 32px;
  border-right: 1px solid var(--nf-line);
}

.stat:first-child {
  padding-left: 0;
}

.stat:last-child {
  border-right: 0;
}

.value {
  margin: 0;
  color: var(--nf-fg);
  font-size: 34px;
  font-weight: 500;
  line-height: 1.1;
  letter-spacing: -0.03em;
}

.unit {
  margin-left: 4px;
  color: var(--nf-faint);
  font-size: 15px;
  letter-spacing: 0;
}

.text {
  margin-top: 8px;
  color: var(--nf-faint);
  font-family: var(--vp-font-family-mono);
  font-size: 12px;
}

@media (max-width: 900px) {
  .stats {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .stat:nth-child(2n) {
    border-right: 0;
  }

  .stat:nth-child(2n + 1) {
    padding-left: 0;
  }

  .stat:nth-child(n + 3) {
    border-top: 1px solid var(--nf-line);
  }
}

@media (max-width: 640px) {
  .inner {
    padding: 72px 20px 0;
  }

  .break {
    display: none;
  }

  .lead {
    font-size: 16px;
  }

  .actions,
  .install {
    width: 100%;
  }

  .start {
    justify-content: center;
    width: 100%;
  }

  .command {
    min-width: 0;
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    font-size: 13px;
  }

  .stats {
    margin-top: 64px;
  }

  .value {
    font-size: 28px;
  }
}
</style>
