/**
 * Where an element sits inside its container, in pixels
 */
export type Box = {
  /**
   * Distance from the left edge
   */
  readonly x: number
  /**
   * Distance from the top edge
   */
  readonly y: number
  /**
   * How wide it is
   */
  readonly width: number
  /**
   * How tall it is
   */
  readonly height: number
}
