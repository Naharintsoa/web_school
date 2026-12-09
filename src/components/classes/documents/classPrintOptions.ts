import type { ClassLevel, SchoolId } from '../../../types/student';

export type ClassPrintOption =
  | 'badge'
  | 'identity'
  | 'maternal-cover'
  | 'bilan-cover'
  | 'bilan-complete-cover'
  | 'grades-cover'
  | 'cp-cover'
  | 'reforestation-cover';

export interface ClassPrintChoice {
  id: ClassPrintOption;
  label: string;
}

const COMMON: ClassPrintChoice[] = [
  { id: 'badge', label: 'Badge multiple' },
  { id: 'identity', label: "Carte d'identité multiple" },
];

const BILAN: ClassPrintChoice[] = [
  { id: 'bilan-cover', label: 'Couverture Bilan des acquis scolaires' },
  { id: 'bilan-complete-cover', label: 'Bilan des acquis scolaires (couverture)' },
];

const VERIFIED_YEARS = new Set(['2024-2025', '2025-2026', '2026-2027']);
const MATERNELLE = new Set<ClassLevel>(['PS', 'MS', 'GS']);
const PRIMAIRE = new Set<ClassLevel>(['CP', 'CE1', 'CE2', 'CM1', 'CM2']);
const COLLEGE = new Set<ClassLevel>(['6EME', '5EME', '4EME', '3EME']);

export function getClassPrintOptions(school: SchoolId, year: string, grade: ClassLevel): ClassPrintChoice[] | null {
  if (school !== 'sully' || !VERIFIED_YEARS.has(year)) return null;
  if (MATERNELLE.has(grade)) {
    return [...COMMON, { id: 'maternal-cover', label: 'Livret scolaire école maternelle (couverture)' }];
  }
  if (PRIMAIRE.has(grade)) {
    return [...COMMON, ...BILAN,
      { id: 'grades-cover', label: grade === 'CP' ? 'Relevé de notes CP (grille)' : `Relevé de notes ${grade} (couverture)` },
      ...(grade === 'CP' ? [{ id: 'cp-cover' as const, label: 'Relevé de notes CP (couverture simplifiée)' }] : [])];
  }
  if (COLLEGE.has(grade)) {
    return [...COMMON, ...BILAN, { id: 'reforestation-cover', label: 'Certificat de reboisement' }];
  }
  return null;
}
