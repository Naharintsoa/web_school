import { createServer } from 'http';
import { Server as SocketIO } from 'socket.io';
import cookieParser from 'cookie-parser';
import { sessions } from './councilSessions.js';
import { requireAuth } from './middleware/auth.js';

const parseCookies = cookieParser();

function authorizeSocket(socket, next) {
  parseCookies(socket.request, {}, () => {
    const response = {
      status() { return this; },
      json(body) { next(new Error(body.message)); },
    };
    void requireAuth(socket.request, response, () => {
      const user = socket.request.user;
      if ((!user.isSuperAdmin && user.roleId === 'parent') ||
          (!user.isSuperAdmin && !user.permissions.includes('grades:view'))) {
        return next(new Error('Permission insuffisante.'));
      }
      return next();
    });
  });
}

function authorizeSyncSocket(socket, next) {
  parseCookies(socket.request, {}, () => {
    const response = {
      status() { return this; },
      json(body) { next(new Error(body.message)); },
    };
    void requireAuth(socket.request, response, next);
  });
}

export function attachSocketIO(app, allowedOrigin) {
  const httpServer = createServer(app);

  const io = new SocketIO(httpServer, {
    cors: {
      origin: allowedOrigin ?? '*',
      credentials: true,
    },
  });

  io.use(authorizeSocket);
  const dataSync = io.of('/sync');
  dataSync.use(authorizeSyncSocket);
  dataSync.on('connection', socket => {
    const clientId = socket.handshake.auth?.clientId;
    if (typeof clientId === 'string' && /^[\w-]{1,80}$/.test(clientId)) {
      socket.join(`client:${clientId}`);
    }
    socket.emit('sync:ready');
  });
  app.locals.dataSync = dataSync;

  io.on('connection', socket => {
    socket.use((_packet, next) => authorizeSocket(socket, error => {
      if (error) {
        socket.emit('council-error', error.message);
        socket.disconnect(true);
      }
      next(error);
    }));

    // ── Rejoindre une session ─────────────────────────────────────────────
    socket.on('join-council', (payload) => {
      const sessionId = payload?.sessionId;
      if (typeof sessionId !== 'string') return;
      const session = sessions.get(sessionId);
      if (!session) {
        socket.emit('council-error', 'Session introuvable ou expirée.');
        return;
      }
      if (session.phase === 'closed') {
        socket.emit('council-error', 'Cette session est terminée.');
        return;
      }

      // Éviter les doublons (reconnexion)
      session.participants = session.participants.filter(p => p.id !== socket.id);
      const user = socket.request.user;
      const name = user.fullName;
      const role = session.ownerId === user.userId ? 'admin' : user.roleLabel;
      session.participants.push({
        id: socket.id,
        name,
        role,
        joinedAt: new Date().toISOString(),
      });

      socket.data.sessionId = sessionId;
      socket.data.name = name;
      socket.join(sessionId);

      if (session.phase === 'waiting') session.phase = 'active';

      io.to(sessionId).emit('council-state', session);
    });

    // ── Changer l'élève affiché ───────────────────────────────────────────
    socket.on('set-student', (payload) => {
      const { sessionId, index } = payload ?? {};
      const session = sessions.get(sessionId);
      if (!session || socket.data.sessionId !== sessionId ||
          session.ownerId !== socket.request.user.userId ||
          (!socket.request.user.isSuperAdmin && !socket.request.user.permissions.includes('grades:edit')) ||
          !Number.isInteger(index)) return;
      session.currentStudentIndex = Math.max(0, Math.min(session.students.length - 1, index));
      io.to(sessionId).emit('council-state', session);
    });

    // ── Ajouter une remarque ──────────────────────────────────────────────
    socket.on('add-remark', (payload) => {
      const { sessionId, studentId, text } = payload ?? {};
      const session = sessions.get(sessionId);
      if (!session || socket.data.sessionId !== sessionId ||
          (!socket.request.user.isSuperAdmin && !socket.request.user.permissions.includes('grades:edit')) ||
          typeof text !== 'string' || !text.trim() ||
          !session.students.some(student => student.id === studentId)) return;
      if (!session.remarks[studentId]) session.remarks[studentId] = [];
      session.remarks[studentId].push({
        author: socket.data.name ?? 'Anonyme',
        text: text.trim(),
        at: new Date().toISOString(),
      });
      io.to(sessionId).emit('council-state', session);
    });

    // ── Clôturer la session ───────────────────────────────────────────────
    socket.on('close-session', (payload) => {
      const { sessionId } = payload ?? {};
      const session = sessions.get(sessionId);
      if (!session || socket.data.sessionId !== sessionId ||
          session.ownerId !== socket.request.user.userId ||
          (!socket.request.user.isSuperAdmin && !socket.request.user.permissions.includes('grades:edit'))) return;
      session.phase = 'closed';
      io.to(sessionId).emit('council-state', session);
    });

    // ── Déconnexion ───────────────────────────────────────────────────────
    socket.on('disconnect', () => {
      const sid = socket.data.sessionId;
      if (!sid) return;
      const session = sessions.get(sid);
      if (!session) return;
      session.participants = session.participants.filter(p => p.id !== socket.id);
      io.to(sid).emit('council-state', session);
    });
  });

  return httpServer;
}
