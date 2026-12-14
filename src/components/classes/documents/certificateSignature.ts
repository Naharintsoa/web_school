const signatureUrl = '/assets/signature-directrice.jpg';

export function ensureCertificateSignature(document: Document): void {
  const signature = document.querySelector('.signature');
  if (!signature) {
    throw new Error("Le modèle du certificat doit contenir un bloc « signature » pour afficher la signature de la directrice.");
  }
  if (signature.querySelector('img')) return;

  const signer = Array.from(signature.querySelectorAll('p')).find(element =>
    element.textContent?.trim().toLocaleUpperCase('fr-FR') === 'RAMANANIRAINY NOROTAHIANA'
  );
  if (!signer) {
    throw new Error("Le nom de la directrice est introuvable dans le bloc « signature » du certificat.");
  }

  const image = document.createElement('img');
  image.src = signatureUrl;
  image.alt = 'Signature de la directrice';
  image.style.cssText = 'display:block;width:240px;height:100px;object-fit:contain;margin-left:auto';
  signer.style.marginTop = '0';
  signer.before(image);
}
