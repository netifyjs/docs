/**
 * Corner points of the three faces you can see on a box
 */
export type Faces = {
  /**
   * Lid, facing up
   */
  readonly top: string
  /**
   * Side facing down and left
   */
  readonly left: string
  /**
   * Side facing down and right
   */
  readonly right: string
}
