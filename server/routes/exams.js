import { Router } from 'express';
import multer from 'multer';
import { createHash, randomUUID } from 'crypto';
import { pool } from '../db.js';
import { requireAuth, requireAnyPermission, denyUnlinkedParent } from '../middleware/auth.js';

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 15 * 1024 * 1024 } });
const fields = 'id, subject_id, school, school_year, grade, term, file_name, file_type, file_size, uploaded_at, uploaded_by, legacy_uploaded_at, legacy_uploaded_by, version';

router.use(requireAuth, denyUnlinkedParent);

function rowToExam(row) {
  return {
    id: row.id,
    subjectId: row.subject_id,
    school: row.school,
    year: row.school_year,
    grade: row.grade,
    term: row.term,
    fileName: row.file_name,
    fileUrl: `/api/exams/${encodeURIComponent(row.id)}/file`,
    fileSize: row.file_size,
    fileType: row.file_type,
    uploadedAt: (row.legacy_uploaded_at ?? row.uploaded_at) instanceof Date
      ? (row.legacy_uploaded_at ?? row.uploaded_at).toISOString()
      : (row.legacy_uploaded_at ?? row.uploaded_at),
    uploadedBy: row.legacy_uploaded_by ?? row.uploaded_by,
    version: row.version,
  };
}

function validMetadata(body) {
  return typeof body.subjectId === 'string' && body.subjectId.length > 0 && body.subjectId.length <= 200 &&
    typeof body.school === 'string' && ['sully', 'sully-annexe'].includes(body.school) &&
    typeof body.year === 'string' && body.year.trim().length > 0 && body.year.length <= 40 &&
    typeof body.grade === 'string' && body.grade.trim().length > 0 && body.grade.length <= 40 &&
    ['1', '2', '3'].includes(String(body.term));
}

async function subjectMatches(body) {
  const { rows } = await pool.query(
    'SELECT id FROM subjects WHERE id = $1 AND school = $2 AND (grade IS NULL OR grade = $3)',
    [body.subjectId, body.school, body.grade]
  );
  return rows.length > 0;
}

router.get('/', requireAnyPermission('exams:view'), async (req, res) => {
  const { subjectId, school } = req.query;
  if (typeof subjectId !== 'string' || typeof school !== 'string' || !subjectId || !school) {
    return res.status(400).json({ message: 'Matière et établissement requis.' });
  }
  try {
    const { rows } = await pool.query(
      `SELECT ${fields} FROM exam_documents WHERE subject_id = $1 AND school = $2 ORDER BY uploaded_at DESC, id`,
      [subjectId, school]
    );
    res.set('Cache-Control', 'no-store');
    return res.json(rows.map(rowToExam));
  } catch (error) {
    console.error('Erreur lecture sujets d’examen:', error);
    return res.status(500).json({ message: 'Erreur serveur.' });
  }
});

router.get('/:id/file', requireAnyPermission('exams:view'), async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT file_name, content FROM exam_documents WHERE id = $1', [req.params.id]);
    if (!rows.length) return res.status(404).json({ message: 'Fichier introuvable.' });
    res.set('Cache-Control', 'no-store');
    res.set('X-Content-Type-Options', 'nosniff');
    res.attachment(rows[0].file_name);
    res.type('application/octet-stream');
    return res.send(rows[0].content);
  } catch (error) {
    console.error('Erreur téléchargement sujet:', error);
    return res.status(500).json({ message: 'Erreur serveur.' });
  }
});

