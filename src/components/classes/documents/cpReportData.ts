import type { Grade } from '../../../types/grade';
import type { Subject } from '../../../types/subject';
import { formatScore } from '../../../utils/grades.ts';

export interface CpReportRow {
  name: string;
  scores: string[];
}

export function getCpReportRows(subjects: Subject[], grades: Grade[], studentId: string): CpReportRow[] {
  return subjects.flatMap(subject => {
    const records = grades.filter(grade =>
      grade.studentId === studentId && grade.subjectId === subject.id &&
      grade.score !== null && grade.score !== undefined && Number.isFinite(grade.score)
    );
    if (records.length === 0) return [];
    return [{
      name: subject.name,
      scores: ([1, 2, 3] as const).map(term => {
        const record = records.find(grade => grade.term === term);
        return record ? formatScore(record.score) : '—';
      }),
    }];
  });
}
