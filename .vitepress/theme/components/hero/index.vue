<script lang="ts" setup>
import { ArrowRight, Check, Copy, Github } from 'lucide-vue-next'
import { withBase } from 'vitepress'
import { computed, ref, watch } from 'vue'

import Backdrop from '#theme/components/backdrop/index.vue'
import Marker from '#theme/components/marker/index.vue'
import Runtimes from '#theme/components/runtimes/index.vue'
import Stack from '#theme/components/stack/index.vue'
import { Spot } from '#theme/utils/spot/index'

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
 * The drawing beside the text
 */
const art = ref<InstanceType<typeof Stack> | null>(null)

/**
 * Writes that have left the drawing
 */
const writes = ref<number>(0)

/**
 * The runtime tabs
 */
const tabs = ref<HTMLElement | null>(null)

/**
 * Where the picked tab sits
 */
const spot = Spot.follow((): HTMLElement | null => tabs.value, '.active')

/**
 * The picked tab's box, or null
 */
const box = spot.box

watch(runtime, (): void => {
  void spot.refresh()
})

/**
 * Install command for the picked runtime
 */
const command = computed<string>(
  (): string =>
    RUNTIMES.find((option: Runtime): boolean => option.name === runtime.value)
      ?.command ?? 'bun add @netifyjs/netify',
)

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
    <Backdrop :above="art?.root ?? null" :writes="writes" />
    <div class="inner">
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
            <div
              ref="tabs"
              class="runtimes"
              role="group"
              aria-label="Package manager"
            >
              <Marker class="tab" :box="box" />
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
              <Transition name="swap" mode="out-in">
                <Check v-if="copied" :size="15" />
                <Copy v-else :size="15" />
              </Transition>
            </button>
          </div>
        </div>
        <Stack ref="art" class="art" @leave="writes += 1" />
      </div>
      <Runtimes class="runs" />
    </div>
  </header>
</template>

<style scoped>
.hero {
  position: relative;
  overflow-x: clip;
}

.inner {
  position: relative;
  max-width: 1200px;
  box-sizing: border-box;
  margin: 0 auto;
  padding: 0 32px 40px;
}

.split {
  display: grid;
  min-height: 740px;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  align-items: center;
  gap: clamp(40px, 6vw, 88px);
}

.intro {
  position: relative;
  z-index: 1;
}

.intro > * {
  animation: rise 0.7s cubic-bezier(0.22, 1, 0.36, 1) var(--wait, 0s) backwards;
}

.intro > .lead {
  --wait: 0.07s;
}

.intro > .actions {
  --wait: 0.14s;
}

.intro > .install {
  --wait: 0.21s;
}

@keyframes rise {
  from {
    opacity: 0;
    transform: translateY(12px);
  }
}

.title {
  margin: 0;
  color: var(--nf-fg);
  font-size: clamp(42px, 4.8vw, 70px);
  font-weight: 500;
  line-height: 1.04;
  letter-spacing: -0.045em;
  text-wrap: balance;
}

.lead {
  max-width: 440px;
  margin: 32px 0 0;
  color: var(--nf-muted);
  font-size: 17px;
  line-height: 1.65;
  text-wrap: pretty;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 44px;
}

.art {
  justify-self: end;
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
}

.primary:hover {
  border-color: var(--nf-fg);
  opacity: 0.88;
}

.install {
  display: flex;
  width: fit-content;
  margin-top: 20px;
  height: 40px;
  box-sizing: border-box;
  align-items: center;
  border: 1px solid var(--nf-edge);
}

.runtimes {
  position: relative;
  display: flex;
  height: 100%;
  border-right: 1px solid var(--nf-edge);
  isolation: isolate;
}

.tab {
  background: var(--nf-chip);
}

.swap-enter-active,
.swap-leave-active {
  transition:
    opacity 0.12s,
    transform 0.12s;
}

.swap-enter-from,
.swap-leave-to {
  opacity: 0;
  transform: scale(0.6);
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

.button :deep(.lucide-arrow-right) {
  transition: transform 0.25s cubic-bezier(0.22, 1, 0.36, 1);
}

.button:hover :deep(.lucide-arrow-right) {
  transform: translateX(3px);
}

@media (max-width: 960px) {
  .split {
    min-height: 0;
    grid-template-columns: minmax(0, 1fr);
    gap: 72px;
    padding: 72px 0 48px;
  }

  .art {
    justify-self: center;
  }
}

@media (max-width: 640px) {
  .inner {
    padding: 0 20px 32px;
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
}

@media (prefers-reduced-motion: reduce) {
  .intro > * {
    animation: none;
  }
}
</style>
