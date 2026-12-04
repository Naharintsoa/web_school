import 'dotenv/config';
import { initDB } from './db.js';
import { attachSocketIO } from './socketServer.js';
import { app, DEV_ORIGIN } from './app.js';

const PORT = process.env.PORT || 3001;

if (process.env.NODE_ENV === 'production') {
  const missing = ['DATABASE_URL', 'JWT_SECRET'].filter(key => !process.env[key]?.trim());
  if (missing.length) {
    console.error(`Configuration manquante : ${missing.join(', ')}`);
    process.exit(1);
  }
}

// Créer le serveur HTTP + attacher Socket.IO
const httpServer = attachSocketIO(
  app,
  process.env.NODE_ENV !== 'production' ? DEV_ORIGIN : undefined,
);

initDB().then(() => {
  httpServer.listen(PORT, () => console.log(`Server running on port ${PORT}`));
}).catch(err => {
  console.error('DB init failed:', err);
  process.exit(1);
});
