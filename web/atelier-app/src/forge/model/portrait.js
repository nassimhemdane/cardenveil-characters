// Portrait importé depuis l'ordinateur : compressé automatiquement puis stocké dans la fiche (data URL),
// pour que le JSON exporté reste autonome. Les chemins /assets/... des fiches publiées sont conservés tels quels.
// Aucune limite de poids à l'entrée : l'image est réduite à `size` pixels de côté, puis la qualité
// baisse par paliers jusqu'à passer sous PORTRAIT_TARGET_BYTES.
export const PORTRAIT_SIZE = 1400;
export const PORTRAIT_TARGET_BYTES = 1200 * 1024;
// Qualité haute et plancher élevé : la compression ne doit pas se voir.
const QUALITIES = [0.94, 0.9, 0.86];

/** Poids approximatif en octets du contenu d'une data URL base64. */
export const dataUrlBytes = url => Math.floor((url.length - url.indexOf(',') - 1) * 3 / 4);

export async function readPortrait(file, size = PORTRAIT_SIZE) {
  if (!file?.type?.startsWith('image/')) throw new Error('Le fichier choisi n\'est pas une image.');
  let bitmap;
  try { bitmap = await createImageBitmap(file); } catch { throw new Error('Image illisible par le navigateur.'); }
  const scale = Math.min(1, size / Math.max(bitmap.width, bitmap.height));
  const canvas = Object.assign(document.createElement('canvas'), {
    width: Math.max(1, Math.round(bitmap.width * scale)),
    height: Math.max(1, Math.round(bitmap.height * scale)),
  });
  const context = canvas.getContext('2d');
  context.imageSmoothingQuality = 'high';
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  const encode = quality => {
    const webp = canvas.toDataURL('image/webp', quality);
    return webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/jpeg', quality);
  };
  let best = encode(QUALITIES[0]);
  for (const quality of QUALITIES.slice(1)) {
    if (dataUrlBytes(best) <= PORTRAIT_TARGET_BYTES) break;
    best = encode(quality);
  }
  return best;
}
