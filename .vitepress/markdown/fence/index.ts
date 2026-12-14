import { type MarkdownRenderer } from 'vitepress'

/**
 * How Markdown renders a code block
 */
type FenceRule = NonNullable<MarkdownRenderer['renderer']['rules']['fence']>

/**
 * Puts a file name or language in each code block's header
 * @class
 */
export class FenceLabel {
  /**
   * Readable names for the languages in the docs
   */
  private static readonly names: Readonly<Record<string, string>> = {
    ts: 'TypeScript',
    js: 'JavaScript',
    sh: 'Terminal',
    json: 'JSON',
    xml: 'XML',
    html: 'HTML',
    ini: 'INI',
    java: 'Java',
    nginx: 'nginx',
    dockerfile: 'Dockerfile',
    text: 'Text',
  }

  /**
   * The language tag VitePress writes
   */
  private static readonly tag: RegExp = /<span class="lang">[^<]*<\/span>/

  /**
   * A file name in square brackets
   */
  private static readonly title: RegExp = /\[([^\]]+)\]/

  /**
   * Swaps the language tag for a label
   * @param markdown the Markdown renderer
   */
  public static install(markdown: MarkdownRenderer): void {
    const fence = markdown.renderer.rules.fence
    if (fence === undefined) throw new Error('Fence renderer is missing')

    markdown.renderer.rules.fence = (
      ...args: Parameters<FenceRule>
    ): string => {
      const [tokens, index] = args
      const html = fence(...args)
      const label = markdown.utils.escapeHtml(
        FenceLabel.label(tokens[index]?.info ?? ''),
      )
      return html.replace(FenceLabel.tag, `<span class="lang">${label}</span>`)
    }
  }

  /**
   * The file name, or the language's name
   * @param info text after the opening fence
   */
  private static label(info: string): string {
    const title = FenceLabel.title.exec(info)?.[1]
    if (title !== undefined) return title

    const language = info.trim().split(/[\s{[]/)[0] ?? ''
    return FenceLabel.names[language] ?? language
  }
}
