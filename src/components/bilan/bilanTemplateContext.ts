import { CAREER_GRID } from './bilanData.ts';

interface BilanStudent {
  firstName: string;
  lastName: string;
  dateOfBirth: string;
  grade: string;
}

export function getBilanTemplateContext(student: BilanStudent) {
  const date = student.dateOfBirth ? new Date(student.dateOfBirth) : null;
  return {
    fullName: `${student.lastName} ${student.firstName}`.toUpperCase(),
    dateOfBirth: date && !isNaN(date.getTime())
      ? date.toLocaleDateString('fr-FR')
      : student.dateOfBirth || '—',
    careerGrid: CAREER_GRID.map(({ cycle, classes }) => ({
      cycle,
      classes: classes.map(grade => ({
        label: grade.replace('EME', 'ème'),
        current: grade === student.grade,
      })),
    })),
  };
}
