/**
 * Templates Twig par défaut pour chaque type de document.
 * Variables disponibles :
 *   student.firstName, student.lastName, student.matricule, student.grade
 *   student.dateOfBirth, student.enrollmentDate, student.photoUrl
 *   student.issNumber, student.schoolYear
 *   student.parentInfo.fatherName, student.parentInfo.motherName
 *   schoolYear  — année scolaire courante
 *   today       — date du jour (fr-FR)
 */

export interface DocumentTemplate {
  id: string;
  name: string;
  description: string;
  code: string;
}

// ─── Badge ────────────────────────────────────────────────────────────────────

const BADGE_DEFAULT = `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<style>
  body { font-family: Arial, sans-serif; font-size: 12px; margin: 0; padding: 8px; }
  .badge-item {
    height: 6.8cm;
    padding: 8px;
    border: 2px double #000;
    box-sizing: border-box;
    width: 100%;
  }
  .badge-row {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    margin-bottom: 10px;
  }
  .badge-info { flex: 1; margin-right: 10px; }
  .badge-logo {
    width: 80px; height: 80px;
    border-radius: 50%;
    background: linear-gradient(135deg, #1a5fa8, #2097bf);
    border: 2px solid #c8d8ea;
    display: flex; align-items: center; justify-content: center;
    margin-bottom: 6px;
  }
  .badge-logo-text { color: #fff; font-size: 32px; font-weight: bold; font-family: serif; }
  .badge-photo {
    width: 100px; min-height: 85px;
    border: 1px solid #ccc;
    border-radius: 4px;
    overflow: hidden;
    display: flex; align-items: center; justify-content: center;
    font-size: 10px; color: #555;
    text-align: center;
  }
  .badge-photo img { width: 100%; height: 100%; object-fit: cover; object-position: top center; display: block; }
  .blue { color: #007BFF; font-weight: bold; }
  @media print { .badge-item { page-break-inside: avoid; } }
</style>
</head>
<body>
<div class="badge-item">
  <div class="badge-row">
    <div class="badge-info">
      <div class="badge-logo">
        <span class="badge-logo-text">C</span>
      </div>
      COLLÈGE PRIVÉ SULLY<br>
      {{ schoolYear }}<br><br>
      Matricule : <span class="blue">{{ student.matricule }}</span><br>
      Prénoms : <span class="blue">{{ student.firstName }}</span><br>
      Classe : <span class="blue">{{ student.grade }}</span>
    </div>
    <div class="badge-photo">
      {% if student.photoUrl %}
        <img src="{{ student.photoUrl }}" alt="photo">
      {% else %}
        <span style="padding: 8px;">
          {{ student.firstName|slice(0, 1)|upper }}{{ student.lastName|slice(0, 1)|upper }}
        </span>
      {% endif %}
    </div>
  </div>
</div>
</body>
</html>`;

// ─── Certificat de Scolarité ──────────────────────────────────────────────────

