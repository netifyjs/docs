<script lang="ts" setup>
import {
  ArrowRight,
  ChevronDown,
  Github,
  Menu,
  Search,
  X,
} from 'lucide-vue-next'
import { withBase } from 'vitepress'
import { onBeforeUnmount, onMounted, ref } from 'vue'

import Appearance from '#theme/components/appearance/index.vue'
import Mark from '#theme/components/mark/index.vue'
import { data as release } from '#theme/release/index.data'
import { LatestRelease } from '#theme/utils/release/index'

/**
 * One card in a menu
 */
type Entry = {
  /**
   * Its name
   */
  readonly title: string
  /**
   * The line under it
   */
  readonly text: string
  /**
   * Shows the line in mono
   */
  readonly code: boolean
  /**
   * Where it goes
   */
  readonly link: string
}

/**
 * A menu in the bar
 */
type Group = {
  /**
   * Which menu it is
   */
  readonly key: 'docs' | 'protocols'
  /**
   * Its button text
   */
  readonly title: string
  /**
   * Its cards
   */
  readonly entries: readonly Entry[]
}

/**
 * What's open under the bar
 */
type Panel = Group['key'] | 'menu' | null

/**
 * Every menu, left to right
 */
const GROUPS: readonly Group[] = [
  {
    key: 'docs',
    title: 'Docs',
    entries: [
      {
        title: 'Guide',
        text: 'Channels, pipelines and codecs, one page at a time.',
        code: false,
        link: '/guide/introduction',
      },
      {
        title: 'Tutorial',
        text: 'Build a game server step by step.',
        code: false,
        link: '/tutorial/',
      },
      {
        title: 'Reference',
        text: 'Every class and option in the API.',
        code: false,
        link: '/reference/api',
      },
      {
        title: 'Scaling',
        text: 'Every core, shards, gateways and slow work.',
        code: false,
        link: '/scaling/games',
      },
      {
        title: 'Coming from Netty',
        text: 'What carries over and what changes.',
        code: false,
        link: '/migrating/netty',
      },
      {
        title: 'Release notes',
        text: "What's new in each version.",
        code: false,
        link: 'https://github.com/netifyjs/netify/releases',
      },
    ],
  },
  {
    key: 'protocols',
    title: 'Protocols',
    entries: [
      {
        title: 'TCP',
        text: 'ServerBootstrap',
        code: true,
        link: '/transports/tcp',
      },
      {
        title: 'UDP',
        text: 'Datagrams',
        code: true,
        link: '/transports/udp',
      },
      {
        title: 'Reliable UDP',
        text: 'Lanes',
        code: true,
        link: '/transports/reliable',
      },
      {
        title: 'WebSocket',
        text: 'Browser clients',
        code: true,
        link: '/transports/websocket',
      },
      {
        title: 'HTTP',
        text: 'Keep-alive, pipelining',
        code: true,
        link: '/transports/http',
      },
      {
        title: 'Your own protocol',
        text: '@netifyjs/protocol',
        code: true,
        link: '/protocols/introduction',
      },
      {
        title: 'Packets',
        text: 'Schemas, fields, codecs',
        code: true,
        link: '/protocols/packets',
      },
      {
        title: 'Browser SDK',
        text: 'ProtocolClient',
        code: true,
        link: '/protocols/browser',
      },
    ],
  },
]

/**
 * Latest version on npm, or null
 */
const version = LatestRelease.use(release.version)

/**
 * The bar itself
 */
const bar = ref<HTMLElement | null>(null)

/**
 * The menu that's open, or null
 */
const open = ref<Panel>(null)

/**
 * Opens a menu, or shuts it if it's open
 * @param panel the menu to flip
 */
const toggle = (panel: Panel): void => {
  open.value = open.value === panel ? null : panel
}

/**
 * Shuts whatever is open
 */
const close = (): void => {
  open.value = null
}

/**
 * Full address for a card
 * @param link page path or outside address
 */
const href = (link: string): string =>
  link.startsWith('http') ? link : withBase(link)

/**
 * The search shortcut as this keyboard writes it
 */
const shortcut = ref<string>('Ctrl K')

/**
 * Opens the local search box
 */
const search = (): void => {
  close()
  window.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, metaKey: true }),
  )
}

/**
 * Shuts menus on a click outside the bar
 * @param event the press
 */
