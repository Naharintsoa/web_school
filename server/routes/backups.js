/**
 * Routes sauvegarde / restauration (super administrateur uniquement)
 * GET    /api/backups
 * GET    /api/backups/history
 * POST   /api/backups
 * POST   /api/backups/import
 * GET    /api/backups/:id/download
 * POST   /api/backups/:id/restore   { password, confirmation }
 * DELETE /api/backups/:id
 */
import { Router, raw } from 'express';
import bcrypt from 'bcryptjs';
import { pool } from '../db.js';
import { requireAuth } from '../middleware/auth.js';
import {
  BackupError, MAX_BACKUP_BYTES, createBackup, importBackup, listBackups, listHistory,
  getBackupContent, deleteBackup, restoreBackup, logHistory,
} from '../services/backup.js';

const router = Router();
router.use(requireAuth);
router.use((req, res, next) => {
  if (!req.user.isSuperAdmin) return res.status(403).json({ message: 'Réservé au Super Administrateur.' });
  return next();
});

export const RESTORE_CONFIRMATION = 'RESTAURER';
let operationRunning = false;

function handleError(res, error, fallback) {
  if (error instanceof BackupError) return res.status(error.status).json({ message: error.message });
  console.error(fallback, error);
  return res.status(500).json({ message: fallback });
}

async function exclusive(res, task) {
  if (operationRunning) {
    return res.status(409).json({ message: 'Une opération de sauvegarde ou de restauration est déjà en cours.' });
  }
  operationRunning = true;
  try {
    return await task();
  } finally {
    operationRunning = false;
  }
}

router.get('/', async (_req, res) => {
  try {
    res.set('Cache-Control', 'no-store');
    res.json(await listBackups());
  } catch (error) {
    handleError(res, error, 'Impossible de lister les sauvegardes.');
  }
});

router.get('/history', async (_req, res) => {
  try {
    res.set('Cache-Control', 'no-store');
    res.json(await listHistory());
  } catch (error) {
    handleError(res, error, 'Impossible de charger l\'historique.');
  }
});

router.post('/', (req, res) => exclusive(res, async () => {
  try {
    const backup = await createBackup({ kind: 'manual', createdBy: req.user.username });
    await logHistory({ action: 'create', backupId: backup.id, filename: backup.filename, performedBy: req.user.username });
    res.status(201).json(backup);
  } catch (error) {
    await logHistory({ action: 'create', performedBy: req.user.username, status: 'failed', details: error.message });
    handleError(res, error, 'La création de la sauvegarde a échoué.');
  }
}));

router.post('/import', raw({ type: () => true, limit: MAX_BACKUP_BYTES }), (req, res) => exclusive(res, async () => {
  const originalName = decodeURIComponent(String(req.get('x-filename') ?? ''));
  try {
    const backup = await importBackup({ buffer: req.body, originalName, createdBy: req.user.username });
    await logHistory({ action: 'import', backupId: backup.id, filename: backup.filename, performedBy: req.user.username });
    res.status(201).json(backup);
  } catch (error) {
    await logHistory({ action: 'import', filename: originalName || null, performedBy: req.user.username, status: 'failed', details: error.message });
    handleError(res, error, 'L\'import de la sauvegarde a échoué.');
  }
}));

router.get('/:id/download', async (req, res) => {
  try {
    const backup = await getBackupContent(req.params.id);
    await logHistory({ action: 'download', backupId: backup.id, filename: backup.filename, performedBy: req.user.username });
    res.set({
      'Content-Type': 'application/octet-stream',
      'Content-Disposition': `attachment; filename="${backup.filename.replace(/[^\w.\- ]/g, '_')}"`,
      'X-Backup-SHA256': backup.sha256,
      'Cache-Control': 'no-store',
    });
    res.send(backup.content);
  } catch (error) {
    handleError(res, error, 'Le téléchargement a échoué.');
  }
});

router.post('/:id/restore', (req, res) => exclusive(res, async () => {
  const { password, confirmation } = req.body ?? {};
  if (confirmation !== RESTORE_CONFIRMATION) {
    return res.status(400).json({ message: `Saisissez « ${RESTORE_CONFIRMATION} » pour confirmer.` });
  }
  if (typeof password !== 'string' || !password) {
    return res.status(400).json({ message: 'Le mot de passe est requis.' });
  }
  const { rows } = await pool.query('SELECT password_hash FROM users WHERE id = $1', [req.user.userId]);
  if (!rows[0] || !(await bcrypt.compare(password, rows[0].password_hash))) {
    return res.status(403).json({ message: 'Mot de passe incorrect.' });
  }

  let filename = null;
  try {
    filename = (await getBackupContent(req.params.id)).filename;
    const result = await restoreBackup({ id: req.params.id, performedBy: req.user.username });
    await logHistory({
      action: 'restore', backupId: req.params.id, filename, performedBy: req.user.username,
      status: result.filesRestored ? 'success' : 'partial',
      details: `Sauvegarde de sécurité : ${result.safetyBackup.filename}` +
        (result.filesRestored ? '' : ' — base restaurée, fichiers non restaurés'),
    });
    return res.json(result);
  } catch (error) {
    await logHistory({
      action: 'restore', backupId: req.params.id, filename, performedBy: req.user.username,
      status: 'failed', details: `${error.message} — aucune donnée modifiée`,
    });
    return handleError(res, error, 'La restauration a échoué ; les données actuelles n\'ont pas été modifiées.');
  }
}));

router.delete('/:id', async (req, res) => {
  try {
    const removed = await deleteBackup(req.params.id);
    await logHistory({ action: 'delete', backupId: removed.id, filename: removed.filename, performedBy: req.user.username });
    res.status(204).end();
  } catch (error) {
    handleError(res, error, 'La suppression a échoué.');
  }
});

export default router;