const CERTIFICAT_SCOLARITE_DEFAULT = `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<style>
  body { font-family: 'Times New Roman', serif; font-size: 12px; margin: 0; padding: 0; }
  .page {
    width: 20cm; min-height: 14cm;
    border: 5px solid #09438a;
    border-radius: 10px;
    background: #ffffff;
    padding: 0;
    box-sizing: border-box;
    margin: 25px;
  }
  .header {
    display: flex;
    align-items: center;
    padding: 12px 16px 8px;
    border-bottom: 1px solid #e0e0e0;
  }
  .school-name {
    font-size: 18px; font-weight: bold;
    color: #09438a; text-transform: uppercase;
    margin-bottom: 4px;
  }
  .school-info { font-size: 10px; line-height: 1.4; color: #333; }
  .title {
    text-align: center; font-weight: bold;
    font-size: 13px; color: #09438a;
    margin: 10px 0 8px;
    text-transform: uppercase;
  }
  .body { padding: 0 50px; }
  .intro { font-size: 12px; margin-bottom: 8px; }
  ul { margin: 4px 0; padding-left: 1cm; font-size: 12px; line-height: 1.5; }
  ul li { margin-bottom: 1px; }
  strong { color: #09438a; }
  .signature { text-align: right; margin-right: 20px; margin-top: 12px; padding-bottom: 12px; }
  @media print {
    body, html { overflow: hidden; }
    .page { page-break-before: always; }
  }
</style>
</head>
<body>
<div class="page">
  <div class="header">
    <div style="text-align: center; flex-grow: 1;">
      <div class="school-name">COLLEGE PRIVE SULLY</div>
      <div class="school-info">
        Lot IV A 16 bis Ambodivonkely Ambohimanarina<br>
        Tél : <strong>020 85 234 94</strong> — <strong>034 16 351 52</strong> | Email : <strong>sully@moov.mg</strong><br>
        CISCO Antananarivo Ville Code : <strong>101 011 793 ZAP VI</strong><br>
        AO N° 036/2019 - DRENETP/ANALA/AO du 21/11/19
      </div>
    </div>
  </div>

  <div class="title">CERTIFICAT DE SCOLARITÉ {{ schoolYear }}</div>

  <div class="body">
    <p class="intro">
      Je soussignée, <strong>RAMANANIRAINY Norotahiana</strong>, Directrice nominale de l'école SULLY,
      certifie sur l'honneur que l'élève :
    </p>

    <ul>
      <li><strong>Nom :</strong> {{ student.lastName }}</li>
      <li><strong>Prénoms :</strong> {{ student.firstName }}</li>
      <li><strong>Né(e) le :</strong> {{ student.dateOfBirth }}</li>
      <li><strong>À :</strong> Antananarivo</li>
      <li><strong>Fils/Fille de :</strong> {{ student.parentInfo.fatherName }}</li>
      <li><strong>Et de :</strong> {{ student.parentInfo.motherName }}</li>
    </ul>

    <p style="font-size:12px;"><strong>Est élève dans mon établissement</strong></p>
    <p style="font-size:12px;"><strong>Depuis le :</strong> {{ student.enrollmentDate }}</p>
    <p style="font-size:12px;"><strong>Classe actuelle :</strong> {{ student.grade }}</p>
    <p style="font-size:12px;"><strong>Numéro matricule :</strong> {{ student.matricule }}</p>

    <p style="text-align:center; font-size:12px; margin-top:10px;">
      Ce certificat lui est délivré pour servir et valoir ce que de droit.
    </p>
  </div>

  <div class="signature">
    <p style="font-size:10px;">Antananarivo, le {{ today }}</p>
    <p style="margin-top:40px; font-size:12px; font-weight:bold;">RAMANANIRAINY Norotahiana</p>
  </div>
</div>
</body>
</html>`;

// ─── Certificat de Radiation ──────────────────────────────────────────────────

const CERTIFICAT_RADIATION_DEFAULT = `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<style>
  body { font-family: 'Times New Roman', serif; font-size: 12px; margin: 0; padding: 0; }
  .page {
    width: 20cm; min-height: 14cm;
    border: 5px solid #09438a;
    border-radius: 10px;
    background: #ffffff;
    padding: 0;
    box-sizing: border-box;
    margin: 25px;
  }
  .header {
    display: flex;
    align-items: center;
    padding: 12px 16px 8px;
    border-bottom: 1px solid #e0e0e0;
  }
  .school-name {
    font-size: 18px; font-weight: bold;
    color: #09438a; text-transform: uppercase;
    margin-bottom: 4px;
  }
  .school-info { font-size: 10px; line-height: 1.4; color: #333; }
  .title {
    text-align: center; font-weight: bold;
    font-size: 13px; color: #09438a;
    margin: 10px 0 8px;
    text-transform: uppercase;
  }
  .body { padding: 0 50px; }
  .intro { font-size: 12px; margin-bottom: 8px; }
  ul { margin: 4px 0; padding-left: 1cm; font-size: 12px; line-height: 1.5; }
  ul li { margin-bottom: 1px; }
  strong { color: #09438a; }
  .signature { text-align: right; margin-right: 20px; margin-top: 12px; padding-bottom: 12px; }
  @media print {
    body, html { overflow: hidden; }
    .page { page-break-before: always; }
  }
</style>
</head>
<body>
<div class="page">
  <div class="header">
    <div style="text-align: center; flex-grow: 1;">
      <div class="school-name">COLLEGE PRIVE SULLY</div>
      <div class="school-info">
        Lot IV A 16 bis Ambodivonkely Ambohimanarina<br>
        Tél : <strong>020 85 234 94</strong> — <strong>034 16 351 52</strong> | Email : <strong>sully@moov.mg</strong><br>
        CISCO Antananarivo Ville Code : <strong>101 011 793 ZAP VI</strong><br>
        AO N° 036/2019 - DRENETP/ANALA/AO du 21/11/19
      </div>
    </div>
  </div>

  <div class="title">CERTIFICAT DE RADIATION {{ schoolYear }}</div>

  <div class="body">
    <p class="intro">
      Je soussignée, <strong>RAMANANIRAINY Norotahiana</strong>, Directrice nominale de l'école SULLY,
      certifie que l'élève ci-dessous a quitté l'établissement :
    </p>

    <ul>
      <li><strong>Nom :</strong> {{ student.lastName }}</li>
      <li><strong>Prénoms :</strong> {{ student.firstName }}</li>
      <li><strong>Né(e) le :</strong> {{ student.dateOfBirth }}</li>
      <li><strong>À :</strong> Antananarivo</li>
      <li><strong>Fils/Fille de :</strong> {{ student.parentInfo.fatherName }}</li>
      <li><strong>Et de :</strong> {{ student.parentInfo.motherName }}</li>
    </ul>

    <p style="font-size:12px;"><strong>A été élève dans mon établissement</strong></p>
    <p style="font-size:12px;"><strong>Depuis le :</strong> {{ student.enrollmentDate }}</p>
    <p style="font-size:12px;"><strong>Dernière classe :</strong> {{ student.grade }}</p>
    <p style="font-size:12px;"><strong>Numéro matricule :</strong> {{ student.matricule }}</p>

    <p style="text-align:center; font-size:12px; margin-top:10px;">
      Ce certificat de radiation lui est délivré pour servir et valoir ce que de droit.
    </p>
  </div>

  <div class="signature">
    <p style="font-size:10px;">Antananarivo, le {{ today }}</p>
    <p style="margin-top:40px; font-size:12px; font-weight:bold;">RAMANANIRAINY Norotahiana</p>
  </div>
</div>
</body>
</html>`;

