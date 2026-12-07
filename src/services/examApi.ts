import type { ExamSubject, ExamFile } from '../types/exam';
import { apiFetch } from './api/client';
import { examStorage } from './examStorage';

const API_BASE = import.meta.env.VITE_API_URL ?? '';
const pendingUploads = new WeakMap<File, { signature: string; requestId: string }>();

function migrationKey(school: string, exam: ExamSubject): string {
  return JSON.stringify([school, exam.subjectId, exam.id]);
}

function localExams(subjectId: string, school: string): ExamSubject[] {
  const migrated = examStorage.getMigrations();
  return examStorage.getExamSubjects()
    .filter(exam => exam.subjectId === subjectId && !migrated[migrationKey(school, exam)])
    .map(exam => ({ ...exam, id: `local:${exam.id}`, legacy: true, school }));
}

async function upload(exam: Omit<ExamSubject, 'id'>, file: File, school: string, legacyId?: string): Promise<ExamSubject> {
  const form = new FormData();
  form.append('file', file, file.name);
  form.append('subjectId', exam.subjectId);
  form.append('school', school);
  form.append('year', exam.year);
  form.append('grade', exam.grade);
  form.append('term', String(exam.term));
  if (legacyId) {
    form.append('legacyId', legacyId);
    if (exam.uploadedAt) form.append('legacyUploadedAt', exam.uploadedAt);
    if (exam.uploadedBy) form.append('legacyUploadedBy', exam.uploadedBy);
  } else {
    const signature = JSON.stringify([school, exam.subjectId, exam.year, exam.grade, exam.term]);
    let pending = pendingUploads.get(file);
    if (!pending || pending.signature !== signature) {
      pending = { signature, requestId: crypto.randomUUID() };
      pendingUploads.set(file, pending);
    }
    form.append('requestId', pending.requestId);
  }
  const result = await apiFetch<ExamSubject>('/exams', { method: 'POST', body: form });
  if (!legacyId) pendingUploads.delete(file);
  return result;
}

export const examApi = {
  getBySubject: async (subjectId: string, school: string): Promise<ExamSubject[]> => {
    const params = new URLSearchParams({ subjectId, school });
    const server = await apiFetch<ExamSubject[]>(`/exams?${params.toString()}`);
    return [...server, ...localExams(subjectId, school)];
  },

  getByTerm: async (subjectId: string, term: 1 | 2 | 3, school: string): Promise<ExamSubject[]> =>
    (await examApi.getBySubject(subjectId, school)).filter(exam => exam.term === term),

  create: async (exam: Omit<ExamSubject, 'id'>, file: File, school: string): Promise<ExamSubject> =>
    upload(exam, file, school),

  update: async (exam: ExamSubject): Promise<ExamSubject> =>
    apiFetch<ExamSubject>(`/exams/${encodeURIComponent(exam.id)}`, {
      method: 'PUT',
      body: JSON.stringify(exam),
    }),

  delete: async (exam: ExamSubject): Promise<void> => {
    if (exam.legacy) {
      const id = exam.id.slice('local:'.length);
      examStorage.saveExamSubjects(examStorage.getExamSubjects().filter(item => item.id !== id));
      return;
    }
    await apiFetch<void>(`/exams/${encodeURIComponent(exam.id)}`, {
      method: 'DELETE',
      headers: exam.version === undefined ? {} : { 'If-Match': String(exam.version) },
    });
  },

  download: async (exam: ExamSubject): Promise<ExamFile> => {
    if (exam.legacy) {
      if (!exam.fileUrl.startsWith('blob:')) throw new Error('Fichier local indisponible : récupérez une copie originale.');
      try {
        const response = await fetch(exam.fileUrl);
        if (!response.ok) throw new Error('Fichier local inaccessible.');
      } catch {
        throw new Error('Fichier local expiré : récupérez une copie originale.');
      }
    }
    return {
      id: exam.id,
      name: exam.fileName,
      url: exam.legacy ? exam.fileUrl : `${API_BASE}${exam.fileUrl}`,
      size: exam.fileSize ?? 0,
      type: exam.fileType ?? '',
      uploadedAt: exam.uploadedAt,
    };
  },

  migrateLocal: async (subjectId: string, school: string): Promise<number> => {
    let unavailable = 0;
    for (const local of localExams(subjectId, school)) {
      const id = local.id.slice('local:'.length);
      try {
        if (!local.fileUrl.startsWith('blob:')) throw new Error('URL locale non récupérable.');
        const response = await fetch(local.fileUrl);
        if (!response.ok) throw new Error('Fichier local inaccessible.');
        const blob = await response.blob();
        const file = new File([blob], local.fileName, { type: blob.type });
        const saved = await upload(local, file, school, id);
        examStorage.recordMigration(migrationKey(school, { ...local, id }), saved.id);
      } catch (error) {
        unavailable += 1;
        console.error('Migration du sujet local impossible:', error);
      }
    }
    return unavailable;
  },
};
