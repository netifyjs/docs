import chatClient from '../../../../samples/chat/client.ts?raw'
import chatServer from '../../../../samples/chat/server.ts?raw'
import gameClient from '../../../../samples/game/client.ts?raw'
import gameServer from '../../../../samples/game/server.ts?raw'
import homeServer from '../../../../samples/home/server.ts?raw'
import roomsClient from '../../../../samples/rooms/client.ts?raw'
import roomsServer from '../../../../samples/rooms/server.ts?raw'

import { type Exercise, type Station } from '#theme/types/exercise/index'

/**
 * Two players in the same room
 */
const PLAYERS: readonly Station[] = [
  { args: ['server.ts'], preview: '' },
  { args: ['client.ts', 'ben', 'lobby'], preview: '' },
  { args: ['client.ts', 'megan', 'lobby'], preview: '' },
]

/**
 * Everything the site can run, by name
 */
export const EXERCISES: Readonly<Record<string, Exercise>> = {
  home: {
    scripts: [
      { name: 'server.ts', code: homeServer },
      { name: 'client.ts', code: chatClient },
    ],
    stations: [
      { args: ['server.ts'], preview: 'Chat room on port 9000' },
      {
        args: ['client.ts'],
        preview:
          'guest1 joined\nguest2 joined\nguest2: anyone on?\nyeah, one sec',
      },
      {
        args: ['client.ts'],
        preview: 'guest2 joined\nanyone on?\nguest1: yeah, one sec',
      },
    ],
  },
  chat: {
    scripts: [
      { name: 'server.ts', code: chatServer },
      { name: 'client.ts', code: chatClient },
    ],
    stations: [
      { args: ['server.ts'], preview: '' },
      { args: ['client.ts'], preview: '' },
      { args: ['client.ts'], preview: '' },
    ],
  },
  rooms: {
    scripts: [
      { name: 'server.ts', code: roomsServer },
      { name: 'client.ts', code: roomsClient },
    ],
    stations: PLAYERS,
  },
  game: {
    scripts: [
      { name: 'server.ts', code: gameServer },
      { name: 'client.ts', code: gameClient },
    ],
    stations: PLAYERS,
  },
}