// ─── Certificat d'Identité ────────────────────────────────────────────────────

const CERTIFICAT_IDENTITE_DEFAULT = `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<style>
  body { font-family: 'Times New Roman', serif; font-size: 11px; margin: 0; padding: 8px; }
  .card-wrapper {
    width: 98mm; min-height: 135mm;
    padding: 3mm; box-sizing: border-box;
  }
  .card-border {
    width: 100%;
    border: 1.5mm double #2097bf;
    padding: 3.5mm;
    box-sizing: border-box;
    display: flex; flex-direction: column; gap: 2.5mm;
    min-height: 128mm;
  }
  .card-header { display: flex; align-items: flex-start; gap: 3mm; }
  .photo-box {
    width: 28mm; height: 35mm;
    border: 0.3mm solid #000;
    flex-shrink: 0; background: #f9f9f9;
    overflow: hidden;
  }
  .photo-box img { width: 100%; height: 100%; object-fit: cover; object-position: top center; }
  .card-title {
    flex: 1; text-align: center; padding-top: 2mm;
    line-height: 1.5; color: #09448a; font-size: 11.5px;
  }
  .divider { border-top: 0.2mm solid #2097bf; margin: 1mm 0; }
  .info-table { width: 100%; border-collapse: collapse; }
  .info-table td { padding: 0.5mm 1mm; vertical-align: top; }
  .info-label { font-weight: bold; white-space: nowrap; width: 30%; color: #222; }
  .info-value { font-weight: bold; }
  .blue { color: #2097bf; }
  .red { color: #cc0000; }
  .vacc-table { border-collapse: collapse; flex: 1; }
  .vacc-table td { border: 0.3mm solid #000; width: 12mm; height: 6mm; padding: 0; }
  .signatures {
    display: flex; justify-content: space-between;
    margin-top: auto; padding-top: 10mm;
    font-size: 10px; text-align: center;
  }
  .signatures div { flex: 1; text-align: center; font-style: italic; color: #444; }
  @media print { .card-wrapper { page-break-inside: avoid; } }
</style>
</head>
<body>
<div class="card-wrapper">
  <div class="card-border">

    <div class="card-header">
      <div class="photo-box">
        {% if student.photoUrl %}
          <img src="{{ student.photoUrl }}" alt="photo">
        {% endif %}
      </div>
      <div class="card-title">
        <strong>CARTE D'IDENTITÉ SCOLAIRE</strong><br>
        <strong>COLLÈGE PRIVÉ SULLY</strong><br>
        <strong>Année scolaire {{ schoolYear }}</strong>
      </div>
    </div>

    <div class="divider"></div>

    <div>
      <p style="margin:0;line-height:1.4;">
        Je, <strong>RAMANANIRAINY Norotahiana</strong>, certifie que
      </p>
      <table class="info-table">
        <tbody>
          <tr>
            <td class="info-label">Nom :</td>
            <td class="info-value blue">{{ student.lastName|upper }}</td>
          </tr>
          <tr>
            <td class="info-label">Prénoms :</td>
            <td class="info-value blue">{{ student.firstName }}</td>
          </tr>
          <tr>
            <td class="info-label">Né(e) le :</td>
            <td class="info-value blue">{{ student.dateOfBirth }}</td>
          </tr>
          <tr>
            <td class="info-label">N° Matricule :</td>
            <td class="info-value blue">{{ student.matricule }}</td>
          </tr>
        </tbody>
      </table>
      <p style="margin:1mm 0 0;line-height:1.4;">
        {{ student.lastName|upper }} {{ student.firstName }} est élève dans mon établissement.
      </p>
      <div style="display:flex;gap:2mm;margin-top:1mm;">
        <span class="info-label">N° Matricule ISS :</span>
        <span class="info-value red">{{ student.issNumber }}</span>
      </div>
    </div>

    <div style="display:flex;align-items:flex-start;gap:3mm;margin-top:1mm;">
      <div style="width:45%;font-weight:bold;line-height:2;white-space:nowrap;font-size:10.5px;">
        <div>Primo vaccination</div>
        <div>Revaccination</div>
      </div>
      <table class="vacc-table">
        <tbody>
          <tr><td></td><td></td></tr>
          <tr><td></td><td></td></tr>
        </tbody>
      </table>
    </div>

    <div class="signatures">
      <div>Signature et cachet</div>
      <div>Cachet I.S.S</div>
      <div>Signature de l'élève</div>
    </div>

  </div>
</div>
</body>
</html>`;

