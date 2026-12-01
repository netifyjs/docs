<script lang="ts" setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'

import { data as release } from '#theme/release/index.data'
import { LatestRelease } from '#theme/utils/release/index'

/**
 * One line of the session
 */
type Step = {
  /**
   * Who wrote it
   */
  readonly kind: 'command' | 'input' | 'output'
  /**
   * What it says
   */
  readonly text: string
  /**
   * Pause before it starts, in ms
   */
  readonly wait: number
}

/**
 * A line already on screen
 */
type Shown = {
  /**
   * Who wrote it
   */
  readonly kind: Step['kind']
  /**
   * What's been typed so far
   */
  readonly text: string
}

/**
 * Latest version on npm, or null
 */
const version = LatestRelease.use(release.version)

/**
 * The session that plays on a loop
 */
const steps = computed<readonly Step[]>(() => [
  { kind: 'command', text: 'bun add @netifyjs/netify', wait: 600 },
  {
    kind: 'output',
    text: `installed @netifyjs/netify@${version.value ?? 'alpha'}`,
    wait: 500,
  },
  { kind: 'command', text: 'bun server.ts &', wait: 900 },
  { kind: 'command', text: 'nc localhost 7000', wait: 700 },
  { kind: 'input', text: 'hello', wait: 800 },
  { kind: 'output', text: 'hello', wait: 220 },
  { kind: 'input', text: 'anyone there?', wait: 900 },
  { kind: 'output', text: 'anyone there?', wait: 220 },
])

/**
 * Time between typed keys, in ms
 */
const KEY = 42

/**
 * Pause before it starts over, in ms
 */
const REST = 4200

/**
 * Lines on screen
 */
const lines = ref<Shown[]>([])

/**
 * Whether the last line is still being typed
 */
const typing = ref<boolean>(false)

/**
 * Prompt for the empty bottom line, or null
 */
const waiting = computed<string | null>(() => {
  const last = lines.value.at(-1)
  if (last !== undefined && last.kind !== 'output') return null

  const chatting = lines.value.some(
    (line: Shown): boolean =>
      line.kind === 'command' && line.text.startsWith('nc'),
  )
  return chatting ? '› ' : '$ '
})

/**
 * What the server is up to, shown along the bottom
 */
const status = computed<string>(() => {
  const done = (text: string): boolean =>
    lines.value.some(
      (line: Shown): boolean => line.kind === 'command' && line.text === text,
    )
  const echoed = lines.value.filter(
    (line: Shown, index: number): boolean =>
      line.kind === 'output' && lines.value[index - 1]?.kind === 'input',
  ).length

  if (!done('bun server.ts &')) return 'not running'
  if (!done('nc localhost 7000')) return 'listening on :7000'
  if (echoed === 0) return 'listening on :7000 · 1 client'
  return `listening on :7000 · 1 client · ${String(echoed)} echoed`
})

/**
 * The terminal box
 */
const box = ref<HTMLElement | null>(null)

/**
 * Pending timer, or null
 */
const timer = ref<ReturnType<typeof setTimeout> | null>(null)

/**
 * Watches for the terminal coming into view
 */
const observer = ref<IntersectionObserver | null>(null)

/**
 * Waits a while
 * @param ms how long
 */
const sleep = (ms: number): Promise<void> =>
  new Promise<void>((resolve: () => void): void => {
    timer.value = setTimeout(resolve, ms)
  })

/**
 * Set while the whole session shows at once
 */
const still = ref<boolean>(false)

watch<string | null>(version, (): void => {
  if (still.value) settle()
})

/**
 * Shows the whole session at once
 */
const settle = (): void => {
  still.value = true
  lines.value = steps.value.map(
    (step: Step): Shown => ({ kind: step.kind, text: step.text }),
  )
}

/**
 * Plays the session, then starts again
 */
const play = async (): Promise<void> => {
  for (;;) {
    lines.value = []

    for (const step of steps.value) {
      await sleep(step.wait)

      if (step.kind === 'output') {
        lines.value = [...lines.value, { kind: step.kind, text: step.text }]
        continue
      }

      typing.value = true
      for (let length = 1; length <= step.text.length; length++) {
        const before = lines.value.slice(0, length === 1 ? undefined : -1)
        lines.value = [
          ...before,
          { kind: step.kind, text: step.text.slice(0, length) },
        ]
        await sleep(KEY)
      }

      typing.value = false
    }

    await sleep(REST)
  }
}

