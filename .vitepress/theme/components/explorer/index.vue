<script lang="ts" setup>
import { ArrowRight } from 'lucide-vue-next'
import { withBase } from 'vitepress'
import { computed, ref } from 'vue'

import Listing from '#theme/components/listing/index.vue'
import { type Sample } from '#theme/types/sample/index'

/**
 * What the explorer shows
 */
type ExplorerProps = {
  /**
   * Examples, top to bottom
   */
  readonly samples: readonly Sample[]
}

/**
 * Settings from the parent
 */
const props = defineProps<ExplorerProps>()

/**
 * The example on show
 */
const active = ref<string>(props.samples[0]?.key ?? '')

/**
 * The example on show, with its details
 */
const current = computed<Sample | undefined>((): Sample | undefined =>
  props.samples.find((sample: Sample): boolean => sample.key === active.value),
)
</script>

<template>
  <div class="box">
    <ul class="list" role="tablist">
      <li
        v-for="sample in props.samples"
        :key="sample.key"
        class="row"
        :class="{ active: sample.key === active }"
      >
        <button
          type="button"
          role="tab"
          class="pick"
          :aria-selected="sample.key === active"
          @click="active = sample.key"
        >
          <span class="head">
            <span class="name">{{ sample.title }}</span>
            <code class="meta">{{ sample.entry }}</code>
          </span>
          <span class="text">{{ sample.text }}</span>
        </button>
      </li>
    </ul>

    <div class="code">
      <div class="bar">
        <span>{{ current?.file }}</span>
        <a v-if="current" class="guide" :href="withBase(current.link)">
          {{ current.guide }} <ArrowRight class="arrow" :size="14" />
        </a>
      </div>
      <div class="samples">
        <div
          v-for="sample in props.samples"
          :key="sample.key"
          class="sample"
          :class="{ shown: sample.key === active }"
          :inert="sample.key !== active"
        >
          <Listing><slot :name="sample.key" /></Listing>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.box {
  display: flex;
  flex-wrap: wrap;
  margin-top: 56px;
  border: 1px solid var(--nf-line-strong);
}

.list {
  display: flex;
  min-width: 0;
  flex: 1 1 340px;
  flex-direction: column;
  margin: 0;
  padding: 0;
  border-right: 1px solid var(--nf-line-strong);
  list-style: none;
}

.row {
  position: relative;
  display: flex;
  flex: 1 1 auto;
  transition: background-color 0.25s;
}

.row + .row {
  border-top: 1px solid var(--nf-line-strong);
}

.row::before {
  position: absolute;
  inset: 0 auto 0 0;
  width: 2px;
  background: var(--nf-fg);
  content: '';
  transform: scaleY(0);
  transition: transform 0.3s cubic-bezier(0.22, 1, 0.36, 1);
}

.row:hover,
.row.active {
  background: var(--nf-raised);
}

.row.active::before {
  transform: none;
}

.pick {
  display: flex;
  width: 100%;
  flex-direction: column;
  justify-content: center;
  gap: 8px;
  padding: 20px 24px;
  text-align: left;
}

.head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 16px;
}

.name {
  color: var(--nf-lead);
  font-size: 18px;
  font-weight: 500;
  letter-spacing: -0.02em;
  transition: color 0.15s;
}

.pick:hover .name,
.active .name {
  color: var(--nf-fg);
}

.meta {
  padding: 0;
  background: none;
  color: var(--nf-dim);
  font-family: var(--vp-font-family-mono);
  font-size: 12px;
  transition: color 0.15s;
}

.active .meta {
  color: var(--nf-fg);
}

.text {
  color: var(--nf-faint);
  font-size: 14px;
  line-height: 1.5;
  transition: color 0.15s;
}

.active .text {
  color: var(--nf-muted);
}

.guide {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-left: auto;
  color: var(--nf-fg);
  font-family: var(--vp-font-family-base);
  font-size: 13px;
  font-weight: 500;
  text-decoration: none;
}

.arrow {
  transition: transform 0.25s cubic-bezier(0.22, 1, 0.36, 1);
}

.guide:hover .arrow {
  transform: translateX(3px);
}

.code {
  display: flex;
  min-width: 0;
  flex: 1.6 1 480px;
  flex-direction: column;
}

.bar {
  display: flex;
  height: 44px;
  align-items: center;
  gap: 10px;
  padding: 0 24px;
  border-bottom: 1px solid var(--nf-line-strong);
  color: var(--nf-faint);
  font-family: var(--vp-font-family-mono);
  font-size: 12px;
}

.samples {
  display: grid;
}

.sample {
  min-width: 0;
  grid-area: 1 / 1;
  opacity: 0;
  transform: translateY(6px);
  visibility: hidden;
}

.sample.shown {
  opacity: 1;
  transform: none;
  transition:
    opacity 0.3s,
    transform 0.35s cubic-bezier(0.22, 1, 0.36, 1);
  visibility: visible;
}

.pick:focus-visible {
  outline: none;
}

.pick:focus-visible .name {
  text-decoration: underline;
  text-underline-offset: 4px;
}

@media (max-width: 860px) {
  .pick,
  .bar {
    padding-right: 20px;
    padding-left: 20px;
  }

  .list {
    border-right: 0;
    border-bottom: 1px solid var(--nf-line-strong);
  }

  .sample:not(.shown) {
    display: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .row,
  .row::before,
  .sample.shown {
    transition: none;
  }
}
</style>
