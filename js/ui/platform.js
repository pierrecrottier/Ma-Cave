// Détection de plateforme : sert uniquement à adapter l'apparence, jamais le comportement ni les données.
export function detectPlatform(userAgent = '', maxTouchPoints = 0) {
  if (/iPhone|iPad|iPod/i.test(userAgent)) return 'ios';
  if (/Android/i.test(userAgent)) return 'android';
  // iPad récent : se présente comme un Mac mais possède un écran tactile.
  if (/Macintosh/i.test(userAgent) && maxTouchPoints > 1) return 'ios';
  return 'other';
}