router.post('/', requireAnyPermission('exams:manage'), upload.single('file'), async (req, res) => {
  const body = req.body;
  if (!req.file || !validMetadata(body) ||
      !/\.(pdf|doc|docx)$/i.test(req.file.originalname) || req.file.originalname.length > 255 ||
      (typeof body.legacyId !== 'string' && typeof body.requestId !== 'string')) {
    return res.status(400).json({ message: 'Fichier PDF/DOC/DOCX et informations du sujet requis.' });
  }
  if ((body.legacyId && body.legacyId.length > 200) ||
      (!body.legacyId && !/^[0-9a-f-]{36}$/i.test(body.requestId)) ||
      (body.legacyId && body.legacyUploadedAt && Number.isNaN(Date.parse(body.legacyUploadedAt))) ||
      (body.legacyUploadedBy && (typeof body.legacyUploadedBy !== 'string' || body.legacyUploadedBy.length > 200))) {
    return res.status(400).json({ message: 'Identifiant de téléchargement invalide.' });
  }
  try {
    if (!await subjectMatches(body)) {
      return res.status(400).json({ message: 'Matière, établissement ou classe incompatibles.' });
    }
    const checksum = createHash('sha256').update(req.file.buffer).digest('hex');
    const requestKey = body.legacyId
      ? `legacy:${createHash('sha256').update(JSON.stringify([body.legacyId, body.subjectId, body.school, body.year, body.grade, body.term, checksum])).digest('hex')}`
      : `upload:${body.requestId}`;
    const { rows } = await pool.query(
      `INSERT INTO exam_documents
       (id,request_key,subject_id,school,school_year,grade,term,file_name,file_type,file_size,checksum,content,uploaded_by,legacy_uploaded_at,legacy_uploaded_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
       ON CONFLICT (request_key) DO NOTHING RETURNING ${fields}`,
      [randomUUID(), requestKey, body.subjectId, body.school, body.year, body.grade, Number(body.term),
        req.file.originalname, req.file.mimetype || 'application/octet-stream', req.file.size,
        checksum, req.file.buffer, req.user.fullName, body.legacyId && body.legacyUploadedAt ? body.legacyUploadedAt : null,
        body.legacyId && body.legacyUploadedBy ? body.legacyUploadedBy : null]
    );
    if (rows.length) return res.status(201).json(rowToExam(rows[0]));
    const existing = await pool.query(
      `SELECT ${fields}, checksum FROM exam_documents WHERE request_key = $1`, [requestKey]
    );
    const prior = existing.rows[0];
    if (!prior || prior.checksum !== checksum || prior.subject_id !== body.subjectId ||
        prior.school !== body.school || prior.school_year !== body.year || prior.grade !== body.grade ||
        prior.term !== Number(body.term) || prior.file_name !== req.file.originalname) {
      return res.status(409).json({ message: 'Identifiant de téléchargement déjà utilisé pour un autre sujet.' });
    }
    return res.json(rowToExam(prior));
  } catch (error) {
    console.error('Erreur enregistrement sujet:', error);
    return res.status(500).json({ message: 'Erreur serveur.' });
  }
});

router.put('/:id', requireAnyPermission('exams:manage'), async (req, res) => {
  const body = req.body;
  if (!validMetadata(body) || !Number.isSafeInteger(body.version) || body.version < 1) {
    return res.status(400).json({ message: 'Informations et version du sujet requises.' });
  }
  try {
    if (!await subjectMatches(body)) return res.status(400).json({ message: 'Matière, établissement ou classe incompatibles.' });
    const { rows } = await pool.query(
      `UPDATE exam_documents SET subject_id=$1, school=$2, school_year=$3, grade=$4, term=$5, version=version+1
       WHERE id=$6 AND version=$7 RETURNING ${fields}`,
      [body.subjectId, body.school, body.year, body.grade, Number(body.term), req.params.id, body.version]
    );
    if (!rows.length) return res.status(409).json({ message: 'Le sujet a été modifié ou supprimé. Rechargez la liste.' });
    return res.json(rowToExam(rows[0]));
  } catch (error) {
    console.error('Erreur modification sujet:', error);
    return res.status(500).json({ message: 'Erreur serveur.' });
  }
});

router.delete('/:id', requireAnyPermission('exams:manage'), async (req, res) => {
  const version = req.get('If-Match');
  if (!version || !/^[1-9]\d*$/.test(version) || !Number.isSafeInteger(Number(version))) {
    return res.status(428).json({ message: 'Version du sujet requise. Rechargez la liste.' });
  }
  try {
    const { rowCount } = await pool.query('DELETE FROM exam_documents WHERE id=$1 AND version=$2', [req.params.id, Number(version)]);
    if (!rowCount) return res.status(409).json({ message: 'Le sujet a été modifié ou supprimé. Rechargez la liste.' });
    return res.status(204).end();
  } catch (error) {
    console.error('Erreur suppression sujet:', error);
    return res.status(500).json({ message: 'Erreur serveur.' });
  }
});

router.use((error, _req, res, next) => {
  if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({ message: 'Le fichier dépasse la limite de 15 Mo.' });
  }
  return next(error);
});

export default router;
