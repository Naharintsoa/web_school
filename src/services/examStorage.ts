import type { ExamSubject, ExamFile } from '../types/exam';

const STORAGE_KEYS = {
  EXAM_SUBJECTS: 'college-sully-exam-subjects',
  EXAM_FILES: 'college-sully-exam-files',
  EXAM_MIGRATIONS: 'college-sully-exam-migrations',
};

export const examStorage = {
  // Sujets d'examens
  saveExamSubjects: (examSubjects: ExamSubject[]) => {
    localStorage.setItem(STORAGE_KEYS.EXAM_SUBJECTS, JSON.stringify(examSubjects));
  },

  getExamSubjects: (): ExamSubject[] => {
    const data = localStorage.getItem(STORAGE_KEYS.EXAM_SUBJECTS);
    return data ? JSON.parse(data) : [];
  },

  // Fichiers d'examens
  saveExamFiles: (examFiles: ExamFile[]) => {
    localStorage.setItem(STORAGE_KEYS.EXAM_FILES, JSON.stringify(examFiles));
  },

  getExamFiles: (): ExamFile[] => {
    const data = localStorage.getItem(STORAGE_KEYS.EXAM_FILES);
    return data ? JSON.parse(data) : [];
  },

  getMigrations: (): Record<string, string> => {
    const data = localStorage.getItem(STORAGE_KEYS.EXAM_MIGRATIONS);
    return data ? JSON.parse(data) : {};
  },

  recordMigration: (key: string, serverId: string) => {
    const data = localStorage.getItem(STORAGE_KEYS.EXAM_MIGRATIONS);
    const migrations: Record<string, string> = data ? JSON.parse(data) : {};
    migrations[key] = serverId;
    localStorage.setItem(STORAGE_KEYS.EXAM_MIGRATIONS, JSON.stringify(migrations));
  },
};