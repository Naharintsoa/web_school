import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import cookieParser from 'cookie-parser';
import jwt from 'jsonwebtoken';
import Twig from 'twig';
import { pool } from '../db.js';
import { requireAuth } from '../middleware/auth.js';
import studentRoutes from '../routes/students.js';
import gradeRoutes from '../routes/grades.js';
import cameraRoutes from '../routes/camera.js';
import archiveRoutes from '../routes/archive.js';
import subjectRoutes from '../routes/subjects.js';
import remarksRoutes from '../routes/bulletin-remarks.js';
import classTeachersRoutes from '../routes/class-teachers.js';
import templateRoutes from '../routes/templates.js';
import chatRoutes from '../routes/chat.js';
import councilRoutes from '../routes/council-sessions.js';
import roleRoutes from '../routes/roles.js';
import userRoutes from '../routes/users.js';

const secret = 'test-secret';
const originalSecret = process.env.JWT_SECRET;
process.env.JWT_SECRET = secret;

const token = jwt.sign({
  userId: 'user-1',
  permissions: ['admin:users'],
  isSuperAdmin: true,
}, secret);
const activeUser = {
  id: 'user-1', username: 'test', full_name: 'Test',
  role_id: 'teacher', role_label: 'Professeur', is_active: true,
  is_super_admin: false, permissions: ['grades:view'],
};

