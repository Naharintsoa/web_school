const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export function apiChangeMiddleware(app) {
  return (req, res, next) => {
    const method = req.method;
    const path = req.path;
    const clientId = req.get('X-Client-Id');

    res.on('finish', () => {
      if (!path.startsWith('/api/') ||
          !WRITE_METHODS.has(method) ||
          path.startsWith('/api/auth/') ||
          path.startsWith('/api/council-sessions/') ||
          res.statusCode < 200 || res.statusCode >= 300) return;

      const namespace = app.locals.dataSync;
      if (!namespace) return;

      const resource = path.split('/')[2] || 'unknown';
      const change = { resource, changedAt: new Date().toISOString() };
      const room = typeof clientId === 'string' && /^[\w-]{1,80}$/.test(clientId)
        ? `client:${clientId}`
        : null;

      if (room) namespace.except(room).emit('data:changed', change);
      else namespace.emit('data:changed', change);
    });
    next();
  };
}
