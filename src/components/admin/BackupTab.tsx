/**
 * Onglet Sauvegarde & Restauration — réservé au Super Administrateur.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Download, Upload, RotateCcw, Trash2, DatabaseBackup, AlertTriangle, X, Loader2,
  CheckCircle2, XCircle, History, Lock,
} from 'lucide-react';
import {
  BackupInfo, BackupHistoryEntry, RESTORE_CONFIRMATION,
  listBackups, getBackupHistory, createBackup, deleteBackup, importBackup,
  restoreBackup, downloadBackup,
} from '../../services/backupService';
import { useAuthContext } from '../../contexts/AuthContext';

const KIND_LABELS: Record<BackupInfo['kind'], string> = {
  manual: 'Manuelle',
  imported: 'Importée',
  'auto-before-restore': 'Sécurité (avant restauration)',
};
const ACTION_LABELS: Record<BackupHistoryEntry['action'], string> = {
  create: 'Création', import: 'Import', download: 'Export / téléchargement', restore: 'Restauration', delete: 'Suppression',
};

const formatDate = (value: string) => new Date(value).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'medium' });
const formatSize = (bytes: string | number) => {
  const size = Number(bytes);
  return size >= 1048576 ? `${(size / 1048576).toFixed(1)} Mo` : `${Math.max(1, Math.round(size / 1024))} Ko`;
};

function RestoreDialog({ backup, onClose, onDone }: { backup: BackupInfo; onClose: () => void; onDone: (message: string) => void }) {
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const ready = confirmation === RESTORE_CONFIRMATION && password.length > 0 && !busy;

  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      const result = await restoreBackup(backup.id, password);
      onDone(result.filesRestored
        ? `Restauration terminée. Une sauvegarde de sécurité a été créée : ${result.safetyBackup.filename}.`
        : 'Base restaurée, mais les fichiers n\'ont pas pu l\'être. Consultez l\'historique.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'La restauration a échoué.');
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-6 space-y-4">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-2 text-red-700 font-bold"><AlertTriangle size={20} /> Restaurer cette sauvegarde ?</div>
          <button onClick={onClose} disabled={busy} className="text-slate-400 hover:text-slate-600"><X size={18} /></button>
        </div>
        <p className="text-sm text-slate-600">
          Toutes les données actuelles (élèves, notes, comptes, modèles, fichiers) seront <b>remplacées</b> par celles de
          <b> {backup.filename}</b> du {formatDate(backup.created_at)}. Une sauvegarde de sécurité de l'état actuel est
          créée automatiquement avant ; en cas d'erreur, rien n'est modifié.
        </p>
        <label className="block text-sm">
          <span className="font-medium text-slate-700">Votre mot de passe</span>
          <input type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete="current-password"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
        </label>
        <label className="block text-sm">
          <span className="font-medium text-slate-700">Tapez {RESTORE_CONFIRMATION} pour confirmer</span>
          <input value={confirmation} onChange={e => setConfirmation(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
        </label>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <button onClick={onClose} disabled={busy} className="px-4 py-2 rounded-lg text-sm text-slate-600 hover:bg-slate-100">Annuler</button>
          <button onClick={submit} disabled={!ready}
            className="px-4 py-2 rounded-lg text-sm font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-40 flex items-center gap-2">
            {busy && <Loader2 size={14} className="animate-spin" />} Restaurer
          </button>
        </div>
      </div>
    </div>
  );
}

export function BackupTab() {
  const { session } = useAuthContext();
  const [backups, setBackups] = useState<BackupInfo[]>([]);
  const [history, setHistory] = useState<BackupHistoryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);
  const [toRestore, setToRestore] = useState<BackupInfo | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const refresh = useCallback(async () => {
    try {
      const [list, log] = await Promise.all([listBackups(), getBackupHistory()]);
      setBackups(list);
      setHistory(log);
    } catch (err) {
      setMessage({ type: 'error', text: err instanceof Error ? err.message : 'Chargement impossible.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  const run = async (label: string, task: () => Promise<string | void>) => {
    setBusy(label);
    setMessage(null);
    try {
      const text = await task();
      if (text) setMessage({ type: 'ok', text });
    } catch (err) {
      setMessage({ type: 'error', text: err instanceof Error ? err.message : 'Opération impossible.' });
    } finally {
      setBusy(null);
      void refresh();
    }
  };

  if (!session?.isSuperAdmin) {
    return <div className="bg-white rounded-2xl p-6 text-slate-600 flex items-center gap-2"><Lock size={16} /> Réservé au Super Administrateur.</div>;
  }

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl shadow-sm ring-1 ring-slate-200 p-6 space-y-4">
        <div className="flex items-center gap-2 font-semibold text-slate-800"><DatabaseBackup size={18} className="text-indigo-600" /> Sauvegardes</div>
        <p className="text-sm text-slate-500">
          Une sauvegarde contient toute la base de données, les fichiers téléversés et un instantané de configuration.
          Les secrets (mots de passe de la base, JWT_SECRET) n'y sont jamais inclus ; le code source se redéploie depuis GitHub.
          Le fichier contient des données scolaires et les comptes : conservez-le en lieu sûr.
        </p>
        <div className="flex flex-wrap gap-3">
          <button onClick={() => run('create', async () => { const b = await createBackup(); return `Sauvegarde créée : ${b.filename}`; })}
            disabled={busy !== null}
            className="px-4 py-2 rounded-lg text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 flex items-center gap-2">
            {busy === 'create' ? <Loader2 size={14} className="animate-spin" /> : <DatabaseBackup size={14} />} Créer une sauvegarde
          </button>
          <button onClick={() => fileInput.current?.click()} disabled={busy !== null}
            className="px-4 py-2 rounded-lg text-sm font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 disabled:opacity-50 flex items-center gap-2">
            {busy === 'import' ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />} Importer un fichier
          </button>
          <input ref={fileInput} type="file" accept=".sullybak" className="hidden"
            onChange={e => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) void run('import', async () => { const b = await importBackup(file); return `Sauvegarde importée et vérifiée : ${b.filename}`; });
            }} />
        </div>
        {message && (
          <div className={`flex items-start gap-2 text-sm rounded-lg px-3 py-2 ${message.type === 'ok' ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-700'}`}>
            {message.type === 'ok' ? <CheckCircle2 size={16} className="mt-0.5" /> : <XCircle size={16} className="mt-0.5" />}
            {message.text}
          </div>
        )}
      </div>

      <div className="bg-white rounded-2xl shadow-sm ring-1 ring-slate-200 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-slate-500 text-left">
            <tr><th className="px-4 py-3">Date et heure</th><th className="px-4 py-3">Fichier</th><th className="px-4 py-3">Type</th>
              <th className="px-4 py-3">Contenu</th><th className="px-4 py-3">Taille</th><th className="px-4 py-3 text-right">Actions</th></tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={6} className="px-4 py-6 text-center text-slate-400">Chargement…</td></tr>}
            {!loading && backups.length === 0 && <tr><td colSpan={6} className="px-4 py-6 text-center text-slate-400">Aucune sauvegarde.</td></tr>}
            {backups.map(b => (
              <tr key={b.id} className="border-t border-slate-100">
                <td className="px-4 py-3 whitespace-nowrap">{formatDate(b.created_at)}<div className="text-xs text-slate-400">par {b.created_by ?? '—'}</div></td>
                <td className="px-4 py-3 break-all">{b.filename}<div className="text-xs text-slate-400">v{b.app_version ?? '?'} · schéma {b.schema_version}</div></td>
                <td className="px-4 py-3">{KIND_LABELS[b.kind]}</td>
                <td className="px-4 py-3 text-xs text-slate-500">
                  {b.summary.counts.students ?? 0} élèves · {b.summary.counts.grades ?? 0} notes · {b.summary.fileCount} fichiers
                </td>
                <td className="px-4 py-3 whitespace-nowrap">{formatSize(b.size_bytes)}</td>
                <td className="px-4 py-3">
                  <div className="flex justify-end gap-1">
                    <button title="Exporter (télécharger)" disabled={busy !== null}
                      onClick={() => run('download', () => downloadBackup(b))}
                      className="p-2 rounded-lg text-slate-600 hover:bg-slate-100"><Download size={16} /></button>
                    <button title="Restaurer" disabled={busy !== null} onClick={() => setToRestore(b)}
                      className="p-2 rounded-lg text-amber-600 hover:bg-amber-50"><RotateCcw size={16} /></button>
                    <button title="Supprimer" disabled={busy !== null}
                      onClick={() => { if (window.confirm(`Supprimer définitivement ${b.filename} ?`)) void run('delete', () => deleteBackup(b.id)); }}
                      className="p-2 rounded-lg text-red-500 hover:bg-red-50"><Trash2 size={16} /></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="bg-white rounded-2xl shadow-sm ring-1 ring-slate-200 p-6">
        <div className="flex items-center gap-2 font-semibold text-slate-800 mb-3"><History size={18} className="text-indigo-600" /> Historique</div>
        {history.length === 0 ? <p className="text-sm text-slate-400">Aucune opération enregistrée.</p> : (
          <ul className="divide-y divide-slate-100 text-sm">
            {history.map(h => (
              <li key={h.id} className="py-2 flex flex-wrap items-start gap-x-3">
                <span className="text-slate-500 whitespace-nowrap">{formatDate(h.occurred_at)}</span>
                <span className="font-medium">{ACTION_LABELS[h.action]}</span>
                <span className={h.status === 'success' ? 'text-emerald-600' : h.status === 'partial' ? 'text-amber-600' : 'text-red-600'}>
                  {h.status === 'success' ? 'réussie' : h.status === 'partial' ? 'partielle' : 'échouée'}
                </span>
                <span className="text-slate-500">{h.filename} · {h.performed_by ?? '—'}</span>
                {h.details && <span className="w-full text-xs text-slate-400">{h.details}</span>}
              </li>
            ))}
          </ul>
        )}
      </div>

      {toRestore && (
        <RestoreDialog backup={toRestore} onClose={() => setToRestore(null)}
          onDone={text => { setToRestore(null); setMessage({ type: 'ok', text }); setTimeout(() => window.location.reload(), 2500); }} />
      )}
    </div>
  );
}
