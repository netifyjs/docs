<script lang="ts" setup>
import { Play, RotateCw, Square } from 'lucide-vue-next'
import {
  computed,
  defineAsyncComponent,
  onBeforeUnmount,
  ref,
  shallowRef,
} from 'vue'

import Listing from '#theme/components/listing/index.vue'
import Terminal from '#theme/components/terminal/index.vue'
import {
  type Exercise,
  type Script,
  type Station,
} from '#theme/types/exercise/index'
import { EXERCISES } from '#theme/utils/exercises/index'
import { Sandbox, type SandboxEvents } from '#theme/utils/sandbox/index'

/**
 * What to run and how to lay it out
 */
type PlaygroundProps = {
  /**
   * Name of the exercise
   */
  readonly sample: string
  /**
   * Whether the terminals go next to the code
   */
  readonly wide?: boolean
}

/**
 * Settings from the parent
 */
const props = withDefaults(defineProps<PlaygroundProps>(), {
  /**
   * Terminals under the code
   */
  wide: false,
})

/**
 * Most characters a terminal keeps
 */
const MAX_TEXT = 20_000

/**
 * Only loaded once someone edits
 */
const Editor = defineAsyncComponent(
  (): Promise<typeof import('#theme/components/editor/index.vue')> =>
    import('#theme/components/editor/index.vue'),
)

/**
 * The exercise
 */
const exercise = computed<Exercise>((): Exercise => {
  const found = EXERCISES[props.sample]
  if (found === undefined) throw new Error('Sample is missing')

  return found
})

/**
 * Files as they are now
 */
const scripts = ref<Script[]>([...exercise.value.scripts])

/**
 * What each terminal shows
 */
const texts = ref<string[]>(
  exercise.value.stations.map((station: Station): string => station.preview),
)

/**
 * Which file is open
 */
const active = ref<string>(exercise.value.scripts[0]?.name ?? '')

/**
 * Whether the code can be edited
 */
const isEditing = ref<boolean>(false)

/**
 * Whether the code changed since the last run
 */
const isChanged = ref<boolean>(false)

/**
 * How the run is going
 */
const state = ref<'idle' | 'starting' | 'running'>('idle')

/**
 * What it's doing or what went wrong
 */
const status = ref<string>('')

/**
 * Whether it ever ran
 */
const hasRun = ref<boolean>(false)

/**
 * Node.js in the tab, or null
 */
const sandbox = shallowRef<Sandbox | null>(null)

/**
 * Words on the main button
 */
const label = computed<string>((): string => {
  if (state.value === 'starting') return 'Starting'
  if (state.value === 'running') return isChanged.value ? 'Restart' : 'Stop'
  return 'Run'
})

/**
 * What a run reports back
 */
const events: SandboxEvents = {
  onStep: (step: string): void => {
    status.value = step
  },
  onPrint: (index: number, text: string): void => {
    texts.value[index] = `${texts.value[index] ?? ''}${text}`.slice(-MAX_TEXT)
  },
  onEnd: (): void => {
    state.value = 'idle'
    status.value = 'The server stopped'
  },
}

/**
 * Runs the files as they are now
 */
const run = async (): Promise<void> => {
  if (state.value === 'starting') return
  if (!Sandbox.isSupported) {
    status.value = "It can't run here. Try desktop Chrome or Edge"
    return
  }

  state.value = 'starting'
  hasRun.value = true
  isChanged.value = false
  texts.value = exercise.value.stations.map((): string => '')

  try {
    sandbox.value = await Sandbox.open(events)
    await sandbox.value.run(scripts.value, exercise.value.stations, events)
    if (state.value !== 'starting') return

    state.value = 'running'
    status.value = ''
  } catch (error) {
    state.value = 'idle'
    status.value = error instanceof Error ? error.message : 'It failed to start'
  }
}

/**
 * Starts, restarts or stops it
 */
const press = async (): Promise<void> => {
  if (state.value !== 'running' || isChanged.value) return run()

  await sandbox.value?.stop()
  state.value = 'idle'
}

/**
 * Keeps an edit
 * @param name file name
 * @param code its new code
 */
const change = (name: string, code: string): void => {
  isChanged.value = true
  scripts.value = scripts.value.map(
    (script: Script): Script =>
      script.name === name ? { name, code } : script,
  )
}

onBeforeUnmount((): void => {
  void sandbox.value?.stop()
})
</script>

