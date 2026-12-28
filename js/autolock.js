// Verrouillage automatique : on compare des heures, on ne compte pas des secondes.
// Une minuterie gelée par la veille ou l'arrière-plan ne peut donc pas retarder le verrouillage.
export const LIMIT_MS = 10 * 60 * 1000;

export function createAutoLock({ now, onLock, limitMs = LIMIT_MS }) {
  let last = now();
  let armed = true;

  return {
    /** Note une activité de l'utilisateur et réarme la surveillance. */
    touch() {
      last = now();
      armed = true;
    },
    /** À appeler régulièrement et au retour au premier plan. Renvoie true si la cave vient d'être verrouillée. */
    check() {
      if (!armed) return false;
      if (now() - last >= limitMs) {
        armed = false;
        onLock();
        return true;
      }
      return false;
    },
  };
}