const outside = (event: PointerEvent): void => {
  if (bar.value === null || !(event.target instanceof Node)) return
  if (!bar.value.contains(event.target)) close()
}

/**
 * Shuts menus on Escape
 * @param event the key press
 */
const escape = (event: KeyboardEvent): void => {
  if (event.key === 'Escape') close()
}

onMounted((): void => {
  if (/Mac|iPhone|iPad/.test(navigator.platform)) shortcut.value = '⌘K'
  document.addEventListener('pointerdown', outside)
  document.addEventListener('keydown', escape)
})

onBeforeUnmount((): void => {
  document.removeEventListener('pointerdown', outside)
  document.removeEventListener('keydown', escape)
})
</script>

<template>
  <nav ref="bar" class="navbar" aria-label="Main">
    <div class="inner">
      <a class="brand" :href="withBase('/')">
        <Mark />
        Netify
      </a>

      <div class="menus">
        <div v-for="group in GROUPS" :key="group.key" class="menu">
          <button
            type="button"
            class="item"
            :class="{ open: open === group.key }"
            :aria-expanded="open === group.key"
            @click="toggle(group.key)"
          >
            {{ group.title }}
            <ChevronDown :size="12" :stroke-width="2" class="chevron" />
          </button>
          <Transition name="drop">
            <div v-if="open === group.key" class="dropdown">
              <a
                v-for="entry in group.entries"
                :key="entry.title"
                class="entry"
                :href="href(entry.link)"
                @click="close"
              >
                <span class="title">
                  {{ entry.title }}
                  <span
                    v-if="entry.title === 'Release notes' && version !== null"
                    class="version"
                    >v{{ version }}</span
                  >
                </span>
                <span class="text" :class="{ code: entry.code }">{{
                  entry.text
                }}</span>
              </a>
            </div>
          </Transition>
        </div>
        <a class="item" href="#benchmarks">Benchmarks</a>
      </div>

      <div class="tools">
        <button
          type="button"
          class="find"
          aria-label="Search docs"
          @click="search"
        >
          <Search :size="14" :stroke-width="2" />
          <span class="hint">Search docs</span>
          <kbd class="keys">{{ shortcut }}</kbd>
        </button>
        <a
          class="icon"
          href="https://github.com/netifyjs/netify"
          aria-label="GitHub"
        >
          <Github :size="17" :stroke-width="1.8" />
        </a>
        <Appearance />
        <a class="start" :href="withBase('/guide/introduction')">
          Get started <ArrowRight :size="14" />
        </a>
        <button
          type="button"
          class="icon toggle"
          :aria-label="open === 'menu' ? 'Close menu' : 'Open menu'"
          :aria-expanded="open === 'menu'"
          @click="toggle('menu')"
        >
          <X v-if="open === 'menu'" :size="18" />
          <Menu v-else :size="18" />
        </button>
      </div>
    </div>

    <div v-if="open === 'menu'" class="sheet">
      <div v-for="group in GROUPS" :key="group.key" class="group">
        <p class="heading">{{ group.title }}</p>
        <a
          v-for="entry in group.entries"
          :key="entry.title"
          class="entry"
          :href="href(entry.link)"
          @click="close"
        >
          <span class="title">{{ entry.title }}</span>
          <span class="text" :class="{ code: entry.code }">{{
            entry.text
          }}</span>
        </a>
      </div>
    </div>
  </nav>
</template>

<style scoped>
.navbar {
  position: sticky;
  z-index: 30;
  top: 0;
  border-bottom: 1px solid var(--nf-line);
  background: color-mix(in srgb, var(--nf-surface) 86%, transparent);
  backdrop-filter: saturate(1.4) blur(12px);
}

.inner {
  display: flex;
  max-width: 1200px;
  height: 60px;
  box-sizing: border-box;
  align-items: stretch;
  margin: 0 auto;
  border-right: 1px solid var(--nf-line);
  border-left: 1px solid var(--nf-line);
}

.brand {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 0 24px 0 32px;
  border-right: 1px solid var(--nf-line);
  color: var(--nf-fg);
  font-size: 15px;
  font-weight: 600;
  letter-spacing: -0.013em;
  text-decoration: none;
}

.menus {
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 0 12px;
}

.menu {
  position: relative;
}

.item {
  display: flex;
  height: 32px;
  align-items: center;
  gap: 6px;
  padding: 0 12px;
  color: var(--nf-fg-soft);
  font-size: 14px;
  text-decoration: none;
  transition:
    color 0.15s,
    background-color 0.15s;
}

