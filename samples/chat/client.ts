import { connect } from 'node:net'
import { createInterface } from 'node:readline'

const socket = connect(9000, '127.0.0.1')

socket.on('data', (data: Buffer): void => {
  process.stdout.write(data)
})

for await (const line of createInterface({ input: process.stdin })) {
  socket.write(`${line}\n`)
}
