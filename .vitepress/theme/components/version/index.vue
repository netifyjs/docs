<script lang="ts" setup>
import { ChevronDown } from 'lucide-vue-next'
import { onBeforeUnmount, onMounted, ref } from 'vue'

import { data as release } from '#theme/release/index.data'
import { LatestRelease } from '#theme/utils/release/index'

/**
 * A link in the menu
 */
type VersionLink = {
  /**
   * What it says
   */
  readonly text: string

  /**
   * Where it goes
   */
  readonly link: string
}

/**
 * Places to read about releases
 */
const LINKS: readonly VersionLink[] = [
  {
    text: 'Release notes',
    link: 'https://github.com/netifyjs/netify/releases',
  },
  {
    text: 'npm package',
    link: 'https://www.npmjs.com/package/@netifyjs/netify',
  },
]

/**
 * Latest version on npm, or null
 */
const version = LatestRelease.use(release.version)

/**
 * Whether the menu is showing
 */
const open = ref<boolean>(false)

/**
 * The wrapper around the button and menu
 */
const root = ref<HTMLElement | null>(null)

/**
 * Shuts the menu on a click elsewhere
 * @param event the pointer press
 */
const outside = (event: PointerEvent): void => {
  if (!(event.target instanceof Node)) return
  if (root.value?.contains(event.target) === true) return
  open.value = false
}

/**
 * Shuts the menu on Escape
 * @param event the key press
 */
const escape = (event: KeyboardEvent): void => {
  if (event.key === 'Escape') open.value = false
}

onMounted((): void => {
  document.addEventListener('pointerdown', outside)
  document.addEventListener('keydown', escape)
})

onBeforeUnmount((): void => {
  document.removeEventListener('pointerdown', outside)
  document.removeEventListener('keydown', escape)
})
</script>

<template>
  <div ref="root" class="version">
    <button
      type="button"
      class="button"
      :aria-expanded="open"
      aria-haspopup="true"
      @click="open = !open"
    >
      {{ version === null ? 'Releases' : `v${version}` }}
      <ChevronDown :size="12" />
    </button>
    <Transition name="drop">
      <div v-if="open" class="menu">
        <a
          v-for="entry in LINKS"
          :key="entry.link"
          :href="entry.link"
          target="_blank"
          rel="noreferrer"
          @click="open = false"
          >{{ entry.text }}</a
        >
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.version {
  position: relative;
}

.button {
  display: flex;
  height: 30px;
  align-items: center;
  gap: 6px;
  padding: 0 10px;
  border: 1px solid var(--nf-edge);
  color: var(--nf-muted);
  font-family: var(--vp-font-family-mono);
  font-size: 12px;
  transition:
    border-color 0.15s,
    color 0.15s;
}

.button:hover,
.button[aria-expanded='true'] {
  border-color: var(--nf-rule);
  color: var(--nf-fg);
}

.menu {
  position: absolute;
  top: 38px;
  right: 0;
  display: flex;
  min-width: 180px;
  flex-direction: column;
  padding: 6px;
  border: 1px solid var(--nf-line-strong);
  background: var(--nf-panel);
  box-shadow: var(--nf-drop);
}

.menu a {
  padding: 8px 10px;
  color: var(--nf-muted);
  font-size: 13px;
  text-decoration: none;
  transition:
    background-color 0.15s,
    color 0.15s;
}

.menu a:hover {
  background: var(--nf-chip);
  color: var(--nf-fg);
}

.drop-enter-active,
.drop-leave-active {
  transition:
    opacity 0.15s,
    transform 0.15s;
}

.drop-enter-from,
.drop-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}
</style>
