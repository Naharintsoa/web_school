import test from 'node:test';
import assert from 'node:assert/strict';
import { generateMatricule, formatMatricule } from '../../src/utils/matricule.ts';

test('génère et formate un matricule pour une classe du site principal', () => {
  const matricule = generateMatricule({ year: '2026', grade: '6EME', sequence: 7 });
  assert.equal(matricule, '2609007');
  assert.equal(formatMatricule(matricule), '26-09-007');
});

test('refuse une classe sans code matricule défini', () => {
  assert.throws(
    () => generateMatricule({ year: '2026', grade: 'PS-A', sequence: 1 }),
    /Aucun code matricule défini pour la classe PS-A/
  );
});
