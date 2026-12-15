export function getCertificateLayoutStyle(templateId: string): string {
  return templateId === 'certificat-scolarite' || templateId === 'certificat-radiation'
    ? `body .page {
         border: 2px dashed #2097bf !important; outline: 0 !important; outline-offset: 0 !important; border-radius: 0 !important; padding-top: 14px !important;
         background-color: #fff !important;
         background-image: linear-gradient(#2097bf, #2097bf), linear-gradient(#2097bf, #2097bf),
           linear-gradient(#2097bf, #2097bf), linear-gradient(#2097bf, #2097bf),
           linear-gradient(#2097bf, #2097bf), linear-gradient(#2097bf, #2097bf),
           linear-gradient(#2097bf, #2097bf), linear-gradient(#2097bf, #2097bf) !important;
         background-position: left top, left top, right top, right top, left bottom, left bottom, right bottom, right bottom !important;
         background-size: 40px 4px, 4px 40px, 40px 4px, 4px 40px, 40px 4px, 4px 40px, 40px 4px, 4px 40px !important;
         background-repeat: no-repeat !important; background-origin: border-box !important; background-clip: border-box !important;
       }
       body .page .header { position: relative; padding: 6px 16px 4px !important; }
       body .page .certificate-logo { position: absolute; left: 16px; top: 50%; transform: translateY(-50%); width: 52px; height: 52px; object-fit: contain; }
       body .page .school-name { font-size: 16px !important; margin-bottom: 2px !important; }
       body .page .school-info { line-height: 1.2 !important; }
       body .page .title { font-size: 15px !important; }
       body .page .body > p, body .page .body > ul { font-size: 14px !important; }
       body .page .body > p, body .page .body strong { color: #000 !important; }
       body .page .body > ul { line-height: 1.35 !important; color: #2097bf !important; font-weight: bold !important; }
       body .page .body li::marker, body .page .body > p::marker { color: #000; }
       body .page .body > ul:has(+ p + p + p + p + p) + p,
       body .page .body > ul:has(+ p + p + p + p + p) + p + p,
       body .page .body > ul:has(+ p + p + p + p + p) + p + p + p,
       body .page .body > ul:has(+ p + p + p + p + p) + p + p + p + p {
         display: list-item; list-style-type: disc; list-style-position: outside;
         margin: 0 0 1px 1cm !important; line-height: 1.35; color: #2097bf !important; font-weight: bold !important;
       }
       body .page .signature { margin-top: 6px !important; padding-bottom: 4px !important; }
       body .page .signature p:first-child { margin: 4px 0 !important; }
       body .page .signature img { width: 140px !important; height: 50px !important; object-fit: contain; }
       body .page .signature p:last-child { font-size: 13px !important; margin-bottom: 0 !important; }`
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
