// Portrait importé depuis l'ordinateur : réduit puis stocké dans la fiche (data URL),
// pour que le JSON exporté reste autonome. Les chemins /assets/... des fiches publiées sont conservés tels quels.
export const PORTRAIT_SIZE = 512;
export const PORTRAIT_MAX_BYTES = 8 * 1024 * 1024;

export async function readPortrait(file, size = PORTRAIT_SIZE) {
  if (!file?.type?.startsWith('image/')) throw new Error('Le fichier choisi n\'est pas une image.');
  if (file.size > PORTRAIT_MAX_BYTES) throw new Error('Image trop lourde (8 Mo maximum).');
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, size / Math.max(bitmap.width, bitmap.height));
  const canvas = Object.assign(document.createElement('canvas'), {
    width: Math.round(bitmap.width * scale),
    height: Math.round(bitmap.height * scale),
  });
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  const webp = canvas.toDataURL('image/webp', 0.86);
  return webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/jpeg', 0.86);
}
