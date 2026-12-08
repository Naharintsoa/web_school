import test from 'node:test';
import assert from 'node:assert/strict';
import Twig from 'twig';
import { getDefaultTemplate } from '../../src/constants/defaultTemplates.ts';
import { getCpReportRows } from '../../src/components/classes/documents/cpReportData.ts';

const subjects = [
  { id: 'fr', name: 'Français', coefficient: 1 },
  { id: 'ma', name: 'Mathématiques', coefficient: 1 },
];
const grades = [
  { studentId: 'a', subjectId: 'fr', term: 1, score: 0 },
  { studentId: 'a', subjectId: 'fr', term: 3, score: 14.5 },
  { studentId: 'b', subjectId: 'ma', term: 2, score: 19 },
  { studentId: 'a', subjectId: 'deleted', term: 1, score: 20 },
];

test('attribue les notes aux seules matières actives et au bon élève et trimestre', () => {
  assert.deepEqual(getCpReportRows(subjects, grades, 'a'), [
    { name: 'Français', scores: ['0.00', '—', '14.50'] },
  ]);
  assert.deepEqual(getCpReportRows(subjects, grades, 'b'), [
    { name: 'Mathématiques', scores: ['—', '19.00', '—'] },
  ]);
  assert.deepEqual(getCpReportRows(subjects, grades, 'c'), []);
});

test('le relevé CP reprend la grille du modèle et conserve les notes enregistrées séparément', () => {
  const template = Twig.twig({ data: getDefaultTemplate('releve-cp-notes').code, autoescape: true, rethrow: true });
  const render = (id, name) => template.render({
    student: { firstName: name, lastName: 'Test', grade: 'CP', matricule: id },
    school: { name: 'École <Sully>', logoUrl: '/assets/logo-sully.png' },
    schoolYear: '2026-2027',
    cpGrades: getCpReportRows(subjects, grades, id),
  });
  const first = render('a', 'Alice <Test>');
  assert.match(first, /Alice &lt;Test&gt;/);
  assert.match(first, /0\.00/);
  assert.match(first, /14\.50/);
  assert.doesNotMatch(first, /19\.00/);
  assert.match(first, /COLLEGE PRIVE SULLY/);
  assert.match(first, /Questionner le monde/);
  assert.match(first, /Moyenne générale de l'élève/);
  assert.match(first, /Code d'appréciation/);
  assert.match(first, /Notes enregistrées par matière/);
  assert.match(render('b', 'Paul'), /19\.00/);
  assert.doesNotMatch(render('c', 'Zoé'), /Notes enregistrées par matière/);
});
