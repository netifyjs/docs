<script lang="ts" setup>
import { ArrowRight } from 'lucide-vue-next'
import { withBase } from 'vitepress'
import { computed, ref } from 'vue'

import Intro from '#theme/components/intro/index.vue'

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
   * Port and name of the example
   */
  readonly port: string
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
    port: ':7000 chat',
    file: 'chat.ts',
    text: 'Length-framed or line-based, for native game clients.',
    link: '/transports/tcp',
  },
  {
    key: 'udp',
    title: 'UDP',
    entry: 'DatagramBootstrap',
    port: ':9000 ping',
    file: 'ping.ts',
    text: 'Single packets with no connection, for positions and pings.',
    link: '/transports/udp',
  },
  {
    key: 'reliable',
    title: 'Reliable UDP',
    entry: 'ReliableBootstrap',
    port: ':7777 lanes',
    file: 'game.ts',
    text: 'Acks, resends and ordering, with a lane for each kind of message.',
    link: '/transports/reliable',
  },
  {
    key: 'websocket',
    title: 'WebSocket',
    entry: 'WebSocketBootstrap',
    port: ':8080/play',
    file: 'lobby.ts',
    text: 'What browsers speak, with rooms through topics.',
    link: '/transports/websocket',
  },
  {
    key: 'http',
    title: 'HTTP',
    entry: 'HttpServerCodec',
    port: ':8000 hello',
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
 * Centre of a transport along the bottom of the fan-out
 * @param index place in the list
 */
const spot = (index: number): number => 40 + index * 80

/**
 * Short names for the fan-out
 */
const SHORT: Readonly<Record<string, string>> = {
  tcp: 'tcp',
  udp: 'udp',
  reliable: 'rudp',
  websocket: 'ws',
  http: 'http',
}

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
    <Intro label="Protocols">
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
            <span class="name">{{ protocol.title }}</span>
            <code class="meta">{{
              protocol.key === active ? protocol.entry : protocol.port
            }}</code>
          </button>
          <div v-if="protocol.key === active" class="more">
            <p class="text">{{ protocol.text }}</p>
            <a class="guide" :href="withBase(protocol.link)">
              {{ protocol.title }} guide <ArrowRight :size="13" />
            </a>
          </div>
        </li>
        <li class="spare" aria-hidden="true">
          <p class="caption">One handler, every transport</p>
          <svg class="fan" viewBox="0 0 400 150">
            <rect class="handler" x="150" y="8" width="100" height="30" />
            <text class="handler-name" x="200" y="27" text-anchor="middle">
              Chat
            </text>
            <path class="bus" d="M 200 38 V 72 M 40 72 H 360" />
            <g
              v-for="(protocol, index) in PROTOCOLS"
              :key="protocol.key"
              class="leg"
              :class="{ on: protocol.key === active }"
              @click="active = protocol.key"
            >
              <path class="bus" :d="`M ${String(spot(index))} 72 V 108`" />
              <path
                v-if="protocol.key === active"
                class="wire"
                :d="`M 200 38 V 72 H ${String(spot(index))} V 108`"
              />
              <rect :x="spot(index) - 32" y="108" width="64" height="28" />
              <text :x="spot(index)" y="126" text-anchor="middle">
                {{ SHORT[protocol.key] ?? protocol.key }}
              </text>
            </g>
          </svg>
        </li>
      </ul>

      <div class="code">
        <div class="bar">
          <span>{{ current?.file }}</span>
          <span class="language">TypeScript</span>
        </div>
        <div
          v-for="protocol in PROTOCOLS"
          :key="protocol.key"
          class="sample"
          :class="{ shown: protocol.key === active }"
        >
          <slot :name="protocol.key" />
        </div>
        <p class="run">
          <span class="prompt">$</span> bun run {{ current?.file
          }}<span class="cursor" aria-hidden="true"> ▍</span>
        </p>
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
  border-bottom: 1px solid var(--nf-line-strong);
}

.spare {
  display: flex;
  flex: 1;
  flex-direction: column;
  justify-content: center;
  gap: 20px;
  padding: 28px 24px;
  background-image: radial-gradient(
    circle at 1px 1px,
    var(--nf-line-strong) 1px,
    transparent 0
  );
  background-size: 14px 14px;
}