onMounted((): void => {
  if (
    box.value === null ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
    !('IntersectionObserver' in window)
  ) {
    settle()
    return
  }

  observer.value = new IntersectionObserver(
    (entries: IntersectionObserverEntry[]): void => {
      if (
        !entries.some(
          (entry: IntersectionObserverEntry): boolean => entry.isIntersecting,
        )
      )
        return
      observer.value?.disconnect()
      void play()
    },
    {
      /**
       * Starts once most of it's in
       */
      threshold: 0.4,
    },
  )
  observer.value.observe(box.value)
})

onBeforeUnmount((): void => {
  observer.value?.disconnect()
  if (timer.value !== null) clearTimeout(timer.value)
  timer.value = null
})
</script>

<template>
  <div ref="box" class="terminal" aria-label="A terminal session" role="img">
    <div class="bar" aria-hidden="true">
      <span class="dots"><i /><i /><i /></span>
      <span class="file">zsh</span>
    </div>
    <pre class="screen"><code><span
      v-for="(line, index) in lines"
      :key="index"
      class="line"
      :class="line.kind"
    ><span v-if="line.kind === 'command'" class="prompt">$ </span><span v-else-if="line.kind === 'input'" class="prompt">› </span>{{ line.text }}<span
      v-if="index === lines.length - 1 && line.kind !== 'output'"
      class="cursor"
      :class="{ still: typing }"
    /></span><span v-if="waiting !== null" class="line"><span class="prompt">{{ waiting }}</span><span class="cursor" /></span></code></pre>
    <div class="status" aria-hidden="true">
      <span class="name">server.ts</span>
      <span class="state" :class="{ live: status !== 'not running' }">{{
        status
      }}</span>
    </div>
  </div>
</template>

<style scoped>
.terminal {
  display: flex;
  min-width: 0;
  flex-direction: column;
  overflow: hidden;
  border: 1px solid var(--nf-line-strong);
  border-radius: 18px;
}

.bar {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 12px 18px;
  border-bottom: 1px solid var(--nf-line);
}

.dots {
  display: flex;
  gap: 6px;
}

.dots i {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: var(--nf-line-strong);
}

.file {
  color: var(--nf-faint);
  font-family: var(--vp-font-family-mono);
  font-size: 12px;
}

.screen {
  flex: 1;
  min-height: 280px;
  margin: 0;
  padding: 24px 28px;
  overflow-x: auto;
  background: transparent;
}

.screen code {
  display: flex;
  flex-direction: column;
  color: var(--nf-fg);
  font-family: var(--vp-font-family-mono);
  font-size: 13.5px;
  line-height: 1.9;
}

.line {
  white-space: pre;
}

.status {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  padding: 11px 18px;
  border-top: 1px solid var(--nf-line);
  color: var(--nf-faint);
  font-family: var(--vp-font-family-mono);
  font-size: 12px;
}

.state {
  display: inline-flex;
  min-width: 0;
  align-items: center;
  gap: 8px;
  white-space: nowrap;
}

.state::before {
  flex: none;
}

.state::before {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--nf-line-strong);
  content: '';
  transition: background-color 0.3s;
}

.state.live {
  color: var(--nf-muted);
}

.state.live::before {
  background: var(--nf-fg);
}

.line.output {
  color: var(--nf-muted);
}

.prompt {
  color: var(--nf-faint);
}

.cursor {
  display: inline-block;
  width: 0.6em;
  height: 1.15em;
  margin-left: 1px;
  vertical-align: text-bottom;
  background: var(--nf-fg);
  animation: blink 1.05s steps(1) infinite;
}

.cursor.still {
  animation: none;
}

@keyframes blink {
  50% {
    opacity: 0;
  }
}

@media (max-width: 640px) {
  .screen {
    min-height: 250px;
    padding: 20px;
  }

  .screen code {
    font-size: 12.5px;
  }

  .name {
    display: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .cursor {
    animation: none;
  }
}
</style>
