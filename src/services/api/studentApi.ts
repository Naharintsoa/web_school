import { apiFetch } from './client';
import type { Student } from '../../types';
import type { BadgePhotoCrop } from '../../types/student';

export interface BadgePhotoRecord {
  id: string;
  version: number;
  photoUrl: string | null;
  badgePhotoCrop: BadgePhotoCrop | null;
}

export interface StudentOverview {
  id: string;
  version?: number;
  studentNumber: number;
  matricule: string;
  firstName: string;
  lastName: string;
  dateOfBirth: string;
  enrollmentDate: string | null;
  birthCity?: string;
  grade: Student['grade'];
  fatherName: string | null;
  photoUrl: string | null;
  hasInlinePhoto: boolean;
}

export const studentApi = {
  getBadgePhotos: (ids: string[]): Promise<BadgePhotoRecord[]> =>
    apiFetch(`/students/badge-crops?${new URLSearchParams({ ids: ids.join(',') })}`, { cache: 'no-store' }),

  saveBadgeCrop: (id: string, version: number, crop: BadgePhotoCrop): Promise<Pick<BadgePhotoRecord, 'version' | 'badgePhotoCrop'>> =>
    apiFetch(`/students/${encodeURIComponent(id)}/badge-crop`, {
      method: 'PATCH',
      body: JSON.stringify({ version, crop }),
    }),

  getAll: async (year?: string, school?: string, grade?: string): Promise<Student[]> => {
    const params = new URLSearchParams();
    if (year)   params.set('year',   year);
    if (school) params.set('school', school);
    if (grade)  params.set('grade', grade);
    const qs = params.toString();
    return apiFetch<Student[]>(qs ? `/students?${qs}` : '/students');
  },

  getCounts: async (year: string, school: string): Promise<{ grade: string | null; count: number }[]> => {
    const params = new URLSearchParams({ year, school });
    return apiFetch(`/students/counts?${params}`);
  },

  getOverview: async (year: string, school: string, grade?: string): Promise<StudentOverview[]> => {
    const params = new URLSearchParams({ year, school });
    if (grade) params.set('grade', grade);
    return apiFetch(`/students/overview?${params}`);
  },

  photoUrl: (id: string): string =>
    `${import.meta.env.VITE_API_URL ?? ''}/api/students/${encodeURIComponent(id)}/photo`,

  getById: async (id: string): Promise<Student> => {
    return apiFetch<Student>(`/students/${id}`);
  },

  create: async (student: Omit<Student, 'id'>): Promise<Student> => {
    return apiFetch<Student>('/students', {
      method: 'POST',
      body: JSON.stringify(student),
    });
  },

  update: async (id: string, student: Omit<Student, 'id'>): Promise<Student> => {
    return apiFetch<Student>(`/students/${id}`, {
      method: 'PUT',
      body: JSON.stringify(student),
    });
  },

  delete: async (id: string, version: number | undefined, reason?: string): Promise<void> => {
    return apiFetch<void>(`/students/${id}`, {
      method: 'DELETE',
      headers: version === undefined ? {} : { 'If-Match': String(version) },
      body: JSON.stringify({ reason }),
    });
  },

  getSiblings: async (familyId: string): Promise<Student[]> => {
    const list = await apiFetch<(Student & { hasInlinePhoto?: boolean })[]>(`/students/family/${encodeURIComponent(familyId)}`);
    return list.map(s => (s.hasInlinePhoto ? { ...s, photoUrl: studentApi.photoUrl(s.id) } : s));
  },

  updateFamily: async (id: string, familyId: string | null, version: number | undefined): Promise<Student> => {
    return apiFetch<Student>(`/students/${id}/family`, {
      method: 'PATCH',
      body: JSON.stringify({ familyId, version }),
    });
  },

  promote: async (payload: {
    fromYear: string;
    toYear: string;
    decisions: { studentId: string; decision: 'promoted' | 'repeat' | 'skip' }[];
  }): Promise<{ promoted: number; repeated: number; skipped: number; errors: string[] }> => {
    return apiFetch('/students/promote', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};
