// Photo d'un vin : redimensionnée (1024 px max) puis stockée dans la fiche, donc chiffrée avec la cave.
export const MAX_SIDE = 1024;
export const QUALITY = 0.8;

export function fitSize(width, height, max = MAX_SIDE) {
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** Renvoie une URL de données JPEG (rien n'est envoyé en ligne). */
export async function resizeImage(file) {
  if (!file || !/^image\//.test(file.type)) throw new Error('Choisissez un fichier image.');
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Cette image ne peut pas être lue.'));
      el.src = url;
    });
    const { width, height } = fitSize(img.naturalWidth, img.naturalHeight);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    canvas.getContext('2d').drawImage(img, 0, 0, width, height);
    return canvas.toDataURL('image/jpeg', QUALITY);
  } finally {
    URL.revokeObjectURL(url);
  }
}
