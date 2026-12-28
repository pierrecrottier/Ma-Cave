// Écrans de l'appli. Chaque fonction renvoie un élément ; app.js les affiche et gère la navigation.
import { h, busy } from './dom.js';
import { MIN_PASSWORD_LENGTH } from '../vault.js';
import { field, footer } from './widgets.js';


/** Création du mot de passe (S01). */
export function createScreen({ onCreate, onRestore }) {
  const pw = h('input', { type: 'password', autocomplete: 'new-password', id: 'pw1', 'aria-describedby': 'pw-count' });
  const pw2 = h('input', { type: 'password', autocomplete: 'new-password', id: 'pw2' });
  const ack = h('input', { type: 'checkbox', id: 'ack' });
  const count = h('span', { class: 'field-hint', id: 'pw-count' });
  const error = h('p', { class: 'error', role: 'alert' });
  const submit = h('button', { class: 'btn primary', type: 'submit', disabled: true }, 'Créer ma cave');

  const length = () => [...pw.value].length;
  function refresh() {
    count.textContent = `${length()} caractère${length() > 1 ? 's' : ''} sur ${MIN_PASSWORD_LENGTH} minimum`;
    const same = pw.value === pw2.value;
    error.textContent = pw2.value && !same ? 'Les deux saisies sont différentes.' : '';
    submit.disabled = !(length() >= MIN_PASSWORD_LENGTH && same && ack.checked);
  }
  for (const el of [pw, pw2, ack]) el.addEventListener('input', refresh);
  refresh();

  const form = h('form', { class: 'stack', onSubmit: async (e) => {
    e.preventDefault();
    if (submit.disabled) return;
    await busy(submit, 'Calcul en cours…', async () => {
      try { await onCreate(pw.value); } catch (err) { error.textContent = err.message; }
    });
  } },
  field('Mot de passe', pw, 'Une phrase plus longue est conseillée.'), count,
  field('Confirmer le mot de passe', pw2),
  h('label', { class: 'check' }, ack,
    h('span', {}, 'Je sais qu’il ne peut pas être récupéré. Si je l’oublie, mes données sont perdues.')),
  error, submit);

  return h('main', { class: 'screen narrow' },
    h('h1', { class: 'hero' }, 'Ma cave'),
    h('p', { class: 'lead' }, 'Vos vins restent chiffrés sur cet appareil. Il n’y a ni compte ni serveur : le mot de passe est la seule clé.'),
    form,
    h('button', { class: 'btn link', type: 'button', onClick: onRestore }, 'Restaurer une sauvegarde'),
    footer());
}

/** Déverrouillage. */
export function unlockScreen({ onUnlock, onRestore, notice = '' }) {
  const pw = h('input', { type: 'password', autocomplete: 'current-password', id: 'pw', 'data-autofocus': true });
  const error = h('p', { class: 'error', role: 'alert' }, notice);
  const submit = h('button', { class: 'btn primary', type: 'submit' }, 'Déverrouiller');
  const form = h('form', { class: 'stack', onSubmit: async (e) => {
    e.preventDefault();
    error.textContent = '';
    await busy(submit, 'Vérification…', async () => {
      try { await onUnlock(pw.value); } catch (err) { error.textContent = err.message; pw.select(); }
    });
  } }, field('Mot de passe', pw), error, submit);
  return h('main', { class: 'screen narrow' },
    h('h1', { class: 'hero' }, 'Ma cave'),
    h('p', { class: 'lead' }, 'La cave est verrouillée : les clés ont été effacées de la mémoire. Elle se verrouille aussi toute seule après 10 minutes d’inactivité.'),
    form,
    h('button', { class: 'btn link', type: 'button', onClick: onRestore }, 'Restaurer une sauvegarde'),
    footer());
}
