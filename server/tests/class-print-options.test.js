import test from 'node:test';
import assert from 'node:assert/strict';
import Twig from 'twig';
import { getClassPrintOptions } from '../../src/components/classes/documents/classPrintOptions.ts';
import { getDefaultTemplate } from '../../src/constants/defaultTemplates.ts';
import { getBilanTemplateContext } from '../../src/components/bilan/bilanTemplateContext.ts';
import { getCertificateLayoutStyle, updateCertificateColors } from '../../src/components/classes/documents/certificateColors.ts';
import { certificatePerPage, enableCustomCertificate, isCustomCertificate } from '../../src/components/classes/documents/customDocument.ts';

test('propose les impressions vérifiées pour chaque classe et année Sully', () => {
  for (const year of ['2024-2025', '2025-2026', '2026-2027']) {
    for (const grade of ['PS', 'MS', 'GS']) {
      assert.deepEqual(getClassPrintOptions('sully', year, grade).map(o => o.id),
        ['badge', 'identity', 'maternal-cover']);
    }
    for (const grade of ['CP', 'CE1', 'CE2', 'CM1', 'CM2']) {
      assert.deepEqual(getClassPrintOptions('sully', year, grade).map(o => o.id),
        ['badge', 'identity', 'bilan-cover', 'bilan-complete-cover', 'grades-cover', ...(grade === 'CP' ? ['cp-cover'] : [])]);
      assert.match(getClassPrintOptions('sully', year, grade).find(o => o.id === 'grades-cover').label, new RegExp(grade));
    }
    for (const grade of ['6EME', '5EME', '4EME', '3EME']) {
      assert.deepEqual(getClassPrintOptions('sully', year, grade).map(o => o.id),
        ['badge', 'identity', 'bilan-cover', 'bilan-complete-cover', 'reforestation-cover']);
      assert.equal(getClassPrintOptions('sully', year, grade).at(-1).label, 'Certificat de reboisement');
    }
  }
});

