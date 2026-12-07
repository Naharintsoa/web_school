/**
 * Routes notes
 * GET  /api/grades
 * GET  /api/grades/student/:studentId
 * POST /api/grades  (upsert)
 * DELETE /api/grades/:id
 * DELETE /api/grades?studentId=&subjectId=&term=
 */
import { Router } from 'express';
import { pool } from '../db.js';
import { requireAuth, requireAnyPermission, denyUnlinkedParent } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth, denyUnlinkedParent);

function rowToGrade(row) {
  return {
    id: row.id,
    version: row.version,
    studentId: row.student_id,
    subjectId: row.subject_id,
    subjectName: row.subject_name,
    teacherName: row.teacher_name,
    term: row.term,
    score: row.score !== null ? Number(row.score) : null,
    coefficient: Number(row.coefficient),
    classAverage: row.class_average !== null ? Number(row.class_average) : null,
    minScore: row.min_score !== null ? Number(row.min_score) : null,
    maxScore: row.max_score !== null ? Number(row.max_score) : null,
    comments: row.comments,
  };
}

// ─── GET /api/grades ──────────────────────────────────────────────────────────
router.get('/', requireAnyPermission('grades:view'), async (req, res) => {
  try {
    const { year, school, grade } = req.query;
    const hasFilter = year !== undefined || school !== undefined || grade !== undefined;
    if (hasFilter && [year, school, grade].some(value => typeof value !== 'string' || !value.trim())) {
      return res.status(400).json({ message: 'Année, établissement et classe sont requis.' });
    }
    const { rows } = await pool.query(
      hasFilter
        ? `SELECT g.* FROM grades g JOIN students s ON s.id = g.student_id
           WHERE (s.school_year = $1 OR s.school_year IS NULL)
             AND (s.school = $2 OR s.school IS NULL) AND s.grade = $3
           ORDER BY g.student_id, g.term, g.subject_name`
        : 'SELECT * FROM grades ORDER BY student_id, term, subject_name',
      hasFilter ? [year, school, grade] : []
    );
    return res.json(rows.map(rowToGrade));
  } catch (err) {
    console.error('Erreur récupération notes:', err);
    return res.status(500).json({ message: 'Erreur serveur.' });
  }
});

// ─── GET /api/grades/student/:studentId ───────────────────────────────────────
router.get('/student/:studentId', requireAnyPermission('grades:view'), async (req, res) => {
  try {
    const { rows } = await pool.query(
      'SELECT * FROM grades WHERE student_id = $1 ORDER BY term, subject_name',
      [req.params.studentId]
    );
    return res.json(rows.map(rowToGrade));
  } catch (err) {
    console.error('Erreur récupération notes élève:', err);
    return res.status(500).json({ message: 'Erreur serveur.' });
  }
});

// ─── POST /api/grades (upsert) ────────────────────────────────────────────────
router.post('/', requireAnyPermission('grades:edit'), async (req, res) => {
  const g = req.body;
  if (!Number.isSafeInteger(g.version) || g.version < 0) {
    return res.status(428).json({ message: 'Version de la note requise. Rechargez les notes avant de modifier.' });
  }
  const id = g.id || `grade-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  try {
    const { rows } = await pool.query(
      g.version === 0
        ? `INSERT INTO grades
         (id, student_id, subject_id, subject_name, teacher_name,
          term, score, coefficient, class_average, min_score, max_score, comments)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
       ON CONFLICT (student_id, subject_id, term) DO NOTHING RETURNING *`
        : `UPDATE grades SET subject_name=$3, teacher_name=$4,
           score=$6, coefficient=$7, class_average=$8, min_score=$9, max_score=$10, comments=$11
           WHERE student_id=$1 AND subject_id=$2 AND term=$5 AND version=$12 RETURNING *`,
      g.version === 0
        ? [id, g.studentId, g.subjectId, g.subjectName, g.teacherName ?? null, g.term,
           g.score ?? null, g.coefficient ?? 1, g.classAverage ?? null, g.minScore ?? null,
           g.maxScore ?? null, g.comments ?? null]
        : [g.studentId, g.subjectId, g.subjectName, g.teacherName ?? null, g.term,
           g.score ?? null, g.coefficient ?? 1, g.classAverage ?? null, g.minScore ?? null,
           g.maxScore ?? null, g.comments ?? null, g.version]
    );
    if (rows.length === 0) return res.status(409).json({ message: 'La note a été modifiée ou supprimée. Rechargez les notes avant de réessayer.' });
    return res.status(200).json(rowToGrade(rows[0]));
  } catch (err) {
    console.error('Erreur upsert note:', err);
    return res.status(500).json({ message: 'Erreur serveur.' });
  }
});

// ─── DELETE /api/grades/:id ───────────────────────────────────────────────────
router.delete('/:id', requireAnyPermission('grades:edit'), async (req, res) => {
  const rawVersion = req.get('If-Match');
  if (!rawVersion || !/^[1-9]\d*$/.test(rawVersion) || !Number.isSafeInteger(Number(rawVersion))) {
    return res.status(428).json({ message: 'Version de la note requise. Rechargez les notes avant de supprimer.' });
  }
  try {
    const { rowCount } = await pool.query(
      'DELETE FROM grades WHERE id = $1 AND version = $2',
      [req.params.id, Number(rawVersion)]
    );
    if (rowCount === 0) {
      return res.status(409).json({ message: 'La note a été modifiée ou supprimée. Rechargez les notes avant de réessayer.' });
    }
    return res.status(204).end();
  } catch (err) {
    console.error('Erreur suppression note:', err);
    return res.status(500).json({ message: 'Erreur serveur.' });
  }
});

// ─── DELETE /api/grades?studentId=&subjectId=&term= ───────────────────────────
router.delete('/', requireAnyPermission('grades:edit'), async (req, res) => {
  const { studentId, subjectId, term } = req.query;
  if (!studentId || !subjectId || !term) {
    return res.status(400).json({ message: 'studentId, subjectId et term sont requis.' });
  }
  const rawVersion = req.get('If-Match');
  if (!rawVersion || !/^[1-9]\d*$/.test(rawVersion) || !Number.isSafeInteger(Number(rawVersion))) {
    return res.status(428).json({ message: 'Version de la note requise. Rechargez les notes avant de supprimer.' });
  }
  try {
    const { rowCount } = await pool.query(
      'DELETE FROM grades WHERE student_id = $1 AND subject_id = $2 AND term = $3 AND version = $4',
      [studentId, subjectId, Number(term), Number(rawVersion)]
    );
    if (rowCount === 0) return res.status(409).json({ message: 'La note a été modifiée ou supprimée. Rechargez les notes avant de réessayer.' });
    return res.status(204).end();
  } catch (err) {
    console.error('Erreur suppression note composite:', err);
    return res.status(500).json({ message: 'Erreur serveur.' });
  }
});

export default router;
