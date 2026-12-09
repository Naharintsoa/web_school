import test from 'node:test';
import assert from 'node:assert/strict';
import { initDB, pool } from '../db.js';

function fakeDatabase(initialSubjects, duplicateIndex = false, emptyAdmin = false, initialTemplates = []) {
  let subjects = structuredClone(initialSubjects);
  const templates = structuredClone(initialTemplates);
  let snapshot;
  const statements = [];
  let insertedAdmin;
  let released = false;
  return {
    get subjects() { return subjects; },
    get templates() { return templates; },
    get statements() { return statements; },
    get released() { return released; },
    async query(sql, params = []) {
      const statement = sql.trim();
      statements.push(statement);
      if (statement === 'BEGIN') snapshot = structuredClone(subjects);
      if (statement === 'ROLLBACK') subjects = snapshot;
      if (duplicateIndex && statement.startsWith('CREATE UNIQUE INDEX')) {
        const error = new Error('duplicate key');
        error.code = '23505';
        throw error;
      }
      if (statement.startsWith('DELETE FROM subjects')) subjects.shift();
      if (statement.startsWith('SELECT id FROM subjects')) return { rows: subjects.slice(0, 1) };
      if (statement.startsWith('SELECT id FROM roles')) {
        return { rows: [{ id: 'existing' }] };
      }
      if (statement.startsWith('SELECT id FROM users')) {
        return { rows: emptyAdmin ? [] : [{ id: 'existing' }] };
      }
      if (statement.startsWith('INSERT INTO subjects')) {
        const existing = subjects.find(subject => subject.id === params[0]);
        if (!existing) subjects.push({ id: params[0] });
        else if (statement.includes('DO UPDATE')) existing.teacher = 'replaced';
      }
      if (statement.startsWith('INSERT INTO document_templates')) {
        const existing = templates.find(template => template.id === params[0]);
        if (!existing) templates.push({ id: params[0], code: '' });
        else if (!statement.includes('ON CONFLICT (id) DO NOTHING')) existing.code = '';
      }
      if (statement.startsWith('INSERT INTO users')) insertedAdmin = params;
      return { rows: [] };
    },
    get insertedAdmin() { return insertedAdmin; },
    release() { released = true; },
  };
}

test('initialisation des matières', async t => {
  const originalConnect = pool.connect;
  try {
    await t.test('conserve les matières et enseignants existants', async () => {
      const original = [
        { id: 'francais-general', teacher: 'Enseignant personnalisé' },
        { id: 'sully-francais-3eme', teacher: 'Autre enseignant' },
        { id: 'sully-francais-4eme', teacher: 'Troisième enseignant' },
      ];
      const db = fakeDatabase(original);
      pool.connect = async () => db;
      await initDB();
      assert.deepEqual(db.subjects, original);
      assert.equal(db.statements.at(-1), 'COMMIT');
      assert.equal(db.released, true);
    });

    await t.test('initialise les matières sur une base vide', async () => {
      const db = fakeDatabase([]);
      pool.connect = async () => db;
      await initDB();
      assert.ok(db.subjects.some(subject => subject.id === 'sully-1'));
      assert.ok(db.subjects.some(subject => subject.id === 'annexe-1'));
      assert.ok(db.subjects.some(subject => subject.id === 'sully-francais-3eme'));
      assert.equal(db.statements.at(-1), 'COMMIT');
      assert.equal(db.released, true);
    });

    await t.test('initialise le modèle CP sans écraser un modèle personnalisé', async () => {
      const db = fakeDatabase([], false, false, [
        { id: 'releve-cp-couverture', code: 'modèle personnalisé' },
        { id: 'bilan-acquis', code: 'bilan personnalisé' },
      ]);
      pool.connect = async () => db;
      await initDB();
      await initDB();
      assert.equal(db.templates.find(template => template.id === 'releve-cp-couverture').code, 'modèle personnalisé');
      assert.equal(db.templates.find(template => template.id === 'bilan-acquis').code, 'bilan personnalisé');
      const emptyDb = fakeDatabase([]);
      pool.connect = async () => emptyDb;
      await initDB();
      assert.ok(emptyDb.templates.some(template => template.id === 'releve-cp-couverture'));
      assert.ok(emptyDb.templates.some(template => template.id === 'releve-cp-notes'));
      assert.ok(emptyDb.templates.some(template => template.id === 'certificat-reboisement'));
      assert.ok(emptyDb.templates.some(template => template.id === 'bilan-acquis'));
    });

    await t.test('annule l’initialisation en présence de doublons', async () => {
      const original = [{ id: 'subject-1' }, { id: 'subject-2' }];
      const db = fakeDatabase(original, true);
      pool.connect = async () => db;
      await assert.rejects(initDB(), /Doublons de matières détectés/);
      assert.deepEqual(db.subjects, original);
      assert.equal(db.statements.at(-1), 'ROLLBACK');
      assert.equal(db.released, true);
    });

    await t.test('refuse de créer le super admin sans mot de passe initial', async () => {
      const originalPassword = process.env.INITIAL_ADMIN_PASSWORD;
      delete process.env.INITIAL_ADMIN_PASSWORD;
      const db = fakeDatabase([], false, true);
      pool.connect = async () => db;
      try {
        await assert.rejects(initDB(), /INITIAL_ADMIN_PASSWORD/);
        assert.equal(db.statements.at(-1), 'ROLLBACK');
        assert.equal(db.released, true);
      } finally {
        if (originalPassword === undefined) delete process.env.INITIAL_ADMIN_PASSWORD;
        else process.env.INITIAL_ADMIN_PASSWORD = originalPassword;
      }
    });

    await t.test('utilise le mot de passe fourni pour créer le super admin', async () => {
      const originalPassword = process.env.INITIAL_ADMIN_PASSWORD;
      process.env.INITIAL_ADMIN_PASSWORD = 'temporary-test-password';
      const db = fakeDatabase([], false, true);
      pool.connect = async () => db;
      try {
        await initDB();
        assert.match(db.insertedAdmin[4], /^\$2[ab]\$/);
        assert.notEqual(db.insertedAdmin[4], process.env.INITIAL_ADMIN_PASSWORD);
        assert.equal(db.statements.at(-1), 'COMMIT');
      } finally {
        if (originalPassword === undefined) delete process.env.INITIAL_ADMIN_PASSWORD;
        else process.env.INITIAL_ADMIN_PASSWORD = originalPassword;
      }
    });
  } finally {
    pool.connect = originalConnect;
    await pool.end();
  }
});
