/**
 * Where the floor sits on the canvas
 */
export type Placement = {
  /**
   * Middle of the floor from the left, in pixels
   */
  readonly x: number
  /**
   * Middle of the floor from the top, in pixels
   */
  readonly y: number
  /**
   * Pixels in one plan unit
   */
  readonly scale: number
  /**
   * Canvas width in pixels
   */
  readonly width: number
  /**
   * Canvas height in pixels
   */
  readonly height: number
}

/**
 * Colours of the dots
 */
export type Inks = {
  /**
   * Dots at rest
   */
  readonly still: string
  /**
   * Dots under a ripple
   */
  readonly lit: string
}

/**
 * One dot on the floor
 */
type Dot = {
  /**
   * Plan distance along the first edge
   */
  readonly x: number
  /**
   * Plan distance along the second edge
   */
  readonly y: number
  /**
   * Distance from the middle, in half slabs
   */
  readonly far: number
}

/**
 * Plan distance between dots
 */
const PITCH = 12

/**
 * Half the plan width of a slab
 */
const HALF = 100

/**
 * How far the floor reaches, in half slabs
 */
const REACH = 7

/**
 * Biggest dot, in plan units
 */
const RADIUS = 3

/**
 * Sizes a dot can be
 */
const SIZES = 10

/**
 * Half slabs a ripple covers in a second
 */
const SPEED = 1.15

/**
 * Half slabs a ripple lasts for
 */
const FADE = 3.2

/**
 * Horizontal stretch of the projection
 */
const COS = Math.cos(Math.PI / 6)

/**
 * A dotted floor with square ripples running out from the middle
 * @class
 */
export class Floor {
  /**
   * Dots that land on the canvas
   */
  private dots: readonly Dot[]

  /**
   * Where it sits, or null
   */
  private placement: Placement | null

  /**
   * Times the running ripples set off
   */
  private pulses: readonly number[]

  /**
   * Starts with an empty floor
   */
  public constructor() {
    this.dots = []
    this.placement = null
    this.pulses = []
  }

  /**
   * Lays the dots out again
   * @param placement where it sits now
   */
  public place(placement: Placement): void {
    const count = Math.ceil((REACH * HALF) / PITCH)
    const dots: Dot[] = []

    for (let column = -count; column < count; column += 1) {
      for (let row = -count; row < count; row += 1) {
        const x = (column + 0.5) * PITCH
        const y = (row + 0.5) * PITCH
        if (!Floor.covers(placement, x, y)) continue

        dots.push({ x, y, far: Math.max(Math.abs(x), Math.abs(y)) / HALF })
      }
    }

    this.placement = placement
    this.dots = dots
  }

  /**
   * Sets off a ripple
   * @param seconds time on the clock
   */
  public pulse(seconds: number): void {
    const running = this.pulses.filter(
      (start: number): boolean => (seconds - start) * SPEED < FADE,
    )

    this.pulses = [...running, seconds]
  }

  /**
   * Paints one frame
   * @param context where to paint
   * @param inks colours to use
   * @param density canvas pixels in a page pixel
   * @param seconds time on the clock
   */
  public draw(
    context: CanvasRenderingContext2D,
    inks: Inks,
    density: number,
    seconds: number,
  ): void {
    if (this.placement === null) return

    const { x, y, scale, width, height } = this.placement
    const still = Array.from({ length: SIZES }, (): Path2D => new Path2D())
    const lit = Array.from({ length: SIZES }, (): Path2D => new Path2D())

    for (const dot of this.dots) {
      const ripple = this.ripple(dot.far, seconds)
      const light = Math.min(Floor.glow(dot.far) + ripple, 1)
      const size = Math.floor(light * (SIZES - 1))
      if (size === 0) continue

      const radius = (size / (SIZES - 1)) * RADIUS
      const path = (ripple > 0.12 ? lit : still)[size]
      path?.moveTo(dot.x + radius, dot.y)
      path?.arc(dot.x, dot.y, radius, 0, Math.PI * 2)
    }

    const unit = scale * density
    context.setTransform(density, 0, 0, density, 0, 0)
    context.clearRect(0, 0, width, height)
    context.setTransform(
      COS * unit,
      0.5 * unit,
      -COS * unit,
      0.5 * unit,
      x * density,
      y * density,
    )
    Floor.fill(context, still, inks.still)
    Floor.fill(context, lit, inks.lit)
  }

  /**
   * Whether a dot lands on the canvas
   * @param placement where the floor sits
   * @param x plan distance along the first edge
   * @param y plan distance along the second edge
   */
  private static covers(placement: Placement, x: number, y: number): boolean {
    const left = placement.x + (x - y) * COS * placement.scale
    const top = placement.y + (x + y) * 0.5 * placement.scale

    return (
      left > -PITCH &&
      left < placement.width + PITCH &&
      top > -PITCH &&
      top < placement.height + PITCH
    )
  }

  /**
   * Light a dot gets from the stack
   * @param far distance from the middle
   */
  private static glow(far: number): number {
    return 0.72 * Math.exp(-Math.max(far - 1, 0) / 1.9)
  }

  /**
   * Light a dot gets from passing ripples
   * @param far distance from the middle
   * @param seconds time on the clock
   */
  private ripple(far: number, seconds: number): number {
    let light = 0

    for (const start of this.pulses) {
      const front = 1 + (seconds - start) * SPEED
      const gap = (far - front) / (far > front ? 0.1 : 0.34)
      light += 0.7 * Math.exp(-gap * gap) * Math.max(1 - (front - 1) / FADE, 0)
    }

    return light
  }

  /**
   * Fills every size in one colour
   * @param context where to paint
   * @param paths dots by size
   * @param ink colour to use
   */
  private static fill(
    context: CanvasRenderingContext2D,
    paths: readonly Path2D[],
    ink: string,
  ): void {
    context.fillStyle = ink

    paths.forEach((path: Path2D, size: number): void => {
      context.globalAlpha = 0.14 + (size / SIZES) * 0.7
      context.fill(path)
    })
  }
}
