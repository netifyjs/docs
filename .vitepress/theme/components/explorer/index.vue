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
}

.list {
  margin: 0;
  padding: 0;
  list-style: none;
}

@media (min-width: 861px) {
  .list {
    display: grid;
    grid-auto-rows: 1fr;
  }

  .pick {
    height: 100%;
  }

  .list li:last-child .pick {
    border-bottom: 0;
  }
}

.explorer :deep(.panel) {
  border: 0;
  border-left: 1px solid var(--nf-line-strong);
}

.pick {
  display: block;
  width: 100%;
  padding: 20px var(--gutter, 20px);
  border-bottom: 1px solid var(--nf-line-strong);
  text-align: left;
}

.pick[aria-selected='true'] {
  background: var(--nf-sunken-strong);
  box-shadow: inset 2px 0 var(--nf-fg);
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
  }

  .explorer :deep(.panel) {
    border-left: 0;
  }

  .list {
    display: flex;
    overflow-x: auto;
    border-bottom: 1px solid var(--nf-line-strong);
    scrollbar-width: none;
  }

  .pick {
    width: auto;
    padding: 14px var(--gutter, 20px);
    border-bottom: 0;
  }

  .pick[aria-selected='true'] {
    box-shadow: inset 0 -1px var(--nf-fg);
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
