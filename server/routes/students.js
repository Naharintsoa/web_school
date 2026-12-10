/**
 * Routes élèves — CRUD complet + gestion des fratries
 */
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { pool } from '../db.js';
import { requireAuth, requireAnyPermission, denyUnlinkedParent } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth, denyUnlinkedParent);

export function rowToStudent(row) {
  return {
    id: row.id,
    version: row.version,
    studentNumber: row.student_number,
    matricule: row.matricule,
    firstName: row.first_name,
    lastName: row.last_name,
    commonName: row.common_name,
    dateOfBirth: row.date_of_birth,
    gender: row.gender,
    nationality: row.nationality ?? undefined,
    birthCity: row.birth_city ?? undefined,
    birthCountry: row.birth_country ?? undefined,
    grade: row.grade,
    cycle: row.cycle,
    photoUrl: row.photo_url,
    badgePhotoCrop: row.badge_photo_crop ?? null,
    issNumber: row.iss_number,
    exitDate: row.exit_date ?? undefined,
    status: row.status ?? 'actif',
    familyId: row.family_id ?? undefined,
    parentInfo: row.parent_info ?? {},
    enrollmentDate: row.enrollment_date,
    schoolYear: row.school_year,
    school: row.school ?? 'sully',
  };
}

async function resolveFamily(parentInfo, excludeId) {
  const fp = (parentInfo?.fatherPhone ?? '').trim();
  const mp = (parentInfo?.motherPhone ?? '').trim();
  const fn = (parentInfo?.fatherName ?? '').trim();
  const mn = (parentInfo?.motherName ?? '').trim();

  if (fp || mp) {
    const conditions = [];
    const params = [];
    if (fp) { params.push(fp); conditions.push("parent_info->>'fatherPhone' = $" + params.length); }
    if (mp) { params.push(mp); conditions.push("parent_info->>'motherPhone' = $" + params.length); }
    if (excludeId) params.push(excludeId);
    const excl = excludeId ? ' AND id != $' + params.length : '';
    const { rows } = await pool.query(
      'SELECT family_id FROM students WHERE (' + conditions.join(' OR ') + ') AND family_id IS NOT NULL' + excl + ' LIMIT 1',
      params
    );
    if (rows.length > 0) return rows[0].family_id;
  }

  if (fn && mn) {
    const params = [fn.toLowerCase(), mn.toLowerCase()];
    if (excludeId) params.push(excludeId);
    const excl = excludeId ? ' AND id != $3' : '';
    const { rows } = await pool.query(
      "SELECT family_id FROM students WHERE LOWER(parent_info->>'fatherName') = $1 AND LOWER(parent_info->>'motherName') = $2 AND family_id IS NOT NULL" + excl + ' LIMIT 1',
      params
    );
    if (rows.length > 0) return rows[0].family_id;
  }

  return null;
}

function newFamilyId() {
  return 'family-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
}

function studentFilters({ year, school, grade }) {
  const conditions = [];
  const params = [];
  if (year) {
    params.push(year);
    conditions.push(`(school_year = $${params.length} OR school_year IS NULL)`);
  }
  if (school) {
    params.push(school);
    conditions.push(`(school = $${params.length} OR school IS NULL)`);
  }
  if (grade) {
    params.push(grade);
    conditions.push(`grade = $${params.length}`);
  }
  return { where: conditions.length ? ` WHERE ${conditions.join(' AND ')}` : '', params };
}

router.get('/', requireAnyPermission('students:view'), async (req, res) => {
  try {
    const { where, params } = studentFilters(req.query);
    const { rows } = await pool.query(
      `SELECT * FROM students${where} ORDER BY last_name, first_name`,
      params
    );
    return res.json(rows.map(rowToStudent));
  } catch (err) {
    console.error('Erreur récupération élèves:', err);
    return res.status(500).json({ message: 'Erreur serveur.' });
  }
});

router.get('/counts', requireAnyPermission('students:view'), async (req, res) => {
  try {
    const { where, params } = studentFilters(req.query);
    const { rows } = await pool.query(
      `SELECT grade, COUNT(*)::integer AS count FROM students${where} GROUP BY grade`,
      params
    );
    return res.json(rows);
  } catch (err) {
    console.error('Erreur comptage élèves:', err);
    return res.status(500).json({ message: 'Erreur serveur.' });
  }
});

