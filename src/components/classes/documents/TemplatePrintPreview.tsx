import { useEffect, useRef, useState } from 'react';
import { Printer, X } from 'lucide-react';
import twigUrl from 'twig/twig.min.js?url';
import { getDefaultTemplate } from '../../../constants/defaultTemplates';
import { templateService } from '../../../services/templateService';
import { gradesApi } from '../../../services/api/gradesApi';
import { subjectsApi } from '../../../services/api/subjectsApi';
import { SCHOOLS, useSchool } from '../../../contexts/SchoolContext';
import { getCpReportRows } from './cpReportData';
import type { Student } from '../../../types/student';
import type { CpReportRow } from './cpReportData';

interface TwigRenderer {
  twig(options: { data: string; autoescape: boolean; rethrow: boolean }): {
    render(context: {
      student: Student;
      schoolYear: string;
      today: string;
      school?: { name: string; logoUrl: string };
      cpGrades?: CpReportRow[];
    }): string;
  };
}

declare global {
  interface Window { Twig?: TwigRenderer }
}

let rendererPromise: Promise<TwigRenderer> | undefined;

function loadRenderer(): Promise<TwigRenderer> {
  if (window.Twig) return Promise.resolve(window.Twig);
  if (!rendererPromise) {
    const promise = new Promise<TwigRenderer>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = twigUrl;
      script.onload = () => {
        if (window.Twig) resolve(window.Twig);
        else reject(new Error('Le moteur de modèles est indisponible.'));
      };
      script.onerror = () => reject(new Error('Impossible de charger le moteur de modèles.'));
      document.head.appendChild(script);
    }).catch(error => {
      rendererPromise = undefined;
      throw error;
    });
    rendererPromise = promise;
    return promise;
  }
  return rendererPromise;
}

interface TemplatePrintPreviewProps {
  templateId: 'badge' | 'certificat-identite' | 'releve-cp-couverture' | 'releve-cp-notes' | 'certificat-reboisement';
  students: Student[];
  schoolYear: string;
  onClose: () => void;
}

