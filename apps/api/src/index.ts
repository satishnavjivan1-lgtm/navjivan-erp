import 'dotenv/config';
import http from 'node:http';
import { Server as SocketIOServer } from 'socket.io';
import { createApp } from './app';
import { setSocketServer } from './lib/socket';

const port = Number(process.env.PORT || 4000);
const app = createApp();
const server = http.createServer(app);

export const io = new SocketIOServer(server, {
  cors: {
    origin: process.env.CORS_ORIGIN?.split(',') || '*',
    credentials: true,
  },
});

setSocketServer(io);

io.on('connection', (socket) => {
  socket.on('join:flat', (flatId: string) => {
    if (flatId) socket.join(`flat:${flatId}`);
  });

  socket.on('join:society', (societyId: string) => {
    if (societyId) socket.join(`society:${societyId}`);
  });
});

server.listen(port, () => {
  console.log(`Navjivan ERP API running at http://localhost:${port}`);
});
