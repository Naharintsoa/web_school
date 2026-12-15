/**
 * Page de gestion des templates Twig pour les documents scolaires.
 * Permet de lister, éditer, prévisualiser et enregistrer les templates.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle, Check, ChevronRight, Code2, Eye,
  FileText, Loader2, RefreshCw, Save,
} from 'lucide-react';
// Twig chargé en texte brut — injecté dans l'iframe pour éviter tout bundling CJS
// @ts-ignore
import twigScript from 'twig/twig.min.js?raw';
import { DEFAULT_TEMPLATES, getDefaultTemplate } from '../../constants/defaultTemplates';
import { templateService } from '../../services/templateService';
import type { TemplateDetail } from '../../services/templateService';
import { getBilanTemplateContext } from '../bilan/bilanTemplateContext';
import { getCertificateLayoutStyle, updateCertificateColors } from '../classes/documents/certificateColors';
import { enableCustomBadge, enableCustomCertificate, isCertificateTemplate, isCustomBadge, isCustomCertificate } from '../classes/documents/customDocument';
import { TemplatePrintPreview } from '../classes/documents/TemplatePrintPreview';
import { DEFAULT_BADGE_CROP } from '../badges/badgePhotoCrop';
import type { Student } from '../../types/student';

// ─── Données de prévisualisation fictives ─────────────────────────────────────

const MOCK_CONTEXT = {
  student: {
    firstName: 'Jean',
    lastName: 'RAKOTO',
    matricule: '2024-6EME-001',
    grade: '6EME',
    dateOfBirth: '12/05/2012',
    enrollmentDate: '03/09/2024',
    photoUrl: '',
    issNumber: 'ISS-2024-0042',
    schoolYear: '2024-2025',
    parentInfo: {
      fatherName: 'RAKOTO Marcel',
      motherName: 'RABE Claudine',
      fatherPhone: '034 00 000 00',
      motherPhone: '033 00 000 00',
      address: 'Antananarivo',
    },
  },
  schoolYear: '2024-2025',
  today: new Date().toLocaleDateString('fr-FR'),
};
const PREVIEW_STUDENTS: Student[] = [{
  ...MOCK_CONTEXT.student,
  id: 'preview', studentNumber: 1, gender: 'male', grade: '6EME', cycle: 'CYCLE3',
  school: 'sully',
  parentInfo: { ...MOCK_CONTEXT.student.parentInfo, fatherOccupation: '', motherOccupation: '', email: '' },
}];
const BADGE_PREVIEW_STUDENTS: Student[] = [{
  ...PREVIEW_STUDENTS[0],
  photoUrl: `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="100" height="140" viewBox="0 0 100 140"><rect width="100" height="140" fill="#e2e8f0"/><circle cx="50" cy="47" r="23" fill="#94a3b8"/><path d="M10 140c2-42 17-62 40-62s38 20 40 62" fill="#94a3b8"/></svg>')}`,
}];
const PREVIEW_BADGE_CROPS = { preview: DEFAULT_BADGE_CROP };
const closePreview = () => {};

// ─── Construction du contenu iframe ──────────────────────────────────────────

function buildIframeContent(code: string, twig: string, templateId: string): string {
  if (!code.trim()) {
    return '<html><body style="color:#999;font-family:sans-serif;padding:16px;">Aucun contenu à prévisualiser.</body></html>';
  }
  const escapedCode = JSON.stringify(updateCertificateColors(templateId, code));
  const context = {
    ...MOCK_CONTEXT,
    school: { name: 'Collège Sully', logoUrl: '/assets/logo-sully.png' },
    bilan: getBilanTemplateContext({ ...MOCK_CONTEXT.student, dateOfBirth: '2012-05-12' }),
    ...(templateId === 'releve-cp-couverture'
      ? { student: { ...MOCK_CONTEXT.student, grade: 'CP' } }
      : {}),
  };
  const escapedCtx  = JSON.stringify(context);
  return `<!DOCTYPE html>
<html>
<head><meta charset="UTF-8"></head>
<body>
<script>${twig}<\/script>
<script>
try {
  var tpl = Twig.twig({ data: ${escapedCode}, autoescape: true, rethrow: true });
  var rendered = tpl.render(${escapedCtx});
  document.open(); document.write(rendered); document.close();
  var certificateStyle = ${JSON.stringify(getCertificateLayoutStyle(templateId))};
  if (certificateStyle) {
    var style = document.createElement('style');
    style.textContent = certificateStyle;
    document.head.appendChild(style);
    var header = document.querySelector('.page .header');
    if (!header) throw new Error("Le modèle du certificat doit contenir un en-tête pour afficher le logo de l'école.");
    if (!header.querySelector('img')) {
      var logo = document.createElement('img');
      logo.className = 'certificate-logo';
      logo.src = '/assets/logo-sully.png';
      logo.alt = 'Logo du Collège Sully';
      header.prepend(logo);
    }
  }
} catch (e) {
  document.body.innerHTML =
    '<pre style="color:#dc2626;font-family:monospace;padding:16px;font-size:13px;white-space:pre-wrap;">'
    + '<strong>Erreur Twig :</strong>\\n' + (e.message || e) + '</pre>';
}
<\/script>
</body>
</html>`;
}

// ─── Composant liste ──────────────────────────────────────────────────────────

interface TemplateListProps {
  selectedId: string | null;
  onSelect: (id: string) => void;
}

function TemplateList({ selectedId, onSelect }: TemplateListProps) {
  return (
    <div className="w-64 flex-shrink-0 border-r border-slate-200 bg-slate-50 flex flex-col">
      <div className="px-4 py-3 border-b border-slate-200">
        <h2 className="text-sm font-semibold text-slate-700 uppercase tracking-wide">Templates</h2>
      </div>
      <nav className="flex-1 overflow-y-auto py-2">
        {DEFAULT_TEMPLATES.map((tpl) => {
          const isActive = selectedId === tpl.id;
          return (
            <button
              key={tpl.id}
              onClick={() => onSelect(tpl.id)}
              className={`w-full text-left flex items-center gap-3 px-4 py-3 transition-colors ${
                isActive
                  ? 'bg-indigo-50 border-r-2 border-indigo-500 text-indigo-700'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <FileText size={16} className={isActive ? 'text-indigo-500' : 'text-slate-400'} />
              <div className="min-w-0 flex-1">
                <p className={`text-sm font-medium truncate ${isActive ? 'text-indigo-700' : 'text-slate-700'}`}>
                  {tpl.name}
                </p>
                <p className="text-xs text-slate-400 truncate">{tpl.description}</p>
              </div>
              {isActive && <ChevronRight size={14} className="text-indigo-400 flex-shrink-0" />}
            </button>
          );
        })}
      </nav>
    </div>
  );
}

// ─── Éditeur + Aperçu ─────────────────────────────────────────────────────────

interface EditorPanelProps {
  template: TemplateDetail;
  onSaved: (updated: TemplateDetail) => void;
}

function EditorPanel({ template, onSaved }: EditorPanelProps) {
  const [code, setCode] = useState(template.code);
  const [activeTab, setActiveTab] = useState<'editor' | 'preview'>('editor');
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [saveMsg, setSaveMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const defaultTpl = getDefaultTemplate(template.id);
  const certificate = isCertificateTemplate(template.id);
  const badge = template.id === 'badge';
  const customizable = certificate || badge;
  const custom = isCustomCertificate(template.id, code) || isCustomBadge(template.id, code);

  // Sync code when switching template
  useEffect(() => {
    setCode(template.code || defaultTpl?.code || '');
    setSaveMsg(null);
  }, [template.id]);

  // Update iframe preview via srcdoc (pas de doc.write)
  useEffect(() => {
    if (activeTab !== 'preview') return;
    const iframe = iframeRef.current;
    if (!iframe) return;
    iframe.srcdoc = buildIframeContent(code, twigScript as string, template.id);
  }, [activeTab, code, template.id]);

  const handleSave = async () => {
    setSaving(true);
    setSaveMsg(null);
    try {
      const updated = await templateService.save(template.id, code);
      onSaved(updated);
      setSaveMsg({ type: 'ok', text: 'Template enregistré.' });
    } catch (err: unknown) {
      setSaveMsg({ type: 'err', text: err instanceof Error ? err.message : 'Erreur' });
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    if (!defaultTpl) return;
    if (!confirm('Réinitialiser ce template au design par défaut ? Les modifications seront perdues.')) return;
    setResetting(true);
    setSaveMsg(null);
    try {
      const updated = await templateService.reset(template.id, defaultTpl.code);
      setCode(updated.code);
      onSaved(updated);
      setSaveMsg({ type: 'ok', text: 'Template réinitialisé.' });
    } catch (err: unknown) {
      setSaveMsg({ type: 'err', text: err instanceof Error ? err.message : 'Erreur' });
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col min-w-0">
      {/* Barre d'outils */}
      <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-slate-200 bg-white flex-shrink-0">
        <div>
          <h1 className="text-base font-semibold text-slate-800">{template.name}</h1>
          <p className="text-xs text-slate-400">
            Modifié le {new Date(template.updated_at).toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' })}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {saveMsg && (
            <span className={`flex items-center gap-1 text-xs font-medium ${saveMsg.type === 'ok' ? 'text-emerald-600' : 'text-rose-600'}`}>
              {saveMsg.type === 'ok' ? <Check size={14} /> : <AlertCircle size={14} />}
              {saveMsg.text}
            </span>
          )}
          <button
            onClick={handleReset}
            disabled={resetting || !defaultTpl}
            className="flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-50 transition-colors"
          >
            {resetting ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
            Réinitialiser
          </button>
          {customizable && !custom && (
            <button
              type="button"
              onClick={() => {
                const message = badge
                  ? 'Activer la personnalisation complète du badge ? Enregistrez pour appliquer le nouveau rendu.'
                  : "Activer la personnalisation complète ? Vérifiez le logo et la signature dans le code, puis enregistrez pour appliquer le nouveau rendu.";
                if (!confirm(message)) return;
                setCode(badge ? enableCustomBadge(template.id, code) : enableCustomCertificate(template.id, code));
                setSaveMsg(null);
              }}
              className="px-3 py-1.5 text-sm rounded-lg border border-indigo-300 text-indigo-700 hover:bg-indigo-50"
            >
              Personnalisation complète
            </button>
          )}
          <button
            onClick={handleSave}
            disabled={saving}
            className="flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50 transition-colors"
          >
            {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
            Enregistrer
          </button>
        </div>
      </div>

      {/* Onglets Éditeur / Aperçu */}
      <div className="flex border-b border-slate-200 bg-white flex-shrink-0">
        <button
          onClick={() => setActiveTab('editor')}
          className={`flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
            activeTab === 'editor'
              ? 'border-indigo-500 text-indigo-600'
              : 'border-transparent text-slate-500 hover:text-slate-700'
          }`}
        >
          <Code2 size={15} />
          Éditeur Twig
        </button>
        <button
          onClick={() => setActiveTab('preview')}
          className={`flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
            activeTab === 'preview'
              ? 'border-indigo-500 text-indigo-600'
              : 'border-transparent text-slate-500 hover:text-slate-700'
          }`}
        >
          <Eye size={15} />
          Aperçu
        </button>
      </div>

      {/* Contenu */}
      <div className="flex-1 overflow-hidden">
        {activeTab === 'editor' ? (
          <div className="h-full flex flex-col">
            {/* Aide variables */}
            <div className="px-4 py-2 bg-amber-50 border-b border-amber-100 text-xs text-amber-700 flex-shrink-0">
              {customizable && (
                <div className="mb-1">
                  <p>
                    {custom
                      ? `Mode personnalisable : le HTML et les styles contrôlent le document. Conservez le commentaire sully:custom-${badge ? 'badge' : 'certificate'}.`
                      : 'Mode historique : la mise en page d’impression est imposée. Activez la personnalisation complète pour la modifier.'}
                  </p>
                  {custom && (
                    <p>
                      Pagination : <code>{`<meta name="sully-${badge ? 'badges' : 'certificates'}-per-page" content="1">`}</code> (1 à 8),
                      puis adaptez les styles <code>.print-page</code> et <code>.print-cell</code>. Images locales :
                      <code> /assets/logo-sully.png</code>{!badge && <>, <code>/assets/signature-directrice.jpg</code></>}.
                      {badge && <> Pour cadrer les photos, placez l’image dans <code>.badge-photo</code>.</>}
                    </p>
                  )}
                </div>
              )}
              <strong>Variables :</strong>{' '}
              {[
                '{{ student.firstName }}', '{{ student.lastName }}', '{{ student.matricule }}',
                '{{ student.grade }}', '{{ student.dateOfBirth }}', '{{ student.photoUrl }}',
                '{{ student.issNumber }}', '{{ school.name }}', '{{ school.logoUrl }}', '{{ schoolYear }}', '{{ today }}',
                ...(certificate ? ['{{ student.birthCity }}', '{{ student.enrollmentDate }}', '{{ student.parentInfo.fatherName }}', '{{ student.parentInfo.motherName }}'] : []),
                ...(template.id === 'bilan-acquis'
                  ? ['{{ student.birthCity }}', '{{ bilan.fullName }}', '{{ bilan.dateOfBirth }}', '{% for cycle in bilan.careerGrid %}']
                  : []),
              ].map((v) => (
                <code key={v} className="bg-amber-100 px-1 rounded mr-1">{v}</code>
              ))}
            </div>
            <textarea
              value={code}
              onChange={(e) => setCode(e.target.value)}
              spellCheck={false}
              className="flex-1 w-full resize-none font-mono text-sm bg-slate-900 text-slate-100 p-4 focus:outline-none leading-relaxed"
              placeholder="Saisissez votre template Twig ici..."
            />
          </div>
        ) : template.id === 'badge' || isCertificateTemplate(template.id) ? (
          <TemplatePrintPreview
            templateId={template.id}
            students={template.id === 'badge' ? BADGE_PREVIEW_STUDENTS : PREVIEW_STUDENTS}
            schoolYear={MOCK_CONTEXT.schoolYear}
            onClose={closePreview}
            badgeCrops={template.id === 'badge' ? PREVIEW_BADGE_CROPS : undefined}
            previewCode={code}
            embedded
          />
        ) : (
          <iframe
            ref={iframeRef}
            title="Aperçu du template"
            className="w-full h-full border-0 bg-white"
            sandbox="allow-scripts"
          />
        )}
      </div>
    </div>
  );
}

