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

// ─── Bilan des acquis scolaires ──────────────────────────────────────────────

const BILAN_DEFAULT = `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<style>
  .bilan-page { width:210mm; min-height:297mm; padding:12mm 20mm; font-family:Arial,sans-serif; font-size:11pt; color:#000; background:#fff; box-sizing:border-box; margin:0 auto; }
  .bilan-header { display:flex; align-items:center; margin-bottom:6mm; }
  .bilan-logo { flex-shrink:0; margin-left:5mm; width:22mm; height:22mm; object-fit:contain; }
  .bilan-school { flex:1; text-align:center; margin-left:4mm; }
  .bilan-school-name { font-size:14pt; font-weight:bold; color:#09438a; text-transform:uppercase; }
  .bilan-school-info { font-size:8pt; color:#333; line-height:1.5; margin-top:2mm; }
  .bilan-title { text-align:center; font-size:16pt; font-weight:bold; text-transform:uppercase; letter-spacing:1.5px; margin:6mm 0 8mm; border-top:2px solid #1a3a6b; border-bottom:2px solid #1a3a6b; padding:3mm 0; color:#1a3a6b; }
  .bilan-student { border:2px dashed #333; border-radius:3mm; padding:5mm 8mm; margin:0 0 8mm; line-height:2; }
  .bilan-student strong { font-weight:bold; }
  .bilan-student-value { color:#1a3a6b; font-weight:bold; }
  .bilan-name { font-size:12pt; }
  .bilan-city { color:#1a3a6b; }
  .bilan-career { margin-bottom:6mm; }
  .bilan-career-title { font-weight:bold; font-size:11pt; text-transform:uppercase; letter-spacing:1px; color:#1a3a6b; margin-bottom:3mm; border-bottom:1px solid #1a3a6b; padding-bottom:1mm; }
  .bilan-grid { width:100%; border-collapse:collapse; table-layout:fixed; }
  .bilan-cycle { width:22mm; text-align:center; vertical-align:middle; font-weight:bold; font-size:10pt; border-right:1px solid #bbb; padding-right:3mm; color:#1a3a6b; }
  .bilan-grid td.bilan-class-cell { padding:2mm; }
  .bilan-class { border:1.5px solid #aaa; border-radius:2mm; padding:2mm; background:#fafafa; text-align:center; }
  .bilan-class.current { border:2.5px solid #1a3a6b; background:#e8eef7; }
  .bilan-class-name { font-size:10pt; color:#444; margin-bottom:1.5mm; }
  .current .bilan-class-name { font-weight:bold; font-size:11pt; color:#1a3a6b; }
  .bilan-year { border:1px solid #ccc; border-radius:1mm; padding:1mm 0; font-size:8pt; min-width:22mm; color:#999; }
  .current .bilan-year { border-color:#1a3a6b; color:#1a3a6b; font-weight:bold; }
</style>
</head>
<body>
<div class="bilan-page">
  <div class="bilan-header">
    <img class="bilan-logo" src="{{ school.logoUrl }}" alt="Logo Sully">
    <div class="bilan-school">
      <div class="bilan-school-name">COLLEGE PRIVE SULLY</div>
      <div class="bilan-school-info">
        Lot IV A 16 bis Ambodivonkely Ambohimanarina<br>
        Tél : <strong>020 85 234 94</strong> - <strong>034 16 351 52</strong> | Email : <strong>sully@moov.mg</strong><br>
        CISCO Antananarivo Ville Code : <strong>101 011 793 ZAP VI</strong><br>
        AO N° 036/2019 - DRENETP/ANALA/AO du 21/11/19
      </div>
    </div>
  </div>
  <div class="bilan-title">Bilan des Acquis Scolaires de l'Élève</div>
  <div class="bilan-student">
    <div><strong>Nom de l'élève&nbsp;: </strong><span class="bilan-student-value bilan-name">{{ bilan.fullName }}</span></div>
    <div><strong>Né(e) le&nbsp;: </strong><span class="bilan-student-value">{{ bilan.dateOfBirth }}</span></div>
    {% if student.birthCity %}<div><strong>à&nbsp;: </strong><span class="bilan-city">{{ student.birthCity }}</span></div>{% endif %}
  </div>
  <div class="bilan-career">
    <div class="bilan-career-title">Parcours scolaire</div>
    <table class="bilan-grid"><tbody>
      {% for cycle in bilan.careerGrid %}
      <tr>
        <td class="bilan-cycle">Cycle {{ cycle.cycle }}</td>
        {% for classe in cycle.classes %}
        <td class="bilan-class-cell">
          <div class="bilan-class{% if classe.current %} current{% endif %}">
            <div class="bilan-class-name">{{ classe.label }}</div>
            <div class="bilan-year">{% if classe.current %}{{ schoolYear }}{% else %}20_ / 20_{% endif %}</div>
          </div>
        </td>
        {% endfor %}
      </tr>
      {% endfor %}
    </tbody></table>
  </div>
</div>
</body>
</html>`;

