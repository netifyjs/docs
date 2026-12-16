import { readdir } from 'node:fs/promises'
import { join } from 'node:path'

/**
 * Takes Twoslash setup out of the llms text, Markdown copies and search index
 * @class
 */
export class HiddenSetup {
  /**
   * A Twoslash code block with its fence, label and body
   */
  private static readonly block: RegExp =
    /^(```\w+) twoslash(.*)\n([\s\S]*?)^```$/gm

  /**
   * Line that ends the hidden setup
   */
  private static readonly cut: string = '// ---cut---\n'

  /**
   * Drops the setup above each cut and the twoslash tag
   * @param text a page or llms-full.txt
   */
  public static strip(text: string): string {
    return text.replace(
      HiddenSetup.block,
      (_match: string, fence: string, label: string, body: string): string => {
        const at = body.indexOf(HiddenSetup.cut)
        const shown = at === -1 ? body : body.slice(at + HiddenSetup.cut.length)
        return `${fence}${label}\n${shown}\`\`\``
      },
    )
  }

  /**
   * Cleans every Markdown and llms text file in the build
   * @param folder the build output
   */
  public static async clean(folder: string): Promise<void> {
    const entries = await readdir(folder, { recursive: true })
    const files = entries.filter(
      (entry: string): boolean =>
        entry.endsWith('.md') || /^llms.*\.txt$/.test(entry),
    )

    await Promise.all(
      files.map(async (entry: string): Promise<void> => {
        const path = join(folder, entry)
        const text = await Bun.file(path).text()
        const cleaned = HiddenSetup.strip(text)
        if (cleaned !== text) await Bun.write(path, cleaned)
      }),
    )
  }
}
