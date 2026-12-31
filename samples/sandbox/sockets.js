import { Socket } from 'node:net'

const { write } = Socket.prototype

/**
 * Gives each write its own memory, which WebContainers takes away afterwards
 * @param {unknown} chunk what to send
 * @param {unknown[]} rest encoding and callback
 */
Socket.prototype.write = function (chunk, ...rest) {
  const isShared = chunk instanceof Uint8Array
  return write.call(this, isShared ? new Uint8Array(chunk) : chunk, ...rest)
}
