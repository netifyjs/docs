<script lang="ts" setup>
import { ChevronDown } from 'lucide-vue-next'
import { useData, withBase } from 'vitepress'
import { computed, ref, useId, watch } from 'vue'

import { type Menu } from '#theme/types/menu/index'
import { Dismiss } from '#theme/utils/dismiss/index'

/**
 * What the menu is given
 */
type MenuProps = {
  /**
   * The section it opens
   */
  readonly item: Menu
}

const props = defineProps<MenuProps>()

/**
 * Data for the open page
 */
const site = useData()

/**
 * Ties the button to its panel
 */
const id = useId()

/**
 * Whether the panel is showing
 */
const open = ref<boolean>(false)

/**
 * Whether a mouse is over it
 */
const isHovered = ref<boolean>(false)

/**
 * The button and its panel
 */
const root = ref<HTMLElement | null>(null)

/**
 * The open page's path
 */
const path = computed<string>(
  (): string =>
    `/${site.page.value.relativePath.replace(/(^|\/)index\.md$/, '$1').replace(/\.md$/, '')}`,
)

/**
 * Whether the open page is in this section
 */
const isActive = computed<boolean>((): boolean =>
  new RegExp(props.item.activeMatch).test(path.value),
)

/**
 * Opens and shuts it with the mouse
 * @param event the pointer moving in or out
 * @param isOver whether it moved in
 */
const hover = (event: PointerEvent, isOver: boolean): void => {
  if (event.pointerType !== 'mouse') return
  isHovered.value = isOver
  open.value = isOver
}

/**
 * Opens it, or shuts it on a second tap
 */
const press = (): void => {
  open.value = isHovered.value || !open.value
}

/**
 * Shuts it once the focus moves on
 * @param event the focus leaving
 */
const leave = (event: FocusEvent): void => {
  if (!(event.relatedTarget instanceof Node)) return
  if (root.value?.contains(event.relatedTarget) === true) return
  open.value = false
}

Dismiss.use(root, open)

watch<string>(path, (): void => {
  open.value = false
})
</script>

<template>
  <div
    ref="root"
    class="menu"
    @pointerenter="hover($event, true)"
    @pointerleave="hover($event, false)"
    @focusout="leave"
  >
    <button
      type="button"
      class="button"
      :class="{ active: isActive }"
      :aria-expanded="open"
      :aria-controls="id"
      @click="press"
    >
      {{ props.item.text }}
      <ChevronDown :size="12" class="arrow" />
    </button>
    <div v-show="open" :id="id" class="panel">
      <div v-for="column in props.item.items" :key="column.text" class="column">
        <p class="heading">{{ column.text }}</p>
        <a
          v-for="entry in column.items"
          :key="entry.link"
          class="link"
          :class="{ current: entry.link === path }"
          :href="withBase(entry.link)"
          @click="open = false"
        >
          {{ entry.text }}
          <span v-if="entry.hint" class="hint">{{ entry.hint }}</span>
        </a>
      </div>
    </div>
  </div>
</template>

<style scoped>
.menu {
  height: 100%;
}

.button {
  position: relative;
  display: flex;
  height: calc(var(--vp-nav-height) - 1px);
  align-items: center;
  gap: 5px;
  padding: 0 14px;
  color: var(--nf-muted);
  font-size: 14px;
  font-weight: 450;
  transition: color 0.15s;
}

.button::after {
  position: absolute;
  right: 14px;
  bottom: -1px;
  left: 14px;
  height: 1px;
  background: transparent;
  content: '';
}

.button:hover,
.button.active,
.button[aria-expanded='true'] {
  color: var(--nf-fg);
}

.button.active::after,
.button[aria-expanded='true']::after {
  background: var(--nf-fg);
}

.VPNavBarMenu:has(.button[aria-expanded='true'])
  .button[aria-expanded='false']::after {
  background: transparent;
}

.button:focus-visible {
  outline-offset: -2px;
}

.arrow {
  color: var(--nf-faint);
  transition: transform 0.15s;
}

.button[aria-expanded='true'] .arrow {
  transform: rotate(180deg);
}

.panel {
  position: absolute;
  top: 100%;
  left: -7px;
  display: grid;
  width: max-content;
  grid-auto-columns: minmax(176px, max-content);
  grid-auto-flow: column;
  border: 1px solid var(--nf-line-strong);
  background: var(--nf-surface);
}

.column {
  padding: 18px 8px 12px;
}

.column + .column {
  border-left: 1px solid var(--nf-line-strong);
}

.heading {
  margin: 0 0 8px;
  padding: 0 12px;
  color: var(--nf-faint);
  font-size: 12px;
  line-height: 20px;
}

.link {
  display: block;
  padding: 7px 12px;
  color: var(--nf-fg-soft);
  font-size: 14px;
  line-height: 20px;
  text-decoration: none;
  white-space: nowrap;
  transition:
    background-color 0.15s,
    color 0.15s;
}

.link:hover,
.link.current {
  background: var(--nf-chip);
  color: var(--nf-fg);
}

.link:focus-visible {
  outline-offset: -2px;
}

.hint {
  display: block;
  color: var(--nf-muted);
  font-size: 13px;
}

@media (min-width: 1280px) {
  .menu {
    position: relative;
  }
}

@media (max-width: 1099px) {
  .button {
    padding: 0 12px;
  }

  .button::after {
    right: 12px;
    left: 12px;
  }

  .arrow {
    display: none;
  }

  .panel {
    grid-auto-columns: minmax(148px, max-content);
  }

  .column {
    padding-right: 4px;
    padding-left: 4px;
  }
}
</style>