test('authentification et erreurs de base de données', async t => {
  const originalQuery = pool.query;
  const app = express();
  app.use(express.json(), cookieParser());
  app.get('/session', requireAuth, (req, res) => res.json(req.user));
  app.use('/students', studentRoutes);
  app.use('/grades', gradeRoutes);
  app.use('/camera', cameraRoutes);
  app.use('/archive', archiveRoutes);
  app.use('/subjects', subjectRoutes);
  app.use('/remarks', remarksRoutes);
  app.use('/class-teachers', classTeachersRoutes);
  app.use('/templates', templateRoutes);
  app.use('/chat', chatRoutes);
  app.use('/council', councilRoutes);
  app.use('/roles', roleRoutes);
  app.use('/users', userRoutes);
  const server = await new Promise(resolve => {
    const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  const headers = { Cookie: `token=${token}`, 'Content-Type': 'application/json' };

  try {
    await t.test('refuse les téléchargements de photos sans session', async () => {
      const response = await fetch(`${base}/camera/remove-bg`, { method: 'POST' });
      assert.equal(response.status, 401);
    });

    await t.test('utilise les permissions actuelles et non celles du jeton', async () => {
      pool.query = async () => ({ rows: [activeUser] });
      const response = await fetch(`${base}/session`, { headers });
      const session = await response.json();
      assert.equal(response.status, 200);
      assert.equal(session.isSuperAdmin, false);
      assert.deepEqual(session.permissions, ['grades:view']);
    });

    await t.test('renvoie immédiatement le code de template sauvegardé sans cache', async () => {
      let savedCode = '';
      pool.query = async (sql, params) => {
        if (sql.includes('FROM users u')) {
          return { rows: [{ ...activeUser, permissions: ['settings:view', 'settings:edit'] }] };
        }
        if (sql.startsWith('UPDATE document_templates')) savedCode = params[0];
        return { rows: [{ id: 'badge', code: savedCode }] };
      };
      const code = '<style>.badge-fields { font-size: 20px; }</style>';
      const saved = await fetch(`${base}/templates/badge`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({ code }),
      });

      assert.equal(saved.status, 200);
      const response = await fetch(`${base}/templates/badge`, { headers });
      assert.equal(response.status, 200);
      assert.equal(response.headers.get('cache-control'), 'no-store');
      assert.equal((await response.json()).code, code);
    });

    await t.test('valide et recharge un badge personnalisé avant sa génération', async () => {
      let savedCode = '';
      let writes = 0;
      pool.query = async (sql, params) => {
        if (sql.includes('FROM users u')) {
          return { rows: [{ ...activeUser, permissions: ['settings:view', 'settings:edit'] }] };
        }
        if (sql.startsWith('UPDATE document_templates')) {
          writes++;
          savedCode = params[0];
        }
        return { rows: [{ id: 'badge', code: savedCode }] };
      };
      const url = `${base}/templates/badge`;
      const invalid = await fetch(url, {
        method: 'PUT', headers, body: JSON.stringify({ code: '{% if student.firstName %}' }),
      });
      assert.equal(invalid.status, 400);
      assert.match((await invalid.json()).error, /Syntaxe Twig invalide/);
      assert.equal(writes, 0);

      const code = '<!-- sully:custom-badge --><style>.badge{color:#123456}</style>'
        + '<div class="badge">{{ student.firstName }} — {{ schoolYear }}</div>';
      assert.equal((await fetch(url, { method: 'PUT', headers, body: JSON.stringify({ code }) })).status, 200);
      const response = await fetch(url, { headers });
      const persisted = await response.json();
      assert.equal(persisted.code, code);
      const renderer = Twig.twig({ data: persisted.code, autoescape: true, rethrow: true });
      assert.match(renderer.render({ student: { firstName: 'Alice <Test>' }, schoolYear: '2026-2027' }),
        /Alice &lt;Test&gt; — 2026-2027/);
    });

    await t.test('valide, enregistre et recharge un certificat personnalisé avant sa génération', async () => {
      let savedCode = '';
      let writes = 0;
      pool.query = async (sql, params) => {
        if (sql.includes('FROM users u')) {
          return { rows: [{ ...activeUser, permissions: ['settings:view', 'settings:edit'] }] };
        }
        if (sql.startsWith('UPDATE document_templates')) {
          writes++;
          savedCode = params[0];
        }
        return { rows: [{ id: 'certificat-scolarite', code: savedCode }] };
      };
      const url = `${base}/templates/certificat-scolarite`;
      const invalid = await fetch(url, {
        method: 'PUT', headers, body: JSON.stringify({ code: '{% if student.firstName %}' }),
      });
      assert.equal(invalid.status, 400);
      assert.match((await invalid.json()).error, /Syntaxe Twig invalide/);
      assert.equal(writes, 0);

      const code = '<!-- sully:custom-certificate --><style>.page{color:#09438a}</style>'
        + '<article class="page">{{ student.firstName }} — {{ schoolYear }}</article>';
      const saved = await fetch(url, { method: 'PUT', headers, body: JSON.stringify({ code }) });
      assert.equal(saved.status, 200);
      const reloaded = await fetch(url, { headers });
      const persisted = await reloaded.json();
      assert.equal(persisted.code, code);
      const renderer = Twig.twig({ data: persisted.code, autoescape: true, rethrow: true });
      const html = renderer.render({ student: { firstName: 'Alice <Test>' }, schoolYear: '2026-2027' });
      assert.match(html, /color:#09438a/);
      assert.match(html, /Alice &lt;Test&gt; — 2026-2027/);
      assert.doesNotMatch(renderer.render({ student: { firstName: 'Paul' }, schoolYear: '2026-2027' }), /Alice/);
    });

    await t.test('autorise la lecture du bilan aux utilisateurs des notes ou des classes uniquement', async () => {
      for (const permission of ['grades:view', 'classes:view']) {
        pool.query = async (sql, params) => {
          if (sql.includes('FROM users u')) return { rows: [{ ...activeUser, permissions: [permission] }] };
          return { rows: [{ id: params[0], code: 'bilan' }] };
        };
        assert.equal((await fetch(`${base}/templates/bilan-acquis`, { headers })).status, 200);
        assert.equal((await fetch(`${base}/templates/badge`, { headers })).status, 403);
        assert.equal((await fetch(`${base}/templates/bilan-acquis`, {
          method: 'PUT', headers, body: JSON.stringify({ code: 'test' }),
        })).status, 403);
      }
    });

    await t.test('refuse un compte désactivé', async () => {
      pool.query = async () => ({ rows: [{ ...activeUser, is_active: false }] });
      const response = await fetch(`${base}/session`, { headers });
      assert.equal(response.status, 401);
    });

    await t.test('refuse les écritures sans permission sans accéder aux données', async () => {
      let queries = 0;
      pool.query = async () => { queries += 1; return { rows: [activeUser] }; };
      for (const [path, method] of [
        ['/students', 'POST'], ['/students/id', 'PUT'], ['/students/id', 'DELETE'],
        ['/grades', 'POST'], ['/grades/id', 'DELETE'], ['/archive', 'POST'],
        ['/subjects', 'POST'], ['/subjects/id', 'PUT'], ['/subjects/id', 'DELETE'],
        ['/subjects/reorder', 'PATCH'], ['/remarks/id/1', 'PUT'],
        ['/class-teachers/sully/6EME', 'PUT'], ['/templates/id', 'PUT'],
        ['/templates/id/reset', 'POST'], ['/council', 'POST'],
      ]) {
        const before = queries;
        const response = await fetch(`${base}${path}`, { method, headers, body: '{}' });
        assert.equal(response.status, 403, `${method} ${path}`);
        assert.equal(queries, before + 1, `${method} ${path} ne doit exécuter que la vérification de session`);
      }
    });

    await t.test('bloque les parents même si leur rôle inclut la lecture', async () => {
      pool.query = async () => ({ rows: [{ ...activeUser, role_id: 'parent', permissions: ['students:view', 'grades:view', 'bulletin:view'] }] });
      for (const [path, method] of [
        ['/students', 'GET'], ['/grades', 'GET'], ['/remarks/id/1', 'GET'],
        ['/remarks/batch', 'POST'], ['/chat', 'POST'], ['/council/abc', 'GET'],
      ]) {
        const response = await fetch(`${base}${path}`, {
          method, headers, ...(method === 'POST' ? { body: '{}' } : {}),
        });
        assert.equal(response.status, 403, `${method} ${path}`);
      }
    });

    await t.test('refuse la délégation de permissions supérieures', async () => {
      pool.query = async sql => {
        if (sql.includes('FROM users u')) return { rows: [{ ...activeUser, permissions: ['admin:roles', 'admin:users'] }] };
        if (sql.includes('FROM roles')) return { rows: [{ permissions: ['admin:roles', 'grades:edit'] }] };
        throw new Error('Une écriture ne doit pas être exécutée.');
      };
      const role = await fetch(`${base}/roles`, { method: 'POST', headers, body: JSON.stringify({ name: 'test', label: 'Test', permissions: ['grades:edit'] }) });
      assert.equal(role.status, 403);
      const user = await fetch(`${base}/users`, { method: 'POST', headers, body: JSON.stringify({ username: 'test', fullName: 'Test', password: 'pass', roleId: 'privileged' }) });
      assert.equal(user.status, 403);
    });

    await t.test('compte les élèves par classe sans charger leurs fiches ou photos', async () => {
      let studentQuery;
      pool.query = async (sql, params) => {
        if (sql.includes('FROM users u')) return { rows: [{ ...activeUser, permissions: ['students:view'] }] };
        studentQuery = { sql, params };
        return { rows: [{ grade: '6EME', count: 32 }, { grade: null, count: 1 }] };
      };
      const response = await fetch(`${base}/students/counts?year=2026-2027&school=sully`, { headers });
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), [{ grade: '6EME', count: 32 }, { grade: null, count: 1 }]);
      assert.deepEqual(studentQuery.params, ['2026-2027', 'sully']);
      assert.match(studentQuery.sql, /SELECT grade, COUNT\(\*\)::integer AS count/);
      assert.match(studentQuery.sql, /school_year IS NULL/);
      assert.match(studentQuery.sql, /school IS NULL/);
      assert.match(studentQuery.sql, /GROUP BY grade/);
    });

    await t.test('filtre les fiches par classe sans retirer les photos', async () => {
      let studentQuery;
      pool.query = async (sql, params) => {
        if (sql.includes('FROM users u')) return { rows: [{ ...activeUser, permissions: ['students:view'] }] };
        studentQuery = { sql, params };
        return { rows: [{ id: 'student-1', first_name: 'Test', last_name: 'Élève', photo_url: 'data:image/png;base64,photo', parent_info: {} }] };
      };
      const response = await fetch(`${base}/students?year=2026-2027&school=sully&grade=6EME`, { headers });
      assert.equal(response.status, 200);
      assert.equal((await response.json())[0].photoUrl, 'data:image/png;base64,photo');
      assert.deepEqual(studentQuery.params, ['2026-2027', 'sully', '6EME']);
      assert.match(studentQuery.sql, /grade = \$3/);
      assert.match(studentQuery.sql, /SELECT \*/);
    });

    await t.test('charge une liste légère sans envoyer les photos intégrées', async () => {
      let studentQuery;
      pool.query = async (sql, params) => {
        if (sql.includes('FROM users u')) return { rows: [{ ...activeUser, permissions: ['students:view'] }] };
        studentQuery = { sql, params };
        return { rows: [
          { id: 'one', version: 3, first_name: 'Test', last_name: 'Un', date_of_birth: '2018-01-01', enrollment_date: '2026-09-10', birth_city: 'Antananarivo', grade: 'CP', father_name: 'Parent', photo_url: null, has_inline_photo: true },
          { id: 'two', version: 1, first_name: 'Test', last_name: 'Deux', enrollment_date: null, father_name: null, photo_url: '/uploads/photo.png', has_inline_photo: false },
        ] };
      };
      const response = await fetch(`${base}/students/overview?year=2026-2027&school=sully&grade=CP`, { headers });
      assert.equal(response.status, 200);
      const students = await response.json();
      assert.deepEqual(students.map(s => [s.id, s.photoUrl, s.hasInlinePhoto]), [
        ['one', null, true], ['two', '/uploads/photo.png', false],
      ]);
      assert.equal(students[0].birthCity, 'Antananarivo');
      assert.deepEqual(students.map(s => s.enrollmentDate), ['2026-09-10', null]);
      assert.deepEqual(studentQuery.params, ['2026-2027', 'sully', 'CP']);
      assert.match(studentQuery.sql, /enrollment_date/);
      assert.match(studentQuery.sql, /CASE WHEN photo_url LIKE 'data:%' THEN NULL/);
      assert.match(studentQuery.sql, /grade = \$3/);
      assert.doesNotMatch(studentQuery.sql, /SELECT \*/);
    });

    await t.test('sert les photos intégrées à la demande sans cache persistant', async () => {
      let photo = 'data:image/png;base64,aGVsbG8=';
      pool.query = async sql => {
        if (sql.includes('FROM users u')) return { rows: [{ ...activeUser, permissions: ['students:view'] }] };
        return { rows: [{ photo_url: photo }] };
      };
      const response = await fetch(`${base}/students/one/photo`, { headers });
      assert.equal(response.status, 200);
      assert.equal(response.headers.get('content-type'), 'image/png');
      assert.match(response.headers.get('cache-control'), /no-store/);
      assert.equal(await response.text(), 'hello');

      photo = 'data:image/svg+xml;charset=utf-8,%3Csvg%2F%3E';
      const svg = await fetch(`${base}/students/one/photo`, { headers });
      assert.equal(svg.status, 200);
      assert.equal(await svg.text(), '<svg/>');

      photo = 'data:image/png;base64,invalid!';
      assert.equal((await fetch(`${base}/students/one/photo`, { headers })).status, 422);
    });

    await t.test('refuse la liste légère et les photos sans permission élèves', async () => {
      pool.query = async () => ({ rows: [activeUser] });
      for (const route of ['/students/overview', '/students/one/photo']) {
        const response = await fetch(`${base}${route}`, { headers });
        assert.equal(response.status, 403, route);
      }
    });

    await t.test('compte les archives sans charger les fiches archivées', async () => {
      let archiveQuery;
      pool.query = async sql => {
        if (sql.includes('FROM users u')) return { rows: [{ ...activeUser, permissions: ['archive:view'] }] };
        archiveQuery = sql;
        return { rows: [{ count: 15 }] };
      };
      const response = await fetch(`${base}/archive/count`, { headers });
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), { count: 15 });
      assert.match(archiveQuery, /^SELECT COUNT\(\*\)/);
    });

    await t.test('charge les professeurs principaux de tout un établissement', async () => {
      let teacherQuery;
      pool.query = async (sql, params) => {
        if (sql.includes('FROM users u')) return { rows: [{ ...activeUser, permissions: ['students:view'] }] };
        teacherQuery = { sql, params };
        return { rows: [
          { school: 'sully', grade: '6EME', teacher_name: 'Professeur A' },
          { school: 'sully', grade: '5EME', teacher_name: 'Professeur B' },
        ] };
      };
      const response = await fetch(`${base}/class-teachers?school=sully`, { headers });
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), [
        { school: 'sully', grade: '6EME', teacherName: 'Professeur A' },
        { school: 'sully', grade: '5EME', teacherName: 'Professeur B' },
      ]);
      assert.deepEqual(teacherQuery.params, ['sully']);
    });

    await t.test('filtre les notes par année, établissement et classe', async () => {
      let gradeQuery;
      pool.query = async (sql, params) => {
        if (sql.includes('FROM users u')) return { rows: [activeUser] };
        gradeQuery = { sql, params };
        return { rows: [] };
      };
      const response = await fetch(`${base}/grades?year=2026-2027&school=sully&grade=6EME`, { headers });
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), []);
      assert.deepEqual(gradeQuery.params, ['2026-2027', 'sully', '6EME']);
      assert.match(gradeQuery.sql, /JOIN students/);
      assert.match(gradeQuery.sql, /s\.grade = \$3/);
    });

    await t.test('refuse un filtre de notes incomplet', async () => {
      pool.query = async () => ({ rows: [activeUser] });
      const response = await fetch(`${base}/grades?year=2026-2027`, { headers });
      assert.equal(response.status, 400);
    });

    await t.test('signale une panne de base de données', async () => {
      pool.query = async () => { throw new Error('database unavailable'); };
      const response = await fetch(`${base}/session`, { headers });
      assert.equal(response.status, 500);
    });

    for (const method of ['POST', 'PUT']) {
      await t.test(`${method} élève signale les erreurs de recherche de famille`, async () => {
        let calls = 0;
        pool.query = async () => {
          if (calls++ === 0) return { rows: [{ ...activeUser, permissions: ['students:create', 'students:edit'] }] };
          throw new Error('database unavailable');
        };
        const path = method === 'POST' ? '/students' : '/students/student-1';
        const response = await fetch(`${base}${path}`, {
          method, headers, body: JSON.stringify({ version: 1, parentInfo: { fatherPhone: '123' } }),
        });
        assert.equal(response.status, 500);
        assert.deepEqual(await response.json(), { message: 'Erreur serveur.' });
      });
    }
  } finally {
    pool.query = originalQuery;
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    await pool.end();
    if (originalSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = originalSecret;
  }
});
