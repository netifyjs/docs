import { useElementVisibility, usePreferredReducedMotion } from '@vueuse/core'
import { onBeforeUnmount, onMounted, type Ref, watch } from 'vue'

/**
 * A running order of movements
 */
export type Timeline = ReturnType<(typeof import('gsap'))['gsap']['timeline']>

/**
 * Finds parts of a drawing by class
 */
export type Parts = (selector: string) => readonly SVGElement[]

/**
 * Adds a drawing's movements to its timeline
 */
type Score = (timeline: Timeline, parts: Parts) => void

/**
 * Repeats a drawing's movements while it's on screen
 * @class
 */
export class Loop {
  /**
   * The drawing
   */
  private readonly root: Ref<SVGSVGElement | null>

  /**
   * Adds the movements
   */
  private readonly score: Score

  /**
   * The running order, or null
   */
  private timeline: Timeline | null

  /**
   * @param root the drawing
   * @param score adds the movements
   */
  private constructor(root: Ref<SVGSVGElement | null>, score: Score) {
    this.root = root
    this.score = score
    this.timeline = null
  }

  /**
   * Plays for as long as the component lives
   * @param root the drawing
   * @param score adds the movements
   */
  public static play(root: Ref<SVGSVGElement | null>, score: Score): void {
    const loop = new Loop(root, score)
    const visible = useElementVisibility(root)
    const movement = usePreferredReducedMotion()

    onMounted(async (): Promise<void> => {
      if (movement.value === 'reduce') return

      await loop.load()
      loop.timeline?.paused(!visible.value)
    })
    watch(visible, (now: boolean): void => {
      loop.timeline?.paused(!now)
    })
    onBeforeUnmount((): void => {
      loop.timeline?.kill()
    })
  }

  /**
   * Fetches the engine and writes the running order
   */
  private async load(): Promise<void> {
    const { gsap } = await import('gsap')
    const root = this.root.value
    if (root === null) return

    gsap.config({ nullTargetWarn: false })
    const timeline = gsap.timeline({ paused: true, repeat: -1 })
    this.score(timeline, (selector: string): readonly SVGElement[] =>
      Array.from(root.querySelectorAll<SVGElement>(selector)),
    )
    this.timeline = timeline
  }
}
