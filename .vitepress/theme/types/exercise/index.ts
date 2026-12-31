/**
 * A file in the editor
 */
export type Script = {
  /**
   * File name
   */
  readonly name: string

  /**
   * Its code
   */
  readonly code: string
}

/**
 * A terminal next to the editor
 */
export type Station = {
  /**
   * Arguments for Node.js
   */
  readonly args: readonly string[]

  /**
   * What it printed on an earlier run
   */
  readonly preview: string
}

/**
 * Code to run in the browser
 */
export type Exercise = {
  /**
   * Files to show, the server first
   */
  readonly scripts: readonly Script[]

  /**
   * Terminals to open, the server first
   */
  readonly stations: readonly Station[]
}
