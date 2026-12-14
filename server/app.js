import express from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import { pool } from './db.js';
import authRoutes from './routes/auth.js';
import studentRoutes from './routes/students.js';
import gradeRoutes from './routes/grades.js';
import archiveRoutes from './routes/archive.js';
import userRoutes from './routes/users.js';
import roleRoutes from './routes/roles.js';
import templateRoutes from './routes/templates.js';
import subjectRoutes from './routes/subjects.js';
import chatRoutes from './routes/chat.js';
import notificationRoutes from './routes/notifications.js';
import cameraRoutes from './routes/camera.js';
import councilSessionRoutes from './routes/council-sessions.js';
import bulletinRemarksRoutes from './routes/bulletin-remarks.js';
import classTeachersRoutes from './routes/class-teachers.js';
import examRoutes from './routes/exams.js';
import backupRoutes from './routes/backups.js';
import { requireAuth, requireAnyPermission, denyUnlinkedParent } from './middleware/auth.js';
import { apiChangeMiddleware } from './dataSync.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const DEV_ORIGIN = 'http://localhost:5173';
export const app = express();

app.use(express.json({ limit: '10mb' }));
app.use(cookieParser());
app.use(apiChangeMiddleware(app));

if (process.env.NODE_ENV !== 'production') {
  app.use(cors({ origin: DEV_ORIGIN, credentials: true, exposedHeaders: ['ETag'] }));
}

app.get('/health', async (_req, res) => {
  res.set('Cache-Control', 'no-store');
  try {
    await pool.query('SELECT 1');
    res.status(200).json({ status: 'ok' });
  } catch (error) {
    console.error('Health check: base de données inaccessible:', error);
    res.status(503).json({ status: 'unavailable' });
  }
});

app.use('/api/auth', authRoutes);
app.use('/api/students', studentRoutes);
app.use('/api/grades', gradeRoutes);
app.use('/api/archive', archiveRoutes);
app.use('/api/users', userRoutes);
app.use('/api/roles', roleRoutes);
app.use('/api/templates', templateRoutes);
app.use('/api/subjects', subjectRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/camera', cameraRoutes);
app.use('/api/council-sessions', councilSessionRoutes);
app.use('/api/bulletin-remarks', bulletinRemarksRoutes);
app.use('/api/class-teachers', classTeachersRoutes);
app.use('/api/exams', examRoutes);
app.use('/api/backups', backupRoutes);
app.use('/api', (_req, res) => res.status(404).json({ message: 'Route API introuvable.' }));

app.use('/uploads', requireAuth, denyUnlinkedParent, requireAnyPermission('students:view'),
  express.static(path.join(__dirname, 'uploads')), (_req, res) => res.sendStatus(404));

if (process.env.NODE_ENV === 'production') {
  const distPath = path.join(__dirname, '../dist');
  app.use(express.static(distPath));
  app.get('*', (req, res) => res.sendFile(path.join(distPath, 'index.html')));
}
