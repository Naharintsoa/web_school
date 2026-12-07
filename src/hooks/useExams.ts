import { useState, useEffect } from 'react';
import type { ExamSubject } from '../types/exam';
import { examApi } from '../services/examApi';

export function useExams(subjectId: string, school: string, canManage: boolean) {
  const [examSubjects, setExamSubjects] = useState<ExamSubject[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [migrationWarning, setMigrationWarning] = useState<string | null>(null);

  useEffect(() => {
    loadExams();
  }, [subjectId, school, canManage]);

  const loadExams = async () => {
    try {
      setLoading(true);
      const failed = canManage ? await examApi.migrateLocal(subjectId, school) : 0;
      const data = await examApi.getBySubject(subjectId, school);
      setExamSubjects(data);
      setMigrationWarning(failed
        ? `${failed} sujet(s) local(aux) non migré(s) : accès au fichier ou envoi impossible. Conservez ou retrouvez les originaux.`
        : null);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Une erreur est survenue');
    } finally {
      setLoading(false);
    }
  };

  const uploadExam = async (examData: Omit<ExamSubject, 'id'>, file: File) => {
    try {
      const newExam = await examApi.create(examData, file, school);
      setExamSubjects(prev => [...prev, newExam]);
      setError(null);
      return newExam;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de l\'upload');
      throw err;
    }
  };

  const deleteExam = async (examId: string) => {
    try {
      const exam = examSubjects.find(item => item.id === examId);
      if (!exam) throw new Error('Sujet introuvable. Rechargez la liste.');
      await examApi.delete(exam);
      setExamSubjects(prev => prev.filter(exam => exam.id !== examId));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la suppression');
      throw err;
    }
  };

  const downloadExam = async (examId: string) => {
    try {
      const exam = examSubjects.find(item => item.id === examId);
      if (!exam) throw new Error('Sujet introuvable. Rechargez la liste.');
      return await examApi.download(exam);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors du téléchargement');
      throw err;
    }
  };

  return {
    examSubjects,
    loading,
    error,
    migrationWarning,
    uploadExam,
    deleteExam,
    downloadExam,
    refresh: loadExams,
  };
}