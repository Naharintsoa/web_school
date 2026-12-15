import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Student } from '../../types';
import type { BadgePhotoCrop } from '../../types/student';
import { useAuthContext } from '../../contexts/AuthContext';
import { useSchoolYear } from '../../contexts/SchoolYearContext';
import { studentApi, type BadgePhotoRecord } from '../../services/api/studentApi';
import { TemplatePrintPreview } from '../classes/documents/TemplatePrintPreview';
import { DEFAULT_BADGE_CROP, isBadgePhotoCrop } from './badgePhotoCrop';

interface BadgePreviewProps {
  students: Student[];
  onClose: () => void;
}

function sameCrop(a: BadgePhotoCrop, b: BadgePhotoCrop) {
  return a.zoom === b.zoom && a.x === b.x && a.y === b.y;
}

export function BadgePreview({ students, onClose }: BadgePreviewProps) {
  const { currentYear } = useSchoolYear();
  const { hasPermission } = useAuthContext();
  const [records, setRecords] = useState<BadgePhotoRecord[] | null>(null);
  const [selectedId, setSelectedId] = useState(students[0]?.id ?? '');
  const [draft, setDraft] = useState<BadgePhotoCrop>(DEFAULT_BADGE_CROP);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [supported, setSupported] = useState(true);
  const [customBadge, setCustomBadge] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const handleFrameStatus = useCallback((frameSupported: boolean, custom: boolean) => {
    setSupported(frameSupported);
    setCustomBadge(custom);
  }, []);

  useEffect(() => {
    let active = true;
    setError(null);
    studentApi.getBadgePhotos(students.map(student => student.id)).then(data => {
      if (!data.every(record => record.badgePhotoCrop === null || isBadgePhotoCrop(record.badgePhotoCrop))) {
        throw new Error('Un cadrage enregistré est invalide. Contactez un administrateur.');
      }
      if (!active) return;
      setRecords(data);
      setDraft(data.find(record => record.id === students[0]?.id)?.badgePhotoCrop ?? DEFAULT_BADGE_CROP);
    }).catch(err => {
      if (active) setError(err instanceof Error ? err.message : 'Impossible de charger les cadrages.');
    });
    return () => { active = false; };
  }, [students, attempt]);

  const preparedStudents = useMemo(() => records ? students.map(student => {
    const record = records.find(item => item.id === student.id);
    return record ? { ...student, photoUrl: record.photoUrl ?? undefined } : student;
  }) : [], [students, records]);
  const selected = records?.find(record => record.id === selectedId);
  const saved = selected?.badgePhotoCrop ?? DEFAULT_BADGE_CROP;
  const dirty = !sameCrop(draft, saved);
  const crops = useMemo(() => Object.fromEntries((records ?? []).map(record => [
    record.id, record.id === selectedId ? draft : record.badgePhotoCrop ?? DEFAULT_BADGE_CROP,
  ])), [records, selectedId, draft]);

  const close = () => {
    if (!saving && (!dirty || window.confirm('Abandonner le cadrage non enregistré ?'))) onClose();
  };

  const save = async () => {
    if (!selected || !dirty || saving) return;
    setSaving(true);
    setError(null);
    try {
      const result = await studentApi.saveBadgeCrop(selected.id, selected.version, draft);
      setRecords(previous => previous?.map(record =>
        record.id === selected.id ? { ...record, ...result } : record
      ) ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible d’enregistrer le cadrage.');
    } finally {
      setSaving(false);
    }
  };

  if (!records) {
    return (
      <div className="fixed inset-0 z-[70] bg-white p-6">
        {error ? <div role="alert" className="text-rose-700">{error}
          <button type="button" onClick={() => setAttempt(value => value + 1)} className="ml-3 underline">Réessayer</button>
        </div> : <p>Chargement des cadrages…</p>}
        <button type="button" onClick={onClose} className="mt-4 underline">Fermer</button>
      </div>
    );
  }

  const controls = (
    <div className="bg-white border-b px-4 py-3 flex flex-wrap items-end gap-4">
      <label className="text-sm text-slate-700">Élève
        <select value={selectedId} disabled={dirty || saving} onChange={event => {
          const next = records.find(record => record.id === event.target.value);
          setSelectedId(event.target.value);
          setDraft(next?.badgePhotoCrop ?? DEFAULT_BADGE_CROP);
          setError(null);
        }} className="block rounded border border-slate-300 p-1.5">
          {students.map(student => <option key={student.id} value={student.id}>{student.lastName} {student.firstName}</option>)}
        </select>
      </label>
      {(['zoom', 'x', 'y'] as const).map(key => (
        <label key={key} className="text-sm text-slate-700">
          {key === 'zoom' ? 'Zoom' : key === 'x' ? 'Horizontal' : 'Vertical'} : {draft[key]}%
          <input type="range" min={key === 'zoom' ? 100 : 0} max={key === 'zoom' ? 300 : 100} step={1}
            value={draft[key]} disabled={!hasPermission('students:edit') || !selected?.photoUrl || saving || !supported}
            onChange={event => setDraft(previous => ({ ...previous, [key]: Number(event.target.value) }))}
            className="block w-32" />
        </label>
      ))}
      <button type="button" disabled={!hasPermission('students:edit') || !selected?.photoUrl || saving || !supported}
        onClick={() => setDraft(DEFAULT_BADGE_CROP)} className="rounded border px-3 py-1.5 text-sm disabled:opacity-40">Centrer</button>
      <button type="button" disabled={!dirty || saving}
        onClick={() => setDraft(saved)} className="rounded border px-3 py-1.5 text-sm disabled:opacity-40">Annuler</button>
      <button type="button" disabled={!dirty || saving || !supported}
        onClick={save} className="rounded bg-indigo-600 px-3 py-1.5 text-sm text-white disabled:opacity-40">
        {saving ? 'Enregistrement…' : 'Enregistrer le cadrage'}
      </button>
      {!selected?.photoUrl && <span className="text-sm text-slate-500">Cet élève n’a pas de photo.</span>}
      {!hasPermission('students:edit') && <span className="text-sm text-slate-500">Modification réservée aux utilisateurs autorisés.</span>}
      {!supported && <span role="alert" className="text-sm text-rose-700">Le modèle doit contenir une image dans un élément .badge-photo pour cadrer les photos.
        {customBadge && ' Impression possible, mais les photos sans cadre compatible ne seront pas cadrées. Vérifiez l’aperçu.'}
      </span>}
      {error && <span role="alert" className="text-sm text-rose-700">{error}</span>}
      {dirty && <span className="text-sm text-amber-700">Enregistrez ou annulez avant d’imprimer ou de changer d’élève.</span>}
    </div>
  );

  return <TemplatePrintPreview templateId="badge" students={preparedStudents} schoolYear={currentYear}
    onClose={close} badgeCrops={crops} badgeControls={controls} canPrint={!dirty && !saving && (supported || customBadge)}
    onBadgeFrameStatus={handleFrameStatus} selectedBadgeId={selectedId} />;
}
