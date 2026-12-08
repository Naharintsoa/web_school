import { createPortal } from 'react-dom';
import { Printer, X } from 'lucide-react';
import type { Student } from '../../../types/student';
import { BilanCouverture } from '../../bilan/BilanCouverture';
import type { ClassPrintChoice } from './classPrintOptions';

interface CoverPrintPreviewProps {
  choice: ClassPrintChoice;
  students: Student[];
  schoolYear: string;
  onClose: () => void;
}

export function CoverPrintPreview({ choice, students, schoolYear, onClose }: CoverPrintPreviewProps) {
  const isBilan = choice.id === 'bilan-cover' || choice.id === 'bilan-complete-cover';
  return createPortal(
    <div className="class-cover-preview fixed inset-0 z-[70] bg-slate-100 flex flex-col">
      <div className="class-cover-toolbar flex items-center justify-between gap-3 bg-white border-b px-4 py-3">
        <div>
          <p className="font-semibold text-slate-800">{choice.label}</p>
          <p className="text-xs text-slate-500">{students.length} élève(s) — couverture uniquement</p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => window.print()} className="flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm text-white">
            <Printer size={16} /> Imprimer
          </button>
          <button type="button" onClick={onClose} aria-label="Fermer l'aperçu" className="p-2 text-slate-600"><X size={20} /></button>
        </div>
      </div>
      <div className="class-cover-pages flex-1 overflow-auto p-4">
        {students.map(student => (
          <div className="class-cover-page" key={student.id}>
            {isBilan ? <BilanCouverture student={student} schoolYear={schoolYear} /> :
              <div className="class-cover-original">
                <h1>Collège privé Sully</h1>
                <p>Année scolaire {schoolYear}</p>
                <h2>{choice.label}</h2>
                <dl>
                  <dt>Nom</dt><dd>{student.lastName}</dd>
                  <dt>Prénoms</dt><dd>{student.firstName}</dd>
                  <dt>Classe</dt><dd>{student.grade}</dd>
                  <dt>Matricule</dt><dd>{student.matricule || '—'}</dd>
                </dl>
                <p className="class-cover-note">Couverture à compléter</p>
              </div>}
          </div>
        ))}
      </div>
      <style>{`
        .class-cover-page { width:210mm; min-height:297mm; margin:0 auto 12px; background:white; }
        .class-cover-original { width:210mm; min-height:297mm; box-sizing:border-box; padding:24mm; font-family:Arial,sans-serif; color:#173667; text-align:center; }
        .class-cover-original h1 { font-size:20pt; margin:0 0 8mm; }
        .class-cover-original h2 { font-size:18pt; margin:35mm 0 25mm; }
        .class-cover-original dl { display:grid; grid-template-columns:45mm 1fr; text-align:left; border:1px solid #173667; padding:8mm; gap:5mm; }
        .class-cover-original dt { font-weight:bold; }
        .class-cover-original dd { margin:0; }
        .class-cover-note { margin-top:35mm; color:#64748b; }
        @media print {
          body > *:not(.class-cover-preview) { display:none !important; }
          .class-cover-preview { position:static !important; display:block !important; background:white !important; }
          .class-cover-toolbar { display:none !important; }
          .class-cover-pages { overflow:visible !important; padding:0 !important; }
          .class-cover-page { margin:0; break-after:page; }
          .class-cover-page:last-child { break-after:auto; }
          @page { size:A4 portrait; margin:0; }
        }
      `}</style>
    </div>,
    document.body,
  );
}
