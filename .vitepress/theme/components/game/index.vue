<script lang="ts" setup>
import Explorer from '#theme/components/explorer/index.vue'
import Intro from '#theme/components/intro/index.vue'
import { type Sample } from '#theme/types/sample/index'

/**
 * The parts of a small game
 */
const PIECES: readonly Sample[] = [
  {
    key: 'packets',
    title: 'Packets',
    guide: 'Packets',
    entry: 'Packet',
    file: 'game.ts',
    text: 'One class per packet, shared by both ends and checked on arrival.',
    link: '/protocols/packets',
  },
  {
    key: 'server',
    title: 'Server',
    guide: 'Servers',
    entry: 'ProtocolServer',
    file: 'server.ts',
    text: 'TCP, WebSocket and reliable UDP players in the same room.',
    link: '/protocols/servers',
  },
  {
    key: 'world',
    title: 'Shared state',
    guide: 'Entities',
    entry: 'SyncWorld',
    file: 'world.ts',
    text: 'Set a property and nearby players get what changed.',
    link: '/protocols/entities',
  },
  {
    key: 'client',
    title: 'Client',
    guide: 'Clients',
    entry: 'ProtocolClient',
    file: 'client.ts',
    text: 'The same API in the browser, on Bun and on Node.js.',
    link: '/protocols/clients',
  },
  {
    key: 'resume',
    title: 'Resume',
    guide: 'Resume',
    entry: 'resumable()',
    file: 'resume.ts',
    text: 'Players keep their session through a drop or a server restart.',
    link: '/protocols/resume',
  },
]
</script>

<template>
  <section class="game">
    <Intro>
      <template #title>A multiplayer server in TypeScript</template>
      <code>@netifyjs/protocol</code> adds typed packets, sessions, rooms and
      shared state on top of the pipeline.
    </Intro>

    <Explorer :samples="PIECES">
      <template #packets><slot name="packets" /></template>
      <template #server><slot name="server" /></template>
      <template #world><slot name="world" /></template>
      <template #client><slot name="client" /></template>
      <template #resume><slot name="resume" /></template>
    </Explorer>
  </section>
</template>
