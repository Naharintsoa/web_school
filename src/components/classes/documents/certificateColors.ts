export function getCertificateLayoutStyle(templateId: string): string {
  return templateId === 'certificat-scolarite' || templateId === 'certificat-radiation'
    ? `body .page { border: 2px dashed #2097bf !important; outline: 1px solid #2097bf !important; outline-offset: 3px !important; }
       body .page .header { position: relative; padding: 6px 16px 4px !important; }
       body .page .certificate-logo { position: absolute; left: 16px; top: 50%; transform: translateY(-50%); width: 52px; height: 52px; object-fit: contain; }
       body .page .school-name { font-size: 16px !important; margin-bottom: 2px !important; }
       body .page .school-info { line-height: 1.2 !important; }
       body .page .body > ul + p, body .page .body > ul + p + p,
       body .page .body > ul + p + p + p, body .page .body > ul + p + p + p + p { margin: 4px 0 !important; }
       body .page .signature img { width: 120px !important; height: 50px !important; object-fit: contain; }`
    : '';
}

export function updateCertificateColors(templateId: string, code: string): string {
  if (templateId !== 'certificat-scolarite' && templateId !== 'certificat-radiation') return code;

  const replaceBlue = (style: string) => style.replace(/#09438a(?![0-9a-f])/gi, '#2097bf');
  return code
    .replace(/(<style\b[^>]*>)([\s\S]*?)(<\/style\s*>)/gi,
      (_match, open: string, style: string, close: string) => open + replaceBlue(style) + close)
    .replace(/(\bstyle\s*=\s*)(["'])([\s\S]*?)\2/gi,
      (_match, attribute: string, quote: string, style: string) => attribute + quote + replaceBlue(style) + quote);
}
