// Écrans de sauvegarde et de restauration, et envoi du fichier (feuille de partage ou téléchargement).
import { h, busy } from './dom.js';
import { VERSION } from '../version.js';

/** Envoie le fichier par la feuille de partage du téléphone si possible, sinon le télécharge. */
export async function shareBackup(fileName, text) {
  const file = new File([text], fileName, { type: 'application/json' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'Sauvegarde Ma cave' });
      return 'shared';
    } catch (e) {
      if (e && e.name === 'AbortError') return 'cancelled';
      // autre échec : on tente le téléchargement
    }
  }
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = h('a', { href: url, download: fileName });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return 'downloaded';
}

function formatDate(ts) {
  return new Date(ts).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
}

function backHeader(title, onBack) {
  return h('header', { class: 'topbar' },
    h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Retour', onClick: onBack }, '‹'),
    h('h1', {}, title), h('span', { class: 'topbar-spacer' }));
}

/** Panneau de restauration : fichier + mot de passe de la sauvegarde. */
function restorePanel({ onRestore, replacing }) {
  const file = h('input', { type: 'file', id: 'r-file', accept: '.json,application/json' });
  const pw = h('input', { type: 'password', id: 'r-pw', autocomplete: 'off' });
  const error = h('p', { class: 'error', role: 'alert' });
  const submit = h('button', { class: 'btn', type: 'submit' }, 'Restaurer');
  return h('form', { class: 'stack', onSubmit: async (e) => {
    e.preventDefault();
    error.textContent = '';
    if (!file.files[0]) { error.textContent = 'Choisissez d’abord un fichier de sauvegarde.'; return; }
    if (replacing && !window.confirm('Cette restauration remplacera la cave actuelle de cet appareil. Continuer ?')) return;
    await busy(submit, 'Restauration…', async () => {
      try { await onRestore(await file.files[0].text(), pw.value); } catch (err) { error.textContent = err.message; }
    });
  } },
  h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Fichier de sauvegarde'), file),
  h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Mot de passe de la sauvegarde'), pw,
    h('span', { class: 'field-hint' }, 'C’est le mot de passe qui était en vigueur au moment de la sauvegarde.')),
  error, submit);
}

/** Écran Sauvegarde et restauration (cave déverrouillée). */
export function backupScreen({ lastBackupAt, onBackup, onRestore, onBack }) {
  const status = h('p', { class: 'muted', role: 'status' });
  const button = h('button', { class: 'btn primary', type: 'button', onClick: () => busy(button, 'Préparation…', async () => {
    status.textContent = '';
    try {
      const result = await onBackup();
      status.textContent = result === 'cancelled' ? 'Sauvegarde annulée : rien n’a été enregistré.' : 'Sauvegarde envoyée.';
    } catch (err) {
      status.textContent = err.message;
    }
  }) }, 'Sauvegarder maintenant');
  return h('main', { class: 'screen' },
    backHeader('Sauvegarde', onBack),
    h('section', { class: 'card stack' },
      h('h2', {}, 'Sauvegarder'),
      h('p', {}, lastBackupAt ? `Dernière sauvegarde : ${formatDate(lastBackupAt)}.` : 'Aucune sauvegarde pour l’instant.'),
      h('p', { class: 'muted' }, 'Le fichier est chiffré. Choisissez où l’envoyer (Fichiers, Drive…). Refaites une sauvegarde après un changement de mot de passe.'),
      button, status),
    h('section', { class: 'card stack' },
      h('h2', {}, 'Restaurer'),
      h('p', { class: 'muted' }, 'Remplace la cave de cet appareil par celle de la sauvegarde. L’ancienne cave n’est effacée qu’une fois la sauvegarde déchiffrée.'),
      restorePanel({ onRestore, replacing: true })),
    h('p', { class: 'version' }, `Ma cave · version ${VERSION}`));
}

/** Restauration quand aucune cave n'est ouverte (premier lancement ou cave verrouillée). */
export function restoreScreen({ onRestore, onBack, replacing }) {
  return h('main', { class: 'screen narrow' },
    backHeader('Restaurer', onBack),
    h('p', { class: 'lead' }, 'Choisissez le fichier cave-AAAA-MM-JJ.json et saisissez le mot de passe de la sauvegarde.'),
    restorePanel({ onRestore, replacing }),
    h('p', { class: 'version' }, `Ma cave · version ${VERSION}`));
}
