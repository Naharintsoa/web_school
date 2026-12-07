import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

process.env.NODE_ENV = 'production';
const { app } = await import('../app.js');
const { pool } = await import('../db.js');

test('health et routage de production', async t => {
  const originalQuery = pool.query;
  const server = await new Promise(resolve => {
    const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    await t.test('health retourne 200 si PostgreSQL répond', async () => {
      pool.query = async query => {
        assert.equal(query, 'SELECT 1');
        return { rows: [{ '?column?': 1 }] };
      };
      const response = await fetch(`${base}/health`);
      assert.equal(response.status, 200);
      assert.equal(response.headers.get('cache-control'), 'no-store');
      assert.deepEqual(await response.json(), { status: 'ok' });
    });

    await t.test('health retourne 503 si PostgreSQL est indisponible', async () => {
      pool.query = async () => { throw new Error('database unavailable'); };
      const response = await fetch(`${base}/health`);
      assert.equal(response.status, 503);
      assert.deepEqual(await response.json(), { status: 'unavailable' });
    });

    await t.test("une route API inconnue ne renvoie pas l'application HTML", async () => {
      const response = await fetch(`${base}/api/unknown`);
      assert.equal(response.status, 404);
      assert.deepEqual(await response.json(), { message: 'Route API introuvable.' });
    });

    await t.test('un fichier photo absent renvoie 404', async () => {
      const response = await fetch(`${base}/uploads/missing-test-photo.png`);
      assert.equal(response.status, 404);
    });

    await t.test("une route frontend sert l'application de production", async () => {
      const response = await fetch(`${base}/classes`);
      assert.equal(response.status, 200);
      assert.match(response.headers.get('content-type'), /text\/html/);
      assert.match(await response.text(), /id="root"/);
    });
  } finally {
    pool.query = originalQuery;
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    await pool.end();
  }
});

test('le serveur de production refuse une configuration manquante', () => {
  const result = spawnSync(process.execPath, ['server/index.js'], {
    env: {
      ...process.env,
      NODE_ENV: 'production',
      DATABASE_URL: '',
      JWT_SECRET: '',
    },
    encoding: 'utf8',
    timeout: 60000,
  });
  assert.ifError(result.error);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Configuration manquante : DATABASE_URL, JWT_SECRET/);
});
