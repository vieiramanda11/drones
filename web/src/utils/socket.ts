import { io, type Socket } from 'socket.io-client'

const WS_URL = process.env.NEXT_PUBLIC_WS_URL ?? 'http://localhost:8081'

export type SocketAuth = { token?: string | null } | { shareToken: string }

export function connectSocket(auth: SocketAuth): Socket {
  return io(WS_URL, { auth, transports: ['websocket', 'polling'] })
}
