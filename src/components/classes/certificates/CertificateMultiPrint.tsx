import type { Student } from '../../../types';
import { useSchoolYear } from '../../../contexts/SchoolYearContext';
import { TemplatePrintPreview } from '../documents/TemplatePrintPreview';

interface CertificateMultiPrintProps {
  students: Student[];
  type: 'scolarite' | 'radiation';
  onDone: () => void;
}

export function CertificateMultiPrint({ students, type, onDone }: CertificateMultiPrintProps) {
  const { currentYear } = useSchoolYear();
  return (
    <TemplatePrintPreview
      templateId={type === 'scolarite' ? 'certificat-scolarite' : 'certificat-radiation'}
      students={students}
      schoolYear={currentYear}
      onClose={onDone}
      autoPrint
    />
  );
}
