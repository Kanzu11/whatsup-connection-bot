import type { Server as HttpServer } from 'http';
import type { AgentConfig, Contact, Message } from '@prisma/client';
import { Server } from 'socket.io';
import { getAllowedOrigins } from '../config/env';

let io: Server | null = null;

export function initSocket(server: HttpServer): Server {
  const allowedOrigins = getAllowedOrigins();

  io = new Server(server, {
    cors: {
      origin: allowedOrigins,
      methods: ['GET', 'POST', 'PATCH', 'PUT'],
      credentials: true,
    },
    transports: ['websocket', 'polling'],
  });

  io.on('connection', (socket) => {
    console.log(`[socket] Admin client connected: ${socket.id}`);

    socket.on('disconnect', (reason) => {
      console.log(`[socket] Admin client disconnected: ${socket.id} (${reason})`);
    });
  });

  return io;
}

export function getIO(): Server | null {
  return io;
}

export function emitNewMessage(payload: { message: Message; contact: Contact }): void {
  io?.emit('new_message', payload);
}

export function emitContactUpdated(contact: Contact): void {
  io?.emit('contact_updated', contact);
}

export function emitConfigUpdated(config: AgentConfig): void {
  io?.emit('config_updated', config);
}