// ─── Couverture du relevé CP ──────────────────────────────────────────────────

const RELEVE_CP_COVER_DEFAULT = `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8">
<style>
  .releve-cp-cover {
    box-sizing: border-box; min-height: 270mm; padding: 8mm;
    color: #23395d; font-family: Arial, sans-serif;
  }
  .releve-cp-school { font-size: 13pt; font-weight: bold; }
  .releve-cp-year { color: #526882; font-size: 9pt; margin-top: 2mm; }
  .releve-cp-title { margin: 4mm 0 3mm; font-size: 19pt; }
  .releve-cp-details { display: flex; flex-wrap: wrap; gap: 2mm 7mm; margin-bottom: 4mm; font-size: 9pt; }
  .releve-cp-table { width: 100%; border-collapse: collapse; table-layout: fixed; font-size: 8pt; }
  .releve-cp-table th, .releve-cp-table td { border: 1px solid #aebccd; padding: 1mm 2mm; line-height: 1.15; }
  .releve-cp-table thead th { background: #dce8f3; text-align: center; }
  .releve-cp-table thead th:first-child { width: 55%; text-align: left; }
  .releve-cp-table .releve-cp-group { background: #edf3f8; text-align: left; }
  .releve-cp-table tbody th[scope="row"] { text-align: left; font-weight: normal; }
  .releve-cp-table td { height: 3mm; }
  .releve-cp-footer { margin-top: 3mm; color: #526882; font-size: 8pt; }
</style>
</head>
<body>
<article class="releve-cp-cover">
  <div class="releve-cp-school">COLLÈGE PRIVÉ SULLY</div>
  <div class="releve-cp-year">Année scolaire {{ schoolYear }} · Classe {{ student.grade }}</div>
  <h1 class="releve-cp-title">Relevé de notes</h1>
  <div class="releve-cp-details">
    <span>Nom : <strong>{{ student.lastName }}</strong></span>
    <span>Prénom(s) : <strong>{{ student.firstName }}</strong></span>
    <span>Matricule : <strong>{{ student.matricule }}</strong></span>
  </div>
  {% set groups = [
    { name: 'Français', items: ['Expression orale', 'Lecture et compréhension', 'Littérature', 'Écriture', 'Vocabulaire', 'Orthographe', 'Grammaire'], averages: true },
    { name: 'Mathématiques', items: ['Nombres et calcul', 'Organisation des données', 'Grandeurs et mesures', 'Géométrie'], averages: true },
    { name: 'Découverte du monde', items: ['Espace', 'Temps', 'Le vivant', 'Matière et objets'], averages: true },
    { name: 'Autres enseignements', items: ['Éducation physique', 'Arts', 'Éducation morale et civique'], averages: false },
    { name: 'Malagasy', items: ['Compréhension et expression orale', 'Lecture et écriture'], averages: false },
    { name: 'Anglais', items: ['Compréhension et expression orale', 'Lecture et écriture'], averages: false }
  ] %}
  <table class="releve-cp-table">
    <thead><tr><th>Domaines et compétences</th><th>Trimestre 1</th><th>Trimestre 2</th><th>Trimestre 3</th></tr></thead>
    <tbody>
      {% for group in groups %}
      <tr><th class="releve-cp-group" colspan="4">{{ group.name }}</th></tr>
      {% for item in group.items %}
      <tr><th scope="row">{{ item }}</th><td></td><td></td><td></td></tr>
      {% endfor %}
      {% if group.averages %}
      <tr><th scope="row">Moyenne de l'élève</th><td></td><td></td><td></td></tr>
      <tr><th scope="row">Moyenne de la classe</th><td></td><td></td><td></td></tr>
      {% endif %}
      {% endfor %}
      <tr><th scope="row">Moyenne générale de l'élève</th><td></td><td></td><td></td></tr>
      <tr><th scope="row">Moyenne générale de la classe</th><td></td><td></td><td></td></tr>
    </tbody>
  </table>
  <div class="releve-cp-footer">Grille vierge à compléter — aucune note n'est importée automatiquement.</div>
</article>
</body>
</html>`;

