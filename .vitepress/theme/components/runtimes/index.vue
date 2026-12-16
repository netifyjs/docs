<script lang="ts" setup>
import { withBase } from 'vitepress'

/**
 * Where Netify code can run
 */
type Runtime = {
  /**
   * Its name
   */
  readonly name: string

  /**
   * Version and how it connects
   */
  readonly detail: string

  /**
   * Page that covers it
   */
  readonly link: string

  /**
   * Which mark to draw
   */
  readonly mark: 'bun' | 'node' | 'browser'
}

/**
 * The runtimes, servers first
 */
const RUNTIMES: readonly Runtime[] = [
  {
    name: 'Bun',
    detail: '1.4.0 or later · native sockets',
    link: '/guide/installation',
    mark: 'bun',
  },
  {
    name: 'Node.js',
    detail: '22.15.0 or later',
    link: '/guide/installation',
    mark: 'node',
  },
  {
    name: 'Browser client',
    detail: '@netifyjs/protocol · WebSocket',
    link: '/protocols/browser',
    mark: 'browser',
  },
]
</script>

<template>
  <section class="runtimes">
    <header class="head">
      <div>
        <p class="label">Runs on</p>
        <h2 class="title">Bun or Node.js, with the same code</h2>
      </div>
      <p class="text">
        Pick your runtime on the server. Browsers connect through the protocol
        package over WebSocket.
      </p>
    </header>

    <div class="row">
      <a
        v-for="runtime in RUNTIMES"
        :key="runtime.name"
        class="cell"
        :href="withBase(runtime.link)"
      >
        <svg
          v-if="runtime.mark === 'bun'"
          class="mark"
          viewBox="0 0 24 24"
          fill="currentColor"
          role="img"
          aria-label="Bun logo"
        >
          <path
            d="M12 22.596c6.628 0 12-4.338 12-9.688 0-3.318-2.057-6.248-5.219-7.986-1.286-.715-2.297-1.357-3.139-1.89C14.058 2.025 13.08 1.404 12 1.404c-1.097 0-2.334.785-3.966 1.821a49.92 49.92 0 0 1-2.816 1.697C2.057 6.66 0 9.59 0 12.908c0 5.35 5.372 9.687 12 9.687v.001ZM10.599 4.715c.334-.759.503-1.58.498-2.409 0-.145.202-.187.23-.029.658 2.783-.902 4.162-2.057 4.624-.124.048-.199-.121-.103-.209a5.763 5.763 0 0 0 1.432-1.977Zm2.058-.102a5.82 5.82 0 0 0-.782-2.306v-.016c-.069-.123.086-.263.185-.172 1.962 2.111 1.307 4.067.556 5.051-.082.103-.23-.003-.189-.126a5.85 5.85 0 0 0 .23-2.431Zm1.776-.561a5.727 5.727 0 0 0-1.612-1.806v-.014c-.112-.085-.024-.274.114-.218 2.595 1.087 2.774 3.18 2.459 4.407a.116.116 0 0 1-.049.071.11.11 0 0 1-.153-.026.122.122 0 0 1-.022-.083 5.891 5.891 0 0 0-.737-2.331Zm-5.087.561c-.617.546-1.282.76-2.063 1-.117 0-.195-.078-.156-.181 1.752-.909 2.376-1.649 2.999-2.778 0 0 .155-.118.188.085 0 .304-.349 1.329-.968 1.874Zm4.945 11.237a2.957 2.957 0 0 1-.937 1.553c-.346.346-.8.565-1.286.62a2.178 2.178 0 0 1-1.327-.62 2.955 2.955 0 0 1-.925-1.553.244.244 0 0 1 .064-.198.234.234 0 0 1 .193-.069h3.965a.226.226 0 0 1 .19.07c.05.053.073.125.063.197Zm-5.458-2.176a1.862 1.862 0 0 1-2.384-.245 1.98 1.98 0 0 1-.233-2.447c.207-.319.503-.566.848-.713a1.84 1.84 0 0 1 1.092-.11c.366.075.703.261.967.531a1.98 1.98 0 0 1 .408 2.114 1.931 1.931 0 0 1-.698.869v.001Zm8.495.005a1.86 1.86 0 0 1-2.381-.253 1.964 1.964 0 0 1-.547-1.366c0-.384.11-.76.32-1.079.207-.319.503-.567.849-.713a1.844 1.844 0 0 1 1.093-.108c.367.076.704.262.968.534a1.98 1.98 0 0 1 .4 2.117 1.932 1.932 0 0 1-.702.868Z"
          />
        </svg>
        <svg
          v-else-if="runtime.mark === 'node'"
          class="mark"
          viewBox="0 0 24 24"
          fill="currentColor"
          role="img"
          aria-label="Node.js logo"
        >
          <path
            d="M11.998,24c-0.321,0-0.641-0.084-0.922-0.247l-2.936-1.737c-0.438-0.245-0.224-0.332-0.08-0.383 c0.585-0.203,0.703-0.25,1.328-0.604c0.065-0.037,0.151-0.023,0.218,0.017l2.256,1.339c0.082,0.045,0.197,0.045,0.272,0l8.795-5.076 c0.082-0.047,0.134-0.141,0.134-0.238V6.921c0-0.099-0.053-0.192-0.137-0.242l-8.791-5.072c-0.081-0.047-0.189-0.047-0.271,0 L3.075,6.68C2.99,6.729,2.936,6.825,2.936,6.921v10.15c0,0.097,0.054,0.189,0.139,0.235l2.409,1.392 c1.307,0.654,2.108-0.116,2.108-0.89V7.787c0-0.142,0.114-0.253,0.256-0.253h1.115c0.139,0,0.255,0.112,0.255,0.253v10.021 c0,1.745-0.95,2.745-2.604,2.745c-0.508,0-0.909,0-2.026-0.551L2.28,18.675c-0.57-0.329-0.922-0.945-0.922-1.604V6.921 c0-0.659,0.353-1.275,0.922-1.603l8.795-5.082c0.557-0.315,1.296-0.315,1.848,0l8.794,5.082c0.57,0.329,0.924,0.944,0.924,1.603 v10.15c0,0.659-0.354,1.273-0.924,1.604l-8.794,5.078C12.643,23.916,12.324,24,11.998,24z M19.099,13.993 c0-1.9-1.284-2.406-3.987-2.763c-2.731-0.361-3.009-0.548-3.009-1.187c0-0.528,0.235-1.233,2.258-1.233 c1.807,0,2.473,0.389,2.747,1.607c0.024,0.115,0.129,0.199,0.247,0.199h1.141c0.071,0,0.138-0.031,0.186-0.081 c0.048-0.054,0.074-0.123,0.067-0.196c-0.177-2.098-1.571-3.076-4.388-3.076c-2.508,0-4.004,1.058-4.004,2.833 c0,1.925,1.488,2.457,3.895,2.695c2.88,0.282,3.103,0.703,3.103,1.269c0,0.983-0.789,1.402-2.642,1.402 c-2.327,0-2.839-0.584-3.011-1.742c-0.02-0.124-0.126-0.215-0.253-0.215h-1.137c-0.141,0-0.254,0.112-0.254,0.253 c0,1.482,0.806,3.248,4.655,3.248C17.501,17.007,19.099,15.91,19.099,13.993z"
          />
        </svg>
        <svg
          v-else
          class="mark"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.6"
          aria-hidden="true"
        >
          <rect x="2.5" y="4" width="19" height="16" rx="1" />
          <path d="M2.5 8.5h19M6 6.25h.01M8.5 6.25h.01" />
        </svg>
        <span class="words">
          <span class="name">{{ runtime.name }}</span>
          <span class="detail">{{ runtime.detail }}</span>
        </span>
      </a>
    </div>
  </section>
