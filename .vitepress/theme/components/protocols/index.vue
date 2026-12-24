<script lang="ts" setup>
import Explorer from '#theme/components/explorer/index.vue'
import Intro from '#theme/components/intro/index.vue'
import { type Sample } from '#theme/types/sample/index'

/**
 * Every transport
 */
const TRANSPORTS: readonly Sample[] = [
  {
    key: 'tcp',
    title: 'TCP',
    guide: 'TCP guide',
    entry: 'ServerBootstrap',
    file: 'chat.ts',
    text: 'Length-framed or line-based, for native game clients.',
    link: '/transports/tcp',
  },
  {
    key: 'udp',
    title: 'UDP',
    guide: 'UDP guide',
    entry: 'DatagramBootstrap',
    file: 'ping.ts',
    text: 'Single packets with no connection, for positions and pings.',
    link: '/transports/udp',
  },
  {
    key: 'reliable',
    title: 'Reliable UDP',
    guide: 'Reliable UDP guide',
    entry: 'ReliableBootstrap',
    file: 'game.ts',
    text: 'Acks, resends and ordering, split into lanes.',
    link: '/transports/reliable',
  },
  {
    key: 'websocket',
    title: 'WebSocket',
    guide: 'WebSocket guide',
    entry: 'WebSocketBootstrap',
    file: 'lobby.ts',
    text: 'What browsers speak, with rooms through topics.',
    link: '/transports/websocket',
  },
  {
    key: 'http',
    title: 'HTTP',
    guide: 'HTTP guide',
    entry: 'HttpServerCodec',
    file: 'hello.ts',
    text: 'HTTP/1.x codecs with keep-alive, pipelining and size limits.',
    link: '/transports/http',
  },
]
</script>

<template>
  <section class="protocols">
    <Intro>
      <template #title>One handler for every transport</template>
      Write the logic once, then serve TCP to native clients, WebSocket to
      browsers and reliable UDP where latency matters.
    </Intro>

    <Explorer :samples="TRANSPORTS">
      <template #tcp><slot name="tcp" /></template>
      <template #udp><slot name="udp" /></template>
      <template #reliable><slot name="reliable" /></template>
      <template #websocket><slot name="websocket" /></template>
      <template #http><slot name="http" /></template>
    </Explorer>
  </section>
</template>
