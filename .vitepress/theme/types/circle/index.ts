/**
 * Where a ring sits, in page pixels
 */
export type Circle = {
  /**
   * Middle, from the left
   */
  readonly x: number
  /**
   * Middle, from the top
   */
  readonly y: number
  /**
   * Distance to the brightest part
   */
  readonly radius: number
  /**
   * How far the glow spreads
   */
  readonly spread: number
}