router.get('/overview', requireAnyPermission('students:view'), async (req, res) => {
  try {
    const { where, params } = studentFilters(req.query);
    const { rows } = await pool.query(
      `SELECT id, version, student_number, matricule, first_name, last_name, date_of_birth,
              birth_city, grade, enrollment_date, parent_info->>'fatherName' AS father_name,
              CASE WHEN photo_url LIKE 'data:%' THEN NULL ELSE photo_url END AS photo_url,
              COALESCE(photo_url LIKE 'data:%', FALSE) AS has_inline_photo
       FROM students${where} ORDER BY last_name, first_name`,
      params
    );
    return res.json(rows.map(row => ({
      id: row.id,
      version: row.version,
      studentNumber: row.student_number,
      matricule: row.matricule,
      firstName: row.first_name,
      lastName: row.last_name,
      dateOfBirth: row.date_of_birth,
      enrollmentDate: row.enrollment_date,
      birthCity: row.birth_city ?? undefined,
      grade: row.grade,
      fatherName: row.father_name,
      photoUrl: row.photo_url,
      hasInlinePhoto: row.has_inline_photo,
    })));
  } catch (err) {
    console.error('Erreur récupération liste élèves:', err);
    return res.status(500).json({ message: 'Erreur serveur.' });
  }
});

router.get('/badge-crops', requireAnyPermission('students:view'), async (req, res) => {
  const ids = typeof req.query.ids === 'string' ? req.query.ids.split(',') : [];
  if (!ids.length || ids.length > 1000 || ids.some(id => !id || id.length > 200) || new Set(ids).size !== ids.length) {
    return res.status(400).json({ message: 'Sélection d’élèves invalide.' });
  }
  try {
    const { rows } = await pool.query(
      'SELECT id, version, photo_url, badge_photo_crop FROM students WHERE id = ANY($1::text[])',
      [ids]
    );
    if (rows.length !== ids.length) return res.status(404).json({ message: 'Un élève sélectionné est introuvable. Rechargez la liste.' });
    res.set('Cache-Control', 'private, no-store');
    return res.json(rows.map(row => ({
      id: row.id, version: row.version, photoUrl: row.photo_url, badgePhotoCrop: row.badge_photo_crop,
    })));
  } catch (err) {
    console.error('Erreur récupération cadrages badges:', err);
    return res.status(500).json({ message: 'Erreur serveur.' });
  }
});

router.get('/:id/photo', requireAnyPermission('students:view'), async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT photo_url FROM students WHERE id = $1', [req.params.id]);
    if (!rows.length || !rows[0].photo_url) return res.sendStatus(404);
    const match = /^data:(image\/[a-zA-Z0-9.+-]+)((?:;[a-zA-Z0-9=._-]+)*),([\s\S]*)$/.exec(rows[0].photo_url);
    if (!match) return res.status(422).json({ message: 'Format de photo non pris en charge.' });
    const isBase64 = match[2].split(';').includes('base64');
    if (isBase64 && !/^[A-Za-z0-9+/=\r\n]+$/.test(match[3])) {
      return res.status(422).json({ message: 'Format de photo non pris en charge.' });
    }
    let data;
    try {
      data = isBase64 ? Buffer.from(match[3], 'base64') : Buffer.from(decodeURIComponent(match[3]), 'utf8');
    } catch (error) {
      if (error instanceof URIError) return res.status(422).json({ message: 'Format de photo non pris en charge.' });
      throw error;
    }
    res.set({ 'Content-Type': match[1], 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' });
    return res.send(data);
  } catch (err) {
    console.error('Erreur récupération photo élève:', err);
    return res.status(500).json({ message: 'Erreur serveur.' });
  }
});

