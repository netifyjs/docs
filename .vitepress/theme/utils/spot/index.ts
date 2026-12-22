import { nextTick, onBeforeUnmount, onMounted, ref, type Ref } from 'vue'

import { type Box } from '../../types/box/index.ts'

/**
 * Finds the element holding the items
 */
type Container = () => HTMLElement | null

/**
 * Tracks where the picked item sits in a list
 * @class
 */
export class Spot {
  /**
   * The picked item's box, or null
   */
  public readonly box: Ref<Box | null>

  /**
   * Looks up the list
   */
  private readonly container: Container

  /**
   * Matches the picked item
   */
  private readonly selector: string

  /**
   * Spots changes in the list's size, or null
   */
  private observer: ResizeObserver | null

  /**
   * @param container looks up the list
   * @param selector matches the picked item
   */
  private constructor(container: Container, selector: string) {
    this.box = ref<Box | null>(null)
    this.container = container
    this.selector = selector
    this.observer = null
  }

  /**
   * Follows the picked item for as long as the component lives
   * @param container looks up the list
   * @param selector matches the picked item
   */
  public static follow(container: Container, selector: string): Spot {
    const spot = new Spot(container, selector)

    onMounted((): void => {
      spot.start()
    })
    onBeforeUnmount((): void => {
      spot.observer?.disconnect()
    })

    return spot
  }

  /**
   * Measures again after the next render
   */
  public async refresh(): Promise<void> {
    await nextTick()
    this.measure()
  }

  /**
   * Takes the first measurement and watches for resizes
   */
  private start(): void {
    const container = this.container()
    if (container === null) return

    this.measure()
    this.observer = new ResizeObserver((): void => {
      this.measure()
    })
    this.observer.observe(container)
  }

  /**
   * Reads the picked item's box
   */
  private measure(): void {
    const container = this.container()
    const item = container?.querySelector<HTMLElement>(this.selector) ?? null
    if (container === null || item === null || item.offsetParent === null) {
      this.box.value = null
      return
    }

    const outer = container.getBoundingClientRect()
    const inner = item.getBoundingClientRect()
    this.box.value = {
      x: inner.left - outer.left - container.clientLeft,
      y: inner.top - outer.top - container.clientTop,
      width: inner.width,
      height: inner.height,
    }
  }
}
