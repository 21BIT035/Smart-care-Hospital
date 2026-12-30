import { Server } from 'socket.io';
import cookieParser from 'cookie-parser';
import { identity } from '../middleware/core.js';
import { origin } from '../config/index.js';
export function sockets(server) {
  const io = new Server(server, {
    allowRequest: (req, ok) => ok(null, !req.headers.origin || req.headers.origin === origin),
  });
  io.engine.use(cookieParser());
  io.use(async (s, next) => {
    try {
      const u = await identity(s.request.cookies.session);
      if (u.mustChange) throw Error();
      next();
    } catch {
      next(Error('Unauthorized'));
    }
  });
  // Only a refresh signal goes through the socket. Every data read rechecks scope.
  return () => io.emit('refresh');
}
