import { type Faces } from '../../types/faces/index.ts'

/**
 * Turns plan coordinates into an isometric view
 * @class
 */
export class Isometric {
  /**
   * Cosine of thirty degrees
   */
  private static readonly SLANT = 0.866

  /**
   * A point on screen, ready for SVG points
   * @param x along the right edge
   * @param y along the left edge
   * @param z height off the floor
   */
  public static point(x: number, y: number, z: number): string {
    const [left, top] = Isometric.project(x, y, z)
    return `${left.toFixed(2)},${top.toFixed(2)}`
  }

  /**
   * Faces of a square slab
   * @param x plan corner along the right edge
   * @param y plan corner along the left edge
   * @param side plan width
   * @param base height of its floor
   * @param thick how tall it is
   */
  public static box(
    x: number,
    y: number,
    side: number,
    base: number,
    thick: number,
  ): Faces {
    const right = x + side
    const left = y + side
    const lid = base + thick

    return {
      top: Isometric.polygon([
        [x, y, lid],
        [right, y, lid],
        [right, left, lid],
        [x, left, lid],
      ]),
      left: Isometric.polygon([
        [x, left, lid],
        [right, left, lid],
        [right, left, base],
        [x, left, base],
      ]),
      right: Isometric.polygon([
        [right, y, lid],
        [right, left, lid],
        [right, left, base],
        [right, y, base],
      ]),
    }
  }

  /**
   * Transform for artwork flat on a lid
   * @param corner plan point the artwork starts at
   * @param height height of the lid
   * @param scale plan units per artwork unit
   */
  public static lid(corner: number, height: number, scale: number): string {
    const [left, top] = Isometric.project(corner, corner, height)
    const across = Isometric.SLANT * scale
    const down = 0.5 * scale

    return `matrix(${String(across)} ${String(down)} ${String(-across)} ${String(down)} ${String(left)} ${String(top)})`
  }

  /**
   * Screen x and y for a plan point
   * @param x along the right edge
   * @param y along the left edge
   * @param z height off the floor
   */
  public static project(
    x: number,
    y: number,
    z: number,
  ): readonly [number, number] {
    return [(x - y) * Isometric.SLANT, (x + y) * 0.5 - z]
  }

  /**
   * SVG points for a run of plan corners
   * @param corners each corner as x, y and z
   */
  private static polygon(
    corners: readonly (readonly [number, number, number])[],
  ): string {
    return corners
      .map(([x, y, z]: readonly [number, number, number]): string =>
        Isometric.point(x, y, z),
      )
      .join(' ')
  }
}
