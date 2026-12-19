import { io, Socket } from 'socket.io-client';
import { TOKEN_KEY } from './api';

export const connectSocket = (): Socket =>
  io({ auth: { token: localStorage.getItem(TOKEN_KEY) }, reconnectionAttempts: Infinity, reconnectionDelay: 2000 });