router.get('/family/:familyId', requireAnyPermission('students:view'), async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT *,
              CASE WHEN photo_url LIKE 'data:%' THEN NULL ELSE photo_url END AS light_photo_url,
              COALESCE(photo_url LIKE 'data:%', FALSE) AS has_inline_photo
       FROM students WHERE family_id = $1 ORDER BY last_name, first_name`,
      [req.params.familyId]
    );
    // Les photos inline (base64) sont servies via /students/:id/photo pour alléger la réponse
    return res.json(rows.map(row => ({
      ...rowToStudent({ ...row, photo_url: row.light_photo_url }),
      hasInlinePhoto: row.has_inline_photo,
    })));
  } catch (err) {
    console.error('Erreur récupération fratries:', err);
    return res.status(500).json({ message: 'Erreur serveur.' });
  }
});

router.get('/:id', requireAnyPermission('students:view'), async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT * FROM students WHERE id = $1', [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ message: 'Élève introuvable.' });
    return res.json(rowToStudent(rows[0]));
  } catch (err) {
    console.error('Erreur récupération élève:', err);
    return res.status(500).json({ message: 'Erreur serveur.' });
  }
});

router.post('/', requireAnyPermission('students:create'), async (req, res) => {
  const s = req.body;
  const id = 'student-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
  try {
    let familyId = await resolveFamily(s.parentInfo, null);
    if (!familyId) familyId = newFamilyId();
    const { rows } = await pool.query(
      'INSERT INTO students (id,student_number,matricule,first_name,last_name,common_name,date_of_birth,gender,nationality,birth_city,birth_country,grade,cycle,photo_url,iss_number,exit_date,status,family_id,parent_info,enrollment_date,school_year,school) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22) RETURNING *',
      [id, s.studentNumber??null, s.matricule??null, s.firstName, s.lastName, s.commonName??null, s.dateOfBirth??null, s.gender??null, s.nationality??null, s.birthCity??null, s.birthCountry??null, s.grade??null, s.cycle??null, s.photoUrl??null, s.issNumber??null, s.exitDate??null, s.status??'actif', familyId, JSON.stringify(s.parentInfo??{}), s.enrollmentDate??null, s.schoolYear??null, s.school??'sully']
    );
    return res.status(201).json(rowToStudent(rows[0]));
  } catch (err) {
    console.error('Erreur création élève:', err);
    return res.status(500).json({ message: 'Erreur serveur.' });
  }
});

router.put('/:id', requireAnyPermission('students:edit'), async (req, res) => {
  const { id } = req.params;
  const s = req.body;
  if (!Number.isSafeInteger(s.version) || s.version < 1) {
    return res.status(428).json({ message: 'Version de la fiche requise. Rechargez la fiche avant de modifier.' });
  }
  try {
    let familyId = await resolveFamily(s.parentInfo, id);
    if (!familyId) {
      const { rows: cur } = await pool.query('SELECT family_id FROM students WHERE id = $1', [id]);
      familyId = cur[0]?.family_id ?? newFamilyId();
    }
    const { rows } = await pool.query(
      'UPDATE students SET student_number=$1,matricule=$2,first_name=$3,last_name=$4,common_name=$5,date_of_birth=$6,gender=$7,nationality=$8,birth_city=$9,birth_country=$10,grade=$11,cycle=$12,photo_url=$13,iss_number=$14,exit_date=$15,status=$16,family_id=$17,parent_info=$18,enrollment_date=$19,school_year=$20,school=$21 WHERE id=$22 AND version=$23 RETURNING *',
      [s.studentNumber??null, s.matricule??null, s.firstName, s.lastName, s.commonName??null, s.dateOfBirth??null, s.gender??null, s.nationality??null, s.birthCity??null, s.birthCountry??null, s.grade??null, s.cycle??null, s.photoUrl??null, s.issNumber??null, s.exitDate??null, s.status??'actif', familyId, JSON.stringify(s.parentInfo??{}), s.enrollmentDate??null, s.schoolYear??null, s.school??'sully', id, s.version]
    );
    if (rows.length === 0) return res.status(409).json({ message: 'La fiche a été modifiée ou supprimée. Rechargez-la avant de réessayer.' });
    return res.json(rowToStudent(rows[0]));
  } catch (err) {
    console.error('Erreur mise à jour élève:', err);
    return res.status(500).json({ message: 'Erreur serveur.' });
  }
});

router.patch('/:id/badge-crop', requireAnyPermission('students:edit'), async (req, res) => {
  const { version, crop } = req.body;
  if (!Number.isSafeInteger(version) || version < 1) {
    return res.status(428).json({ message: 'Version de la fiche requise. Rechargez la fiche avant de modifier.' });
  }
  if (!crop || !Number.isInteger(crop.zoom) || crop.zoom < 100 || crop.zoom > 300 ||
      !Number.isInteger(crop.x) || crop.x < 0 || crop.x > 100 ||
      !Number.isInteger(crop.y) || crop.y < 0 || crop.y > 100) {
    return res.status(400).json({ message: 'Cadrage invalide.' });
  }
  try {
    const { rows } = await pool.query(
      'UPDATE students SET badge_photo_crop = $1 WHERE id = $2 AND version = $3 RETURNING version, badge_photo_crop',
      [JSON.stringify({ zoom: crop.zoom, x: crop.x, y: crop.y }), req.params.id, version]
    );
    if (!rows.length) return res.status(409).json({ message: 'La fiche a été modifiée ou supprimée. Fermez puis rechargez l’aperçu.' });
    return res.json({ version: rows[0].version, badgePhotoCrop: rows[0].badge_photo_crop });
  } catch (err) {
    console.error('Erreur enregistrement cadrage badge:', err);
    return res.status(500).json({ message: 'Erreur serveur.' });
  }
});

router.patch('/:id/family', requireAnyPermission('students:edit'), async (req, res) => {
  const { id } = req.params;
  const { version } = req.body;
  if (!Number.isSafeInteger(version) || version < 1) {
    return res.status(428).json({ message: 'Version de la fiche requise. Rechargez la fiche avant de modifier.' });
  }
  const resolvedId = req.body.familyId ?? newFamilyId();
  try {
    const { rows } = await pool.query(
      'UPDATE students SET family_id = $1 WHERE id = $2 AND version = $3 RETURNING *',
      [resolvedId, id, version]
    );
    if (rows.length === 0) return res.status(409).json({ message: 'La fiche a été modifiée ou supprimée. Rechargez-la avant de réessayer.' });
    return res.json(rowToStudent(rows[0]));
  } catch (err) {
    console.error('Erreur mise à jour famille:', err);
    return res.status(500).json({ message: 'Erreur serveur.' });
  }
});

router.delete('/:id', requireAnyPermission('students:delete'), requireAnyPermission('archive:manage'), async (req, res) => {
  const { id } = req.params;
  const rawVersion = req.get('If-Match');
  if (!rawVersion || !/^[1-9]\d*$/.test(rawVersion) || !Number.isSafeInteger(Number(rawVersion))) {
    return res.status(428).json({ message: 'Version de la fiche requise. Rechargez la fiche avant de supprimer.' });
  }
  let client;
  try {
    client = await pool.connect();
    await client.query('BEGIN');
    const { rows } = await client.query('SELECT * FROM students WHERE id = $1 FOR UPDATE', [id]);
    if (rows.length === 0 || rows[0].version !== Number(rawVersion)) {
      await client.query('ROLLBACK');
      return res.status(409).json({ message: 'La fiche a été modifiée ou supprimée. Rechargez-la avant de réessayer.' });
    }
    const grades = await client.query('SELECT * FROM grades WHERE student_id = $1 FOR UPDATE', [id]);
    const archived = await client.query(
      `INSERT INTO archive (student_id, student, archived_at, reason, grade_rows)
       VALUES ($1, $2, NOW(), $3, $4) ON CONFLICT (student_id) DO NOTHING RETURNING student_id`,
      [id, JSON.stringify(rowToStudent(rows[0])), req.body?.reason ?? null, JSON.stringify(grades.rows)]
    );
    if (archived.rowCount === 0) {
      await client.query('ROLLBACK');
      return res.status(409).json({ message: 'Une archive existe déjà pour cet élève. Vérifiez-la avant de supprimer.' });
    }
    await client.query('DELETE FROM students WHERE id = $1', [id]);
    await client.query('COMMIT');
    return res.status(204).end();
  } catch (err) {
    if (client) await client.query('ROLLBACK');
    console.error('Erreur suppression élève:', err);
    return res.status(500).json({ message: 'Erreur serveur.' });
  } finally {
    if (client) client.release();
  }
});

// ─── POST /purge-all ──────────────────────────────────────────────────────────
// Supprime TOUS les élèves (et leurs notes en cascade).
// Réservé au super admin — vérifie le mot de passe avant d'exécuter.
router.post('/purge-all', async (req, res) => {
  // 1. Seul le super admin peut déclencher cette action
  if (!req.user?.isSuperAdmin) {
    return res.status(403).json({ message: 'Action réservée au Super Administrateur.' });
  }

  const { password } = req.body;
  if (!password) {
    return res.status(400).json({ message: 'Mot de passe requis.' });
  }

  try {
    // 2. Récupérer le hash du super admin depuis la DB
    const { rows } = await pool.query(
      'SELECT password_hash FROM users WHERE id = $1 AND is_super_admin = TRUE',
      [req.user.userId]
    );
    if (rows.length === 0) {
      return res.status(403).json({ message: 'Compte super admin introuvable.' });
    }

    // 3. Vérifier le mot de passe
    const valid = await bcrypt.compare(password, rows[0].password_hash);
    if (!valid) {
      return res.status(401).json({ message: 'Mot de passe incorrect.' });
    }

    // 4. Compter les élèves avant suppression
    const { rows: countRows } = await pool.query('SELECT COUNT(*) AS total FROM students');
    const total = parseInt(countRows[0].total, 10);

    // 5. Supprimer tous les élèves (grades supprimés en CASCADE via FK)
    await pool.query('DELETE FROM students');

    return res.json({ deleted: total, message: `${total} élève(s) supprimé(s) avec succès.` });
  } catch (err) {
    console.error('Erreur purge-all:', err);
    return res.status(500).json({ message: 'Erreur serveur lors de la suppression.' });
  }
});

// ─── POST /promote ───────────────────────────────────────────────────────────
// Passage en classe supérieure : crée de nouveaux enregistrements pour l'année
// suivante selon la décision prise pour chaque élève.
// Body : { fromYear, toYear, decisions: [{ studentId, decision: 'promoted'|'repeat'|'skip' }] }
const NEXT_GRADE = {
  PS: 'MS', MS: 'GS', GS: 'CP',
  CP: 'CE1', CE1: 'CE2', CE2: 'CM1',
  CM1: 'CM2', CM2: '6EME',
  '6EME': '5EME', '5EME': '4EME', '4EME': '3EME',
  '3EME': null,
};
const GRADE_CYCLE = {
  PS: 'CYCLE1', MS: 'CYCLE1', GS: 'CYCLE1',
  CP: 'CYCLE2', CE1: 'CYCLE2', CE2: 'CYCLE2',
  CM1: 'CYCLE3', CM2: 'CYCLE3', '6EME': 'CYCLE3',
  '5EME': 'CYCLE4', '4EME': 'CYCLE4', '3EME': 'CYCLE4',
};

router.post('/promote', requireAnyPermission('students:create'), async (req, res) => {
  const { fromYear, toYear, decisions } = req.body;
  if (!fromYear || !toYear || !Array.isArray(decisions)) {
    return res.status(400).json({ message: 'fromYear, toYear et decisions sont requis.' });
  }

  let promoted = 0, repeated = 0, skipped = 0;
  const errors = [];

  for (const { studentId, decision } of decisions) {
    if (decision === 'skip') { skipped++; continue; }

    try {
      // Charger l'élève source
      const { rows } = await pool.query('SELECT * FROM students WHERE id = $1', [studentId]);
      if (rows.length === 0) { errors.push(`Élève ${studentId} introuvable.`); continue; }
      const s = rows[0];

      // Déterminer la nouvelle classe
      const newGrade = decision === 'promoted' ? (NEXT_GRADE[s.grade] ?? s.grade) : s.grade;
      const newCycle = GRADE_CYCLE[newGrade] ?? s.cycle;

      // Vérifier que cet élève n'existe pas déjà pour cette année (évite les doublons)
      const { rows: existing } = await pool.query(
        'SELECT id FROM students WHERE matricule = $1 AND school_year = $2',
        [s.matricule, toYear]
      );
      if (existing.length > 0) { skipped++; continue; }

      const newId = 'student-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
      await pool.query(
        `INSERT INTO students
          (id,student_number,matricule,first_name,last_name,common_name,date_of_birth,
           gender,nationality,birth_city,birth_country,grade,cycle,photo_url,iss_number,
           exit_date,status,family_id,parent_info,enrollment_date,school_year,badge_photo_crop)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22)`,
        [
          newId, s.student_number, s.matricule, s.first_name, s.last_name, s.common_name,
          s.date_of_birth, s.gender, s.nationality, s.birth_city, s.birth_country,
          newGrade, newCycle, s.photo_url, s.iss_number,
          null, 'actif', s.family_id,
          s.parent_info, s.enrollment_date, toYear, s.badge_photo_crop,
        ]
      );

      if (decision === 'promoted') promoted++; else repeated++;
    } catch (err) {
      errors.push(`Erreur pour ${studentId}: ${err.message}`);
    }
  }

  return res.json({ promoted, repeated, skipped, errors });
});

export default router;