test('le bilan Twig personnalise chaque couverture et conserve la grille scolaire', () => {
  const template = Twig.twig({ data: getDefaultTemplate('bilan-acquis').code, autoescape: true, rethrow: true });
  const render = student => template.render({
    student,
    bilan: getBilanTemplateContext(student),
    school: { logoUrl: '/assets/logo-sully.png' },
    schoolYear: '2026-2027',
  });
  const first = render({ firstName: 'Alice <Test>', lastName: 'Rakoto', dateOfBirth: '2012-05-12', birthCity: 'Paris <ville>', grade: 'CP' });
  const second = render({ firstName: 'Paul', lastName: 'Autre', dateOfBirth: '', grade: 'CM1' });
  assert.match(first, /RAKOTO ALICE &lt;TEST&gt;/);
  assert.match(first, /12\/05\/2012/);
  assert.match(first, /Paris &lt;ville&gt;/);
  assert.match(first, /class="bilan-class current">[\s\S]*?class="bilan-class-name">CP<\/div>[\s\S]*?2026-2027/);
  assert.match(first, /Cycle 4/);
  assert.match(second, /AUTRE PAUL/);
  assert.doesNotMatch(second, /RAKOTO|<span class="bilan-city">/);
  assert.match(second, /class="bilan-class current">[\s\S]*?class="bilan-class-name">CM1<\/div>/);
  assert.match(second, /class="bilan-student-value">—/);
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

test('les certificats de scolarité et de radiation affichent la signature avant la directrice', () => {
  for (const id of ['certificat-scolarite', 'certificat-radiation']) {
    const template = Twig.twig({
      data: getDefaultTemplate(id).code,
      autoescape: true,
      rethrow: true,
    });

    const html = template.render({
      student: { firstName: 'Alice <Test>', lastName: 'RAKOTO', parentInfo: {} },
      schoolYear: '2026-2027',
      today: '14/12/2026',
    });
    assert.match(html, /Alice &lt;Test&gt;/);
    assert.match(html, /<div class="header">\s*<img class="certificate-logo" src="\/assets\/logo-sully\.png"[^>]*>\s*<div/);
    assert.match(html, /<div class="signature">[\s\S]*?<img src="\/assets\/signature-directrice\.jpg"[^>]*width:140px; height:50px;[\s\S]*?<p[^>]*>RAMANANIRAINY Norotahiana<\/p>/);
    assert.match(getCertificateLayoutStyle(id), /\.signature img\s*\{[^}]*width: 140px !important; height: 50px !important/);
  }
});

test('la personnalisation est explicite et conserve le style historique dans le code éditable', () => {
  for (const id of ['certificat-scolarite', 'certificat-radiation', 'certificat-identite', 'certificat-reboisement']) {
    const original = getDefaultTemplate(id).code;
    assert.equal(isCustomCertificate(id, original), false);
    const custom = enableCustomCertificate(id, original);
    assert.equal(isCustomCertificate(id, custom), true);
    assert.equal(enableCustomCertificate(id, custom), custom);
    assert.match(custom, /sully:custom-certificate/);
    assert.match(custom, /student\.firstName/);
    if (id === 'certificat-scolarite' || id === 'certificat-radiation') {
      assert.ok(custom.includes(getCertificateLayoutStyle(id)));
      assert.match(custom, /print-page\.certificates \.page/);
    }
    assert.doesNotThrow(() => Twig.twig({ data: custom, autoescape: true, rethrow: true }));
  }
  assert.equal(enableCustomCertificate('badge', 'contenu'), 'contenu');
});

test('la pagination personnalisée valide le nombre de certificats par feuille', () => {
  const documentWith = value => ({
    querySelector: () => value === null ? null : { getAttribute: () => value },
  });
  assert.equal(certificatePerPage(documentWith(null), 2), 2);
  assert.equal(certificatePerPage(documentWith('1'), 2), 1);
  assert.equal(certificatePerPage(documentWith('8'), 2), 8);
  for (const value of ['0', '9', '1.5', 'abc', '']) {
    assert.throws(() => certificatePerPage(documentWith(value), 2), /entier de 1 à 8/);
  }
});

test('les certificats appliquent le bleu demandé sans modifier les autres couleurs ou documents', () => {
  for (const id of ['certificat-scolarite', 'certificat-radiation']) {
    const code = getDefaultTemplate(id).code;
    assert.doesNotMatch(code, /#09438a/i);
    assert.match(code, /ul\s*\{[^}]*color:\s*#2097bf; font-weight:\s*bold/);
    assert.match(code, /\.body strong, \.body li::marker\s*\{\s*color:\s*#000/);
    const saved = '<style>.page { border: 5px solid #09438A; color: #123456; }</style>'
      + '<p style="color:#09438a">#09438a</p>';
    assert.equal(updateCertificateColors(id, saved),
      '<style>.page { border: 5px solid #2097bf; color: #123456; }</style>'
      + '<p style="color:#2097bf">#09438a</p>');
    assert.equal(updateCertificateColors(id, '<style>.x { color: #09438aff }</style>'),
      '<style>.x { color: #09438aff }</style>');
  }
  const other = '<style>.page { color: #09438a; }</style>';
  assert.equal(updateCertificateColors('bilan-acquis', other), other);
});

test('les certificats affichent uniquement quatre coins décoratifs', () => {
  for (const id of ['certificat-scolarite', 'certificat-radiation']) {
    const code = getDefaultTemplate(id).code;
    const style = getCertificateLayoutStyle(id);
    assert.match(code, /border:\s*2px dashed #2097bf;/);
    assert.match(code, /outline:\s*0;/);
    assert.match(code, /background-image:\s*linear-gradient\(#2097bf, #2097bf\)(?:,\s*linear-gradient\(#2097bf, #2097bf\)){7}/);
    assert.doesNotMatch(code, /outline:\s*[^;]*solid/i);
    assert.match(style, /border:\s*2px dashed #2097bf !important;\s*outline:\s*0 !important/);
    assert.match(style, /background-image:\s*linear-gradient\(#2097bf, #2097bf\)(?:,\s*linear-gradient\(#2097bf, #2097bf\)){7} !important/);
    assert.match(style, /background-size:\s*24px 2px, 2px 24px, 24px 2px, 2px 24px, 24px 2px, 2px 24px, 24px 2px, 2px 24px !important/);
  }
  assert.equal(getCertificateLayoutStyle('certificat-identite'), '');
  assert.equal(getCertificateLayoutStyle('bilan-acquis'), '');
});

test('les certificats réduisent l’en-tête pour dégager de l’espace', () => {
  for (const id of ['certificat-scolarite', 'certificat-radiation']) {
    const code = getDefaultTemplate(id).code;
    assert.match(code, /padding:\s*6px 16px 4px/);
    assert.match(code, /font-size:\s*16px; font-weight:\s*bold/);
    assert.match(code, /school-info\s*\{[^}]*line-height:\s*1\.2/);
    const style = getCertificateLayoutStyle(id);
    assert.match(style, /\.header\s*\{[^}]*padding:\s*6px 16px 4px !important/);
    assert.match(style, /\.school-info\s*\{\s*line-height:\s*1\.2 !important/);
  }
});

test('les certificats alignent les lignes de scolarité dans la liste de l’élève', () => {
  for (const id of ['certificat-scolarite', 'certificat-radiation']) {
    const code = getDefaultTemplate(id).code;
    assert.match(code, /<li><strong>Et de :<\/strong>[\s\S]*?<\/li>\s*<li><strong>(?:Est|A été) élève dans mon établissement<\/strong><\/li>\s*<li><strong>Depuis le :<\/strong>[\s\S]*?<\/li>\s*<li><strong>(?:Classe actuelle|Dernière classe) :<\/strong>[\s\S]*?<\/li>\s*<li><strong>Numéro matricule :<\/strong>[\s\S]*?<\/li>\s*<\/ul>/);
    const style = getCertificateLayoutStyle(id);
    assert.match(style, /ul:has\(\+ p \+ p \+ p \+ p \+ p\) \+ p \+ p \+ p \+ p\s*\{[^}]*display:\s*list-item[^}]*font-weight:\s*bold !important/);
    assert.match(style, /\.body > p, body \.page \.body > ul\s*\{\s*font-size:\s*14px !important/);
    assert.match(style, /\.body > p, body \.page \.body strong\s*\{\s*color:\s*#000 !important/);
    assert.match(style, /\.body > ul\s*\{[^}]*color:\s*#2097bf !important; font-weight:\s*bold !important/);
  }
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