// ─── Relevé CP avec matières enregistrées ─────────────────────────────────────

const RELEVE_CP_NOTES_DEFAULT = `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8">
<style>
  .cp-report { box-sizing:border-box; min-height:283mm; color:#292d32; font-family:Arial,sans-serif; font-size:8pt; }
  .cp-heading { position:relative; box-sizing:border-box; height:34mm; padding:1mm 2mm; background:#dedede; text-align:center; }
  .cp-heading img { position:absolute; top:2mm; left:4mm; width:28mm; height:28mm; object-fit:contain; }
  .cp-motto { margin:0 0 1mm; font-size:11pt; font-style:italic; font-weight:bold; }
  .cp-school { color:#4c79b5; font-size:21pt; font-weight:bold; letter-spacing:1px; }
  .cp-subtitle { margin:1mm 0; font-size:11pt; font-style:italic; font-weight:bold; }
  .cp-contact { margin:0; font-size:9pt; font-style:italic; }
  .cp-contact a { color:#273c9b; }
  .cp-title { margin:1.5mm 0; text-align:center; font-size:16pt; }
  .cp-identity { width:52%; margin:0 auto 3mm; font-size:10pt; line-height:1.45; }
  .cp-identity div { min-height:4.5mm; }
  .cp-table { width:100%; border-collapse:collapse; table-layout:fixed; font-size:7pt; }
  .cp-table th, .cp-table td { border:1px solid #111; padding:0.55mm 1mm; line-height:1.08; }
  .cp-table thead th { text-align:center; font-weight:normal; }
  .cp-table .cp-domain { text-align:center; font-weight:bold; }
  .cp-table .cp-subdomain { text-align:left; font-style:italic; }
  .cp-table .cp-item { text-align:left; font-style:italic; }
  .cp-table .cp-average { text-align:right; font-style:italic; font-weight:bold; }
  .cp-table .cp-activity { text-align:right; font-weight:bold; }
  .cp-table .cp-code-label { text-align:center; }
  .cp-saved-grades { margin-top:2mm; }
  .cp-saved-title { margin:0 0 1mm; font-size:8pt; }
  .cp-saved-grades th:first-child { width:55%; text-align:left; }
  .cp-saved-grades td { text-align:center; }
  .cp-appreciation { margin:1mm 0 0; font-size:8pt; }
  @media print { .cp-report { min-height:0; height:283mm; } }
</style>
</head>
<body>
<article class="cp-report">
  <header class="cp-heading">
    <img src="{{ school.logoUrl }}" alt="Logo de l'établissement">
    <div class="cp-motto">L'issue vers la réussite</div>
    <div class="cp-school">COLLEGE PRIVE SULLY</div>
    <div class="cp-subtitle">Savoir être-Savoir - Savoir faire</div>
    <p class="cp-contact">Lot IV A 16 bis Ambodivonkely - Téléphone : 020 85 234 94 - <a href="mailto:sully.amb@moov.mg">sully.amb@moov.mg</a></p>
  </header>
  <h1 class="cp-title">Relevé de notes</h1>
  <div class="cp-identity">
    <div>Classe: <strong>{{ student.grade }}</strong></div>
    <div>Cycle II:</div>
    <div>Année scolaire: <strong>{{ schoolYear }}</strong></div>
    <div>Nom: <strong>{{ student.lastName }}</strong></div>
    <div>Prénom(s): <strong>{{ student.firstName }}</strong></div>
  </div>
  <table class="cp-table">
    <colgroup>
      <col style="width:26%"><col style="width:15%"><col style="width:19%">
      <col style="width:8%"><col style="width:5.33%">
      <col style="width:8%"><col style="width:5.33%">
      <col style="width:8%"><col style="width:5.34%">
    </colgroup>
    <thead>
      <tr>
        <th colspan="3" rowspan="2">Domaines d'enseignement</th>
        <th colspan="2"><em>1er trimestre</em></th>
        <th colspan="2"><em>2ème trimestre</em></th>
        <th colspan="2"><em>3ème trimestre</em></th>
      </tr>
      <tr><th>Note</th><th></th><th>Note</th><th></th><th>Note</th><th></th></tr>
    </thead>
    <tbody>
      <tr><th class="cp-domain" rowspan="9">Français</th><td colspan="2" class="cp-item">Langage oral</td><td></td><td></td><td></td><td></td><td></td><td></td></tr>
      <tr><td colspan="2" class="cp-item">Lecture et comprehension de l'écrit</td><td></td><td></td><td></td><td></td><td></td><td></td></tr>
      <tr><td colspan="2" class="cp-item">Littérature</td><td></td><td></td><td></td><td></td><td></td><td></td></tr>
      <tr><th class="cp-subdomain" rowspan="4">Etude de la langue</th><td class="cp-item">Ecriture</td><td></td><td></td><td></td><td></td><td></td><td></td></tr>
      <tr><td class="cp-item">Vocabulaire / Lexique</td><td></td><td></td><td></td><td></td><td></td><td></td></tr>
      <tr><td class="cp-item">Orthographe</td><td></td><td></td><td></td><td></td><td></td><td></td></tr>
      <tr><td class="cp-item">Grammaire</td><td></td><td></td><td></td><td></td><td></td><td></td></tr>
      <tr><td colspan="2" class="cp-average">Moyenne de l'élève</td><td></td><td></td><td></td><td></td><td></td><td></td></tr>
      <tr><td colspan="2" class="cp-average">Moyenne de la classe</td><td></td><td></td><td></td><td></td><td></td><td></td></tr>

      <tr><th class="cp-domain" rowspan="6">Mathématiques</th><td colspan="2" class="cp-item">Nombres et calculs</td><td></td><td></td><td></td><td></td><td></td><td></td></tr>
      <tr><td colspan="2" class="cp-item">O.G.D</td><td></td><td></td><td></td><td></td><td></td><td></td></tr>
      <tr><td colspan="2" class="cp-item">Grandeurs et Mesures</td><td></td><td></td><td></td><td></td><td></td><td></td></tr>
      <tr><td colspan="2" class="cp-item">Espace et Géométrie</td><td></td><td></td><td></td><td></td><td></td><td></td></tr>
      <tr><td colspan="2" class="cp-average">Moyenne de l'élève</td><td></td><td></td><td></td><td></td><td></td><td></td></tr>
      <tr><td colspan="2" class="cp-average">Moyenne de la classe</td><td></td><td></td><td></td><td></td><td></td><td></td></tr>

      <tr><th class="cp-domain" rowspan="6">Questionner le monde</th><td colspan="2" class="cp-item">Espace</td><td></td><td></td><td></td><td></td><td></td><td></td></tr>
      <tr><td colspan="2" class="cp-item">Temps</td><td></td><td></td><td></td><td></td><td></td><td></td></tr>
      <tr><td colspan="2" class="cp-item">Vivant</td><td></td><td></td><td></td><td></td><td></td><td></td></tr>
      <tr><td colspan="2" class="cp-item">Matières et Objets</td><td></td><td></td><td></td><td></td><td></td><td></td></tr>
      <tr><td colspan="2" class="cp-average">Moyenne de l'élève</td><td></td><td></td><td></td><td></td><td></td><td></td></tr>
      <tr><td colspan="2" class="cp-average">Moyenne de la classe</td><td></td><td></td><td></td><td></td><td></td><td></td></tr>

      <tr><td colspan="3"></td><td></td><td class="cp-code-label">Code</td><td></td><td class="cp-code-label">Code</td><td></td><td class="cp-code-label">Code</td></tr>
      <tr><td colspan="3" class="cp-activity">Education Physique</td><td></td><td></td><td></td><td></td><td></td><td></td></tr>
      <tr><td colspan="3" class="cp-activity">Enseignement Artistique</td><td></td><td></td><td></td><td></td><td></td><td></td></tr>
      <tr><td colspan="3" class="cp-activity">Enseignement Moral et Civique</td><td></td><td></td><td></td><td></td><td></td><td></td></tr>

      <tr><th class="cp-domain" rowspan="4">Langues vivantes</th><th class="cp-subdomain" rowspan="2">Malagasy</th><td class="cp-item">Ecouter et parler</td><td></td><td></td><td></td><td></td><td></td><td></td></tr>
      <tr><td class="cp-item">Lire et ecrire</td><td></td><td></td><td></td><td></td><td></td><td></td></tr>
      <tr><th class="cp-subdomain" rowspan="2">Anglais</th><td class="cp-item">Ecouter et parler</td><td></td><td></td><td></td><td></td><td></td><td></td></tr>
      <tr><td class="cp-item">Lire et ecrire</td><td></td><td></td><td></td><td></td><td></td><td></td></tr>

      <tr><td colspan="3" class="cp-average">Moyenne générale de l'élève</td><td></td><td></td><td></td><td></td><td></td><td></td></tr>
      <tr><td colspan="3" class="cp-average">Moyenne générale de la classe</td><td></td><td></td><td></td><td></td><td></td><td></td></tr>
    </tbody>
  </table>
  <p class="cp-appreciation"><u>Code d'appréciation</u> <strong>A</strong> = Très bien <strong>B</strong> = Bien <strong>C</strong> = Assez bien</p>
  {% if cpGrades|length > 0 %}
  <section class="cp-saved-grades">
    <h2 class="cp-saved-title">Notes enregistrées par matière</h2>
    <table class="cp-table">
      <thead><tr><th colspan="3">Matière</th><th colspan="2">1er trimestre</th><th colspan="2">2ème trimestre</th><th colspan="2">3ème trimestre</th></tr></thead>
    <tbody>
      {% for row in cpGrades %}
      <tr><th colspan="3" scope="row">{{ row.name }}</th>{% for score in row.scores %}<td colspan="2">{{ score }}</td>{% endfor %}</tr>
      {% endfor %}
    </tbody>
    </table>
  </section>
  {% endif %}
</article>
</body>
</html>`;