export function TemplatePrintPreview({ templateId, students, schoolYear, onClose }: TemplatePrintPreviewProps) {
  const { currentSchool } = useSchool();
  const [content, setContent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [imageWarning, setImageWarning] = useState(false);
  const [layoutWarning, setLayoutWarning] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    let active = true;
    async function prepare() {
      const isCpReport = templateId === 'releve-cp-notes';
      if (isCpReport && students.some(student =>
        student.grade !== 'CP' || student.school !== currentSchool || student.schoolYear !== schoolYear
      )) {
        throw new Error("Impossible de vérifier l'établissement, la classe ou l'année scolaire de tous les élèves sélectionnés.");
      }
      const [template, twig, reportData] = await Promise.all([
        templateService.get(templateId),
        loadRenderer(),
        isCpReport
          ? Promise.all([
              subjectsApi.getAll(currentSchool, 'CP'),
              gradesApi.getForClass(schoolYear, currentSchool, 'CP'),
            ])
          : Promise.resolve(null),
      ]);
      const code = template.code.trim() || getDefaultTemplate(templateId)?.code;
      if (!code) throw new Error('Ce modèle est vide.');
      const renderer = twig.twig({ data: code, autoescape: true, rethrow: true });
      const today = new Date().toLocaleDateString('fr-FR');
      const documents = students.map(student =>
        new DOMParser().parseFromString(renderer.render({
          student, schoolYear, today,
          ...(reportData ? {
            school: { name: SCHOOLS[currentSchool].name, logoUrl: '/assets/logo-sully.png' },
            cpGrades: getCpReportRows(reportData[0], reportData[1], student.id),
          } : {}),
        }), 'text/html')
      );
      const styles = [...documents[0].head.querySelectorAll('style')]
        .map(style => style.outerHTML).join('');
      const pages: string[] = [];
      const isReforestation = templateId === 'certificat-reboisement';
      const perPage = isReforestation ? 2 : templateId === 'releve-cp-couverture' || isCpReport ? 1 : 4;
      for (let i = 0; i < documents.length; i += perPage) {
        const cells = documents.slice(i, i + perPage)
          .map(document => `<div class="print-cell">${document.body.innerHTML}</div>`).join('');
        const pageClass = isReforestation ? ' reboisement' : perPage === 1 ? ' single' : '';
        pages.push(`<section class="print-page${pageClass}">${cells}</section>`);
      }
      if (active) setContent(`<!doctype html><html><head><meta charset="utf-8">
        <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self' data: blob:; style-src 'unsafe-inline'; font-src 'self' data:; base-uri 'none'; form-action 'none'">
        ${styles}<style>
          html,body { margin: 0; padding: 0; background: #e5e7eb; }
          .print-page { width:210mm; min-height:297mm; box-sizing:border-box; padding:7mm; margin:0 auto 12px; background:white; display:grid; grid-template-columns:repeat(2,1fr); grid-auto-rows:135mm; align-content:start; }
          .print-page.single { grid-template-columns:minmax(0,1fr); grid-auto-rows:283mm; }
          .print-cell { box-sizing:border-box; min-width:0; }
          .print-page.reboisement { height:297mm; min-height:0; grid-template-columns:minmax(0,1fr); grid-template-rows:repeat(2,minmax(0,1fr)); gap:4mm; padding:4mm; }
          .print-page.reboisement .print-cell { height:100%; min-height:0; overflow:hidden; }
          @media print { @page { size:A4 portrait; margin:0; } html,body { background:white; } .print-page { margin:0; break-after:page; } .print-page:last-child { break-after:auto; } }
        </style></head><body>${pages.join('')}</body></html>`);
    }
    prepare().catch(err => {
      if (active) setError(err instanceof Error ? err.message : 'Erreur lors du chargement du modèle.');
    });
    return () => { active = false; };
  }, [templateId, students, schoolYear, currentSchool]);

  return (
    <div className="fixed inset-0 z-[70] bg-slate-100 flex flex-col">
      <div className="flex items-center justify-between gap-3 bg-white border-b px-4 py-3">
        <div>
          <p className="font-semibold text-slate-800">Aperçu avant impression</p>
          <p className="text-xs text-slate-500">{students.length} élève(s)</p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" disabled={!ready || !!error || (templateId === 'releve-cp-notes' && layoutWarning)} onClick={() => frame.current?.contentWindow?.print()}
            className="flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm text-white disabled:opacity-40">
            <Printer size={16} /> Imprimer
          </button>
          <button type="button" onClick={onClose} aria-label="Fermer l'aperçu" className="p-2 text-slate-600"><X size={20} /></button>
        </div>
      </div>
      {imageWarning && (
        <p role="alert" className="bg-amber-50 px-4 py-2 text-sm text-amber-800">
          Certaines images ne peuvent pas être chargées ; vérifiez l'aperçu avant d'imprimer.
        </p>
      )}
      {layoutWarning && (
        <p role="alert" className="bg-amber-50 px-4 py-2 text-sm text-amber-800">
          Le modèle dépasse la place disponible ; ajustez ses dimensions avant d'imprimer.
        </p>
      )}
      {error ? <p role="alert" className="p-6 text-rose-700">Erreur : {error}</p> :
        content ? <iframe ref={frame} title="Aperçu des documents" srcDoc={content} sandbox="allow-same-origin allow-modals"
          onLoad={() => {
            const images = frame.current?.contentDocument?.querySelectorAll('img');
            setImageWarning(images ? Array.from(images).some(image => !image.complete || image.naturalWidth === 0) : false);
            const cells = frame.current?.contentDocument?.querySelectorAll('.print-cell');
            setLayoutWarning(cells ? Array.from(cells).some(cell =>
              cell.scrollWidth > cell.clientWidth + 1 || cell.scrollHeight > cell.clientHeight + 1
            ) : false);
            setReady(true);
          }} className="flex-1 w-full border-0" /> :
          <p className="p-6 text-slate-600">Chargement du modèle…</p>}
    </div>
  );
}
