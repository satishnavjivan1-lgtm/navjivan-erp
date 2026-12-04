import type { Server as SocketIOServer } from 'socket.io';

let ioInstance: SocketIOServer | null = null;

export function setSocketServer(io: SocketIOServer): void {
  ioInstance = io;
}

export function emitToFlat(flatId: string, event: string, payload: unknown): void {
  ioInstance?.to(`flat:${flatId}`).emit(event, payload);
}

export function emitToSociety(
  societyId: string,
  event: string,
  payload: unknown,
): void {
  ioInstance?.to(`society:${societyId}`).emit(event, payload);
}
