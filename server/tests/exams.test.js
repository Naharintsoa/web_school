import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import cookieParser from 'cookie-parser';
import jwt from 'jsonwebtoken';
import { pool } from '../db.js';
import exams from '../routes/exams.js';

test('sujets d’examen : droits, déduplication et versions', async t => {
  const originalQuery = pool.query;
  const originalSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'test-secret-exams';
  const documents = new Map();
  let permissions = ['exams:view', 'exams:manage'];
  const user = {
    id: 'manager', username: 'manager', full_name: 'Gestionnaire',
    role_id: 'gestionnaire', role_label: 'Gestionnaire', is_active: true, is_super_admin: false,
  };
  pool.query = async (sql, params = []) => {
    if (sql.includes('FROM users u')) return { rows: [{ ...user, permissions }] };
    if (sql.startsWith('SELECT id FROM subjects')) {
      return { rows: params[0] === 'math' && params[1] === 'sully' && params[2] === '6EME' ? [{ id: 'math' }] : [] };
    }
    if (sql.startsWith('INSERT INTO exam_documents')) {
      if (documents.has(params[1])) return { rows: [] };
      const row = {
        id: params[0], request_key: params[1], subject_id: params[2], school: params[3],
        school_year: params[4], grade: params[5], term: params[6], file_name: params[7],
        file_type: params[8], file_size: params[9], checksum: params[10], content: params[11],
        uploaded_by: params[12], legacy_uploaded_at: params[13], legacy_uploaded_by: params[14],
        uploaded_at: new Date(), version: 1,
      };
      documents.set(params[1], row);
      return { rows: [row] };
    }
    const all = [...documents.values()];
    if (sql.includes('WHERE request_key = $1')) return { rows: documents.has(params[0]) ? [documents.get(params[0])] : [] };
    if (sql.startsWith('SELECT file_name, content')) return { rows: all.filter(row => row.id === params[0]) };
    if (sql.includes('WHERE subject_id = $1 AND school = $2')) {
      return { rows: all.filter(row => row.subject_id === params[0] && row.school === params[1]) };
    }
    if (sql.startsWith('UPDATE exam_documents')) {
      const row = all.find(item => item.id === params[5] && item.version === params[6]);
      if (!row) return { rows: [] };
      Object.assign(row, { subject_id: params[0], school: params[1], school_year: params[2], grade: params[3], term: params[4], version: row.version + 1 });
      return { rows: [row] };
    }
    if (sql.startsWith('DELETE FROM exam_documents')) {
      const row = all.find(item => item.id === params[0] && item.version === params[1]);
      if (row) documents.delete(row.request_key);
      return { rowCount: row ? 1 : 0 };
    }
    throw new Error(`Requête inattendue : ${sql}`);
  };
  const app = express();
  app.use(express.json(), cookieParser());
  app.use('/exams', exams);
  const server = await new Promise(resolve => {
    const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
  });
  const base = `http://127.0.0.1:${server.address().port}/exams`;
  const token = jwt.sign({ userId: 'manager' }, process.env.JWT_SECRET);
  const headers = { Cookie: `token=${token}` };
  const requestId = 'c0d07618-a4f5-4e00-b3dc-c101906d2d26';
  function form(text, legacyId) {
    const data = new FormData();
    for (const [key, value] of Object.entries({
      subjectId: 'math', school: 'sully', year: '2026-2027', grade: '6EME', term: '1',
    })) data.append(key, value);
    if (legacyId) {
      data.append('legacyId', legacyId);
      data.append('legacyUploadedAt', '2026-01-01T10:00:00.000Z');
      data.append('legacyUploadedBy', 'Ancien utilisateur');
    } else data.append('requestId', requestId);
    data.append('file', new Blob([text], { type: 'application/pdf' }), 'test.pdf');
    return data;
  }
  try {
    await t.test('refuse la modification aux lecteurs', async () => {
      permissions = ['exams:view'];
      const response = await fetch(base, { method: 'POST', headers, body: form('exemple') });
      assert.equal(response.status, 403);
      assert.equal(documents.size, 0);
      permissions = ['exams:view', 'exams:manage'];
    });

    await t.test('enregistre puis déduplique une nouvelle tentative identique', async () => {
      const first = await fetch(base, { method: 'POST', headers, body: form('exemple') });
      assert.equal(first.status, 201);
      const created = await first.json();
      const retry = await fetch(base, { method: 'POST', headers, body: form('exemple') });
      assert.equal(retry.status, 200);
      assert.equal((await retry.json()).id, created.id);
      const mismatch = await fetch(base, { method: 'POST', headers, body: form('différent') });
      assert.equal(mismatch.status, 409);
      assert.equal(documents.size, 1);
      const download = await fetch(`${base}/${created.id}/file`, { headers });
      assert.equal(download.status, 200);
      assert.equal(await download.text(), 'exemple');
      assert.equal(download.headers.get('x-content-type-options'), 'nosniff');
    });

    await t.test('déduplique les migrations locales et conserve les métadonnées', async () => {
      const first = await fetch(base, { method: 'POST', headers, body: form('ancien', 'legacy-1') });
      assert.equal(first.status, 201);
      const created = await first.json();
      assert.equal(created.uploadedBy, 'Ancien utilisateur');
      assert.equal(created.uploadedAt, '2026-01-01T10:00:00.000Z');
      const second = await fetch(base, { method: 'POST', headers, body: form('ancien', 'legacy-1') });
      assert.equal(second.status, 200);
      assert.equal((await second.json()).id, created.id);
      assert.equal(documents.size, 2);
    });

    await t.test('refuse les suppressions et modifications obsolètes', async () => {
      const current = [...documents.values()][0];
      const metadata = { subjectId: 'math', school: 'sully', year: '2026-2027', grade: '6EME', term: 1, version: 1 };
      const update = await fetch(`${base}/${current.id}`, {
        method: 'PUT', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify(metadata),
      });
      assert.equal(update.status, 200);
      const stale = await fetch(`${base}/${current.id}`, {
        method: 'DELETE', headers: { ...headers, 'If-Match': '1' },
      });
      assert.equal(stale.status, 409);
      const deletion = await fetch(`${base}/${current.id}`, {
        method: 'DELETE', headers: { ...headers, 'If-Match': '2' },
      });
      assert.equal(deletion.status, 204);
    });
  } finally {
    pool.query = originalQuery;
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    await pool.end();
    if (originalSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = originalSecret;
  }
});
