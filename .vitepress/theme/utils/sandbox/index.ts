import { type WebContainer, type WebContainerProcess } from '@webcontainer/api'
import stripAnsi from 'strip-ansi'

import sockets from '../../../../samples/sandbox/sockets.js?raw'

import { type Script, type Station } from '#theme/types/exercise/index'

/**
 * What a run reports back
 */
export type SandboxEvents = {
  /**
   * A step started
   * @param step what it's doing
   */
  readonly onStep: (step: string) => void

  /**
   * A terminal printed something
   * @param index place of the terminal
   * @param text what it printed
   */
  readonly onPrint: (index: number, text: string) => void

  /**
   * The server went away by itself
   */
  readonly onEnd: () => void
}

/**
 * Runs samples on Node.js inside the browser tab
 * @class
 */
export class Sandbox {
  /**
   * Port every sample listens on
   */
  private static readonly port: number = 9000

  /**
   * The one for this tab, or null
   */
  private static shared: Promise<Sandbox> | null = null

  /**
   * Node.js in the tab
   */
  private readonly container: WebContainer

  /**
   * Programs of the current run
   */
  private processes: WebContainerProcess[]

  /**
   * Keyboards of the current run
   */
  private keyboards: WritableStreamDefaultWriter<string>[]

  /**
   * @param container Node.js in the tab
   */
  private constructor(container: WebContainer) {
    this.container = container
    this.processes = []
    this.keyboards = []
  }

  /**
   * Whether this browser can run it
   */
  public static get isSupported(): boolean {
    return globalThis.crossOriginIsolated
  }

  /**
   * Starts it, or hands back the one that's up
   * @param events what a run reports back
   */
  public static async open(events: SandboxEvents): Promise<Sandbox> {
    Sandbox.shared ??= Sandbox.boot(events)

    try {
      return await Sandbox.shared
    } catch (error) {
      Sandbox.shared = null
      throw error
    }
  }

  /**
   * Starts Node.js and installs Netify
   * @param events what a run reports back
   */
  private static async boot(events: SandboxEvents): Promise<Sandbox> {
    events.onStep('Starting Node.js')

    const { WebContainer } = await import('@webcontainer/api')
    const container = await WebContainer.boot({ coep: 'require-corp' })
    const manifest = {
      type: 'module',
      dependencies: { '@netifyjs/netify': 'latest' },
    }

    events.onStep('Installing Netify')
    await container.fs.writeFile('package.json', JSON.stringify(manifest))
    await container.fs.writeFile('sockets.js', sockets)

    const install = await container.spawn('npm', ['install', '--no-audit'])
    if ((await install.exit) !== 0) {
      container.teardown()
      throw new Error('Netify could not be installed')
    }

    return new Sandbox(container)
  }

  /**
   * Runs a server, then its clients
   * @param scripts files to write
   * @param stations terminals to open, the server first
   * @param events what a run reports back
   */
  public async run(
    scripts: readonly Script[],
    stations: readonly Station[],
    events: SandboxEvents,
  ): Promise<void> {
    await this.stop()
    for (const script of scripts) {
      await this.container.fs.writeFile(script.name, script.code)
    }

    const [first, ...others] = stations
    if (first === undefined) return

    events.onStep('Starting the server')

    const isUp = this.listening()
    const server = await this.spawn(first, 0, events)
    const ended = server.exit.then((): boolean => false)
    void ended.then((): Promise<void> => this.abandon(server, events))
    if (!(await Promise.race([isUp, ended]))) return

    events.onStep('Connecting the clients')
    for (const [index, station] of others.entries()) {
      if (!this.processes.includes(server)) return

      const { promise, resolve } = Promise.withResolvers<void>()
      const listener: SandboxEvents = {
        ...events,
        onPrint: (place: number, text: string): void => {
          events.onPrint(place, text)
          resolve()
        },
      }
      const client = await this.spawn(station, index + 1, listener)
      await Promise.race([promise, client.exit])
    }
  }

  /**
   * Types a line into a terminal
   * @param index place of the terminal
   * @param line what to type
   */
  public async say(index: number, line: string): Promise<void> {
    await this.keyboards[index]?.write(`${line}\n`)
  }

  /**
   * Ends the current run
   */
  public async stop(): Promise<void> {
    const processes = this.processes
    this.processes = []
    this.keyboards = []

    for (const process of processes) {
      process.kill()
    }

    await Promise.all(
      processes.map((process: WebContainerProcess): Promise<number> => {
        return process.exit
      }),
    )
  }

  /**
   * Ends the clients of a server that went away by itself
   * @param server the server
   * @param events what a run reports back
   */
  private async abandon(
    server: WebContainerProcess,
    events: SandboxEvents,
  ): Promise<void> {
    if (!this.processes.includes(server)) return

    await this.stop()
    events.onEnd()
  }

  /**
   * Settles once the server takes connections
   */
  private listening(): Promise<boolean> {
    return new Promise<boolean>((resolve: (isUp: boolean) => void): void => {
      const forget = this.container.on(
        'port',
        (port: number, type: 'open' | 'close'): void => {
          if (port !== Sandbox.port || type !== 'open') return

          forget()
          resolve(true)
        },
      )
    })
  }

  /**
   * Starts one program
   * @param station its terminal
   * @param index place of the terminal
   * @param events what a run reports back
   */
  private async spawn(
    station: Station,
    index: number,
    events: SandboxEvents,
  ): Promise<WebContainerProcess> {
    const process = await this.container.spawn('node', [
      '--import',
      './sockets.js',
      ...station.args,
    ])

    this.processes.push(process)
    this.keyboards[index] = process.input.getWriter()

    void process.output.pipeTo(
      new WritableStream<string>({
        /**
         * Passes on what it printed
         * @param text the text
         */
        write(text: string): void {
          events.onPrint(index, stripAnsi(text).replaceAll('\r', ''))
        },
      }),
    )

    return process
  }
}
