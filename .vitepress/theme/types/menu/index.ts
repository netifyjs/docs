/**
 * A page in a menu
 */
export type MenuLink = {
  /**
   * What it says
   */
  readonly text: string

  /**
   * Where it goes
   */
  readonly link: string

  /**
   * Small print under it
   */
  readonly hint?: string
}

/**
 * A titled list of pages
 */
export type MenuColumn = {
  /**
   * Its heading
   */
  readonly text: string

  /**
   * The pages in it
   */
  readonly items: MenuLink[]
}

/**
 * A section along the top with a menu under it
 */
export type Menu = {
  /**
   * What it says in the bar
   */
  readonly text: string

  /**
   * Pages that light it up
   */
  readonly activeMatch: string

  /**
   * Columns, left to right
   */
  readonly items: MenuColumn[]
}