// ─── Certificat de reboisement ────────────────────────────────────────────────

const CERTIFICAT_REBOISEMENT_DEFAULT = `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<style>
  body { margin: 0; font-family: Arial, sans-serif; color: #252a27; }
  .reboisement-certificate {
    position: relative;
    box-sizing: border-box;
    width: 100%;
    height: 100%;
    min-height: 135mm;
    overflow: hidden;
    background: #fff;
    text-align: center;
  }
  .certificate-frame {
    position: absolute;
    inset: 2mm;
    box-sizing: border-box;
    border: 2px solid #176a45;
    border-radius: 12mm;
    outline: 1px solid #176a45;
    outline-offset: -5mm;
  }
  .tree-watermark {
    position: absolute;
    width: 58%;
    height: 64%;
    left: 21%;
    top: 12%;
    opacity: .48;
  }
  .certificate-content {
    position: relative;
    z-index: 1;
    box-sizing: border-box;
    height: 100%;
    min-height: 135mm;
    padding: 8mm 9mm 5mm;
    display: flex;
    flex-direction: column;
    align-items: center;
  }
  .event-title { margin: 0; font-size: 19pt; font-weight: 400; }
  .event-location, .event-date, .student-name, .student-grade {
    font-family: cursive;
    font-style: italic;
  }
  .event-location { margin: 5mm 0 1mm; font-size: 13pt; }
  .event-date { margin: 0; font-size: 13pt; }
  .certificate-title {
    margin: 6mm 0 3mm;
    font-size: 21pt;
    font-weight: 400;
    letter-spacing: .4mm;
  }
  .issued-label { margin: 0 0 1mm; font-size: 12pt; }
  .student-name { margin: 0; font-size: 17pt; }
  .student-grade { margin: 1mm 0 0; font-size: 14pt; }
  .partners {
    width: 100%;
    margin: auto 0 6mm;
    display: flex;
    justify-content: space-between;
    gap: 8mm;
    text-align: center;
    font-size: 11pt;
    line-height: 1.4;
  }
  .partners p { margin: 0; }
  .motto { margin: 0; font-size: 10pt; line-height: 1.35; }
  .motto-quote { margin: 1mm 0 0; font-size: 10pt; }
  @media print {
    .reboisement-certificate, .certificate-content { min-height: 0; }
  }
</style>
</head>
<body>
<article class="reboisement-certificate">
  <div class="certificate-frame"></div>
  <svg class="tree-watermark" viewBox="0 0 300 360" aria-hidden="true">
    <g fill="#cfe5d8">
      <circle cx="150" cy="93" r="67"></circle>
      <circle cx="101" cy="134" r="48"></circle>
      <circle cx="199" cy="134" r="48"></circle>
      <circle cx="150" cy="158" r="57"></circle>
    </g>
    <path d="M137 166h26l14 151h-54z" fill="#d9d3c8"></path>
    <path d="M38 321h224l18 13H20z" fill="#e6e2da"></path>
  </svg>
  <div class="certificate-content">
    <h1 class="event-title">Reboisement</h1>
    <p class="event-location">Amboatomitsangana - Commune Ambohitrabiby</p>
    <p class="event-date">12 février 2026</p>
    <h2 class="certificate-title">CERTIFICAT DE PARTICIPATION</h2>
    <p class="issued-label">Délivré à</p>
    <p class="student-name">{{ student.lastName }} {{ student.firstName }}</p>
    <p class="student-grade">(Classe de {{ student.grade }})</p>
    <div class="partners">
      <p>Association environnementale<br>EDAEN-MADAGASCAR</p>
      <p>Collège Privé SULLY<br>Ambodivonkely</p>
    </div>
    <p class="motto">Le reboisement : une action de pérennisation et d'exploitation durable des ressources naturelles</p>
    <p class="motto-quote">"Hoan'i Madagasikara"</p>
  </div>
</article>
</body>
</html>`;

