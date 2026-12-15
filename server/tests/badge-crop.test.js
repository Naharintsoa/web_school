import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import cookieParser from 'cookie-parser';
import jwt from 'jsonwebtoken';
import { pool } from '../db.js';
import students from '../routes/students.js';
import { applyBadgePhotoCrop, DEFAULT_BADGE_CROP, isBadgePhotoCrop } from '../../src/components/badges/badgePhotoCrop.ts';
import { badgePerPage, enableCustomBadge, isCustomBadge } from '../../src/components/classes/documents/customDocument.ts';
import { getDefaultTemplate } from '../../src/constants/defaultTemplates.ts';
import Twig from 'twig';

test('la personnalisation du badge est explicite et sa pagination est validée', () => {
  const original = getDefaultTemplate('badge').code;
  assert.equal(isCustomBadge('badge', original), false);
  const code = enableCustomBadge('badge', original);
  assert.equal(isCustomBadge('badge', code), true);
  assert.equal(enableCustomBadge('badge', code), code);
  assert.equal(enableCustomBadge('certificat-scolarite', original), original);
  assert.match(code, /class="badge-photo"/);
  assert.doesNotThrow(() => Twig.twig({ data: code, autoescape: true, rethrow: true }));
  const documentWith = value => ({ querySelector: () => value === null ? null : { getAttribute: () => value } });
  assert.equal(badgePerPage(documentWith(null), 8), 8);
  assert.equal(badgePerPage(documentWith('1'), 8), 1);
  assert.equal(badgePerPage(documentWith('8'), 8), 8);
  for (const value of ['0', '9', '', '1.5']) {
    assert.throws(() => badgePerPage(documentWith(value), 8), /entier de 1 à 8/);
  }
});

test('le cadrage remplit le cadre sans déformer la photo', () => {
  const styles = () => {
    const values = {};
    return { values, setProperty: (key, value, priority) => { values[key] = { value, priority }; } };
  };
  const image = { style: styles() };
  const container = { style: styles(), querySelector: () => image };
  const cell = { querySelector: () => container };
  assert.equal(applyBadgePhotoCrop(cell, DEFAULT_BADGE_CROP), true);
  assert.equal(image.style.values['object-fit'].value, 'cover');
  assert.equal(image.style.values['object-position'].value, 'center');
  assert.equal(image.style.values.width.value, '100%');
  assert.equal(image.style.values.height.value, '100%');
  applyBadgePhotoCrop(cell, { zoom: 200, x: 100, y: 0 });
  assert.equal(image.style.values.width.value, '200%');
  assert.equal(image.style.values.height.value, '200%');
  assert.equal(image.style.values.left.value, '-100%');
  assert.equal(image.style.values.top.value, '0%');
  assert.equal(container.style.values.overflow.value, 'hidden');
  assert.equal(applyBadgePhotoCrop({ querySelector: () => null }, DEFAULT_BADGE_CROP), false);
  assert.equal(isBadgePhotoCrop({ zoom: 99, x: 50, y: 50 }), false);
  assert.equal(isBadgePhotoCrop({ zoom: 300, x: 0, y: 100 }), true);
});

test('les cadrages sont persistés par élève avec permissions et version', async t => {
  const originalQuery = pool.query;
  const originalSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'test-badge-crop';
  const user = {
    id: 'manager', username: 'manager', full_name: 'Test', role_id: 'gestionnaire',
    role_label: 'Gestionnaire', is_active: true, is_super_admin: false,
    permissions: ['students:view', 'students:edit'],
  };
  const rows = new Map([
    ['a', { id: 'a', version: 1, photo_url: '/photo-a', badge_photo_crop: null }],
    ['b', { id: 'b', version: 1, photo_url: '/photo-b', badge_photo_crop: null }],
  ]);
  pool.query = async (sql, params) => {
    if (sql.includes('FROM users u')) return { rows: [user] };
    if (sql.startsWith('SELECT id, version, photo_url, badge_photo_crop')) {
      return { rows: params[0].map(id => rows.get(id)).filter(Boolean) };
    }
    if (sql.startsWith('UPDATE students SET badge_photo_crop')) {
      const row = rows.get(params[1]);
      if (!row || row.version !== params[2]) return { rows: [] };
      row.badge_photo_crop = JSON.parse(params[0]);
      row.version += 1;
      return { rows: [row] };
    }
    throw new Error(`Unexpected query: ${sql}`);
  };
  const app = express();
  app.use(express.json(), cookieParser());
  app.use('/students', students);
  const server = await new Promise(resolve => {
    const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
  });
  const base = `http://127.0.0.1:${server.address().port}/students`;
  const headers = { Cookie: `token=${jwt.sign({ userId: user.id }, process.env.JWT_SECRET)}`, 'Content-Type': 'application/json' };
  const patch = (id, body) => fetch(`${base}/${id}/badge-crop`, { method: 'PATCH', headers, body: JSON.stringify(body) });
  try {
    await t.test('valide, enregistre et recharge sans modifier les autres élèves', async () => {
      assert.equal((await patch('a', { crop: DEFAULT_BADGE_CROP })).status, 428);
      for (const crop of [{ zoom: 301, x: 50, y: 50 }, { zoom: 100, x: -1, y: 50 }, { zoom: '100', x: 50, y: 50 }]) {
        assert.equal((await patch('a', { version: 1, crop })).status, 400);
      }
      const crop = { zoom: 175, x: 30, y: 80 };
      const response = await patch('a', { version: 1, crop });
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), { version: 2, badgePhotoCrop: crop });
      assert.equal((await patch('a', { version: 1, crop: DEFAULT_BADGE_CROP })).status, 409);
      const loaded = await fetch(`${base}/badge-crops?ids=a%2Cb`, { headers });
      assert.equal(loaded.headers.get('cache-control'), 'private, no-store');
      assert.deepEqual(await loaded.json(), [
        { id: 'a', version: 2, photoUrl: '/photo-a', badgePhotoCrop: crop },
        { id: 'b', version: 1, photoUrl: '/photo-b', badgePhotoCrop: null },
      ]);
      assert.equal((await fetch(`${base}/badge-crops?ids=a%2Cabsent`, { headers })).status, 404);
    });

    await t.test('refuse les modifications sans droit et les parents', async () => {
      user.permissions = ['students:view'];
      assert.equal((await patch('a', { version: 2, crop: DEFAULT_BADGE_CROP })).status, 403);
      user.role_id = 'parent';
      assert.equal((await fetch(`${base}/badge-crops?ids=a`, { headers })).status, 403);
    });
  } finally {
    pool.query = originalQuery;
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    await pool.end();
    if (originalSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = originalSecret;
  }
});
