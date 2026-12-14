/**
 * One figure in the strip under the hero
 */
export type HeadlineStat = {
  /**
   * The number, like 2.2×
   */
  readonly value: string
  /**
   * Small unit after it, or empty
   */
  readonly unit: string
  /**
   * What it measures
   */
  readonly text: string
}
