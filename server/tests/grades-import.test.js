import test from 'node:test';
import assert from 'node:assert/strict';
import { parseImportFile, validateImport } from '../../src/utils/gradesExportImport.ts';

test('lit un CSV de notes après chargement du module Excel', async () => {
  const originalReader = globalThis.FileReader;
  globalThis.FileReader = class {
    readAsBinaryString(file) {
      this.onload({ target: { result: file.contents } });
    }
  };
  try {
    const rows = await parseImportFile({ contents: 'Nom,Prenom,Math\nDupont,Jean,15\n' });
    const result = validateImport(rows, [{ id: 's1', lastName: 'Dupont', firstName: 'Jean' }], [
      { id: 'math', name: 'Math', coefficient: 2, teacherName: 'Prof' },
    ]);
    assert.equal(result.errors.length, 0);
    assert.equal(result.valid.length, 1);
    assert.equal(result.valid[0].student.id, 's1');
    assert.equal(result.valid[0].subjectId, 'math');
    assert.equal(result.valid[0].score, 15);
  } finally {
    if (originalReader === undefined) delete globalThis.FileReader;
    else globalThis.FileReader = originalReader;
  }
});
