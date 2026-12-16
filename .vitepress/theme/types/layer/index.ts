import { type Faces } from '../faces/index.ts'

/**
 * One slab in the hero's stack
 */
export type Layer = {
  /**
   * Path the note names it by
   */
  readonly label: string
  /**
   * What a read looks like by this point
   */
  readonly detail: string
  /**
   * Its faces on screen
   */
  readonly faces: Faces
  /**
   * Screen point the note's line starts from
   */
  readonly edge: readonly [number, number]
}
