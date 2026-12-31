<script lang="ts" setup>
import { nextTick, ref, watch } from 'vue'

/**
 * One program's output
 */
type TerminalProps = {
  /**
   * Command that started it
   */
  readonly command: string
  /**
   * What it printed so far
   */
  readonly text: string
  /**
   * Whether you can type into it
   */
  readonly talks: boolean
  /**
   * Whether it's running
   */
  readonly live: boolean
}

/**
 * Settings from the parent
 */
const props = defineProps<TerminalProps>()

const emit = defineEmits<{
  /**
   * Someone typed a line
   */
  (event: 'say', line: string): void
}>()

/**
 * The line being typed
 */
const line = ref<string>('')

/**
 * The scrolling part
 */
const output = ref<HTMLElement | null>(null)

/**
 * Sends the line and clears it
 */
const send = (): void => {
  if (line.value.trim() === '') return

  emit('say', line.value)
  line.value = ''
}

watch(
  (): string => props.text,
  async (): Promise<void> => {
    const element = output.value
    if (element === null) return

    const left = element.scrollHeight - element.scrollTop - element.clientHeight
    if (left > 40) return

    await nextTick()
    element.scrollTop = element.scrollHeight
  },
)
</script>

<template>
  <div class="terminal" :class="{ live: props.live }">
    <div class="command">{{ props.command }}</div>
    <pre ref="output" class="output" tabindex="0">{{ props.text }}</pre>
    <form v-if="props.talks" class="entry" @submit.prevent="send">
      <span class="prompt" aria-hidden="true">&gt;</span>
      <input
        v-model="line"
        class="line"
        type="text"
        autocomplete="off"
        spellcheck="false"
        :disabled="!props.live"
        :aria-label="`Type into ${props.command}`"
        :placeholder="props.live ? 'Type and press Enter' : ''"
      />
    </form>
  </div>
</template>

<style scoped>
.terminal {
  display: flex;
  min-width: 0;
  min-height: 0;
  flex-direction: column;
  font-family: var(--vp-font-family-mono);
  font-size: 12.5px;
}

.command {
  overflow: hidden;
  flex: none;
  padding: 14px 20px 0;
  color: var(--nf-faint);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.output {
  min-height: 0;
  flex: 1;
  margin: 0;
  overflow: auto;
  padding: 8px 20px 14px;
  color: var(--nf-faint);
  font-family: inherit;
  line-height: 1.7;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}

.live .output {
  color: var(--nf-fg-soft);
}

.entry {
  display: flex;
  height: 40px;
  flex: none;
  align-items: center;
  gap: 10px;
  padding: 0 20px;
  border-top: 1px solid var(--nf-line);
}

.prompt {
  color: var(--nf-faint);
}

.live .prompt {
  color: var(--nf-fg);
}

.line {
  min-width: 0;
  height: 100%;
  flex: 1;
  color: var(--nf-fg);
  font: inherit;
}

.line:focus {
  outline: none;
}

.entry:focus-within {
  border-top-color: var(--nf-fg);
}

.line::placeholder {
  color: var(--nf-faint);
}
</style>
