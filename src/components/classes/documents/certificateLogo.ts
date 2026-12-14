export function ensureCertificateLogo(document: Document): void {
  const header = document.querySelector('.page .header');
  if (!header) {
    throw new Error("Le modèle du certificat doit contenir un en-tête pour afficher le logo de l'école.");
  }
  if (header.querySelector('img')) return;

  const logo = document.createElement('img');
  logo.className = 'certificate-logo';
  logo.src = '/assets/logo-sully.png';
  logo.alt = 'Logo du Collège Sully';
  header.prepend(logo);
}
