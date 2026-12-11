import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import zlib from 'zlib';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';

const databaseUrl = process.env.SULLY_ISOLATED_TEST_DATABASE_URL;

test('sauvegarde, import et restauration sur PostgreSQL isolé', { skip: !databaseUrl }, async t => {
  const url = new URL(databaseUrl);
  assert.equal(process.env.SULLY_ALLOW_ISOLATED_DB_TESTS, '1');
  assert.equal(url.hostname, '127.0.0.1');
  assert.match(url.pathname, /^\/sully_isolated_test(?:_[a-z0-9]+)?$/);
  assert.notEqual(process.env.NODE_ENV, 'production');
  const uploads = fs.mkdtempSync(path.join(os.tmpdir(), 'sully-uploads-'));
  process.env.SULLY_UPLOADS_DIR = uploads;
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
    await pool.query(
      `INSERT INTO users (id,username,full_name,email,password_hash,role_id)
       VALUES ('test-gest','test-gest','Gestionnaire','g@example.invalid','unused','gestionnaire')`
    );
    const { app } = await import('../app.js');
    server = await new Promise(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
    const base = `http://127.0.0.1:${server.address().port}/api`;
    const admin = { Cookie: `token=${jwt.sign({ userId: 'super-admin-fixed-id' }, process.env.JWT_SECRET)}` };
    const manager = { Cookie: `token=${jwt.sign({ userId: 'test-gest' }, process.env.JWT_SECRET)}` };
    const post = (headers, route, body) => fetch(`${base}${route}`, {
      method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify(body ?? {}),
    });

    fs.writeFileSync(path.join(uploads, 'photo.png'), Buffer.from([1, 2, 3, 250, 0, 7]));
    await pool.query(
      `INSERT INTO students (id, first_name, last_name, grade, school_year, school, parent_info, photo_url)
       VALUES ('s1', 'Awa', 'Rakoto', '6EME', '2026-2027', 'sully', '{"mere":"X"}', $1)`,
      [`data:image/png;base64,${crypto.randomBytes(2_500_000).toString('base64')}`]
    );
    const original = await pool.query('SELECT * FROM students WHERE id = $1', ['s1']);
    let backup;

    await t.test('réservé au super administrateur', async () => {
      assert.equal((await fetch(`${base}/backups`, { headers: manager })).status, 403);
      assert.equal((await fetch(`${base}/backups`)).status, 401);
    });

    await t.test('crée une sauvegarde vérifiable et l\'historise', async () => {
      const response = await post(admin, '/backups');
      assert.equal(response.status, 201);
      backup = await response.json();
      assert.equal(backup.summary.counts.students, 1);
      assert.equal(backup.summary.fileCount, 1);
      assert.equal(JSON.stringify(backup).includes('content'), false);
      const history = await (await fetch(`${base}/backups/history`, { headers: admin })).json();
      assert.equal(history[0].action, 'create');
    });

    await t.test('refuse un fichier corrompu ou incompatible', async () => {
      const download = await fetch(`${base}/backups/${backup.id}/download`, { headers: admin });
      assert.equal(download.status, 200);
      const file = Buffer.from(await download.arrayBuffer());
      const send = body => fetch(`${base}/backups/import`, {
        method: 'POST', headers: { ...admin, 'Content-Type': 'application/octet-stream', 'X-Filename': 'x.sullybak' }, body,
      });
      assert.equal((await send(Buffer.from('pas une sauvegarde'))).status, 400);

      const parsed = JSON.parse(zlib.gunzipSync(file));
      parsed.data.tables.students.rows[0].first_name = 'Pirate';
      assert.equal((await send(zlib.gzipSync(JSON.stringify(parsed)))).status, 400);

      const newer = JSON.parse(zlib.gunzipSync(file));
      newer.meta.schemaVersion = 999;
      const rejected = await send(zlib.gzipSync(JSON.stringify(newer)));
      assert.equal(rejected.status, 400);
      assert.match((await rejected.json()).message, /plus récente/);

      assert.equal((await send(file)).status, 201);
    });

    await t.test('la restauration exige mot de passe et confirmation', async () => {
      assert.equal((await post(admin, `/backups/${backup.id}/restore`, { password: 'isolated-integration-test-only' })).status, 400);
      assert.equal((await post(admin, `/backups/${backup.id}/restore`, { password: 'faux', confirmation: 'RESTAURER' })).status, 403);
    });

    await t.test('restaure base et fichiers après modification', async () => {
      await pool.query(`UPDATE students SET first_name = 'Modifié' WHERE id = 's1'`);
      await pool.query(`INSERT INTO students (id, first_name, last_name, grade, school_year) VALUES ('s2','Nouveau','Eleve','CP','2026-2027')`);
      fs.writeFileSync(path.join(uploads, 'photo.png'), 'autre');
      fs.writeFileSync(path.join(uploads, 'extra.png'), 'x');

      const response = await post(admin, `/backups/${backup.id}/restore`, { password: 'isolated-integration-test-only', confirmation: 'RESTAURER' });
      assert.equal(response.status, 200);
      const result = await response.json();
      assert.equal(result.filesRestored, true);

      const restored = await pool.query('SELECT * FROM students ORDER BY id');
      assert.equal(restored.rows.length, 1);
      assert.deepEqual(restored.rows[0], original.rows[0]);
      assert.deepEqual(fs.readFileSync(path.join(uploads, 'photo.png')), Buffer.from([1, 2, 3, 250, 0, 7]));
      assert.equal(fs.existsSync(path.join(uploads, 'extra.png')), false);

      const safety = await pool.query(`SELECT id FROM backups WHERE kind = 'auto-before-restore'`);
      assert.equal(safety.rows.length, 1);
    });

    await t.test('la sauvegarde de sécurité permet de revenir en arrière', async () => {
      const safety = (await pool.query(`SELECT id FROM backups WHERE kind = 'auto-before-restore'`)).rows[0];
      const response = await post(admin, `/backups/${safety.id}/restore`, { password: 'isolated-integration-test-only', confirmation: 'RESTAURER' });
      assert.equal(response.status, 200);
      const rows = (await pool.query('SELECT id, first_name FROM students ORDER BY id')).rows;
      assert.deepEqual(rows.map(r => r.first_name), ['Modifié', 'Nouveau']);
    });

    await t.test('une restauration en échec ne modifie rien', async () => {
      const bad = await pool.query('SELECT backup_id FROM backup_chunks WHERE backup_id = $1 AND seq = 0', [backup.id]);
      assert.equal(bad.rows.length, 1);
      const { getBackupContent } = await import('../services/backup.js');
      const parsed = JSON.parse(zlib.gunzipSync((await getBackupContent(backup.id)).content));
      parsed.data.tables.students.columns.push({ name: 'colonne_inconnue', type: 'text' });
      parsed.data.tables.students.rows[0].colonne_inconnue = 'x';
      parsed.meta.checksum = (await import('crypto')).createHash('sha256').update(JSON.stringify(parsed.data)).digest('hex');
      const tampered = zlib.gzipSync(JSON.stringify(parsed));
      await pool.query('DELETE FROM backup_chunks WHERE backup_id = $1', [backup.id]);
      await pool.query('INSERT INTO backup_chunks (backup_id, seq, data) VALUES ($1, 0, $2)', [backup.id, tampered]);
      await pool.query('UPDATE backups SET size_bytes = $2, sha256 = $3 WHERE id = $1',
        [backup.id, tampered.length, (await import('crypto')).createHash('sha256').update(tampered).digest('hex')]);
      const before = (await pool.query('SELECT count(*)::int AS n FROM students')).rows[0].n;
      const response = await post(admin, `/backups/${backup.id}/restore`, { password: 'isolated-integration-test-only', confirmation: 'RESTAURER' });
      assert.equal(response.status, 400);
      assert.equal((await pool.query('SELECT count(*)::int AS n FROM students')).rows[0].n, before);
      const history = await (await fetch(`${base}/backups/history`, { headers: admin })).json();
      assert.equal(history[0].status, 'failed');
    });
  } finally {
    if (server) await new Promise(resolve => server.close(resolve));
    await pool.end();
    fs.rmSync(uploads, { recursive: true, force: true });
  }
});
