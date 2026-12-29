<script lang="ts" setup>
import { computed, ref } from 'vue'

import Listing from '#theme/components/listing/index.vue'
import Panel from '#theme/components/panel/index.vue'
import { type Sample } from '#theme/types/sample/index'

/**
 * What there is to pick from
 */
type ExplorerProps = {
  /**
   * Every example, in order
   */
  readonly samples: readonly Sample[]
}

/**
 * Settings from the parent
 */
const props = defineProps<ExplorerProps>()

/**
 * Which example is open
 */
const active = ref<string>(props.samples[0]?.key ?? '')

/**
 * The open example
 */
const current = computed<Sample | undefined>((): Sample | undefined =>
  props.samples.find((sample: Sample): boolean => sample.key === active.value),
)
</script>

<template>
  <div class="explorer">
    <ul class="list" role="tablist">
      <li v-for="sample in props.samples" :key="sample.key" role="presentation">
        <button
          type="button"
          role="tab"
          class="pick"
          :aria-selected="sample.key === active"
          @click="active = sample.key"
        >
          <span class="name">{{ sample.title }}</span>
          <span class="text">{{ sample.text }}</span>
        </button>
      </li>
    </ul>

    <Panel
      :title="current?.file ?? ''"
      :link="current?.link ?? ''"
      :guide="current?.guide ?? ''"
    >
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
    </Panel>
  </div>
</template>

<style scoped>
.explorer {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 2fr);
  align-items: start;
  gap: 32px 72px;
  margin-top: 40px;
}

.list {
  margin: 0;
  padding: 0;
  border-left: 1px solid var(--nf-line-strong);
  list-style: none;
}

.pick {
  display: block;
  width: calc(100% + 1px);
  margin-left: -1px;
  padding: 12px 0 12px 20px;
  border-left: 1px solid transparent;
  text-align: left;
}

.pick[aria-selected='true'] {
  border-left-color: var(--nf-fg);
}

.name {
  display: block;
  color: var(--nf-muted);
  font-size: 16px;
  font-weight: 500;
  line-height: 1.5;
}

.pick:hover .name,
.pick[aria-selected='true'] .name {
  color: var(--nf-fg);
}

.text {
  display: block;
  margin-top: 2px;
  color: var(--nf-faint);
  font-size: 14px;
  line-height: 1.55;
}

.pick[aria-selected='true'] .text {
  color: var(--nf-muted);
}

.samples {
  display: grid;
}

.sample {
  min-width: 0;
  grid-area: 1 / 1;
  visibility: hidden;
}

.sample.shown {
  visibility: visible;
}

@media (max-width: 860px) {
  .explorer {
    grid-template-columns: minmax(0, 1fr);
    gap: 20px;
  }

  .list {
    display: flex;
    overflow-x: auto;
    border-bottom: 1px solid var(--nf-line-strong);
    border-left: 0;
    scrollbar-width: none;
  }

  .pick {
    width: auto;
    margin-left: 0;
    padding: 0 0 10px;
    border-bottom: 1px solid transparent;
    border-left: 0;
  }

  .list li + li {
    margin-left: 24px;
  }

  .pick[aria-selected='true'] {
    border-bottom-color: var(--nf-fg);
  }

  .name {
    font-size: 15px;
    white-space: nowrap;
  }

  .text {
    display: none;
  }

  .sample:not(.shown) {
    display: none;
  }
}
</style>
