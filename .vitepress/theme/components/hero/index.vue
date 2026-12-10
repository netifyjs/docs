<script lang="ts" setup>
import { Check, Copy } from 'lucide-vue-next'
import { withBase } from 'vitepress'
import { ref } from 'vue'

import Dither from '#theme/components/dither/index.vue'
import { data as release } from '#theme/release/index.data'
import { LatestRelease } from '#theme/utils/release/index'

/**
 * The install command
 */
const COMMAND = 'bun add @netifyjs/netify'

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
  await navigator.clipboard.writeText(COMMAND)

  copied.value = true
  setTimeout(() => {
    copied.value = false
  }, 1500)
}
</script>

<template>
  <section class="hero">
    <div class="art" aria-hidden="true">
      <Dither />
    </div>

    <div class="copy">
      <a class="release" href="https://github.com/netifyjs/netify/releases"
        >{{ version === null ? 'v1.0.0' : `v${version}`
        }}<span class="tag">Release notes</span></a
      >
      <h1 class="title">
        Networking for<br class="break" />
        game servers on Bun
      </h1>
      <p class="lead">
        NetifyJS gives you channels, pipelines and codecs for TCP, UDP and
        WebSocket, built for game servers. Write your game's own protocol on top
        and run it on every core.
      </p>
      <div class="actions">
        <a class="button primary" :href="withBase('/guide/introduction')">
          Get started
        </a>
        <button type="button" class="button command" @click="copy">
          <span class="prompt">$</span> {{ COMMAND }}
          <Check v-if="copied" :size="14" />
          <Copy v-else :size="14" />
        </button>
      </div>
      <p class="facts">
        <span>MIT licence</span>
        <span>TypeScript</span>
        <span>No runtime dependencies</span>
        <span>Bun 1.2 or later</span>
      </p>
    </div>
  </section>
</template>

<style scoped>
.hero {
  position: relative;
  overflow: hidden;
  display: flex;
  min-height: min(680px, calc(100svh - var(--vp-nav-height)));
  flex-direction: column;
  justify-content: center;
  padding: 96px 0;
}

.art {
  position: absolute;
  overflow: hidden;
  inset: 0;
  mask-image: linear-gradient(to bottom, transparent 0, black 6%);
}

.copy {
  position: relative;
  z-index: 1;
  display: flex;
  width: 100%;
  flex-direction: column;
  align-items: flex-start;
  padding: 0 clamp(16px, 2.2vw, 32px);
  text-align: left;
}

.release {
  display: inline-flex;
  height: 26px;
  align-items: center;
  gap: 8px;
  margin-bottom: 22px;
  padding: 0 11px;
  border: 1px solid var(--nf-line-strong);
  border-radius: 0;
  background: var(--nf-surface);
  color: var(--nf-muted);
  font-family: var(--vp-font-family-mono);
  font-size: 12px;
  letter-spacing: 0.02em;
  text-decoration: none;
  transition:
    border-color 0.15s,
    color 0.15s;
}

.release:hover {
  border-color: var(--nf-faint);
  color: var(--nf-fg);
}

.facts {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 12px;
  margin: 28px 0 0;
  color: var(--nf-faint);
  font-family: var(--vp-font-family-mono);
  font-size: 12px;
}

.facts span {
  display: inline-flex;
  align-items: center;
}

.facts span + span::before {
  width: 1px;
  height: 10px;
  margin-right: 12px;
  background: var(--nf-line-strong);
  content: '';
}

.title {
  margin: 0;
  color: var(--nf-fg);
  font-size: clamp(34px, 3.8vw, 52px);
  font-weight: 500;
  line-height: 1.08;
  letter-spacing: -0.035em;
}

.tag {
  padding-left: 8px;
  border-left: 1px solid var(--nf-line-strong);
}

@media (max-width: 640px) {
  .break,
  .tag {
    display: none;
  }
}

@media (max-width: 640px) {
  .facts {
    gap: 6px 20px;
  }

  .facts span + span::before {
    display: none;
  }
}

.lead {
  max-width: 560px;
  margin: 22px 0 0;
  color: var(--nf-muted);
  font-size: 17px;
  line-height: 1.6;
  text-wrap: pretty;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-start;
  gap: 10px;
  margin-top: 36px;
}

.button {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 40px;
  padding: 0 18px;
  border: 1px solid var(--nf-line-strong);
  border-radius: 0;
  color: var(--nf-fg);
  font-size: 14px;
  font-weight: 500;
  text-decoration: none;
  transition:
    border-color 0.15s,
    opacity 0.15s;
}

.button:hover {
  border-color: var(--nf-faint);
}

.button.primary {
  border-color: var(--nf-fg);
  background: var(--nf-fg);
  color: var(--nf-surface);
}

.button.primary:hover {
  opacity: 0.88;
}

.command {
  font-family: var(--vp-font-family-mono);
  font-size: 13px;
  font-weight: 400;
}

.prompt {
  color: var(--nf-faint);
}
</style>
