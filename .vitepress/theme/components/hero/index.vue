<script lang="ts" setup>
import { ArrowRight, Check, Copy, Github } from 'lucide-vue-next'
import { withBase } from 'vitepress'
import { computed, ref } from 'vue'

import Stack from '#theme/components/stack/index.vue'
import { data as results } from '#theme/results/index.data'
import type { HeadlineStat } from '#theme/types/headline/index'
import { Headline } from '#theme/utils/headline/index'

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
    <div class="frame">
      <span class="tick tl" aria-hidden="true" />
      <span class="tick tr" aria-hidden="true" />

      <div class="split">
        <div class="intro">
          <h1 class="title">Raw sockets, zero&nbsp;boilerplate</h1>
          <p class="lead">
            Build TCP, UDP, WebSocket and HTTP servers on Bun and Node.js with
            one pipeline. Frame your own wire protocol and run it across every
            core.
          </p>
          <div class="actions">
            <a class="button primary" :href="withBase('/guide/introduction')">
              Get started <ArrowRight :size="15" />
            </a>
            <a class="button" href="https://github.com/netifyjs/netify">
              <Github :size="15" /> View on GitHub
            </a>
          </div>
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
          <ul class="meta">
            <li>TypeScript</li>
            <li>No runtime dependencies</li>
            <li>Bun 1.4 or Node.js 22.15</li>
          </ul>
        </div>

        <div class="art">
          <Stack />
        </div>
      </div>

      <div v-if="STATS.length > 0" class="strip">
        <span class="tick ml" aria-hidden="true" />
        <span class="tick mr" aria-hidden="true" />
        <dl class="stats">
          <div v-for="stat in STATS" :key="stat.text" class="stat">
            <dt class="text">{{ stat.text }}</dt>
            <dd class="value">
              {{ stat.value
              }}<span v-if="stat.unit !== ''" class="unit">
                {{ stat.unit }}</span
              >
            </dd>
          </div>
        </dl>
      </div>
    </div>
  </header>
</template>

<style scoped>
.hero {
  position: relative;
  border-bottom: 1px solid var(--nf-line);
}

.frame {
  position: relative;
  max-width: 1200px;
  box-sizing: border-box;
  margin: 0 auto;
  border-right: 1px solid var(--nf-line);
  border-left: 1px solid var(--nf-line);
}

.tick {
  position: absolute;
  z-index: 1;
  top: -5px;
  width: 9px;
  height: 9px;
  pointer-events: none;
}

.tick::before,
.tick::after {
  position: absolute;
  background: var(--nf-faint);
  content: '';
}

.tick::before {
  top: 4px;
  left: 0;
  width: 9px;
  height: 1px;
}

.tick::after {
  top: 0;
  left: 4px;
  width: 1px;
  height: 9px;
}

.tl,
.ml {
  left: -5px;
}

.tr,
.mr {
  right: -5px;
}

.split {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
}

.intro {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  justify-content: center;
  padding: 88px 32px 80px;
}

.art {
  position: relative;
  display: flex;
  overflow: hidden;
  align-items: center;
  justify-content: center;
  padding: 48px 32px;
  border-left: 1px solid var(--nf-line);
}

.art::before {
  position: absolute;
  inset: 0;
  background-image: radial-gradient(
    circle at 1px 1px,
    var(--nf-edge) 1px,
    transparent 0
  );
  background-size: 18px 18px;
  mask-image: radial-gradient(
    ellipse 70% 70% at 50% 50%,
    #000 40%,
    transparent
  );
  content: '';
  pointer-events: none;
}

.art > * {
  position: relative;
}

.title {
  max-width: 520px;
  margin: 0;
  color: var(--nf-fg);
  font-size: clamp(40px, 5vw, 64px);
  font-weight: 500;
  line-height: 1.02;
  letter-spacing: -0.045em;
  text-wrap: balance;
}

.lead {
  max-width: 440px;
  margin: 20px 0 0;
  color: var(--nf-muted);
  font-size: 17px;
  line-height: 1.6;
  text-wrap: pretty;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 36px;
}