</template>

<style scoped>
.head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 20px 48px;
}

.label {
  margin: 0;
  color: var(--nf-faint);
  font-family: var(--vp-font-family-mono);
  font-size: 12px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

.label::before {
  margin-right: 12px;
  padding: 3px 6px;
  border: 1px solid var(--nf-edge);
  color: var(--nf-fg);
  content: counter(section, decimal-leading-zero);
  letter-spacing: 0.04em;
}

.title {
  margin: 18px 0 0;
  color: var(--nf-fg);
  font-size: 32px;
  font-weight: 500;
  line-height: 1.15;
  letter-spacing: -0.031em;
}

.text {
  max-width: 400px;
  margin: 0;
  color: var(--nf-muted);
  font-size: 15px;
  line-height: 1.6;
}

.row {
  display: flex;
  flex-wrap: wrap;
  margin-top: 40px;
  border-top: 1px solid var(--nf-line-strong);
  border-bottom: 1px solid var(--nf-line-strong);
}

.cell {
  display: flex;
  min-width: 0;
  flex: 1 1 260px;
  align-items: center;
  gap: 18px;
  padding: 28px 32px;
  box-shadow: 1px 0 0 var(--nf-line-strong);
  color: var(--nf-fg);
  text-decoration: none;
  transition: background-color 0.15s;
}

.cell:hover {
  background: var(--nf-raised);
}

.mark {
  width: 36px;
  height: 36px;
  flex: none;
}

.words {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.name {
  font-size: 18px;
  font-weight: 500;
}

.detail {
  color: var(--nf-faint);
  font-family: var(--vp-font-family-mono);
  font-size: 12px;
}

@media (max-width: 640px) {
  .title {
    font-size: 28px;
  }

  .cell {
    padding: 24px 20px;
    box-shadow: 0 1px 0 var(--nf-line-strong);
  }
}
</style>
