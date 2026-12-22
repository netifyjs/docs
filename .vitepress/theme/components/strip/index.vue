<script lang="ts" setup>
import { ArrowRight } from 'lucide-vue-next'
import { withBase } from 'vitepress'

/**
 * A link in the strip
 */
type StripLink = {
  /**
   * What it says
   */
  readonly title: string
  /**
   * The page about it
   */
  readonly link: string
}

/**
 * What the strip shows
 */
type StripProps = {
  /**
   * Links, four to a row
   */
  readonly links: readonly StripLink[]
}

/**
 * Settings from the parent
 */
const props = defineProps<StripProps>()
</script>

<template>
  <ul class="strip">
    <li v-for="entry in props.links" :key="entry.title">
      <a class="link" :href="withBase(entry.link)">
        {{ entry.title }} <ArrowRight class="arrow" :size="14" />
      </a>
    </li>
  </ul>
</template>

<style scoped>
.strip {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 1px;
  margin: 0;
  padding: 0;
  border: 1px solid var(--nf-line-strong);
  border-top: 0;
  background: var(--nf-line-strong);
  list-style: none;
}

.link {
  display: flex;
  height: 100%;
  box-sizing: border-box;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 16px 24px;
  background: var(--nf-surface);
  color: var(--nf-muted);
  font-size: 14px;
  text-decoration: none;
  transition:
    background-color 0.25s,
    color 0.15s;
}

.link:hover {
  background: var(--nf-raised);
  color: var(--nf-fg);
}

.link:focus-visible {
  outline-offset: -2px;
}

.arrow {
  flex: none;
  opacity: 0;
  transform: translateX(-6px);
  transition:
    opacity 0.2s,
    transform 0.25s cubic-bezier(0.22, 1, 0.36, 1);
}

.link:hover .arrow,
.link:focus-visible .arrow {
  opacity: 1;
  transform: none;
}

@media (max-width: 860px) {
  .strip {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .link {
    padding: 14px 20px;
  }
}
</style>
