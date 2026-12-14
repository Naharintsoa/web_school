export function updateCertificateColors(templateId: string, code: string): string {
  if (templateId !== 'certificat-scolarite' && templateId !== 'certificat-radiation') return code;

  const replaceBlue = (style: string) => style.replace(/#09438a(?![0-9a-f])/gi, '#2097bf');
  return code
    .replace(/(<style\b[^>]*>)([\s\S]*?)(<\/style\s*>)/gi,
      (_match, open: string, style: string, close: string) => open + replaceBlue(style) + close)
    .replace(/(\bstyle\s*=\s*)(["'])([\s\S]*?)\2/gi,
      (_match, attribute: string, quote: string, style: string) => attribute + quote + replaceBlue(style) + quote);
}
