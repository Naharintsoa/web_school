import { useSchoolYear } from '../../../contexts/SchoolYearContext';
import type { Student } from '../../../types';
import { TemplatePrintPreview } from '../documents/TemplatePrintPreview';

interface CertificatePreviewProps {
  type: 'scolarite' | 'radiation';
  student: Student;
  onClose: () => void;
  duplicate?: boolean;
}

export function CertificatePreview({ type, student, onClose, duplicate = false }: CertificatePreviewProps) {
  const { currentYear } = useSchoolYear();
  return (
    <TemplatePrintPreview
      templateId={type === 'scolarite' ? 'certificat-scolarite' : 'certificat-radiation'}
      students={[student]}
      schoolYear={currentYear}
      onClose={onClose}
      duplicateCertificate={duplicate}
    />
  );
}
