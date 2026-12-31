<script lang="ts" setup>
import {
  defaultKeymap,
  history,
  historyKeymap,
  indentWithTab,
} from '@codemirror/commands'
import { javascript } from '@codemirror/lang-javascript'
import {
  bracketMatching,
  HighlightStyle,
  indentOnInput,
  syntaxHighlighting,
} from '@codemirror/language'
import { EditorView, keymap, type ViewUpdate } from '@codemirror/view'
import { tags } from '@lezer/highlight'
import { onBeforeUnmount, onMounted, ref } from 'vue'

/**
 * One file to edit
 */
type EditorProps = {
  /**
   * File name
   */
  readonly name: string
  /**
   * Code to start with
   */
  readonly code: string
}

/**
 * Settings from the parent
 */
const props = defineProps<EditorProps>()

const emit = defineEmits<{
  /**
   * The code changed
   */
  (event: 'change', code: string): void
  /**
   * Ctrl or Cmd with Enter
   */
  (event: 'run'): void
}>()

/**
 * The same colours as the code blocks
 */
const COLOURS = HighlightStyle.define([
  {
    tag: [tags.keyword, tags.modifier, tags.operatorKeyword],
    color: 'var(--nf-code-accent)',
  },
  {
    tag: [
      tags.typeName,
      tags.className,
      tags.number,
      tags.bool,
      tags.null,
      tags.function(tags.variableName),
      tags.function(tags.propertyName),
    ],
    color: 'var(--nf-code-name)',
  },
  {
    tag: [tags.string, tags.special(tags.string), tags.regexp],
    color: 'var(--nf-code-string)',
  },
  { tag: tags.comment, color: 'var(--nf-code-comment)' },
  {
    tag: [tags.punctuation, tags.bracket, tags.operator],
    color: 'var(--nf-code-punctuation)',
  },
])

/**
 * Where the editor goes
 */
const host = ref<HTMLElement | null>(null)

/**
 * The editor, or null
 */
let view: EditorView | null = null

onMounted((): void => {
  if (host.value === null) return

  view = new EditorView({
    parent: host.value,
    doc: props.code,
    extensions: [
      history(),
      indentOnInput(),
      bracketMatching(),
      javascript({ typescript: true }),
      syntaxHighlighting(COLOURS),
      keymap.of([
        {
          key: 'Mod-Enter',
          run: (): boolean => {
            emit('run')
            return true
          },
        },
        indentWithTab,
        ...defaultKeymap,
        ...historyKeymap,
      ]),
      EditorView.contentAttributes.of({ 'aria-label': props.name }),
      EditorView.updateListener.of((update: ViewUpdate): void => {
        if (update.docChanged) emit('change', update.state.doc.toString())
      }),
    ],
  })
})

onBeforeUnmount((): void => {
  view?.destroy()
})
</script>

<template>
  <div ref="host" class="editor" />
</template>

<style scoped>
.editor {
  height: 100%;
}

.editor :deep(.cm-editor) {
  height: 100%;
  outline: none;
  color: var(--nf-code-text);
}

.editor :deep(.cm-scroller) {
  padding: 20px 0;
  font-family: var(--vp-font-family-mono);
  font-size: 13px;
  line-height: 1.75;
}

.editor :deep(.cm-content) {
  padding: 0;
  caret-color: var(--nf-fg);
}

.editor :deep(.cm-line) {
  padding: 0 var(--gutter, 20px);
}

.editor :deep(.cm-matchingBracket) {
  background: var(--nf-chip);
  outline: 1px solid var(--nf-edge);
}
</style>
