const { Server } = require('socket.io');
const { verify } = require('../middleware/auth');
const db = require('../database/db');
const { setIO } = require('../services/events');

module.exports = (httpServer, origin) => {
  const io = new Server(httpServer, { cors: { origin, credentials: true } });
  io.use((socket, next) => {
    try {
      const p = verify(socket.handshake.auth?.token);
      const u = db.prepare('SELECT id,role FROM users WHERE id=?').get(p.id);
      if (!u) throw new Error('no user');
      socket.data.user = u; next();
    } catch { next(new Error('unauthorized')); }
  });
  io.on('connection', (s) => s.join(`role:${s.data.user.role}`));
  setIO(io);
  return io;
};