// ─── Badge ────────────────────────────────────────────────────────────────────

const BADGE_DEFAULT = `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<style>
  body { font-family: Arial, sans-serif; font-size: 12px; margin: 0; padding: 0; color: #1e293b; }
  .badge-item {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 25mm;
    grid-template-rows: auto minmax(0, 1fr);
    gap: 1.5mm 3mm;
    height: 65mm;
    width: 100%;
    padding: 3mm;
    border: 1px solid #1e3a8a;
    border-radius: 2mm;
    box-sizing: border-box;
  }
  .badge-header { grid-column: 1 / -1; text-align: center; line-height: 1.15; }
  .badge-school-name { font-size: 1.11em; font-weight: bold; }
  .badge-school-year { font-size: 1em; }
  .badge-info {
    grid-column: 1;
    grid-row: 2;
    display: flex;
    flex-direction: column;
    gap: 1mm;
    min-width: 0;
  }
  .badge-logo {
    width: 17mm;
    height: 17mm;
    object-fit: contain;
    align-self: flex-start;
  }
  .badge-fields {
    display: flex;
    flex-direction: column;
    gap: .8mm;
    min-width: 0;
    font-size: .94em;
    line-height: 1.1;
  }
  .badge-field { margin: 0; overflow-wrap: anywhere; }
  .badge-photo {
    grid-column: 2;
    grid-row: 2;
    width: 25mm;
    height: 34mm;
    border: 1px solid #cbd5e1;
    border-radius: 1mm;
    overflow: hidden;
    display: flex;
    align-items: center;
    justify-content: center;
    color: #555;
    text-align: center;
  }
  .badge-photo img { width: 100%; height: 100%; object-fit: cover; object-position: center; display: block; }
  .badge-initials { padding: 2mm; font-weight: bold; }
  .blue { color: #1d4ed8; font-weight: bold; }
  @media print { .badge-item { break-inside: avoid; } }
</style>
</head>
<body>
<div class="badge-item">
  <header class="badge-header">
    <div class="badge-school-name">COLLEGE PRIVE SULLY</div>
    <div class="badge-school-year">Année scolaire {{ schoolYear }}</div>
  </header>
  <div class="badge-info">
    <img class="badge-logo" src="{{ school.logoUrl }}" alt="Logo de l'école">
    <div class="badge-fields">
      <p class="badge-field"><strong>Matricule :</strong> <span class="blue">{{ student.matricule }}</span></p>
      <p class="badge-field"><strong>Nom :</strong> <span class="blue">{{ student.lastName }}</span></p>
      <p class="badge-field"><strong>Prénoms :</strong> <span class="blue">{{ student.firstName }}</span></p>
      <p class="badge-field"><strong>Classe :</strong> <span class="blue">{{ student.grade }}</span></p>
    </div>
  </div>
  <div class="badge-photo">
    {% if student.photoUrl %}
      <img src="{{ student.photoUrl }}" alt="Photo de l'élève">
    {% else %}
      <span class="badge-initials">
        {{ student.firstName|slice(0, 1)|upper }}{{ student.lastName|slice(0, 1)|upper }}
      </span>
    {% endif %}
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
    border: 2px dashed #2097bf;
    outline: 0;
    background-color: #ffffff;
    background-image: linear-gradient(#2097bf, #2097bf), linear-gradient(#2097bf, #2097bf),
      linear-gradient(#2097bf, #2097bf), linear-gradient(#2097bf, #2097bf),
      linear-gradient(#2097bf, #2097bf), linear-gradient(#2097bf, #2097bf),
      linear-gradient(#2097bf, #2097bf), linear-gradient(#2097bf, #2097bf);
    background-position: left top, left top, right top, right top, left bottom, left bottom, right bottom, right bottom;
    background-size: 40px 4px, 4px 40px, 40px 4px, 4px 40px, 40px 4px, 4px 40px, 40px 4px, 4px 40px;
    background-repeat: no-repeat;
    background-origin: border-box;
    background-clip: border-box;
    border-radius: 0;
    position: relative;
    -webkit-print-color-adjust: exact; print-color-adjust: exact;
    padding: 26px 0 20px;
    box-sizing: border-box;
    margin: 25px;
  }
  .header {
    display: flex;
    align-items: center;
    position: relative;
    padding: 6px 16px 4px;
    border-bottom: 1px solid #e0e0e0;
  }
  .certificate-logo { position: absolute; left: 16px; top: 50%; transform: translateY(-50%); width: 52px; height: 52px; object-fit: contain; }
  .school-name {
    font-size: 16px; font-weight: bold;
    color: #2097bf; text-transform: uppercase;
    margin-bottom: 2px;
  }
  .school-info { font-size: 10px; line-height: 1.2; color: #333; }
  .title {
    text-align: center; font-weight: bold;
    font-size: 15px; color: #2097bf;
    margin: 10px 0 8px;
    text-transform: uppercase;
  }
  .body { padding: 0 50px; color: #000; }
  .intro { font-size: 14px; margin-bottom: 8px; }
  ul { margin: 4px 0; padding-left: 1cm; font-size: 14px; line-height: 1.35; color: #2097bf; font-weight: bold; }
  ul li { margin-bottom: 1px; }
  strong { color: #2097bf; }
  .body strong, .body li::marker { color: #000; }
  .signature { text-align: right; margin-right: 20px; margin-top: 6px; padding-bottom: 4px; }
  .signature p:first-child { margin: 4px 0; }
  .signature p:last-child { margin-bottom: 0; }
  @media print {
    body, html { overflow: hidden; }
    .page { page-break-before: always; }
  }
</style>
</head>
<body>
<div class="page">
  <div class="header">
    <img class="certificate-logo" src="/assets/logo-sully.png" alt="Logo du Collège Sully">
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
      <li><strong>Est élève dans mon établissement</strong></li>
      <li><strong>Depuis le :</strong> {{ student.enrollmentDate }}</li>
      <li><strong>Classe actuelle :</strong> {{ student.grade }}</li>
      <li><strong>Numéro matricule :</strong> {{ student.matricule }}</li>
    </ul>

    <p style="text-align:center; font-size:14px; margin-top:10px;">
      Ce certificat lui est délivré pour servir et valoir ce que de droit.
    </p>
  </div>

  <div class="signature">
    <p style="font-size:10px;">Antananarivo, le {{ today }}</p>
    <img src="/assets/signature-directrice.jpg" alt="Signature de la directrice" style="display:block; width:140px; height:50px; object-fit:contain; margin-left:auto;">
    <p style="margin-top:0; font-size:13px; font-weight:bold;">RAMANANIRAINY Norotahiana</p>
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
    border: 2px dashed #2097bf;
    outline: 0;
    background-color: #ffffff;
    background-image: linear-gradient(#2097bf, #2097bf), linear-gradient(#2097bf, #2097bf),
      linear-gradient(#2097bf, #2097bf), linear-gradient(#2097bf, #2097bf),
      linear-gradient(#2097bf, #2097bf), linear-gradient(#2097bf, #2097bf),
      linear-gradient(#2097bf, #2097bf), linear-gradient(#2097bf, #2097bf);
    background-position: left top, left top, right top, right top, left bottom, left bottom, right bottom, right bottom;
    background-size: 40px 4px, 4px 40px, 40px 4px, 4px 40px, 40px 4px, 4px 40px, 40px 4px, 4px 40px;
    background-repeat: no-repeat;
    background-origin: border-box;
    background-clip: border-box;
    border-radius: 0;
    position: relative;
    -webkit-print-color-adjust: exact; print-color-adjust: exact;
    padding: 26px 0 20px;
    box-sizing: border-box;
    margin: 25px;
  }
  .header {
    display: flex;
    align-items: center;
    position: relative;
    padding: 6px 16px 4px;
    border-bottom: 1px solid #e0e0e0;
  }
  .certificate-logo { position: absolute; left: 16px; top: 50%; transform: translateY(-50%); width: 52px; height: 52px; object-fit: contain; }
  .school-name {
    font-size: 16px; font-weight: bold;
    color: #2097bf; text-transform: uppercase;
    margin-bottom: 2px;
  }
  .school-info { font-size: 10px; line-height: 1.2; color: #333; }
  .title {
    text-align: center; font-weight: bold;
    font-size: 15px; color: #2097bf;
    margin: 10px 0 8px;
    text-transform: uppercase;
  }
  .body { padding: 0 50px; color: #000; }
  .intro { font-size: 14px; margin-bottom: 8px; }
  ul { margin: 4px 0; padding-left: 1cm; font-size: 14px; line-height: 1.35; color: #2097bf; font-weight: bold; }
  ul li { margin-bottom: 1px; }
  strong { color: #2097bf; }
  .body strong, .body li::marker { color: #000; }
  .signature { text-align: right; margin-right: 20px; margin-top: 6px; padding-bottom: 4px; }
  .signature p:first-child { margin: 4px 0; }
  .signature p:last-child { margin-bottom: 0; }
  @media print {
    body, html { overflow: hidden; }
    .page { page-break-before: always; }
  }
</style>
</head>
<body>
<div class="page">
  <div class="header">
    <img class="certificate-logo" src="/assets/logo-sully.png" alt="Logo du Collège Sully">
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
      <li><strong>A été élève dans mon établissement</strong></li>
      <li><strong>Depuis le :</strong> {{ student.enrollmentDate }}</li>
      <li><strong>Dernière classe :</strong> {{ student.grade }}</li>
      <li><strong>Numéro matricule :</strong> {{ student.matricule }}</li>
    </ul>

    <p style="text-align:center; font-size:14px; margin-top:10px;">
      Ce certificat de radiation lui est délivré pour servir et valoir ce que de droit.
    </p>
  </div>

  <div class="signature">
    <p style="font-size:10px;">Antananarivo, le {{ today }}</p>
    <img src="/assets/signature-directrice.jpg" alt="Signature de la directrice" style="display:block; width:140px; height:50px; object-fit:contain; margin-left:auto;">
    <p style="margin-top:0; font-size:13px; font-weight:bold;">RAMANANIRAINY Norotahiana</p>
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
  .cp-report > .cp-table { font-size:12px; }
  .cp-table th, .cp-table td { border:1px solid #111; padding:0.55mm 1mm; line-height:1.08; }
  .cp-report > .cp-table th, .cp-report > .cp-table td { padding:0.4mm 1mm; }
  .cp-table thead th { text-align:center; font-weight:normal; }
  .cp-table .cp-domain { text-align:center; font-weight:bold; }
  .cp-table .cp-subdomain { text-align:left; font-style:italic; }
  .cp-table .cp-item { text-align:left; font-style:italic; }
  .cp-table .cp-average { text-align:right; font-style:italic; font-weight:bold; }
  .cp-table .cp-activity { text-align:right; font-weight:bold; }
  .cp-table .cp-code-label { text-align:center; }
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
      <tr><th class="cp-domain" rowspan="9">Français</th><td colspan="2" class="cp-item">Langage oral</td><td></td><td rowspan="0"></td><td></td><td rowspan="0"></td><td></td><td rowspan="0"></td></tr>
      <tr><td colspan="2" class="cp-item">Lecture et comprehension de l'écrit</td><td></td><td></td><td></td></tr>
      <tr><td colspan="2" class="cp-item">Littérature</td><td></td><td></td><td></td></tr>
      <tr><th class="cp-subdomain" rowspan="4">Etude de la langue</th><td class="cp-item">Ecriture</td><td></td><td></td><td></td><td></td></tr>
      <tr><td class="cp-item">Vocabulaire / Lexique</td><td></td><td></td><td></td></tr>
      <tr><td class="cp-item">Orthographe</td><td></td><td></td><td></td></tr>
      <tr><td class="cp-item">Grammaire</td><td></td><td></td><td></td></tr>
      <tr><td colspan="2" class="cp-average">Moyenne de l'élève</td><td></td><td></td><td></td></tr>
      <tr><td colspan="2" class="cp-average">Moyenne de la classe</td><td></td><td></td><td></td></tr>

      <tr><th class="cp-domain" rowspan="6">Mathématiques</th><td colspan="2" class="cp-item">Nombres et calculs</td><td></td><td></td><td></td></tr>
      <tr><td colspan="2" class="cp-item">O.G.D</td><td></td><td></td><td></td></tr>
      <tr><td colspan="2" class="cp-item">Grandeurs et Mesures</td><td></td><td></td><td></td></tr>
      <tr><td colspan="2" class="cp-item">Espace et Géométrie</td><td></td><td></td><td></td></tr>
      <tr><td colspan="2" class="cp-average">Moyenne de l'élève</td><td></td><td></td><td></td></tr>
      <tr><td colspan="2" class="cp-average">Moyenne de la classe</td><td></td><td></td><td></td></tr>

      <tr><th class="cp-domain" rowspan="6">Questionner le monde</th><td colspan="2" class="cp-item">Espace</td><td></td><td></td><td></td></tr>
      <tr><td colspan="2" class="cp-item">Temps</td><td></td><td></td><td></td></tr>
      <tr><td colspan="2" class="cp-item">Vivant</td><td></td><td></td><td></td></tr>
      <tr><td colspan="2" class="cp-item">Matières et Objets</td><td></td><td></td><td></td></tr>
      <tr><td colspan="2" class="cp-average">Moyenne de l'élève</td><td></td><td></td><td></td></tr>
      <tr><td colspan="2" class="cp-average">Moyenne de la classe</td><td></td><td></td><td></td></tr>

      <tr><td colspan="3"></td><td class="cp-code-label">Code</td><td class="cp-code-label">Code</td><td class="cp-code-label">Code</td></tr>
      <tr><td colspan="3" class="cp-activity">Education Physique</td><td></td><td></td><td></td></tr>
      <tr><td colspan="3" class="cp-activity">Enseignement Artistique</td><td></td><td></td><td></td></tr>
      <tr><td colspan="3" class="cp-activity">Enseignement Moral et Civique</td><td></td><td></td><td></td></tr>

      <tr><th class="cp-domain" rowspan="4">Langues vivantes</th><th class="cp-subdomain" rowspan="2">Malagasy</th><td class="cp-item">Ecouter et parler</td><td></td><td></td><td></td></tr>
      <tr><td class="cp-item">Lire et ecrire</td><td></td><td></td><td></td></tr>
      <tr><th class="cp-subdomain" rowspan="2">Anglais</th><td class="cp-item">Ecouter et parler</td><td></td><td></td><td></td></tr>
      <tr><td class="cp-item">Lire et ecrire</td><td></td><td></td><td></td></tr>

      <tr><td colspan="3" class="cp-average">Moyenne générale de l'élève</td><td></td><td></td><td></td></tr>
      <tr><td colspan="3" class="cp-average">Moyenne générale de la classe</td><td></td><td></td><td></td></tr>
    </tbody>
  </table>
  <p class="cp-appreciation"><u>Code d'appréciation</u> <strong>A</strong> = Très bien <strong>B</strong> = Bien <strong>C</strong> = Assez bien</p>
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
    id: 'bilan-acquis',
    name: 'Bilan des acquis scolaires — couverture',
    description: 'Couverture individuelle et parcours scolaire',
    code: BILAN_DEFAULT,
  },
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
    description: 'Grille trimestrielle vierge pour le relevé CP',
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
