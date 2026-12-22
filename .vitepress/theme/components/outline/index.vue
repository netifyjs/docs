<script lang="ts" setup>
import { type DefaultTheme, useData, useRoute } from 'vitepress'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'

import Marker from '#theme/components/marker/index.vue'
import { Spot } from '#theme/utils/spot/index'

/**
 * A heading in the page
 */
type Heading = {
  /**
   * Its anchor
   */
  readonly id: string

  /**
   * What it says
   */
  readonly text: string

  /**
   * Whether it sits under another heading
   */
  readonly nested: boolean
}

/**
 * Where issues about the docs go
 */
const ISSUES = 'https://github.com/netifyjs/docs/issues/new'

/**
 * How far below the top of the window a heading counts as read
 */
const OFFSET = 120

/**
 * The page and theme data
 */
const data = useData<DefaultTheme.Config>()

/**
 * The current route
 */
const route = useRoute()

/**
 * Headings on this page
 */
const headings = ref<Heading[]>([])

/**
 * The heading being read
 */
const active = ref<number>(0)

/**
 * The list of headings
 */
const list = ref<HTMLElement | null>(null)

/**
 * Where the heading being read sits in the list
 */
const spot = Spot.follow((): HTMLElement | null => list.value, '.active')

/**
 * That heading's box, or null
 */
const box = spot.box

/**
 * The heading elements in the page
 */
let targets: HTMLElement[] = []

/**
 * The pending animation frame, or 0
 */
let frame = 0

/**
 * Where the page is edited, or null
 */
const edit = computed<string | null>(() => {
  const link = data.theme.value.editLink
  if (link === undefined) return null

  const pattern = link.pattern
  return typeof pattern === 'function'
    ? pattern(data.page.value)
    : pattern.replace(/:path/g, data.page.value.filePath)
})

/**
 * A heading's text without its anchor link
 * @param element the heading
 */
const textOf = (element: HTMLElement): string =>
  Array.from(element.childNodes)
    .filter(
      (node: ChildNode): boolean =>
        !(
          node instanceof HTMLElement &&
          node.classList.contains('header-anchor')
        ),
    )
    .map((node: ChildNode): string => node.textContent ?? '')
    .join('')
    .trim()

/**
 * Finds the headings on the page
 */
const collect = (): void => {
  targets = Array.from(
    document.querySelectorAll<HTMLElement>('.vp-doc h2[id], .vp-doc h3[id]'),
  )
  headings.value = targets.map(
    (element: HTMLElement): Heading => ({
      id: element.id,
      text: textOf(element),
      nested: element.tagName === 'H3',
    }),
  )
}

/**
 * Picks the last heading above the reading line
 */
const update = (): void => {
  frame = 0
  let index = 0
  targets.forEach((element: HTMLElement, at: number): void => {
    if (element.getBoundingClientRect().top <= OFFSET) index = at
  })

  active.value = index
}

/**
 * Asks for an update on the next frame
 */
const schedule = (): void => {
  if (frame === 0) frame = requestAnimationFrame(update)
}

/**
 * Rebuilds the list for the current page
 */
const setup = async (): Promise<void> => {
  await nextTick()
  collect()
  update()
  await spot.refresh()
}

/**
 * Scrolls back to the top
 */
const top = (): void => {
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

onMounted((): void => {
  void setup()
  window.addEventListener('scroll', schedule, { passive: true })
})

onBeforeUnmount((): void => {
  window.removeEventListener('scroll', schedule)
  if (frame !== 0) cancelAnimationFrame(frame)
})

watch(active, (): void => {
  void spot.refresh()
})

watch(
  () => route.path,
  (): void => {
    void setup()
  },
)
</script>

<template>
  <nav class="outline" aria-label="On this page">
    <template v-if="headings.length > 0">
      <p class="label">On this page</p>
      <ol ref="list" class="items">
        <Marker class="reading" :box="box" />
        <li
          v-for="(heading, index) in headings"
          :key="heading.id"
          :class="{ nested: heading.nested, active: index === active }"
        >
          <a :href="`#${heading.id}`">{{ heading.text }}</a>
        </li>
      </ol>
    </template>

    <div class="links" :class="{ alone: headings.length === 0 }">
      <a v-if="edit !== null" :href="edit" target="_blank" rel="noreferrer"
        >Edit this page</a
      >
      <a :href="ISSUES" target="_blank" rel="noreferrer">Report an issue</a>
      <button type="button" @click="top">Back to top ↑</button>
    </div>
  </nav>
</template>

<style scoped>
.label {
  margin: 0 0 14px;
  color: var(--nf-fg);
  font-size: 13px;
  font-weight: 500;
  letter-spacing: -0.01em;
}

.items {
  position: relative;
  display: flex;
  flex-direction: column;
  margin: 0;
  padding: 0;
  border-left: 1px solid var(--nf-line-strong);
  list-style: none;
  font-size: 13px;
}

.reading {
  z-index: 0;
  margin-left: -1px;
  border-left: 1px solid var(--nf-fg);
}

.items a {
  display: block;
  padding: 5px 0 5px 14px;
  color: var(--nf-faint);
  line-height: 1.45;
  text-decoration: none;
  transition: color 0.15s;
}

.items li.nested a {
  padding-left: 26px;
}

.items a:hover {
  color: var(--nf-fg);
}

.items li.active a {
  color: var(--nf-fg);
}

.links {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 10px;
  margin-top: 28px;
  padding-top: 20px;
  border-top: 1px solid var(--nf-line);
  font-size: 13px;
}

.links.alone {
  margin-top: 0;
  padding-top: 0;
  border-top: 0;
}

.links a,
.links button {
  color: var(--nf-faint);
  font-size: 13px;
  text-decoration: none;
  transition: color 0.15s;
}

.links a:hover,
.links button:hover {
  color: var(--nf-fg);
}
</style>
