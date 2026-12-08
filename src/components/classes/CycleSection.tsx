import type { Cycle } from '../../types/student';
import type { ClassLevel } from '../../types/student';
import { CYCLES } from '../../utils/cycles';
import { ClassCard } from './ClassCard';

interface CycleSectionProps {
  cycle: Cycle;
  studentCounts: Record<string, number> | null;
  teachers: Record<string, string>;
  onTeacherChange: (grade: ClassLevel, name: string) => void;
  /** Liste explicite des niveaux à afficher (Sully ou Annexe) */
  gradesList: ClassLevel[];
  selectedGrade?: ClassLevel | null;
  onGradeSelect: (grade: ClassLevel) => void;
}

export function CycleSection({ cycle, studentCounts, teachers, onTeacherChange, gradesList, selectedGrade, onGradeSelect }: CycleSectionProps) {
  const cycleInfo = CYCLES[cycle];

  return (
    <div className="bg-white rounded-lg shadow">
      <div className="p-6 border-b border-gray-200">
        <h2 className="text-xl font-semibold text-gray-800">{cycleInfo.name}</h2>
      </div>
      <div className="p-6">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {gradesList.map((grade) => (
            <ClassCard
              key={grade}
              grade={grade}
              totalStudents={studentCounts === null ? null : studentCounts[grade] ?? 0}
              principalTeacher={teachers[grade] ?? ''}
              onTeacherChange={name => onTeacherChange(grade, name)}
              isSelected={selectedGrade === grade}
              onSelect={() => onGradeSelect(grade)}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