// ─── Page principale ──────────────────────────────────────────────────────────

export function TemplatesPage() {
  const [selectedId, setSelectedId] = useState<string | null>(DEFAULT_TEMPLATES[0].id);
  const [template, setTemplate] = useState<TemplateDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadTemplate = useCallback(async (id: string) => {
    setLoading(true);
    setError(null);
    try {
      const data = await templateService.get(id);
      if (!data.code) {
        const def = getDefaultTemplate(id);
        if (def) data.code = def.code;
      }
      setTemplate(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erreur de chargement');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (selectedId) loadTemplate(selectedId);
  }, [selectedId, loadTemplate]);

  return (
    <div className="flex h-full min-h-0">
      <TemplateList selectedId={selectedId} onSelect={setSelectedId} />

      <div className="flex-1 flex flex-col min-w-0">
        {loading && (
          <div className="flex-1 flex items-center justify-center text-indigo-500 gap-2">
            <Loader2 size={20} className="animate-spin" />
            <span className="text-sm">Chargement…</span>
          </div>
        )}

        {error && !loading && (
          <div className="flex-1 flex flex-col items-center justify-center gap-3 text-rose-600">
            <AlertCircle size={32} />
            <p className="text-sm font-medium">{error}</p>
            <button
              onClick={() => selectedId && loadTemplate(selectedId)}
              className="text-sm text-indigo-600 underline"
            >
              Réessayer
            </button>
          </div>
        )}

        {!loading && !error && template && (
          <EditorPanel
            key={template.id}
            template={template}
            onSaved={(updated) => setTemplate(updated)}
          />
        )}

        {!loading && !error && !template && (
          <div className="flex-1 flex items-center justify-center text-slate-400 text-sm">
            Sélectionnez un template dans la liste.
          </div>
        )}
      </div>
    </div>
  );
}
