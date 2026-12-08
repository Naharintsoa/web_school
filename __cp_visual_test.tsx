import React from 'react';
import { createRoot } from 'react-dom/client';
import { SchoolProvider } from './src/contexts/SchoolContext';
import { SchoolYearProvider } from './src/contexts/SchoolYearContext';
import { ClassDocumentsHub } from './src/components/classes/documents/ClassDocumentsHub';
import type { ClassLevel, Student } from './src/types/student';
import './src/index.css';
const params = new URLSearchParams(location.search);
localStorage.setItem('sully-current-school', 'sully');
localStorage.setItem('sully-year-migration-v3', '1');
localStorage.setItem('sully-school-year', '2025-2026');
const grade = (params.get('grade') || 'CP') as ClassLevel;
const parentInfo = { fatherName: '', fatherOccupation: '', fatherPhone: '', motherName: '', motherOccupation: '', motherPhone: '', email: '', address: '' };
const students: Student[] = [
  { id: 'a', studentNumber: 1, matricule: 'TEST01', firstName: 'Alice', lastName: 'Test', dateOfBirth: '2018-01-01', gender: 'female', grade, cycle: 'CYCLE2', parentInfo, enrollmentDate: '2025-09-01', schoolYear: params.has('incomplete') ? '' : '2025-2026', school: 'sully' },
  { id: 'b', studentNumber: 2, matricule: 'TEST02', firstName: 'Benoit', lastName: 'Exemple', dateOfBirth: '2018-02-01', gender: 'male', grade, cycle: 'CYCLE2', parentInfo, enrollmentDate: '2025-09-01', schoolYear: '2025-2026', school: 'sully' },
];
createRoot(document.getElementById('root')!).render(<SchoolProvider><SchoolYearProvider>
  <ClassDocumentsHub grade={grade} students={students} onClose={() => {}} />
</SchoolYearProvider></SchoolProvider>);
