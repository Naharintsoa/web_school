import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Printer, X } from 'lucide-react';
import twigUrl from 'twig/twig.min.js?url';
import { getDefaultTemplate } from '../../../constants/defaultTemplates';
import { templateService } from '../../../services/templateService';
import { useSchool } from '../../../contexts/SchoolContext';
import type { Student } from '../../../types/student';
import type { StudentOverview } from '../../../services/api/studentApi';
import { getBilanTemplateContext } from '../../bilan/bilanTemplateContext';
import { applyBadgePhotoCrop, DEFAULT_BADGE_CROP } from '../../badges/badgePhotoCrop';
import { ensureCertificateSignature } from './certificateSignature';
import { ensureCertificateLogo } from './certificateLogo';
import { getCertificateLayoutStyle, updateCertificateColors } from './certificateColors';
import { badgePerPage, certificatePerPage, isCustomBadge, isCustomCertificate } from './customDocument';
import type { BadgePhotoCrop } from '../../../types/student';

type DocumentStudent = Student | StudentOverview;

interface TwigRenderer {
  twig(options: { data: string; autoescape: boolean; rethrow: boolean }): {
    render(context: {
      student: DocumentStudent;
      schoolYear: string;
      today: string;
      school?: { name: string; logoUrl: string };
      bilan: ReturnType<typeof getBilanTemplateContext>;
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
  templateId: 'bilan-acquis' | 'badge' | 'certificat-scolarite' | 'certificat-radiation' | 'certificat-identite' | 'releve-cp-couverture' | 'releve-cp-notes' | 'certificat-reboisement';
  students: DocumentStudent[];
  schoolYear: string;
  onClose: () => void;
  autoPrint?: boolean;
  duplicateCertificate?: boolean;
  badgeCrops?: Record<string, BadgePhotoCrop>;
  badgeControls?: ReactNode;
  canPrint?: boolean;
  onBadgeFrameStatus?: (supported: boolean, custom: boolean) => void;
  selectedBadgeId?: string;
  previewCode?: string;
  embedded?: boolean;
}

export function TemplatePrintPreview({ templateId, students, schoolYear, onClose, autoPrint = false,
  duplicateCertificate = false, badgeCrops, badgeControls, canPrint = true, onBadgeFrameStatus, selectedBadgeId,
  previewCode, embedded = false }: TemplatePrintPreviewProps) {
  const { currentSchool } = useSchool();
  const [content, setContent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [imageWarning, setImageWarning] = useState(false);
  const [layoutWarning, setLayoutWarning] = useState(false);
  const [customCertificate, setCustomCertificate] = useState(false);
  const [customBadge, setCustomBadge] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);
  const autoPrintStarted = useRef(false);

  const updateBadgePhotos = useCallback(() => {
    if (templateId !== 'badge' || !badgeCrops || !frame.current?.contentDocument) return;
    const cells = frame.current.contentDocument.querySelectorAll('.print-cell');
    let supported = true;
    students.forEach((student, index) => {
      if (student.photoUrl && (!cells[index] || !applyBadgePhotoCrop(cells[index], badgeCrops[student.id] ?? DEFAULT_BADGE_CROP))) {
        supported = false;
      }
    });
    onBadgeFrameStatus?.(supported, customBadge);
  }, [templateId, badgeCrops, students, onBadgeFrameStatus, customBadge]);

  useEffect(() => {
    if (ready) updateBadgePhotos();
  }, [ready, updateBadgePhotos]);

  useEffect(() => {
    if (!ready || !selectedBadgeId) return;
    const index = students.findIndex(student => student.id === selectedBadgeId);
    frame.current?.contentDocument?.querySelectorAll('.print-cell')[index]?.scrollIntoView({ block: 'center' });
  }, [ready, selectedBadgeId, students]);

  useEffect(() => {
    let active = true;
    setReady(false);
    setContent(null);
    setError(null);
    async function prepare() {
      const isBadge = templateId === 'badge';
      const isCpReport = templateId === 'releve-cp-notes';
      const isSchoolCertificate = templateId === 'certificat-scolarite' || templateId === 'certificat-radiation';
      if (isCpReport && students.some(student =>
        student.grade !== 'CP' || !('school' in student) || student.school !== currentSchool || student.schoolYear !== schoolYear
      )) {
        throw new Error("Impossible de vérifier l'établissement, la classe ou l'année scolaire de tous les élèves sélectionnés.");
      }
      const [template, twig] = await Promise.all([
        previewCode === undefined ? templateService.get(templateId) : Promise.resolve({ code: previewCode }),
        loadRenderer(),
      ]);
      const code = previewCode === undefined ? template.code.trim() || getDefaultTemplate(templateId)?.code : previewCode;
      if (!code?.trim()) throw new Error('Ce modèle est vide.');
      const customBadgeCode = isCustomBadge(templateId, code);
      const custom = isCustomCertificate(templateId, code) || customBadgeCode;
      const renderer = twig.twig({ data: custom ? code : updateCertificateColors(templateId, code), autoescape: true, rethrow: true });
      const today = new Date().toLocaleDateString('fr-FR');
      const documents = students.map(student => {
        const document = new DOMParser().parseFromString(renderer.render({
          student, schoolYear, today,
          bilan: getBilanTemplateContext(student),
          school: {
            name: currentSchool === 'sully-annexe' ? 'SULLY ANNEXE' : 'COLLEGE PRIVE SULLY',
            logoUrl: '/assets/logo-sully.png',
          },
        }), 'text/html');
        if (isSchoolCertificate && !custom) {
          ensureCertificateLogo(document);
          ensureCertificateSignature(document);
        }
        return document;
      });
      const styles = documents[0]
        ? [...documents[0].head.querySelectorAll('style')].map(style => style.outerHTML).join('')
        : '';
      const printedDocuments = isSchoolCertificate && duplicateCertificate
        ? documents.flatMap(document => [document, document])
        : documents;
      const pages: string[] = [];
      const isReforestation = templateId === 'certificat-reboisement';
      const isBilan = templateId === 'bilan-acquis';
      const isSinglePage = templateId === 'releve-cp-couverture' || isCpReport || isBilan;
      const defaultPerPage = isBadge ? 8 : isReforestation ? 2 : isSchoolCertificate ? 2 : isSinglePage ? 1 : 4;
      const perPage = custom && documents[0]
        ? (customBadgeCode ? badgePerPage(documents[0], defaultPerPage) : certificatePerPage(documents[0], defaultPerPage))
        : defaultPerPage;
      for (let i = 0; i < printedDocuments.length; i += perPage) {
        const cells = printedDocuments.slice(i, i + perPage)
          .map(document => {
            if (!custom) return `<div class="print-cell">${document.body.innerHTML}</div>`;
            const cell = document.createElement('div');
            cell.className = 'print-cell';
            for (const name of ['style', 'dir', 'lang']) {
              const value = document.body.getAttribute(name);
              if (value !== null) cell.setAttribute(name, value);
            }
            cell.className += ` ${document.body.className}`;
            cell.innerHTML = document.body.innerHTML;
            return cell.outerHTML;
          }).join('');
        const pageClass = isBadge ? ' badges' : isReforestation ? ' reboisement' :
          isSchoolCertificate ? ' certificates' : isBilan ? ' single bilan' : isSinglePage ? ' single' : '';
        pages.push(`<section class="print-page${pageClass}">${cells}</section>`);
      }
      if (active) {
        setCustomCertificate(isCustomCertificate(templateId, code));
        setCustomBadge(customBadgeCode);
        setContent(`<!doctype html><html><head><meta charset="utf-8">
        <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self' data: blob:; style-src 'unsafe-inline'; font-src 'self' data:; base-uri 'none'; form-action 'none'">
        ${custom ? '' : styles}<style>
          ${custom ? '' : getCertificateLayoutStyle(templateId)}
          html,body { margin: 0; padding: 0; background: #e5e7eb; }
          .print-page { width:210mm; min-height:297mm; box-sizing:border-box; padding:7mm; margin:0 auto 12px; background:white; display:grid; grid-template-columns:repeat(2,1fr); grid-auto-rows:135mm; align-content:start; }
          .print-page.single { grid-template-columns:minmax(0,1fr); grid-auto-rows:283mm; }
          .print-page.bilan { padding:0; grid-auto-rows:297mm; }
          .print-cell { box-sizing:border-box; min-width:0; }
          .print-page.badges { height:297mm; min-height:0; grid-template-rows:repeat(4,minmax(0,1fr)); gap:2mm; }
          .print-page.badges .print-cell { min-height:0; display:flex; align-items:center; }
          .print-page.reboisement { height:297mm; min-height:0; grid-template-columns:minmax(0,1fr); grid-template-rows:repeat(2,minmax(0,1fr)); gap:4mm; padding:4mm; }
          .print-page.reboisement .print-cell { height:100%; min-height:0; overflow:hidden; }
          .print-page.certificates { height:297mm; min-height:0; grid-template-columns:minmax(0,1fr); grid-template-rows:repeat(2,minmax(0,1fr)); gap:4mm; padding:6mm 0 4mm; }
          .print-page.certificates .print-cell { min-height:0; display:flex; justify-content:center; align-items:center; }
          ${custom ? '' : '.print-page.certificates .page { width:190mm !important; height:140mm !important; min-height:0 !important; margin:0 !important; page-break-before:avoid !important; break-before:avoid !important; }'}
          @media print { @page { size:A4 portrait; margin:0; } html,body { background:white; } .print-page { margin:0; break-after:page; } .print-page:last-child { break-after:auto; } }
        </style>${custom ? styles : ''}</head><body>${pages.join('')}</body></html>`);
      }
    }
    prepare().catch(err => {
      if (active) setError(err instanceof Error ? err.message : 'Erreur lors du chargement du modèle.');
    });
    return () => { active = false; };
  }, [templateId, students, schoolYear, currentSchool, duplicateCertificate, previewCode]);

  useEffect(() => {
    if (!autoPrint || !ready || error || autoPrintStarted.current) return;
    autoPrintStarted.current = true;
    frame.current?.contentWindow?.print();
    onClose();
  }, [autoPrint, ready, error, onClose]);

  return (
    <div className={embedded ? 'h-full bg-slate-100 flex flex-col' : 'fixed inset-0 z-[70] bg-slate-100 flex flex-col'}>
      {!embedded && <div className="flex items-center justify-between gap-3 bg-white border-b px-4 py-3">
        <div>
          <p className="font-semibold text-slate-800">Aperçu avant impression</p>
          <p className="text-xs text-slate-500">{students.length} élève(s)</p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" disabled={!ready || !!error || !canPrint || (templateId === 'releve-cp-notes' && layoutWarning)} onClick={() => frame.current?.contentWindow?.print()}
            className="flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm text-white disabled:opacity-40">
            <Printer size={16} /> Imprimer
          </button>
          <button type="button" onClick={onClose} aria-label="Fermer l'aperçu" className="p-2 text-slate-600"><X size={20} /></button>
        </div>
        {badgeControls}
      </div>}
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
            updateBadgePhotos();
            const images = frame.current?.contentDocument?.querySelectorAll('img');
            setImageWarning(images ? Array.from(images).some(image => !image.complete || image.naturalWidth === 0) : false);
            const cells = frame.current?.contentDocument?.querySelectorAll('.print-cell');
            if (!customCertificate && (templateId === 'certificat-scolarite' || templateId === 'certificat-radiation') &&
              cells && Array.from(cells).some(cell => {
                const logo = cell.querySelector<HTMLImageElement>('.page .header img');
                return !logo || !logo.complete || logo.naturalWidth === 0;
              })) {
              setError("Impossible de charger le logo du certificat. Vérifiez le modèle et réessayez.");
              setReady(false);
              return;
            }
            if (!customCertificate && (templateId === 'certificat-scolarite' || templateId === 'certificat-radiation') &&
              cells && Array.from(cells).some(cell => {
                const signature = cell.querySelector<HTMLImageElement>('.signature img');
                return !signature || !signature.complete || signature.naturalWidth === 0;
              })) {
              setError("Impossible de charger la signature du certificat. Vérifiez le modèle et réessayez.");
              setReady(false);
              return;
            }
            setLayoutWarning(cells ? Array.from(cells).some(cell =>
              cell.scrollWidth > cell.clientWidth + 1 || cell.scrollHeight > cell.clientHeight + 1
            ) : false);
            setReady(true);
          }} className="flex-1 w-full border-0" /> :
          <p className="p-6 text-slate-600">Chargement du modèle…</p>}
    </div>
  );
}
