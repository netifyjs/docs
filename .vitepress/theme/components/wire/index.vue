<script lang="ts" setup>
import { ArrowRight } from 'lucide-vue-next'
import { withBase } from 'vitepress'

/**
 * One part of the package
 */
type Choice = {
  /**
   * Its name
   */
  readonly title: string

  /**
   * The import behind it
   */
  readonly entry: string

  /**
   * A sentence about it
   */
  readonly text: string

  /**
   * The page about it
   */
  readonly link: string
}

/**
 * A set of choices under one heading
 */
type Group = {
  /**
   * The heading
   */
  readonly title: string

  /**
   * A sentence under the heading
   */
  readonly text: string

  /**
   * Its choices
   */
  readonly choices: readonly Choice[]
}

/**
 * Every group
 */
const GROUPS: readonly Group[] = [
  {
    title: 'Packets',
    text: 'Describe each packet once. Every format reads, writes and checks it from that.',
    choices: [
      {
        title: 'Schemas',
        entry: 'Packet.of, Field, DeltaCodec',
        text: 'Typed fields with limits, unions, maps, UUIDs, bitmask flags, delta patches and your own rules.',
        link: '/protocols/packets',
      },
      {
        title: 'Formats',
        entry: 'BinaryProtocol, JsonProtocol, ProtocolClient',
        text: 'The same packets as binary, JSON, XML or MessagePack on Bun, plus a browser WebSocket client.',
        link: '/protocols/formats',
      },
      {
        title: 'Your own format',
        entry: 'Protocol, PacketCodec',
        text: 'For a wire format none of them cover, with the same checks.',
        link: '/protocols/custom',
      },
      {
        title: 'Straight writes',
        entry: 'DirectWriter',
        text: "Packets go into the socket's buffer with no array in between.",
        link: '/protocols/custom#writing-straight-to-the-socket',
      },
    ],
  },
  {
    title: 'Routing',
    text: 'A class with one decorated method per packet. The dispatcher calls it with the session.',
    choices: [
      {
        title: 'By class',
        entry: '@on',
        text: 'Every packet of a class goes to one method, typed.',
        link: '/protocols/custom#handling-packets',
      },
      {
        title: 'By field',
        entry: '@keyed',
        text: 'One packet that carries a command name picks the method by its value.',
        link: '/protocols/custom#routing-on-a-field',
      },
      {
        title: 'Sessions',
        entry: 'Session, SessionResume',
        text: "One per connection, with the player's state, batched sends and signed reconnect replay.",
        link: '/protocols/custom#sessions',
      },
      {
        title: 'Events',
        entry: '@when, Opened, Closed',
        text: 'Connects, disconnects and idle events reach the same class.',
        link: '/protocols/custom#connection-events',
      },
    ],
  },
  {
    title: 'Scaling',
    text: "A protocol is a pipeline, so it runs under each of Netify's scaling layouts.",
    choices: [
      {
        title: 'Every core',
        entry: 'Cluster',
        text: 'The same server in a process per core, sharing one port.',
        link: '/scaling/clustering',
      },
      {
        title: 'Shards',
        entry: 'ShardMap, ShardLink, PacketRooms, SessionRegistry',
        text: 'Move players between shards, share rooms and route packets to online users over one link.',
        link: '/protocols/scaling#rooms-on-shards',
      },
      {
        title: 'Gateways',
        entry: 'Gateway',
        text: 'One process runs the game and the others write to the sockets.',
        link: '/scaling/games#gateways',
      },
      {
        title: 'Slow work',
        entry: 'WorkerPool',
        text: 'Password hashes and other slow jobs run on threads while the game carries on.',
        link: '/scaling/workers#workerpool',
      },
    ],
  },
]
</script>

<template>
  <section class="tools">
    <div class="intro">
      <p class="label">Game protocols</p>
      <h2 class="title">Your own protocol,<br />in TypeScript</h2>
      <p class="lead">
        <code>@netifyjs/protocol</code> has the parts for a game protocol of
        your own. You describe the packets, and it reads them off the socket,
        calls your methods and writes the replies.
      </p>
    </div>

    <div v-for="group in GROUPS" :key="group.title" class="group">
      <div class="side">
        <h3>{{ group.title }}</h3>
        <p>{{ group.text }}</p>
      </div>

      <div class="grid">
        <a
          v-for="choice in group.choices"
          :key="choice.title"
          class="tool"
          :href="withBase(choice.link)"
        >
          <span class="head">
            <span class="name">{{ choice.title }}</span>
            <ArrowRight :size="14" class="arrow" />
          </span>
          <code class="entry">{{ choice.entry }}</code>
          <span class="text">{{ choice.text }}</span>
        </a>
      </div>
    </div>
  </section>
</template>

<style scoped>
.label {
  margin: 0;
  color: var(--nf-faint);
  font-family: var(--vp-font-family-mono);
  font-size: 12px;
  font-weight: 400;
  letter-spacing: 0.1em;
  text-transform: uppercase;
}

.title {
  margin: 14px 0 0;
  padding: 0;
  border: 0;
  color: var(--nf-fg);
  font-size: clamp(30px, 3.2vw, 46px);
  font-weight: 500;
  line-height: 1.15;
  letter-spacing: -0.03em;
}

.lead {
  max-width: 640px;
  margin: 18px 0 0;
  color: var(--nf-muted);
  font-size: 17px;
  line-height: 1.65;
  text-wrap: pretty;
}

.lead code {
  color: var(--nf-fg);
  font-family: var(--vp-font-family-mono);
  font-size: 0.88em;
}

.group {
  display: grid;
  grid-template-columns: minmax(0, 0.42fr) minmax(0, 1fr);
  gap: 48px;
  margin-top: 64px;
  padding-top: 40px;
  border-top: 1px solid var(--nf-line-strong);
}

.side h3 {
  margin: 0 0 10px;
  color: var(--nf-fg);
  font-size: 19px;
  font-weight: 500;
  letter-spacing: -0.02em;
}

.side p {
  max-width: 320px;
  margin: 0;
  color: var(--nf-muted);
  font-size: 15px;
  line-height: 1.6;
}

.grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 40px 48px;
}

.tool {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 8px;
  text-decoration: none;
}

.head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.name {
  color: var(--nf-fg);
  font-size: 16px;
  font-weight: 500;
  letter-spacing: -0.01em;
}

.arrow {
  color: var(--nf-faint);
  transition:
    color 0.2s,
    transform 0.2s;
}

.tool:hover .name {
  text-decoration: underline;
  text-decoration-color: var(--nf-faint);
  text-underline-offset: 4px;
}

.tool:hover .arrow {
  color: var(--nf-fg);
  transform: translateX(3px);
}

.entry {
  align-self: flex-start;
  color: var(--nf-faint);
  font-family: var(--vp-font-family-mono);
  font-size: 11.5px;
}

.text {
  color: var(--nf-muted);
  font-size: 14.5px;
  line-height: 1.6;
}

@media (max-width: 960px) {
  .group {
    grid-template-columns: minmax(0, 1fr);
    gap: 28px;
  }
}

@media (max-width: 560px) {
  .grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
