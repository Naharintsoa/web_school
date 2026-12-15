import { getCertificateLayoutStyle, updateCertificateColors } from './certificateColors.ts';

const marker = '<!-- sully:custom-certificate -->';
const badgeMarker = '<!-- sully:custom-badge -->';
type CertificateTemplateId = 'certificat-scolarite' | 'certificat-radiation' | 'certificat-identite' | 'certificat-reboisement';
const certificateIds: string[] = ['certificat-scolarite', 'certificat-radiation', 'certificat-identite', 'certificat-reboisement'];

export function isCertificateTemplate(id: string): id is CertificateTemplateId {
  return certificateIds.includes(id);
}

export function isCustomCertificate(id: string, code: string): boolean {
  return isCertificateTemplate(id) && code.includes(marker);
}

export function isCustomBadge(id: string, code: string): boolean {
  return id === 'badge' && code.includes(badgeMarker);
}

export function enableCustomBadge(id: string, code: string): string {
  if (id !== 'badge' || isCustomBadge(id, code)) return code;
  return /<\/head\s*>/i.test(code)
    ? code.replace(/<\/head\s*>/i, `${badgeMarker}\n</head>`)
    : `${badgeMarker}\n${code}`;
}

export function enableCustomCertificate(id: string, code: string): string {
  if (!isCertificateTemplate(id) || isCustomCertificate(id, code)) return code;
  const legacyStyle = getCertificateLayoutStyle(id);
  const pageStyle = legacyStyle
    ? '.print-page.certificates .page { width:190mm; height:140mm; min-height:0; margin:0; page-break-before:avoid; break-before:avoid; }'
    : '';
  const additions = `${marker}\n<style>\n${legacyStyle}\n${pageStyle}\n</style>\n`;
  const updated = updateCertificateColors(id, code);
  return /<\/head\s*>/i.test(updated)
    ? updated.replace(/<\/head\s*>/i, `${additions}</head>`)
    : additions + updated;
}

export function certificatePerPage(document: Document, fallback: number): number {
  return documentsPerPage(document, 'sully-certificates-per-page', fallback);
}

export function badgePerPage(document: Document, fallback: number): number {
  return documentsPerPage(document, 'sully-badges-per-page', fallback);
}

function documentsPerPage(document: Document, name: string, fallback: number): number {
  const value = document.querySelector(`meta[name="${name}"]`)?.getAttribute('content');
  if (value == null) return fallback;
  if (!/^[1-8]$/.test(value)) {
    throw new Error(`La valeur de ${name} doit être un nombre entier de 1 à 8.`);
  }
  return Number(value);
}
