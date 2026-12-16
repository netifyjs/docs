<script lang="ts" setup>
import { ArrowRight, X } from 'lucide-vue-next'
import { onMounted, ref } from 'vue'

import { data as release } from '#theme/release/index.data'
import { LatestRelease } from '#theme/utils/release/index'

/**
 * Latest version on npm, or null
 */
const version = LatestRelease.use(release.version)

/**
 * Whether the strip is showing
 */
const shown = ref<boolean>(true)

/**
 * Storage key for this version's dismissal
 */
const key = (): string => `netify:announce:${version.value ?? 'latest'}`

/**
 * Hides the strip until the next version
 */
const dismiss = (): void => {
  shown.value = false
  localStorage.setItem(key(), '1')
}

onMounted((): void => {
  if (localStorage.getItem(key()) === '1') shown.value = false
})
</script>

<template>
  <div v-if="shown" class="announce">
    <a class="link" href="https://github.com/netifyjs/netify/releases">
      <span v-if="version !== null" class="chip">v{{ version }}</span>
      <span class="text">Netify runs on Node.js as well as Bun</span>
      <span class="more">Release notes <ArrowRight :size="12" /></span>
    </a>
    <button
      type="button"
      class="close"
      aria-label="Dismiss announcement"
      @click="dismiss"
    >
      <X :size="14" />
    </button>
  </div>
</template>

<style scoped>
.announce {
  position: relative;
  display: flex;
  overflow: hidden;
  height: 36px;
  align-items: center;
  justify-content: center;
  border-bottom: 1px solid var(--nf-line);
  background-color: var(--nf-surface);
  background-image: radial-gradient(
    circle at 1px 1px,
    var(--nf-edge) 1px,
    transparent 0
  );
  background-size: 8px 8px;
  animation: drift 24s linear infinite;
}

.announce::before {
  position: absolute;
  inset: 0;
  background: linear-gradient(
    90deg,
    transparent 30%,
    color-mix(in srgb, var(--nf-fg) 8%, transparent) 50%,
    transparent 70%
  );
  background-size: 200% 100%;
  content: '';
  animation: sweep 7s ease-in-out infinite;
  pointer-events: none;
}

.link {
  position: relative;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 0 14px;
  background: var(--nf-surface);
  color: var(--nf-fg);
  font-family: var(--vp-font-family-mono);
  font-size: 12px;
  line-height: 24px;
  text-decoration: none;
}

.chip {
  padding: 0 6px;
  background: var(--nf-fg);
  color: var(--nf-surface);
  font-size: 11px;
  line-height: 18px;
}

.more {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--nf-faint);
  transition: color 0.15s;
}

.link:hover .more {
  color: var(--nf-fg);
}

.close {
  position: absolute;
  right: 12px;
  display: flex;
  width: 26px;
  height: 26px;
  align-items: center;
  justify-content: center;
  color: var(--nf-faint);
  transition: color 0.15s;
}

.close:hover {
  color: var(--nf-fg);
}

.link:focus-visible,
.close:focus-visible {
  outline: 1px solid var(--nf-fg);
  outline-offset: 2px;
}

@keyframes drift {
  to {
    background-position: 80px 0;
  }
}

@keyframes sweep {
  0% {
    background-position: 100% 0;
  }

  100% {
    background-position: -100% 0;
  }
}

@media (max-width: 640px) {
  .text {
    display: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .announce,
  .announce::before {
    animation: none;
  }
}
</style>
