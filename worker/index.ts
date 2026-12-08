import type { Env } from './env'
import { Room } from './room'

export { Room }

const ROOM_SOCKET = /^\/api\/rooms\/([^/]+)\/ws$/

export default {
  fetch(request, env) {
    const roomId = ROOM_SOCKET.exec(new URL(request.url).pathname)?.[1]
    if (roomId === undefined) {
      return new Response('Not found', { status: 404 })
    }
    return env.ROOM.getByName(decodeURIComponent(roomId)).fetch(request)
  },
} satisfies ExportedHandler<Env>
