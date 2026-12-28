// Interface Storage :
//   read(): Promise<Record|null>
//   write(record, expectedRevision?): Promise<void>
//       si expectedRevision est fourni et que la révision stockée (0 si vide) est différente,
//       l'écriture est refusée avec une erreur de code "CONFLICT".
//   clear(): Promise<void>
// L'enregistrement ne contient que des octets chiffrés (base64) et des paramètres.

export function conflictError() {
  const e = new Error('Le stockage a changé entre-temps.');
  e.code = 'CONFLICT';
  return e;
}

export function createMemoryStorage() {
  let stored = null;
  const copy = (r) => (r === null ? null : JSON.parse(JSON.stringify(r)));
  return {
    async read() { return copy(stored); },
    async write(record, expectedRevision) {
      if (expectedRevision !== undefined && (stored?.revision ?? 0) !== expectedRevision) {
        throw conflictError();
      }
      stored = copy(record);
    },
    async clear() { stored = null; },
  };
}
