import type { Student } from '../../types';
import { useSchoolYear } from '../../contexts/SchoolYearContext';

interface BadgeTemplateProps {
  student: Student;
}

export function BadgeTemplate({ student }: BadgeTemplateProps) {
  const { currentYear } = useSchoolYear();

  return (
    <>
      <article className="badge-card">
        <header className="badge-header">
          <div className="badge-school-name">COLLEGE PRIVE SULLY</div>
          <div className="badge-school-year">Année scolaire {currentYear}</div>
        </header>

        <div className="badge-info">
          <img className="badge-logo" src="/assets/logo-sully.png" alt="Logo de l'école" />
          <div className="badge-fields">
            <p className="badge-field"><strong>Matricule :</strong> <span>{student.matricule || '—'}</span></p>
            <p className="badge-field"><strong>Nom :</strong> <span>{student.lastName || '—'}</span></p>
            <p className="badge-field"><strong>Prénoms :</strong> <span>{student.firstName || '—'}</span></p>
            <p className="badge-field"><strong>Classe :</strong> <span>{student.grade || '—'}</span></p>
          </div>
        </div>

        <div className="badge-photo">
          {student.photoUrl ? (
            <img src={student.photoUrl} alt="Photo de l'élève" />
          ) : (
            <span className="badge-initials">
              {(student.firstName?.[0] ?? '').toUpperCase()}
              {(student.lastName?.[0] ?? '').toUpperCase()}
            </span>
          )}
        </div>
      </article>

      <style>{`
        .badge-card {
          display: grid;
          grid-template-columns: minmax(0, 1fr) 25mm;
          grid-template-rows: auto minmax(0, 1fr);
          gap: 1.5mm 3mm;
          width: 100%;
          height: 65mm;
          padding: 3mm;
          border: 1px solid #1e3a8a;
          border-radius: 2mm;
          box-sizing: border-box;
          color: #1e293b;
          font-family: Arial, sans-serif;
          font-size: 12px;
          break-inside: avoid;
        }
        .badge-header { grid-column: 1 / -1; text-align: center; line-height: 1.15; }
        .badge-school-name { font-size: 10pt; font-weight: bold; }
        .badge-school-year { font-size: 9pt; }
        .badge-info {
          grid-column: 1;
          grid-row: 2;
          display: flex;
          flex-direction: column;
          gap: 1mm;
          min-width: 0;
        }
        .badge-logo { width: 17mm; height: 17mm; object-fit: contain; align-self: flex-start; }
        .badge-fields {
          display: flex;
          flex-direction: column;
          gap: .8mm;
          min-width: 0;
          font-size: 8.5pt;
          line-height: 1.1;
        }
        .badge-field { margin: 0; overflow-wrap: anywhere; }
        .badge-field span { color: #1d4ed8; font-weight: bold; }
        .badge-photo {
          grid-column: 2;
          grid-row: 2;
          display: flex;
          align-items: center;
          justify-content: center;
          width: 25mm;
          height: 34mm;
          overflow: hidden;
          border: 1px solid #cbd5e1;
          border-radius: 1mm;
          color: #555;
        }
        .badge-photo img { display: block; width: 100%; height: 100%; object-fit: cover; object-position: top center; }
        .badge-initials { padding: 2mm; font-weight: bold; }
      `}</style>
    </>
  );
}
