import test from 'node:test';
import assert from 'node:assert/strict';
import Twig from 'twig';
import { getDefaultTemplate } from '../../src/constants/defaultTemplates.ts';

test('le relevé CP reprend la grille sans afficher les notes enregistrées par matière', () => {
  const template = Twig.twig({ data: getDefaultTemplate('releve-cp-notes').code, autoescape: true, rethrow: true });
  const render = name => template.render({
    student: { firstName: name, lastName: 'Test', grade: 'CP', matricule: 'a' },
    school: { name: 'École <Sully>', logoUrl: '/assets/logo-sully.png' },
    schoolYear: '2026-2027',
    cpGrades: [{ name: 'Français', scores: ['0.00', '—', '14.50'] }],
  });
  const first = render('Alice <Test>');
  assert.match(first, /Alice &lt;Test&gt;/);
  assert.match(first, /COLLEGE PRIVE SULLY/);
  assert.match(first, /Questionner le monde/);
  assert.match(first, /Moyenne générale de l'élève/);
  assert.match(first, /Code d'appréciation/);
  assert.doesNotMatch(first, /Notes enregistrées par matière|0\.00|14\.50/);
});

test('fusionne les secondes colonnes des trimestres et place les codes dans les premières', () => {
  const template = Twig.twig({ data: getDefaultTemplate('releve-cp-notes').code, autoescape: true, rethrow: true });
  const html = template.render({
    student: { firstName: 'Alice', lastName: 'Test', grade: 'CP', matricule: 'a' },
    school: { name: 'Sully', logoUrl: '/assets/logo-sully.png' },
    schoolYear: '2026-2027',
  });
  const mainTable = html.match(/<table class="cp-table">([\s\S]*?)<\/table>/)?.[1];
  assert.ok(mainTable);
  const body = mainTable.match(/<tbody>([\s\S]*?)<\/tbody>/)?.[1];
  assert.ok(body);
  const rows = [...body.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map(([, row]) => row);
  assert.equal(rows.length, 31);
  assert.equal((rows[0].match(/rowspan="0"/g) ?? []).length, 3);

  const codeRow = rows.find(row => row.includes('cp-code-label'));
  assert.equal(codeRow, '<td colspan="3"></td><td class="cp-code-label">Code</td><td class="cp-code-label">Code</td><td class="cp-code-label">Code</td>');
});