// ─── Export ───────────────────────────────────────────────────────────────────

export const DEFAULT_TEMPLATES: DocumentTemplate[] = [
  {
    id: 'badge',
    name: 'Badge',
    description: 'Badge élève avec photo, matricule et classe',
    code: BADGE_DEFAULT,
  },
  {
    id: 'certificat-scolarite',
    name: 'Certificat de scolarité',
    description: "Atteste qu'un élève est inscrit dans l'établissement",
    code: CERTIFICAT_SCOLARITE_DEFAULT,
  },
  {
    id: 'certificat-radiation',
    name: 'Certificat de radiation',
    description: "Atteste qu'un élève a quitté l'établissement",
    code: CERTIFICAT_RADIATION_DEFAULT,
  },
  {
    id: 'certificat-identite',
    name: "Certificat d'identité",
      description: "Carte d'identité scolaire avec photo et informations élève",
    code: CERTIFICAT_IDENTITE_DEFAULT,
  },
  {
    id: 'releve-cp-couverture',
    name: 'Relevé de notes CP — couverture',
    description: 'Couverture individuelle du relevé CP, sans notes',
    code: RELEVE_CP_COVER_DEFAULT,
  },
  {
    id: 'releve-cp-notes',
    name: 'Relevé de notes CP',
    description: 'Relevé individuel CP avec notes enregistrées',
    code: RELEVE_CP_NOTES_DEFAULT,
  },
  {
    id: 'certificat-reboisement',
    name: 'Certificat de reboisement',
    description: 'Certificat de participation au reboisement, deux par page A4',
    code: CERTIFICAT_REBOISEMENT_DEFAULT,
  },
];

export const getDefaultTemplate = (id: string): DocumentTemplate | undefined =>
  DEFAULT_TEMPLATES.find((t) => t.id === id);
