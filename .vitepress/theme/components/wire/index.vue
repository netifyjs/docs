<script lang="ts" setup>
import { ArrowRight } from 'lucide-vue-next'
import { withBase } from 'vitepress'

/**
 * One way to speak a game's protocol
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
    title: 'Ready-made',
    text: 'Servers the package already speaks. Your clients connect as they do today.',
    choices: [
      {
        title: 'SmartFoxServer Pro',
        entry: '@netifyjs/protocol/smartfox/pro',
        text: 'Zones, rooms, variables, buddy lists, extension messages and BlueBox.',
        link: '/protocols/smartfox-pro',
      },
      {
        title: 'SmartFoxServer 2X',
        entry: '@netifyjs/protocol/smartfox/x2',
        text: 'TCP, UDP, WebSocket and BlueBox, with MMO rooms and encrypted sessions.',
        link: '/protocols/smartfox-2x',
      },
      {
        title: 'Photon',
        entry: '@netifyjs/protocol/photon',
        text: 'Name, Master and Game servers with lobbies, custom authentication, WebRPC and webhooks.',
        link: '/protocols/photon',
      },
      {
        title: 'Stores',
        entry: 'BanStore, CounterStore',
        text: 'Bans, buddy lists and flood counters in Redis or a database.',
        link: '/protocols/stores',
      },
    ],
  },
  {
    title: 'Your own',
    text: 'The same parts the ready-made ones are built from.',
    choices: [
      {
        title: 'Packets and codecs',
        entry: 'Protocol, PacketCodec',
        text: 'Describe each packet once. The codec reads and writes it.',
        link: '/protocols/custom',
      },
      {
        title: 'Handlers',
        entry: 'PacketDispatcher',
        text: 'A class with one decorated method per packet.',
        link: '/protocols/custom#handling-packets',
      },
      {
        title: 'Across cores',
        entry: 'Mesh, Portable',
        text: 'Sessions move to the worker that owns their room, under every scaling layout.',
        link: '/protocols/scaling#your-own-protocol',
      },
    ],
  },
  {
    title: 'Scaling',
    text: "Every protocol runs under each of Netify's scaling layouts.",
    choices: [
      {
        title: 'Every core',
        entry: 'Cluster',
        text: 'A zone lives on one worker. Clients connect to any of them and the session moves.',
        link: '/protocols/scaling#what-happens-to-a-session',
      },
      {
        title: 'Gateways',
        entry: 'Gateway',
        text: 'A room broadcast is published once and every worker writes it to its own sockets.',
        link: '/protocols/scaling#gateways',
      },
      {
        title: 'Slow work',
        entry: 'WorkerPool',
        text: 'Password hashes and database calls run on threads while the zone carries on.',
        link: '/protocols/scaling#slow-work',
      },
      {
        title: 'Across machines',
        entry: 'ShardLink',
        text: 'Workers on other machines join the link with a list of peers and a secret.',
        link: '/protocols/scaling#across-machines',
      },
    ],
  },
]
</script>

<template>
  <section class="tools">
    <div class="intro">
      <p class="label">Game protocols</p>
      <h2 class="title">SmartFoxServer and<br />Photon servers on Bun</h2>
      <p class="lead">
        <code>@netifyjs/protocol</code> runs SmartFoxServer and Photon servers
        on Bun. Your clients don't change, and there's no JVM or Windows box to
        look after. You can write your own protocol with it too.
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
  font-size: clamp(28px, 2.8vw, 38px);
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
  margin-top: 56px;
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
