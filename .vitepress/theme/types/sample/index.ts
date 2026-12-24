/**
 * One example you can pick from a list
 */
export type Sample = {
  /**
   * Slot with its code
   */
  readonly key: string

  /**
   * Its name
   */
  readonly title: string

  /**
   * What the link over the code says
   */
  readonly guide: string

  /**
   * Class or method it's about
   */
  readonly entry: string

  /**
   * File name over the code
   */
  readonly file: string

  /**
   * What it's for
   */
  readonly text: string

  /**
   * The page about it
   */
  readonly link: string
}
