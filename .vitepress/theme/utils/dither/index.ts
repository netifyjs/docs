import { type Circle } from '../../types/circle/index.ts'

/**
 * Draws a ring out of square dots, like the one on the share image
 * @class
 */
export class Dither {
  /**
   * Page pixels between dots
   */
  private static readonly pitch: number = 3

  /**
   * Width of a dot in page pixels
   */
  private static readonly dot: number = 2

  /**
   * Share of cells near the ring holding a stray dot
   */
  private static readonly strays: number = 0.0011

  /**
   * Order the dots fill in, four by four
   */
  private static readonly order: readonly number[] = [
    0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5,
  ]

  /**
   * Fills the canvas
   * @param canvas where to draw
   * @param circle where the ring goes
   */
  public static paint(canvas: HTMLCanvasElement, circle: Circle): void {
    const context = canvas.getContext('2d')
    if (context === null) return

    const density = window.devicePixelRatio
    canvas.width = Math.round(canvas.clientWidth * density)
    canvas.height = Math.round(canvas.clientHeight * density)
    context.fillStyle = '#fff'

    const pitch = Math.max(1, Math.round(Dither.pitch * density))
    const dot = Math.max(1, Math.round(Dither.dot * density))
    const columns = Math.ceil(canvas.width / pitch)
    const rows = Math.ceil(canvas.height / pitch)
    for (let row = 0; row < rows; row += 1) {
      for (let column = 0; column < columns; column += 1) {
        const x = (column * pitch) / density
        const y = (row * pitch) / density
        const place = (row % 4) * 4 + (column % 4)
        const limit = ((Dither.order[place] ?? 0) + 0.5) / 16
        const distance = Dither.distance(x, y, circle)
        const stray =
          distance < 2.4 && Dither.scatter(column, row) < Dither.strays
        if (!stray && Dither.light(distance) < limit) continue

        context.fillRect(column * pitch, row * pitch, dot, dot)
      }
    }
  }

  /**
   * How far a point is from the ring, in spreads
   * @param x distance from the left
   * @param y distance from the top
   * @param circle where the ring is
   */
  private static distance(x: number, y: number, circle: Circle): number {
    const reach = Math.hypot(x - circle.x, y - circle.y)
    return Math.abs(reach - circle.radius) / circle.spread
  }

  /**
   * How bright the ring is, from 0 to 1
   * @param distance spreads away from it
   */
  private static light(distance: number): number {
    return (
      0.78 * Math.exp(-((distance * 2.6) ** 2)) +
      0.28 * Math.exp(-(distance ** 2))
    )
  }

  /**
   * A steady pick between 0 and 1
   * @param column which column
   * @param row which row
   */
  private static scatter(column: number, row: number): number {
    const mixed = Math.imul(column * 374761393 + row * 668265263, 1274126177)
    const value = Math.imul(mixed ^ (mixed >>> 13), 1103515245)
    return ((value ^ (value >>> 16)) >>> 0) / 4294967296
  }
}
