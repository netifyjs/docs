import { onBeforeUnmount, onMounted, type Ref } from 'vue'

/**
 * Shuts menus on Escape or a press elsewhere
 * @class
 */
export class Dismiss {
  /**
   * The button and its menu
   */
  private readonly root: Ref<HTMLElement | null>

  /**
   * Whether the menu is showing
   */
  private readonly open: Ref<boolean>

  /**
   * @param root the button and its menu
   * @param open whether the menu is showing
   */
  private constructor(root: Ref<HTMLElement | null>, open: Ref<boolean>) {
    this.root = root
    this.open = open
  }

  /**
   * Watches for as long as the component is up
   * @param root the button and its menu
   * @param open whether the menu is showing
   */
  public static use(root: Ref<HTMLElement | null>, open: Ref<boolean>): void {
    const dismiss = new Dismiss(root, open)
    const press = (event: PointerEvent): void => {
      dismiss.press(event)
    }

    const key = (event: KeyboardEvent): void => {
      dismiss.key(event)
    }

    onMounted((): void => {
      document.addEventListener('pointerdown', press)
      document.addEventListener('keydown', key)
    })

    onBeforeUnmount((): void => {
      document.removeEventListener('pointerdown', press)
      document.removeEventListener('keydown', key)
    })
  }

  /**
   * Shuts it on a press elsewhere
   * @param event the pointer press
   */
  private press(event: PointerEvent): void {
    if (!(event.target instanceof Node)) return
    if (this.root.value?.contains(event.target) === true) return
    this.open.value = false
  }

  /**
   * Shuts it on Escape and goes back to the button
   * @param event the key press
   */
  private key(event: KeyboardEvent): void {
    if (event.key !== 'Escape' || !this.open.value) return
    if (this.root.value?.contains(document.activeElement) === true) {
      this.root.value.querySelector<HTMLElement>('button')?.focus()
    }

    this.open.value = false
  }
}
