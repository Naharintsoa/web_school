import { useSchoolYear } from '../../../contexts/SchoolYearContext';
import type { Student } from '../../../types';
import { TemplatePrintPreview } from '../documents/TemplatePrintPreview';

interface CertificatePreviewProps {
  type: 'scolarite' | 'radiation';
  student: Student;
  onClose: () => void;
}

export function CertificatePreview({ type, student, onClose }: CertificatePreviewProps) {
  const { currentYear } = useSchoolYear();
  return (
    <TemplatePrintPreview
      templateId={type === 'scolarite' ? 'certificat-scolarite' : 'certificat-radiation'}
      students={[student]}
      schoolYear={currentYear}
      onClose={onClose}
    />
  );
}