.button {
  display: inline-flex;
  height: 40px;
  box-sizing: border-box;
  align-items: center;
  gap: 8px;
  padding: 0 16px;
  border: 1px solid var(--nf-edge);
  color: var(--nf-fg);
  font-size: 14px;
  font-weight: 500;
  text-decoration: none;
  transition:
    border-color 0.15s,
    opacity 0.15s;
  white-space: nowrap;
}

.button:hover {
  border-color: var(--nf-faint);
}

.primary {
  border-color: var(--nf-fg);
  background: var(--nf-fg);
  color: var(--nf-surface);
  box-shadow: 0 0 0 4px color-mix(in srgb, var(--nf-fg) 10%, transparent);
}

.primary:hover {
  border-color: var(--nf-fg);
  opacity: 0.88;
}

.install {
  display: flex;
  height: 40px;
  box-sizing: border-box;
  align-items: center;
  margin-top: 16px;
  border: 1px dashed var(--nf-edge);
}

.runtimes {
  display: flex;
  height: 100%;
  border-right: 1px dashed var(--nf-edge);
}

.runtime {
  padding: 0 12px;
  color: var(--nf-faint);
  font-family: var(--vp-font-family-mono);
  font-size: 12px;
  transition: color 0.15s;
}

.runtime:hover {
  color: var(--nf-fg);
}

.runtime.active {
  color: var(--nf-fg);
}

.command {
  padding: 0 4px 0 14px;
  color: var(--nf-fg);
  font-family: var(--vp-font-family-mono);
  font-size: 13px;
  white-space: nowrap;
}

.prompt {
  color: var(--nf-faint);
}

.copy {
  display: flex;
  width: 30px;
  height: 30px;
  align-items: center;
  justify-content: center;
  margin: 0 4px 0 6px;
  color: var(--nf-faint);
  transition: color 0.15s;
}

.copy:hover {
  color: var(--nf-fg);
}

.meta {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 0;
  margin: 24px 0 0;
  padding: 0;
  color: var(--nf-faint);
  font-family: var(--vp-font-family-mono);
  font-size: 11px;
  list-style: none;
}

.meta li + li::before {
  margin: 0 10px;
  color: var(--nf-slash);
  content: '/';
}

.strip {
  position: relative;
  border-top: 1px solid var(--nf-line);
}

.stats {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  margin: 0;
}

.stat {
  display: flex;
  flex-direction: column-reverse;
  justify-content: flex-end;
  padding: 28px 32px 32px;
  border-left: 1px solid var(--nf-line);
}

.stat:first-child {
  border-left: 0;
}

.value {
  margin: 0;
  color: var(--nf-fg);
  font-size: 30px;
  font-weight: 500;
  line-height: 1.1;
  letter-spacing: -0.03em;
}

.unit {
  margin-left: 2px;
  color: var(--nf-faint);
  font-size: 14px;
  letter-spacing: 0;
}

.text {
  margin-top: 8px;
  color: var(--nf-faint);
  font-family: var(--vp-font-family-mono);
  font-size: 11px;
}

@media (max-width: 960px) {
  .split {
    grid-template-columns: minmax(0, 1fr);
  }

  .art {
    padding: 24px 20px 32px;
    border-top: 1px solid var(--nf-line);
    border-left: 0;
  }

  .stats {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .stat:nth-child(2n + 1) {
    border-left: 0;
  }

  .stat:nth-child(n + 3) {
    border-top: 1px solid var(--nf-line);
  }
}

@media (max-width: 640px) {
  .frame {
    border: 0;
  }

  .tick {
    display: none;
  }

  .intro {
    padding: 56px 20px 48px;
  }

  .lead {
    font-size: 16px;
  }

  .install {
    width: 100%;
  }

  .button {
    flex: 1;
    justify-content: center;
  }

  .command {
    min-width: 0;
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .stat {
    padding: 24px 20px 28px;
  }

  .value {
    font-size: 26px;
  }

  .meta {
    gap: 6px 16px;
  }

  .meta li + li::before {
    content: none;
  }
}
</style>
