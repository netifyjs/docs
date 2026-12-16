<script lang="ts" setup>
/**
 * Which picture to draw
 */
type GlyphProps = {
  /**
   * Topic the picture shows
   */
  readonly kind: 'packets' | 'routing' | 'scaling'
}

/**
 * A handler packets get sent to
 */
type Route = {
  /**
   * Packet it handles
   */
  readonly name: string
  /**
   * Its height in the picture
   */
  readonly y: number
}

/**
 * Settings from the parent
 */
const props = defineProps<GlyphProps>()

/**
 * A small framed packet, length then type id then JSON
 */
const BYTES: readonly string[] = [
  '00',
  '0C',
  '01',
  '7B',
  '22',
  '6D',
  '6F',
  '76',
  '65',
  '22',
  '3A',
  '5B',
  '33',
  '2C',
  '39',
  '5D',
]

/**
 * Where routed packets go
 */
const ROUTES: readonly Route[] = [
  { name: 'Move', y: 18 },
  { name: 'Chat', y: 56 },
  { name: 'Join', y: 94 },
]

/**
 * Curve from the decoder to a handler
 * @param y height of the handler
 */
const route = (y: number): string =>
  `M 76 56 C 120 56, 120 ${String(y)}, 164 ${String(y)}`
</script>

<template>
  <svg
    class="glyph"
    viewBox="0 0 280 112"
    aria-hidden="true"
    :class="props.kind"
  >
    <template v-if="props.kind === 'packets'">
      <g
        v-for="(byte, index) in BYTES"
        :key="index"
        class="byte"
        :class="{ head: index < 3 }"
        :style="{ '--i': index }"
      >
        <rect
          :x="6 + (index % 8) * 34"
          :y="index < 8 ? 14 : 46"
          width="30"
          height="26"
        />
        <text
          :x="21 + (index % 8) * 34"
          :y="index < 8 ? 31 : 63"
          text-anchor="middle"
        >
          {{ byte }}
        </text>
      </g>
      <path
        class="brace"
        d="M 6 82 v 6 h 64 v -6 M 74 82 v 6 h 30 v -6 M 108 82 v 6 h 166 v -6"
      />
      <text class="note" x="38" y="104" text-anchor="middle">length</text>
      <text class="note" x="89" y="104" text-anchor="middle">id</text>
      <text class="note" x="191" y="104" text-anchor="middle">payload</text>
    </template>

    <template v-else-if="props.kind === 'routing'">
      <rect class="node lit" x="6" y="42" width="70" height="28" />
      <text class="label" x="41" y="60" text-anchor="middle">decode</text>
      <g v-for="(target, index) in ROUTES" :key="target.name">
        <path class="wire" :d="route(target.y)" />
        <rect class="node" x="164" :y="target.y - 14" width="110" height="28" />
        <text class="label" x="219" :y="target.y + 4" text-anchor="middle">
          on({{ target.name }})
        </text>
        <circle class="packet" r="3">
          <animateMotion
            :path="route(target.y)"
            dur="3s"
            :begin="`${String(index)}s`"
            repeatCount="indefinite"
            keyPoints="0;1;1"
            keyTimes="0;0.3;1"
            calcMode="linear"
          />
          <animate
            attributeName="opacity"
            values="1;1;0;0"
            keyTimes="0;0.3;0.32;1"
            dur="3s"
            :begin="`${String(index)}s`"
            repeatCount="indefinite"
          />
        </circle>
      </g>
    </template>

    <template v-else>
      <rect class="node lit" x="6" y="42" width="70" height="28" />
      <text class="label" x="41" y="60" text-anchor="middle">accept</text>
      <path class="wire" d="M 76 56 H 104 M 104 22 V 90" />
      <path
        v-for="row in 2"
        :key="row"
        class="wire"
        :d="`M 104 ${String(row === 1 ? 22 : 90)} H 112`"
      />
      <g
        v-for="core in 8"
        :key="core"
        class="core"
        :style="{ '--i': core - 1 }"
      >
        <rect
          :x="112 + ((core - 1) % 4) * 42"
          :y="core <= 4 ? 6 : 74"
          width="34"
          height="32"
        />
        <text
          :x="129 + ((core - 1) % 4) * 42"
          :y="core <= 4 ? 26 : 94"
          text-anchor="middle"
        >
          c{{ core - 1 }}
        </text>
      </g>
      <path class="wire faint" d="M 112 56 H 274" />
      <text class="note" x="193" y="60" text-anchor="middle">
        same handlers
      </text>
    </template>
  </svg>
</template>

<style scoped>
.glyph {
  display: block;
  width: 100%;
  max-width: 300px;
  height: auto;
  overflow: visible;
}

rect {
  fill: var(--nf-surface);
  stroke: var(--nf-edge);
  stroke-width: 1;
}

text {
  fill: var(--nf-dim);
  font-family: var(--vp-font-family-mono);
  font-size: 10px;
}

.byte text {
  font-size: 11px;
}

.byte.head rect {
  stroke: var(--nf-faint);
}

.byte.head text {
  fill: var(--nf-fg);
}

.byte rect {
  animation: scan 3.2s calc(var(--i) * 0.1s) infinite;
}

.brace,
.wire {
  fill: none;
  stroke: var(--nf-edge);
  stroke-width: 1;
}

.wire.faint {
  stroke-dasharray: 2 4;
}

.node.lit {
  stroke: var(--nf-faint);
}

.label {
  fill: var(--nf-muted);
}

.node.lit + .label {
  fill: var(--nf-fg);
}

.note {
  fill: var(--nf-faint);
}

.packet {
  fill: var(--nf-fg);
}

.core rect {
  animation: busy 2.4s calc(var(--i) * 0.3s) infinite;
}

.core text {
  animation: busy-ink 2.4s calc(var(--i) * 0.3s) infinite;
}

.scaling .note {
  paint-order: stroke;
  stroke: var(--nf-surface);
  stroke-width: 6px;
}

@keyframes scan {
  0%,
  12%,
  100% {
    fill: var(--nf-surface);
  }

  4% {
    fill: var(--nf-raised);
    stroke: var(--nf-fg);
  }
}

@keyframes busy {
  0%,
  40%,
  100% {
    fill: var(--nf-surface);
    stroke: var(--nf-edge);
  }

  10% {
    fill: var(--nf-raised);
    stroke: var(--nf-fg);
  }
}

@keyframes busy-ink {
  0%,
  40%,
  100% {
    fill: var(--nf-dim);
  }

  10% {
    fill: var(--nf-fg);
  }
}

@media (prefers-reduced-motion: reduce) {
  .byte rect,
  .core rect,
  .core text {
    animation: none;
  }

  .packet {
    display: none;
  }
}
</style>
