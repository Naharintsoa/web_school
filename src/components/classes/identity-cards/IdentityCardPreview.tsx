import type { Student } from '../../../types';
import { useSchoolYear } from '../../../contexts/SchoolYearContext';
import { TemplatePrintPreview } from '../documents/TemplatePrintPreview';

interface IdentityCardPreviewProps {
  students: Student[];
  onClose: () => void;
}

export function IdentityCardPreview({ students, onClose }: IdentityCardPreviewProps) {
  const { currentYear } = useSchoolYear();
  return (
    <TemplatePrintPreview
      templateId="certificat-identite"
      students={students}
      schoolYear={currentYear}
      onClose={onClose}
    />
  );
}
