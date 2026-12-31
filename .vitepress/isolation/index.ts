import { type ServerResponse } from 'node:http'

import { type Plugin, type ViteDevServer } from 'vite'

/**
 * Lets the live editor run on the dev server
 * @class
 */
export class Isolation {
  /**
   * Same headers as public/_headers
   */
  private static readonly HEADERS: Readonly<Record<string, string>> = {
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Cross-Origin-Embedder-Policy': 'require-corp',
  }

  /**
   * Sends the headers with every dev page
   */
  public static plugin(): Plugin {
    return {
      name: 'isolation',
      configureServer: (server: ViteDevServer): void => {
        server.middlewares.use(
          (
            _request: unknown,
            response: ServerResponse,
            next: () => void,
          ): void => {
            for (const [name, value] of Object.entries(Isolation.HEADERS)) {
              response.setHeader(name, value)
            }

            next()
          },
        )
      },
    }
  }
}
