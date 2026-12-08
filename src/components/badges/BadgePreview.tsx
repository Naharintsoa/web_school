import type { Student } from '../../types';
import { useSchoolYear } from '../../contexts/SchoolYearContext';
import { TemplatePrintPreview } from '../classes/documents/TemplatePrintPreview';

interface BadgePreviewProps {
  students: Student[];
  onClose: () => void;
}

export function BadgePreview({ students, onClose }: BadgePreviewProps) {
  const { currentYear } = useSchoolYear();
  return (
    <TemplatePrintPreview
      templateId="badge"
      students={students}
      schoolYear={currentYear}
      onClose={onClose}
    />
  );
}
