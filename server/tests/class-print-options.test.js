import test from 'node:test';
import assert from 'node:assert/strict';
import Twig from 'twig';
import { getClassPrintOptions } from '../../src/components/classes/documents/classPrintOptions.ts';
import { getDefaultTemplate } from '../../src/constants/defaultTemplates.ts';

test('propose les impressions vérifiées pour chaque classe et année Sully', () => {
  for (const year of ['2024-2025', '2025-2026', '2026-2027']) {
    for (const grade of ['PS', 'MS', 'GS']) {
      assert.deepEqual(getClassPrintOptions('sully', year, grade).map(o => o.id),
        ['badge', 'identity', 'maternal-cover']);
    }
    for (const grade of ['CP', 'CE1', 'CE2', 'CM1', 'CM2']) {
      assert.deepEqual(getClassPrintOptions('sully', year, grade).map(o => o.id),
        ['badge', 'identity', 'bilan-cover', 'bilan-complete-cover', 'grades-cover']);
      assert.match(getClassPrintOptions('sully', year, grade).at(-1).label, new RegExp(grade));
    }
    for (const grade of ['6EME', '5EME', '4EME', '3EME']) {
      assert.deepEqual(getClassPrintOptions('sully', year, grade).map(o => o.id),
        ['badge', 'identity', 'bilan-cover', 'bilan-complete-cover', 'reforestation-cover']);
      assert.equal(getClassPrintOptions('sully', year, grade).at(-1).label, 'Certificat de reboisement');
    }
  }
});

test('le badge affiche le logo, les informations de l’élève et l’année scolaire', () => {
  const template = Twig.twig({
    data: getDefaultTemplate('badge').code,
    autoescape: true,
    rethrow: true,
  });
  const html = template.render({
    student: {
      firstName: 'Alice <Test>',
      lastName: 'RAKOTO',
      matricule: 'CP-001',
      grade: 'CP',
      photoUrl: '/photos/alice.png',
    },
    school: { name: 'Collège Sully', logoUrl: '/assets/logo-sully.png' },
    schoolYear: '2026-2027',
  });

  assert.match(html, /class="badge-logo" src="\/assets\/logo-sully\.png"/);
  assert.match(html, /COLLEGE PRIVE SULLY/);
  assert.match(html, /Année scolaire 2026-2027/);
  assert.match(html, /Matricule :<\/strong> <span class="blue">CP-001/);
  assert.match(html, /Nom :<\/strong> <span class="blue">RAKOTO/);
  assert.match(html, /Prénoms :<\/strong> <span class="blue">Alice &lt;Test&gt;/);
  assert.match(html, /Classe :<\/strong> <span class="blue">CP/);
  assert.match(html, /class="badge-photo">[\s\S]*src="\/photos\/alice\.png"/);
  assert.ok(html.indexOf('<header class="badge-header">') < html.indexOf('<img class="badge-logo"'));
  assert.ok(html.indexOf('<img class="badge-logo"') < html.indexOf('<div class="badge-fields">'));
  assert.ok(html.indexOf('<div class="badge-fields">') < html.indexOf('<div class="badge-photo">'));
});

test('le template de reboisement personnalise chaque certificat et échappe les noms', () => {
  const template = Twig.twig({
    data: getDefaultTemplate('certificat-reboisement').code,
    autoescape: true,
    rethrow: true,
  });
  const first = template.render({
    student: { firstName: 'Alice <Test>', lastName: 'RAKOTO', grade: '3EME' },
  });
  const second = template.render({
    student: { firstName: 'Paul', lastName: 'ANDRIA', grade: '3EME' },
  });

  assert.match(first, /RAKOTO Alice &lt;Test&gt;/);
  assert.match(first, /Classe de 3EME/);
  assert.match(first, /CERTIFICAT DE PARTICIPATION/);
  assert.match(first, /Amboatomitsangana - Commune Ambohitrabiby/);
  assert.match(first, /EDAEN-MADAGASCAR/);
  assert.match(first, /Hoan'i Madagasikara/);
  assert.match(second, /ANDRIA Paul/);
  assert.doesNotMatch(second, /RAKOTO/);
});

test('ne devine pas la configuration des années ou établissements non vérifiés', () => {
  assert.equal(getClassPrintOptions('sully', '2027-2028', 'CP'), null);
  assert.equal(getClassPrintOptions('sully-annexe', '2026-2027', 'CP-A'), null);
  assert.equal(getClassPrintOptions('sully', '2026-2027', 'CP-A'), null);
});

test('la couverture CP utilise les données de chaque élève et échappe le texte', () => {
  const template = Twig.twig({ data: getDefaultTemplate('releve-cp-couverture').code, autoescape: true, rethrow: true });
  const first = template.render({ student: { firstName: 'Alice <Test>', lastName: 'Exemple', grade: 'CP', matricule: '123' }, schoolYear: '2026-2027' });
  const second = template.render({ student: { firstName: 'Paul', lastName: 'Autre', grade: 'CP', matricule: '456' }, schoolYear: '2026-2027' });
  assert.match(first, /Alice &lt;Test&gt;/);
  assert.match(first, /2026-2027/);
  assert.match(first, /123/);
  assert.match(first, /Trimestre 1/);
  assert.match(first, /Trimestre 2/);
  assert.match(first, /Trimestre 3/);
  assert.match(first, /Mathématiques/);
  assert.match(first, /Moyenne générale de l'élève/);
  assert.doesNotMatch(first, /<td>[^<]+<\/td>/);
  assert.match(second, /Paul/);
  assert.doesNotMatch(second, /Alice/);
});