.caption {
  margin: 0;
  color: var(--nf-faint);
  font-family: var(--vp-font-family-mono);
  font-size: 11px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.fan {
  width: 100%;
  max-width: 420px;
  height: auto;
  overflow: visible;
}

.fan rect {
  fill: var(--nf-surface);
  stroke: var(--nf-edge);
}

.fan text {
  fill: var(--nf-dim);
  font-family: var(--vp-font-family-mono);
  font-size: 11px;
}

.fan .handler {
  stroke: var(--nf-faint);
}

.fan .handler-name {
  fill: var(--nf-fg);
}

.bus {
  fill: none;
  stroke: var(--nf-edge);
}

.wire {
  fill: none;
  stroke: var(--nf-fg);
  stroke-dasharray: 6 6;
  animation: flow 0.9s linear infinite;
}

.leg {
  cursor: pointer;
}

.leg.on rect {
  stroke: var(--nf-fg);
}

.leg.on text,
.leg:hover text {
  fill: var(--nf-fg);
}

@keyframes flow {
  to {
    stroke-dashoffset: -12;
  }
}

.row.active {
  background: var(--nf-raised);
  box-shadow: inset 2px 0 0 var(--nf-fg);
}

.pick {
  display: flex;
  width: 100%;
  align-items: baseline;
  justify-content: space-between;
  gap: 16px;
  padding: 22px 24px;
  text-align: left;
}

.active .pick {
  padding-bottom: 0;
}

.name {
  color: var(--nf-muted);
  font-size: 16px;
  transition: color 0.15s;
}

.pick:hover .name,
.active .name {
  color: var(--nf-fg);
}

.active .name {
  font-weight: 500;
}

.active .meta {
  color: var(--nf-faint);
}

.meta {
  padding: 0;
  background: none;
  color: var(--nf-dim);
  font-family: var(--vp-font-family-mono);
  font-size: 11px;
}

.more {
  padding: 8px 24px 22px;
}

.text {
  margin: 0;
  color: var(--nf-muted);
  font-size: 14px;
  line-height: 1.5;
}

.guide {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-top: 12px;
  color: var(--nf-fg);
  font-size: 13px;
  font-weight: 500;
  text-decoration: none;
}

.guide:hover {
  text-decoration: underline;
  text-underline-offset: 4px;
}

.code {
  display: flex;
  min-width: 0;
  flex: 1.6 1 480px;
  flex-direction: column;
  background: var(--nf-panel);
}

.bar {
  display: flex;
  height: 42px;
  align-items: center;
  gap: 10px;
  padding: 0 18px;
  border-bottom: 1px solid var(--nf-line-strong);
  color: var(--nf-faint);
  font-family: var(--vp-font-family-mono);
  font-size: 12px;
}

.language {
  margin-left: auto;
}

.sample {
  display: none;
}

.sample.shown {
  display: block;
}

.sample :deep(div[class*='language-']) {
  margin: 0;
  border-radius: 0;
  background: transparent;
}

.sample :deep(div[class*='language-'] > span.lang),
.sample :deep(div[class*='language-'] > button.copy) {
  display: none;
}

.sample :deep(div[class*='language-'] pre) {
  margin: 0;
  overflow-x: auto;
  padding: 22px 24px;
  background: transparent;
}

.sample :deep(div[class*='language-'] pre code) {
  display: block;
  width: fit-content;
  min-width: 100%;
  padding: 0;
  font-family: var(--vp-font-family-mono);
  font-size: 13px;
  line-height: 1.75;
}

.run {
  margin: auto 0 0;
  padding: 14px 24px;
  border-top: 1px solid var(--nf-line-strong);
  color: var(--nf-faint);
  font-family: var(--vp-font-family-mono);
  font-size: 12px;
}

.prompt,
.cursor {
  color: var(--nf-fg);
}

.cursor {
  animation: blink 1.05s steps(1) infinite;
}

@keyframes blink {
  50% {
    opacity: 0;
  }
}

.pick:focus-visible {
  outline: none;
}

.pick:focus-visible .name {
  text-decoration: underline;
  text-underline-offset: 4px;
}

@media (max-width: 860px) {
  .list {
    border-right: 0;
    border-bottom: 1px solid var(--nf-line-strong);
  }

  .spare {
    display: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .cursor,
  .wire {
    animation: none;
  }
}
</style>
