import { type MarkdownRenderer } from 'vitepress'

/**
 * A rule run over the whole token stream
 */
type CoreRule = Parameters<MarkdownRenderer['core']['ruler']['push']>[1]

/**
 * The parser's state for a page
 */
type CoreState = Parameters<CoreRule>[0]

/**
 * What VitePress keeps about the page being parsed
 */
type PageEnvironment = {
  /**
   * The page's frontmatter, if it has any
   */
  readonly frontmatter?: Readonly<Record<string, unknown>>
}

/**
 * Adds the reading time row under each page's opening paragraph
 * @class
 */
export class ReadingMeta {
  /**
   * Words read in a minute
   */
  private static readonly speed: number = 230

  /**
   * Parts of the source that aren't prose
   */
  private static readonly skipped: RegExp =
    /^---\n[\s\S]*?\n---$|^```[\s\S]*?^```$|<script[\s\S]*?<\/script>/gm

  /**
   * Hooks the rule into the parser
   * @param markdown the Markdown renderer
   */
  public static install(markdown: MarkdownRenderer): void {
    markdown.core.ruler.push('reading_meta', (state: CoreState): void => {
      ReadingMeta.insert(state)
    })
  }

  /**
   * Puts the row after the lead, or after the title
   * @param state the page being parsed
   */
  private static insert(state: CoreState): void {
    const environment = state.env as PageEnvironment
    const layout = environment.frontmatter?.['layout']
    if (layout !== undefined && layout !== 'doc') return

    const tokens = state.tokens
    const heading = tokens.findIndex(
      (token: CoreState['tokens'][number]): boolean =>
        token.type === 'heading_open' && token.tag === 'h1',
    )
    if (heading === -1) return

    const lead = tokens[heading + 3]?.type === 'paragraph_open'
    const row = new state.Token('html_block', '', 0)
    row.content = `<DocMeta :minutes="${String(ReadingMeta.minutes(state.src))}" />\n`
    tokens.splice(heading + (lead ? 6 : 3), 0, row)
  }

  /**
   * Minutes the prose takes to read
   * @param source the page's Markdown
   */
  private static minutes(source: string): number {
    const words = source
      .replace(ReadingMeta.skipped, ' ')
      .split(/\s+/)
      .filter((word: string): boolean => word.length > 0).length
    return Math.max(1, Math.round(words / ReadingMeta.speed))
  }
}
