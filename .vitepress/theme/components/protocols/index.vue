<script lang="ts" setup>
import { ArrowRight } from 'lucide-vue-next'
import { withBase } from 'vitepress'
import { computed, ref } from 'vue'

import Intro from '#theme/components/intro/index.vue'
import Listing from '#theme/components/listing/index.vue'

/**
 * One transport in the list
 */
type Protocol = {
  /**
   * The slot with its example
   */
  readonly key: string
  /**
   * Its name
   */
  readonly title: string
  /**
   * The class that starts it
   */
  readonly entry: string
  /**
   * File name over the code
   */
  readonly file: string
  /**
   * What it's for
   */
  readonly text: string
  /**
   * The page about it
   */
  readonly link: string
}

/**
 * Every transport
 */
const PROTOCOLS: readonly Protocol[] = [
  {
    key: 'tcp',
    title: 'TCP',
    entry: 'ServerBootstrap',
    file: 'chat.ts',
    text: 'Length-framed or line-based, for native game clients.',
    link: '/transports/tcp',
  },
  {
    key: 'udp',
    title: 'UDP',
    entry: 'DatagramBootstrap',
    file: 'ping.ts',
    text: 'Single packets with no connection, for positions and pings.',
    link: '/transports/udp',
  },
  {
    key: 'reliable',
    title: 'Reliable UDP',
    entry: 'ReliableBootstrap',
    file: 'game.ts',
    text: 'Acks, resends and ordering, split into lanes.',
    link: '/transports/reliable',
  },
  {
    key: 'websocket',
    title: 'WebSocket',
    entry: 'WebSocketBootstrap',
    file: 'lobby.ts',
    text: 'What browsers speak, with rooms through topics.',
    link: '/transports/websocket',
  },
  {
    key: 'http',
    title: 'HTTP',
    entry: 'HttpServerCodec',
    file: 'hello.ts',
    text: 'HTTP/1.x codecs with keep-alive, pipelining and size limits.',
    link: '/transports/http',
  },
]

/**
 * The transport on show
 */
const active = ref<string>('tcp')

/**
 * The transport on show, with its details
 */
const current = computed<Protocol | undefined>((): Protocol | undefined =>
  PROTOCOLS.find(
    (protocol: Protocol): boolean => protocol.key === active.value,
  ),
)
</script>

<template>
  <section class="protocols">
    <Intro>
      <template #title>One handler for every transport</template>
      Handlers don't know which protocol they run on. Write the game logic once,
      then serve TCP to native clients, WebSocket to browsers and reliable UDP
      where latency matters.
    </Intro>

    <div class="box">
      <ul class="list" role="tablist">
        <li
          v-for="protocol in PROTOCOLS"
          :key="protocol.key"
          class="row"
          :class="{ active: protocol.key === active }"
        >
          <button
            type="button"
            role="tab"
            class="pick"
            :aria-selected="protocol.key === active"
            @click="active = protocol.key"
          >
            <span class="head">
              <span class="name">{{ protocol.title }}</span>
              <code class="meta">{{ protocol.entry }}</code>
            </span>
            <span class="text">{{ protocol.text }}</span>
          </button>
        </li>
      </ul>

      <div class="code">
        <div class="bar">
          <span>{{ current?.file }}</span>
          <a v-if="current" class="guide" :href="withBase(current.link)">
            {{ current.title }} guide <ArrowRight class="arrow" :size="14" />
          </a>
        </div>
        <div class="samples">
          <div
            v-for="protocol in PROTOCOLS"
            :key="protocol.key"
            class="sample"
            :class="{ shown: protocol.key === active }"
            :inert="protocol.key !== active"
          >
            <Listing><slot :name="protocol.key" /></Listing>
          </div>
        </div>
      </div>
    </div>
  </section>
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