<template>
  <div class="playground vp-raw" :class="{ wide: props.wide }">
    <div class="bar">
      <div class="files" role="tablist">
        <button
          v-for="script in scripts"
          :key="script.name"
          type="button"
          role="tab"
          class="file"
          :aria-selected="script.name === active"
          @click="active = script.name"
        >
          {{ script.name }}
        </button>
      </div>
      <span class="status" role="status">{{ status }}</span>
      <button
        v-if="!isEditing"
        type="button"
        class="button"
        @click="isEditing = true"
      >
        Edit
      </button>
      <button
        type="button"
        class="button main"
        :disabled="state === 'starting'"
        @click="press"
      >
        <RotateCw v-if="state === 'running' && isChanged" :size="13" />
        <Square v-else-if="state === 'running'" :size="12" />
        <Play v-else :size="13" />
        {{ label }}
      </button>
    </div>

    <div class="body">
      <div class="code">
        <div
          v-for="script in scripts"
          v-show="script.name === active"
          :key="script.name"
          class="page"
        >
          <Editor
            v-if="isEditing"
            :name="script.name"
            :code="script.code"
            @change="change(script.name, $event)"
            @run="run"
          />
          <Listing v-else><slot :name="script.name.split('.')[0]" /></Listing>
        </div>
      </div>

      <div v-if="props.wide || hasRun" class="terminals">
        <Terminal
          v-for="(station, index) in exercise.stations"
          :key="index"
          class="station"
          :command="`node ${station.args.join(' ')}`"
          :text="texts[index] ?? ''"
          :talks="index > 0"
          :live="state === 'running'"
          @say="sandbox?.say(index, $event)"
        />
      </div>
    </div>
  </div>
</template>

<style scoped>
.playground {
  min-width: 0;
  margin: 24px 0;
  border: 1px solid var(--nf-line-strong);
  background: var(--nf-sunken);
}

.bar {
  display: flex;
  height: 48px;
  align-items: center;
  gap: 8px;
  padding: 0 8px 0 0;
  border-bottom: 1px solid var(--nf-line-strong);
}

.files {
  display: flex;
  height: 100%;
  flex: none;
}

.file {
  height: 100%;
  padding: 0 var(--gutter, 20px);
  border-right: 1px solid var(--nf-line-strong);
  color: var(--nf-faint);
  font-family: var(--vp-font-family-mono);
  font-size: 12.5px;
}

.file:hover,
.file[aria-selected='true'] {
  color: var(--nf-fg);
}

.file[aria-selected='true'] {
  box-shadow: inset 0 -1px var(--nf-fg);
}

.status {
  overflow: hidden;
  flex: 1;
  color: var(--nf-muted);
  font-size: 13px;
  text-align: right;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.button {
  display: inline-flex;
  height: 32px;
  flex: none;
  align-items: center;
  gap: 7px;
  padding: 0 14px;
  border: 1px solid var(--nf-edge);
  color: var(--nf-fg);
  font-size: 13px;
  font-weight: 500;
}

.button:hover {
  border-color: var(--nf-faint);
}

.main {
  border-color: var(--nf-fg);
  background: var(--nf-fg);
  color: var(--nf-surface);
}

.main:disabled {
  opacity: 0.6;
}

.button:focus-visible,
.file:focus-visible {
  outline: 1px solid var(--nf-fg);
  outline-offset: 2px;
}

.code {
  min-width: 0;
  height: 440px;
  overflow: auto;
}

.page {
  height: 100%;
}

.terminals {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  border-top: 1px solid var(--nf-line-strong);
}

.station {
  height: 220px;
}

.station:first-child {
  height: 110px;
  grid-column: 1 / -1;
  border-bottom: 1px solid var(--nf-line-strong);
}

.station:last-child {
  border-left: 1px solid var(--nf-line-strong);
}

@media (min-width: 961px) {
  .wide .body {
    display: grid;
    height: 560px;
    grid-template-columns: minmax(0, 1.45fr) minmax(0, 1fr);
  }

  .wide .code {
    height: 100%;
  }

  .wide .terminals {
    min-height: 0;
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: 84px minmax(0, 1fr) minmax(0, 1fr);
    border-top: 0;
    border-left: 1px solid var(--nf-line-strong);
  }

  .wide .station {
    height: auto;
    border-left: 0;
  }

  .wide .station:last-child {
    border-top: 1px solid var(--nf-line-strong);
  }
}

@media (max-width: 640px) {
  .file {
    padding: 0 12px;
  }

  .bar {
    height: auto;
    flex-wrap: wrap;
  }

  .files {
    height: 48px;
    margin-right: auto;
  }

  .status {
    flex: 1 0 100%;
    order: 1;
    padding: 0 var(--gutter, 20px) 12px;
    text-align: left;
    white-space: normal;
  }

  .status:empty {
    display: none;
  }

  .terminals {
    grid-template-columns: minmax(0, 1fr);
  }

  .station:last-child {
    border-top: 1px solid var(--nf-line-strong);
    border-left: 0;
  }
}
</style>