.item:hover,
.item.open {
  background: var(--nf-chip);
  color: var(--nf-fg);
}

.chevron {
  transition: transform 0.15s;
}

.item.open .chevron {
  transform: rotate(180deg);
}

.dropdown {
  position: absolute;
  top: 42px;
  left: 0;
  display: grid;
  width: 520px;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 2px;
  padding: 8px;
  border: 1px solid var(--nf-line-strong);
  background: var(--nf-panel);
  box-shadow: var(--nf-drop);
}

.entry {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 10px 12px;
  color: var(--nf-fg);
  text-decoration: none;
  transition: background-color 0.12s;
}

.entry:hover {
  background: var(--nf-chip);
}

.title {
  font-size: 14px;
  font-weight: 500;
}

.version,
.text.code {
  font-family: var(--vp-font-family-mono);
  font-size: 11.5px;
}

.version {
  margin-left: 4px;
  color: var(--nf-faint);
  font-weight: 400;
}

.text {
  color: var(--nf-faint);
  font-size: 13px;
  line-height: 1.45;
}

.drop-enter-active,
.drop-leave-active {
  transition:
    opacity 0.14s ease,
    transform 0.14s ease;
}

.drop-enter-from,
.drop-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}

.tools {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-left: auto;
  padding-left: 12px;
}

.find {
  display: flex;
  width: 220px;
  height: 34px;
  box-sizing: border-box;
  align-items: center;
  gap: 8px;
  margin-right: 6px;
  padding: 0 6px 0 10px;
  border: 1px solid var(--nf-edge);
  color: var(--nf-faint);
  font-size: 13px;
  transition:
    border-color 0.15s,
    color 0.15s;
}

.find:hover {
  border-color: var(--nf-faint);
  color: var(--nf-muted);
}

.hint {
  flex: 1;
  text-align: left;
}

.keys {
  padding: 2px 5px;
  border: 1px solid var(--nf-edge);
  background: var(--nf-chip);
  color: var(--nf-muted);
  font-family: var(--vp-font-family-mono);
  font-size: 10.5px;
}

.icon {
  display: flex;
  width: 36px;
  height: 36px;
  align-items: center;
  justify-content: center;
  color: var(--nf-muted);
  transition: color 0.15s;
}

.icon:hover {
  color: var(--nf-fg);
}

.start {
  display: flex;
  align-self: stretch;
  align-items: center;
  gap: 8px;
  margin-left: 12px;
  padding: 0 24px;
  background: var(--nf-fg);
  color: var(--nf-surface);
  font-size: 14px;
  font-weight: 500;
  text-decoration: none;
  transition: opacity 0.15s;
}

.start:hover {
  opacity: 0.88;
}

.toggle {
  display: none;
}

.sheet {
  display: grid;
  gap: 20px;
  padding: 16px 20px 24px;
  border-top: 1px solid var(--nf-line);
}

.group {
  display: flex;
  flex-direction: column;
}

.heading {
  margin: 0 0 6px;
  color: var(--nf-faint);
  font-family: var(--vp-font-family-mono);
  font-size: 12px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

.sheet .entry {
  padding: 10px 0;
  border-bottom: 1px solid var(--nf-line);
}

.sheet .entry:hover {
  background: none;
}

.item:focus-visible,
.icon:focus-visible,
.find:focus-visible,
.entry:focus-visible {
  outline: 1px solid var(--nf-fg);
  outline-offset: -2px;
}

@media (max-width: 1080px) {
  .find {
    width: 36px;
    justify-content: center;
    margin-right: 0;
    padding: 0;
    border-color: transparent;
    color: var(--nf-muted);
  }

  .hint,
  .keys {
    display: none;
  }
}

@media (max-width: 820px) {
  .inner {
    border: 0;
  }

  .brand {
    padding: 0 20px;
    border-right: 0;
  }

  .menus {
    display: none;
  }

  .toggle {
    display: flex;
  }

  .tools {
    padding-right: 12px;
  }

  .start {
    order: 0;
    align-self: center;
    height: 34px;
    margin-left: 6px;
    padding: 0 14px;
    font-size: 13px;
  }
}

@media (max-width: 480px) {
  .start {
    display: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .drop-enter-active,
  .drop-leave-active {
    transition: none;
  }
}
</style>
