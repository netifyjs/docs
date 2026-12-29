<script lang="ts" setup>
import { Check, Copy } from 'lucide-vue-next'
import { computed, ref } from 'vue'

import Action from '#theme/components/action/index.vue'
import Ring from '#theme/components/ring/index.vue'
import Runtimes from '#theme/components/runtimes/index.vue'
import { type Circle } from '#theme/types/circle/index'

/**
 * A package manager the install box can show
 */
type Manager = {
  /**
   * Name on the tab
   */
  readonly name: 'bun' | 'npm'
  /**
   * How you install with it
   */
  readonly command: string
}

/**
 * Package managers in the install box
 */
const MANAGERS: readonly Manager[] = [
  { name: 'bun', command: 'bun add @netifyjs/netify' },
  { name: 'npm', command: 'npm install @netifyjs/netify' },
]

/**
 * The picked package manager
 */
const picked = ref<Manager['name']>('bun')

/**
 * Its install command
 */
const command = computed<string>(
  (): string =>
    MANAGERS.find((manager: Manager): boolean => manager.name === picked.value)
      ?.command ?? '',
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
  setTimeout((): void => {
    copied.value = false
  }, 1500)
}

/**
 * Puts the ring in the top right corner
 * @param width page width
 * @param height height of the hero
 */
const place = (width: number, height: number): Circle => {
  const radius =
    width < 640 ? width * 0.4 : Math.min(width * 0.38, height * 0.76)
  return {
    x: width * 1.02,
    y: height * -0.04,
    radius,
    spread: radius * 0.2,
  }
}
</script>

<template>
  <header class="hero">
    <Ring :place="place" />
    <div class="inner">
      <div class="intro">
        <h1 class="title">Real-time servers for Bun and&nbsp;Node.js</h1>
        <p class="lead">
          Netify is a TypeScript framework for game servers, chat and your own
          protocols, over TCP, UDP, WebSocket and HTTP.
        </p>
        <div class="actions">
          <Action link="/guide/introduction" primary>Get started</Action>
          <Action link="https://github.com/netifyjs/netify">GitHub</Action>
        </div>
        <div class="install">
          <div class="managers" role="group" aria-label="Package manager">
            <button
              v-for="manager in MANAGERS"
              :key="manager.name"
              type="button"
              class="manager"
              :class="{ active: picked === manager.name }"
              :aria-pressed="picked === manager.name"
              @click="picked = manager.name"
            >
              {{ manager.name }}
            </button>
          </div>
          <code class="command">{{ command }}</code>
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
      <Runtimes />
    </div>
  </header>
</template>

<style scoped>
.hero {
  position: relative;
  overflow: hidden;
  isolation: isolate;
}

.inner {
  display: flex;
  max-width: 1200px;
  min-height: min(780px, calc(100vh - 96px));
  box-sizing: border-box;
  flex-direction: column;
  margin: 0 auto;
  padding: 96px 32px 32px;
}

.intro {
  max-width: 700px;
  margin: auto 0;
}

.title {
  margin: 0;
  color: var(--nf-fg);
  font-size: clamp(42px, 5.6vw, 76px);
  font-weight: 500;
  line-height: 1.04;
  letter-spacing: -0.04em;
  text-wrap: balance;
}

.lead {
  max-width: 480px;
  margin: 28px 0 0;
  color: var(--nf-muted);
  font-size: 18px;
  line-height: 1.65;
  text-wrap: pretty;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 36px;
}

.install {
  display: flex;
  width: fit-content;
  max-width: 100%;
  height: 40px;
  box-sizing: border-box;
  align-items: center;
  margin-top: 16px;
  border: 1px solid var(--nf-line-strong);
  background: var(--nf-surface);
}

.managers {
  display: flex;
  height: 100%;
  border-right: 1px solid var(--nf-line-strong);
}

.manager {
  padding: 0 12px;
  color: var(--nf-faint);
  font-family: var(--vp-font-family-mono);
  font-size: 12px;
}

.manager:hover,
.manager.active {
  color: var(--nf-fg);
}

.manager.active {
  background: var(--nf-chip);
}

.command {
  overflow: hidden;
  min-width: 0;
  flex: 1;
  padding: 0 4px 0 14px;
  color: var(--nf-fg);
  font-family: var(--vp-font-family-mono);
  font-size: 13px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.copy {
  display: flex;
  width: 30px;
  height: 30px;
  flex: none;
  align-items: center;
  justify-content: center;
  margin: 0 4px 0 6px;
  color: var(--nf-faint);
}

.copy:hover {
  color: var(--nf-fg);
}

@media (max-width: 640px) {
  .inner {
    min-height: 0;
    padding: 180px 20px 28px;
  }

  .lead {
    font-size: 16px;
  }
}
</style>
