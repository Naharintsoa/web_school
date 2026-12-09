import { useMemo, useState } from 'react';
import { ArrowLeft, Printer } from 'lucide-react';
import type { Student } from '../../../types/student';
import type { ClassPrintChoice } from './classPrintOptions';
import { CoverPrintPreview } from './CoverPrintPreview';
import { TemplatePrintPreview } from './TemplatePrintPreview';
import { DocumentStudentInfo } from './DocumentStudentInfo';
import { BadgePreview } from '../../badges/BadgePreview';

interface MultiplePrintPanelProps {
  grade: string;
  schoolYear: string;
  students: Student[];
  choices: ClassPrintChoice[];
  onClose: () => void;
}

export function MultiplePrintPanel({ grade, schoolYear, students, choices, onClose }: MultiplePrintPanelProps) {
  const [choiceId, setChoiceId] = useState(choices[0].id);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [preview, setPreview] = useState(false);
  const choice = choices.find(item => item.id === choiceId);
  const visible = useMemo(() => {
    const search = query.trim().toLocaleLowerCase();
    return students.filter(student =>
      `${student.lastName} ${student.firstName} ${student.matricule || ''}`.toLocaleLowerCase().includes(search)
    );
  }, [students, query]);
  const selectedStudents = students.filter(student => selected.has(student.id));
  const allVisibleSelected = visible.length > 0 && visible.every(student => selected.has(student.id));

  function toggleVisible() {
    setSelected(previous => {
      const next = new Set(previous);
      for (const student of visible) {
        if (allVisibleSelected) next.delete(student.id);
        else next.add(student.id);
      }
      return next;
    });
  }

  if (preview && choice && selectedStudents.length > 0) {
    if (choice.id === 'bilan-cover' || choice.id === 'bilan-complete-cover') {
      return <TemplatePrintPreview templateId="bilan-acquis"
        students={selectedStudents} schoolYear={schoolYear} onClose={() => setPreview(false)} />;
    }
    if (choice.id === 'cp-cover') {
      return <TemplatePrintPreview templateId="releve-cp-couverture"
        students={selectedStudents} schoolYear={schoolYear} onClose={() => setPreview(false)} />;
    }
    if (choice.id === 'grades-cover' && grade === 'CP') {
      return <TemplatePrintPreview templateId="releve-cp-notes"
        students={selectedStudents} schoolYear={schoolYear} onClose={() => setPreview(false)} />;
    }
    if (choice.id === 'badge') {
      return <BadgePreview students={selectedStudents} onClose={() => setPreview(false)} />;
    }
    if (choice.id === 'identity') {
      return <TemplatePrintPreview templateId="certificat-identite"
        students={selectedStudents} schoolYear={schoolYear} onClose={() => setPreview(false)} />;
    }
    if (choice.id === 'reforestation-cover') {
      return <TemplatePrintPreview templateId="certificat-reboisement"
        students={selectedStudents} schoolYear={schoolYear} onClose={() => setPreview(false)} />;
    }
    return <CoverPrintPreview choice={choice} students={selectedStudents} schoolYear={schoolYear} onClose={() => setPreview(false)} />;
  }

  return (
    <div className="fixed inset-0 z-[60] bg-black/50 flex items-center justify-center p-3">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex items-center gap-3 p-4 border-b">
          <button type="button" onClick={onClose} aria-label="Retour aux documents" className="p-2 rounded-lg hover:bg-slate-100"><ArrowLeft size={20} /></button>
          <div>
            <h2 className="font-bold text-slate-800">Impression multiple</h2>
            <p className="text-sm text-slate-500">{grade} · {schoolYear}</p>
          </div>
        </div>
        <div className="p-4 space-y-3 border-b">
          <label className="block text-sm font-medium text-slate-700" htmlFor="class-print-choice">Document</label>
          <select id="class-print-choice" value={choiceId} onChange={event => {
            const next = choices.find(item => item.id === event.target.value);
            if (next) setChoiceId(next.id);
          }} className="w-full rounded-lg border border-slate-300 p-2 text-sm">
            {choices.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
          </select>
          {choice && choice.id !== 'badge' && choice.id !== 'identity' && choice.id !== 'grades-cover' && (
            <p className="text-xs text-slate-500">
              {choice.id === 'reforestation-cover'
                ? 'Un certificat nominatif par élève, deux certificats par page A4.'
                : 'Cette option imprime uniquement une couverture, sans notes ni attestation.'}
            </p>
          )}
          <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Rechercher un élève…"
            aria-label="Rechercher un élève" className="w-full rounded-lg border border-slate-300 p-2 text-sm" />
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={allVisibleSelected} onChange={toggleVisible} disabled={visible.length === 0} />
            Sélectionner les élèves affichés ({visible.length})
          </label>
        </div>
        <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
          {visible.length === 0 ? <p className="p-6 text-sm text-slate-500">Aucun élève trouvé.</p> :
            visible.map(student => (
              <label key={student.id} className="flex items-center gap-3 px-4 py-3 text-sm hover:bg-slate-50">
                <input type="checkbox" checked={selected.has(student.id)} onChange={() => setSelected(previous => {
                  const next = new Set(previous);
                  if (next.has(student.id)) next.delete(student.id);
                  else next.add(student.id);
                  return next;
                })} />
                <DocumentStudentInfo student={student} />
              </label>
            ))}
        </div>
        <div className="p-4 border-t flex flex-wrap items-center justify-between gap-3">
          <span className="text-sm text-slate-600">{selected.size} élève(s) sélectionné(s)</span>
          <button type="button" disabled={!choice || selected.size === 0} onClick={() => setPreview(true)}
            className="flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">
            <Printer size={16} /> Aperçu avant impression
          </button>
        </div>
      </div>
    </div>
  );
}
