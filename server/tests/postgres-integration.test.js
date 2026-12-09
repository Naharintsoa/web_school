import test from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';

const databaseUrl = process.env.SULLY_ISOLATED_TEST_DATABASE_URL;

test('migrations et opérations API sur PostgreSQL isolé', { skip: !databaseUrl }, async t => {
  const url = new URL(databaseUrl);
  assert.equal(process.env.SULLY_ALLOW_ISOLATED_DB_TESTS, '1');
  assert.equal(url.hostname, '127.0.0.1');
  assert.match(url.pathname, /^\/sully_isolated_test(?:_[a-z0-9]+)?$/);
  assert.equal(url.search, '', 'Les paramètres de connexion ne sont pas autorisés.');
  assert.notEqual(process.env.NODE_ENV, 'production');
  process.env.DATABASE_URL = databaseUrl;
  process.env.JWT_SECRET = 'isolated-integration-test-only';
  process.env.INITIAL_ADMIN_PASSWORD = 'isolated-integration-test-only';

  const { pool, initDB } = await import('../db.js');
  let server;
  try {
    const existing = await pool.query(
      `SELECT count(*)::int AS count FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
       WHERE n.nspname='public' AND c.relkind IN ('r','p','v','m')`
    );
    assert.equal(existing.rows[0].count, 0, 'La base de test doit être vierge.');
    await initDB();
    await initDB();

    await pool.query(
      `INSERT INTO users (id,username,full_name,email,password_hash,role_id)
       VALUES ('test-prof','test-prof','Professeur test','test@example.invalid','unused','professeur')`
    );
    const { app } = await import('../app.js');
    server = await new Promise(resolve => {
      const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
    });
    const base = `http://127.0.0.1:${server.address().port}/api`;
    const admin = { Cookie: `token=${jwt.sign({ userId: 'super-admin-fixed-id' }, process.env.JWT_SECRET)}` };
    const teacher = { Cookie: `token=${jwt.sign({ userId: 'test-prof' }, process.env.JWT_SECRET)}` };
    const json = (headers, method, body) => ({
      method, headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    let student;

    await t.test('le modèle CP reste modifiable et persiste après initialisation', async () => {
      const url = `${base}/templates/releve-cp-couverture`;
      const initial = await fetch(url, { headers: admin });
      assert.equal(initial.status, 200);
      const saved = await fetch(url, json(admin, 'PUT', { code: '<p>{{ student.firstName }}</p>' }));
      assert.equal(saved.status, 200);
      await initDB();
      const restored = await fetch(url, { headers: admin });
      assert.equal((await restored.json()).code, '<p>{{ student.firstName }}</p>');
    });

    await t.test('deux utilisateurs détectent une modification concurrente', async () => {
      const created = await fetch(`${base}/students`, json(admin, 'POST', {
        firstName: 'Test', lastName: 'Isolé', grade: '6EME', school: 'sully',
        schoolYear: '2026-2027', parentInfo: {}, photoUrl: 'data:image/png;base64,aGVsbG8=',
      }));
      assert.equal(created.status, 201);
      student = await created.json();
      const overviewResponse = await fetch(`${base}/students/overview?year=2026-2027&school=sully`, { headers: teacher });
      assert.equal(overviewResponse.status, 200);
      const overview = await overviewResponse.json();
      assert.equal(overview.length, 1);
      assert.equal(overview[0].id, student.id);
      assert.equal(overview[0].hasInlinePhoto, true);
      assert.equal(overview[0].photoUrl, null);
      const photo = await fetch(`${base}/students/${student.id}/photo`, { headers: teacher });
      assert.equal(photo.status, 200);
      assert.equal(await photo.text(), 'hello');
      const otherRead = await fetch(`${base}/students/${student.id}`, { headers: teacher });
      assert.equal(otherRead.status, 200);
      const stale = await otherRead.json();
      const updated = await fetch(`${base}/students/${student.id}`, json(admin, 'PUT', { ...student, firstName: 'Modifié' }));
      assert.equal(updated.status, 200);
      student = await updated.json();
      assert.equal(student.version, stale.version + 1);
      const conflict = await fetch(`${base}/students/${student.id}`, json(teacher, 'PUT', { ...stale, firstName: 'Ancien' }));
      assert.equal(conflict.status, 403);
      const staleAdmin = await fetch(`${base}/students/${student.id}`, json(admin, 'PUT', stale));
      assert.equal(staleAdmin.status, 409);
      const latest = await fetch(`${base}/students/${student.id}`, { headers: teacher });
      assert.equal((await latest.json()).firstName, 'Modifié');

      const crop = { zoom: 175, x: 35, y: 80 };
      const cropResponse = await fetch(`${base}/students/${student.id}/badge-crop`, json(admin, 'PATCH', { version: student.version, crop }));
      assert.equal(cropResponse.status, 200);
      student = { ...student, ...(await cropResponse.json()) };
      await initDB();
      const cropRead = await fetch(`${base}/students/badge-crops?ids=${student.id}`, { headers: teacher });
      assert.deepEqual((await cropRead.json())[0].badgePhotoCrop, crop);
    });

    await t.test('notes et archivage conservent les données et refusent les versions périmées', async () => {
      const grade = {
        studentId: student.id, subjectId: 'sully-1', subjectName: 'Mathématiques',
        term: 1, score: 15, coefficient: 1, version: 0,
      };
      const created = await fetch(`${base}/grades`, json(teacher, 'POST', grade));
      assert.equal(created.status, 200);
      const saved = await created.json();
      const duplicate = await fetch(`${base}/grades`, json(teacher, 'POST', grade));
      assert.equal(duplicate.status, 409);
      const updated = await fetch(`${base}/grades`, json(teacher, 'POST', { ...saved, id: 'another-id', score: 16 }));
      assert.equal(updated.status, 200);
      const updatedGrade = await updated.json();
      assert.equal(updatedGrade.version, saved.version + 1);
      assert.equal(updatedGrade.id, saved.id);
      const stale = await fetch(`${base}/grades`, json(teacher, 'POST', { ...saved, score: 10 }));
      assert.equal(stale.status, 409);
      const filtered = await fetch(`${base}/grades?year=2026-2027&school=sully&grade=6EME`, { headers: teacher });
      assert.equal(filtered.status, 200);
      assert.equal((await filtered.json())[0].score, 16);
      const archived = await fetch(`${base}/students/${student.id}`, {
        method: 'DELETE', headers: { ...admin, 'If-Match': String(student.version) },
      });
      assert.equal(archived.status, 204);
      assert.equal((await pool.query('SELECT count(*)::int AS n FROM grades WHERE student_id=$1', [student.id])).rows[0].n, 0);
      const overwrite = await fetch(`${base}/archive`, json(admin, 'POST', {
        student: { ...student, firstName: 'Écrasement' },
      }));
      assert.equal(overwrite.status, 409);
      const restored = await fetch(`${base}/archive/${student.id}/restore`, { method: 'POST', headers: admin });
      assert.equal(restored.status, 200);
      assert.equal((await restored.json()).firstName, 'Modifié');
      const restoredCrop = await fetch(`${base}/students/badge-crops?ids=${student.id}`, { headers: teacher });
      assert.deepEqual((await restoredCrop.json())[0].badgePhotoCrop, student.badgePhotoCrop);
      const restoredGrades = await fetch(`${base}/grades/student/${student.id}`, { headers: teacher });
      const grades = await restoredGrades.json();
      assert.equal(grades.length, 1);
      assert.equal(grades[0].score, 16);
      assert.ok(grades[0].version > saved.version);
    });

    await t.test('sujets serveur, permissions et déduplication', async () => {
      function form() {
        const data = new FormData();
        for (const [key, value] of Object.entries({
          subjectId: 'sully-1', school: 'sully', year: '2026-2027', grade: '6EME', term: '1',
          requestId: 'dcd1d480-7a8a-4a37-9c60-ef6ef2404122',
        })) data.append(key, value);
        data.append('file', new Blob(['test-isolé'], { type: 'application/pdf' }), 'test.pdf');
        return data;
      }
      const denied = await fetch(`${base}/exams`, { method: 'POST', headers: teacher, body: form() });
      assert.equal(denied.status, 403);
      const first = await fetch(`${base}/exams`, { method: 'POST', headers: admin, body: form() });
      assert.equal(first.status, 201);
      const exam = await first.json();
      const retry = await fetch(`${base}/exams`, { method: 'POST', headers: admin, body: form() });
      assert.equal(retry.status, 200);
      assert.equal((await retry.json()).id, exam.id);
      const download = await fetch(`${base}/exams/${exam.id}/file`, { headers: teacher });
      assert.equal(download.status, 200);
      assert.equal(await download.text(), 'test-isolé');
      const deleted = await fetch(`${base}/exams/${exam.id}`, {
        method: 'DELETE', headers: { ...admin, 'If-Match': String(exam.version) },
      });
      assert.equal(deleted.status, 204);
    });
  } finally {
    if (server) await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    await pool.end();
  }
});
