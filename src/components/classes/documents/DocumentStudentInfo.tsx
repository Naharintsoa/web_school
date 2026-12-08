import { useState } from 'react';
import type { Student } from '../../../types/student';

export function DocumentStudentInfo({ student }: { student: Student }) {
  const [failedPhoto, setFailedPhoto] = useState<string | null>(null);
  const photo = student.photoUrl;
  const date = student.dateOfBirth ? new Date(student.dateOfBirth) : null;
  const birthDate = !date ? 'Non renseignée' : Number.isNaN(date.getTime())
    ? 'Date invalide'
    : date.toLocaleDateString('fr-FR', { timeZone: 'UTC' });
  const gender = student.gender === 'male' ? 'Garçon' : student.gender === 'female' ? 'Fille' : 'Non renseigné';

  return (
    <span className="flex flex-1 min-w-0 items-center gap-3">
      {photo && failedPhoto !== photo ? (
        <img src={photo} alt="" loading="lazy" decoding="async" onError={() => setFailedPhoto(photo)}
          className="w-12 h-12 rounded-full object-cover shrink-0" />
      ) : (
        <span title={photo ? 'Photo indisponible' : 'Sans photo'}
          className="w-12 h-12 rounded-full bg-indigo-100 flex items-center justify-center shrink-0 text-indigo-600 text-sm font-semibold">
          {student.firstName?.[0]}{student.lastName?.[0]}
        </span>
      )}
      <span className="min-w-0 block">
        <span className="block font-semibold text-slate-800 text-sm break-words">
          {student.firstName} {student.lastName}
        </span>
        <span className="block text-xs text-slate-500 break-words">
          Matricule : {student.matricule || '—'}{student.issNumber ? ` · ISS ${student.issNumber}` : ''}
        </span>
        <span className="block text-xs text-slate-500">
          Sexe : {gender} · Date de naissance : {birthDate}
        </span>
      </span>
    </span>
  );
}
