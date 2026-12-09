/**
 * Routes archive
 * GET    /api/archive
 * POST   /api/archive
 * DELETE /api/archive/:studentId
 */
import { Router } from 'express';
import { pool } from '../db.js';
import { requireAuth, requireAnyPermission, denyUnlinkedParent } from '../middleware/auth.js';
import { rowToStudent } from './students.js';

const router = Router();
router.use(requireAuth, denyUnlinkedParent);

function rowToArchived(row) {
  return {
    student: row.student,
    archivedAt: row.archived_at instanceof Date
      ? row.archived_at.toISOString()
      : row.archived_at,
    reason: row.reason ?? undefined,
  };
}

// ─── GET /api/archive ─────────────────────────────────────────────────────────
router.get('/', requireAnyPermission('archive:view'), async (_req, res) => {
  try {
    const { rows } = await pool.query(
      'SELECT * FROM archive ORDER BY archived_at DESC'
    );
    return res.json(rows.map(rowToArchived));
  } catch (err) {
    console.error('Erreur récupération archive:', err);
    return res.status(500).json({ message: 'Erreur serveur.' });
  }
});

router.get('/count', requireAnyPermission('archive:view'), async (_req, res) => {
  try {
    const { rows } = await pool.query('SELECT COUNT(*)::integer AS count FROM archive');
    return res.json({ count: rows[0].count });
  } catch (err) {
    console.error('Erreur comptage archive:', err);
    return res.status(500).json({ message: 'Erreur serveur.' });
  }
});

// ─── POST /api/archive ────────────────────────────────────────────────────────
router.post('/', requireAnyPermission('archive:manage'), async (req, res) => {
  const { student, reason } = req.body;
  if (!student || !student.id) {
    return res.status(400).json({ message: 'Données élève manquantes.' });
  }
  try {
    const { rows } = await pool.query(
      `INSERT INTO archive (student_id, student, archived_at, reason)
       VALUES ($1, $2, NOW(), $3)
       ON CONFLICT (student_id) DO NOTHING
       RETURNING *`,
      [student.id, JSON.stringify(student), reason ?? null]
    );
    if (!rows.length) {
      return res.status(409).json({ message: 'Une archive existe déjà pour cet élève. Aucune donnée remplacée.' });
    }
    return res.status(201).json(rowToArchived(rows[0]));
  } catch (err) {
    console.error('Erreur archivage:', err);
    return res.status(500).json({ message: 'Erreur serveur.' });
  }
});

router.post('/:studentId/restore', requireAnyPermission('archive:manage'), requireAnyPermission('students:create'), async (req, res) => {
  let client;
  try {
    client = await pool.connect();
    await client.query('BEGIN');
    const { rows } = await client.query('SELECT * FROM archive WHERE student_id = $1 FOR UPDATE', [req.params.studentId]);
    if (rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ message: 'Élève archivé introuvable.' });
    }
    const archive = rows[0];
    const s = archive.student;
    if (!s || s.id !== req.params.studentId || !Array.isArray(archive.grade_rows)) {
      await client.query('ROLLBACK');
      return res.status(409).json({ message: 'Archive invalide : aucune donnée n’a été restaurée.' });
    }
    const result = await client.query(
      `INSERT INTO students
       (id,student_number,matricule,first_name,last_name,common_name,date_of_birth,gender,
        nationality,birth_city,birth_country,grade,cycle,photo_url,iss_number,exit_date,status,
        family_id,parent_info,enrollment_date,school_year,school,version,badge_photo_crop)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24)
       RETURNING *`,
      [s.id, s.studentNumber ?? null, s.matricule ?? null, s.firstName, s.lastName, s.commonName ?? null,
        s.dateOfBirth ?? null, s.gender ?? null, s.nationality ?? null, s.birthCity ?? null, s.birthCountry ?? null,
        s.grade ?? null, s.cycle ?? null, s.photoUrl ?? null, s.issNumber ?? null, s.exitDate ?? null,
        s.status ?? 'actif', s.familyId ?? null, JSON.stringify(s.parentInfo ?? {}), s.enrollmentDate ?? null,
        s.schoolYear ?? null, s.school ?? 'sully', (Number.isSafeInteger(s.version) ? s.version : 1) + 1,
        s.badgePhotoCrop ? JSON.stringify(s.badgePhotoCrop) : null]
    );
    for (const grade of archive.grade_rows) {
      if (grade.student_id !== s.id) throw new Error('Note archivée associée à un autre élève.');
      await client.query(
        `INSERT INTO grades (id,student_id,subject_id,subject_name,teacher_name,term,score,coefficient,
         class_average,min_score,max_score,comments,version)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
        [grade.id, grade.student_id, grade.subject_id, grade.subject_name, grade.teacher_name,
          grade.term, grade.score, grade.coefficient, grade.class_average, grade.min_score,
          grade.max_score, grade.comments, (Number.isSafeInteger(grade.version) ? grade.version : 1) + 1]
      );
    }
    await client.query('DELETE FROM archive WHERE student_id = $1', [req.params.studentId]);
    await client.query('COMMIT');
    return res.json(rowToStudent(result.rows[0]));
  } catch (err) {
    if (client) await client.query('ROLLBACK');
    if (err.code === '23505') {
      return res.status(409).json({ message: 'L’élève ou ses notes existent déjà. Aucune donnée restaurée.' });
    }
    console.error('Erreur restauration élève:', err);
    return res.status(500).json({ message: 'Erreur serveur. Aucune donnée restaurée.' });
  } finally {
    if (client) client.release();
  }
});

// ─── DELETE /api/archive/:studentId ──────────────────────────────────────────
router.delete('/:studentId', requireAnyPermission('archive:manage'), async (req, res) => {
  try {
    const { rowCount } = await pool.query(
      'DELETE FROM archive WHERE student_id = $1',
      [req.params.studentId]
    );
    if (rowCount === 0) {
      return res.status(404).json({ message: 'Élève archivé introuvable.' });
    }
    return res.status(204).end();
  } catch (err) {
    console.error('Erreur restauration élève:', err);
    return res.status(500).json({ message: 'Erreur serveur.' });
  }
});

export default router;
