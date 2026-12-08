import { apiFetch } from './api/client';
import type { ArchivedStudent } from '../types/archive';
import type { Student } from '../types/student';

export const archiveApi = {
  getCount: async (): Promise<number> => {
    const result = await apiFetch<{ count: number }>('/archive/count');
    return result.count;
  },

  getAll: async (): Promise<ArchivedStudent[]> => {
    return apiFetch<ArchivedStudent[]>('/archive');
  },

  archiveStudent: async (student: Student, reason?: string): Promise<ArchivedStudent> => {
    return apiFetch<ArchivedStudent>('/archive', {
      method: 'POST',
      body: JSON.stringify({ student, reason }),
    });
  },

  restoreStudent: async (archivedStudent: ArchivedStudent): Promise<Student> => {
    return apiFetch<Student>(`/archive/${archivedStudent.student.id}/restore`, { method: 'POST' });
  },
};
