// Outils : export pour l'IA (C3), photo (C7), mes caves, changement de mot de passe, import CSV.
import { h, fill, busy } from './dom.js';
import { icon } from './icons.js';
import { topbar, field, chipGroup, guarded, footer, section, confirmDialog, promptDialog, emptyState, filePicker } from './widgets.js';
import { exportForAI, FORBIDDEN_NOTICE } from '../ai-export.js';
import { resizeImage } from '../photo.js';
import { updateWine, categoryOf } from '../wine.js';
import { addCave, renameCave, deleteCave, caveStock } from '../cellar.js';
import { parseCsv, guessMapping, buildImportPlan, applyImportPlan, FIELDS } from '../csv-import.js';
import { MIN_PASSWORD_LENGTH } from '../vault.js';

// ---------- Export pour l'IA ----------

export async function copyText(text, fallbackEl) {
  try {
    if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); return true; }
  } catch { /* on tente la méthode de secours */ }
  fallbackEl.focus();
  fallbackEl.select();
  try { return document.execCommand('copy'); } catch { return false; }
}

export function exportScreen(ctx) {
  const opts = ctx.view.export;
  const text = h('textarea', { rows: '14', id: 'ai-text', 'aria-label': 'Texte à relire avant de copier' });
  const status = h('p', { class: 'muted', role: 'status' });
  const make = () => { text.value = exportForAI(ctx.data, opts, ctx.year); status.textContent = text.value ? '' : 'Rien à exporter : cochez au moins une rubrique.'; };
  const toggle = (key, label, hint) => {
    const box = h('input', { type: 'checkbox', checked: opts[key] });
    box.addEventListener('change', () => { opts[key] = box.checked; make(); });
    return h('label', { class: 'check option' }, box, h('span', {}, h('strong', {}, label), hint ? h('span', { class: 'field-hint' }, hint) : null));
  };
  const minRating = chipGroup({ options: [{ value: 3.5, label: '3,5 et +' }, { value: 4, label: '4 et +' }, { value: 4.5, label: '4,5 et +' }], value: opts.minRating, label: 'Note minimale', onChange: (v) => { opts.minRating = v; make(); } });
  make();
  const copy = h('button', { class: 'btn primary', type: 'button', onClick: async () => {
    status.textContent = (await copyText(text.value, text)) ? 'Texte copié. Collez-le dans l’assistant IA de votre choix.' : 'La copie automatique n’a pas fonctionné : le texte est sélectionné, copiez-le à la main.';
  } }, icon('share'), 'Copier le texte');
  return h('main', { class: 'screen' }, topbar('Exporter pour l’IA', { onBack: ctx.back }),
    h('p', { class: 'lead' }, 'Choisissez ce que vous partagez. Le texte est copié par vous, rien n’est envoyé par l’application.'),
    h('div', { class: 'stack' },
      toggle('loved', 'Ce que j’aime', 'Mes notes et commentaires'),
      h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Note minimale'), minRating.element),
      toggle('have', 'Ce que j’ai en cave', 'Appellation, millésime, type, cépages'),
      toggle('quantities', 'Inclure les quantités', 'Nombre de bouteilles par vin')),
    section('Texte à relire avant de copier', text),
    h('p', { class: 'callout' }, 'Le fournisseur de l’IA recevra ce texte.', h('br'), FORBIDDEN_NOTICE),
    h('p', { class: 'muted' }, 'Collez-le dans l’assistant IA de votre choix. L’application elle-même n’appelle aucune IA.'),
    status, h('div', { class: 'actions' }, copy, h('button', { class: 'btn link', type: 'button', onClick: ctx.back }, 'Terminer')),
    footer());
}

// ---------- Photo ----------

export function photoScreen(ctx, { wineId }) {
  const w = ctx.data.wines.find((x) => x.id === wineId);
  const errors = h('p', { class: 'error', role: 'alert' });
  const file = h('input', { type: 'file', accept: 'image/*', class: 'sr-only', id: 'photo-file', 'aria-label': 'Choisir ou prendre une photo' });
  file.addEventListener('change', async () => {
    const f = file.files[0];
    if (!f) return;
    await guarded(errors, async () => {
      const photo = await resizeImage(f);
      await ctx.update((d) => updateWine(d, wineId, { photo }, ctx.now()));
      ctx.back();
    });
  });
  return h('main', { class: 'screen' }, topbar(categoryOf(w) === 'spiritueux' ? 'Photo du spiritueux' : 'Photo du vin', { onBack: ctx.back }),
    h('div', { class: 'wine-head' }, h('h2', { class: 'fiche-name' }, w.name)),
    w.photo ? h('img', { class: 'photo-large', src: w.photo, alt: `Photo de ${w.name}` }) : h('div', { class: 'photo empty large' }, icon('camera'), h('span', {}, 'Pas encore de photo')),
    h('p', { class: 'muted' }, 'Photo redimensionnée puis chiffrée, comme le reste de la cave. Elle n’est jamais envoyée en ligne.'),
    h('div', { class: 'actions' },
      file,
      h('label', { class: 'btn primary', for: 'photo-file' }, icon('camera'), w.photo ? 'Remplacer la photo' : 'Prendre ou choisir une photo'),
      w.photo ? h('button', { class: 'btn danger', type: 'button', onClick: () => guarded(errors, async () => {
        if (!(await confirmDialog({ title: 'Supprimer la photo ?', message: 'La photo sera effacée de la fiche.', confirm: 'Supprimer', danger: true }))) return;
        await ctx.update((d) => updateWine(d, wineId, { photo: null }, ctx.now()));
        ctx.back();
      }) }, icon('trash'), 'Supprimer la photo') : null),
    errors, footer());
}

// ---------- Mes caves ----------

export function cavesScreen(ctx) {
  const errors = h('p', { class: 'error', role: 'alert' });
  const redraw = () => ctx.replace('caves');
  const rows = ctx.data.caves.map((c) => {
    const n = caveStock(ctx.data, c.id);
    return h('li', { class: 'cave-row' },
      h('span', {}, h('strong', {}, c.name), h('span', { class: 'row-sub' }, `${n} bouteille${n > 1 ? 's' : ''}`)),
      h('span', { class: 'inline-actions' },
        h('button', { class: 'btn small', type: 'button', onClick: async () => {
          const name = await promptDialog({ title: 'Renommer la cave', label: 'Nom de la cave', value: c.name });
          if (name) await guarded(errors, async () => { await ctx.update((d) => renameCave(d, c.id, name, ctx.now())); redraw(); });
        } }, 'Renommer'),
        h('button', { class: 'btn small danger', type: 'button', onClick: async () => {
          if (!(await confirmDialog({ title: `Supprimer « ${c.name} » ?`, message: 'Seule une cave qui n’a jamais servi peut être supprimée.', confirm: 'Supprimer', danger: true }))) return;
          await guarded(errors, async () => { await ctx.update((d) => deleteCave(d, c.id, ctx.now())); redraw(); });
        } }, 'Supprimer')));
  });
  const name = h('input', { type: 'text', placeholder: 'Ex. Maison de campagne', autocomplete: 'off', 'aria-label': 'Nom de la nouvelle cave' });
  return h('main', { class: 'screen' }, topbar('Mes caves', { onBack: ctx.back }),
    h('ul', { class: 'plain cards' }, rows),
    section('Nouvelle cave',
      h('form', { class: 'row-inline', onSubmit: async (e) => {
        e.preventDefault();
        await guarded(errors, async () => { await ctx.update((d) => addCave(d, { name: name.value }, ctx.now())); redraw(); });
      } }, name, h('button', { class: 'btn primary', type: 'submit' }, 'Ajouter'))),
    errors, footer());
}

// ---------- Mot de passe ----------

export function passwordScreen(ctx) {
  const old = h('input', { type: 'password', autocomplete: 'current-password', id: 'pw-old' });
  const pw = h('input', { type: 'password', autocomplete: 'new-password', id: 'pw-new' });
  const pw2 = h('input', { type: 'password', autocomplete: 'new-password', id: 'pw-new2' });
  const errors = h('p', { class: 'error', role: 'alert' });
  const done = h('p', { class: 'ok-text', role: 'status' });
  const submit = h('button', { class: 'btn primary', type: 'submit' }, 'Changer le mot de passe');
  return h('main', { class: 'screen' }, topbar('Mot de passe', { onBack: ctx.back }),
    h('form', { class: 'stack', onSubmit: async (e) => {
      e.preventDefault();
      done.textContent = '';
      if (pw.value !== pw2.value) { errors.textContent = 'Les deux saisies du nouveau mot de passe sont différentes.'; return; }
      await busy(submit, 'Calcul en cours…', () => guarded(errors, async () => {
        await ctx.changePassword(old.value, pw.value);
        old.value = pw.value = pw2.value = '';
        done.textContent = 'Mot de passe changé. Refaites une sauvegarde : les anciens fichiers restent ouverts par l’ancien mot de passe.';
      }));
    } },
    field('Mot de passe actuel', old), field('Nouveau mot de passe', pw, `${MIN_PASSWORD_LENGTH} caractères minimum. Il ne peut pas être récupéré.`),
    field('Confirmer le nouveau mot de passe', pw2), errors, done, submit),
    footer());
}

// ---------- Import CSV ----------

/** UTF-8 si possible ; sinon Windows-1252 (fichiers enregistrés par Excel), pour ne pas abîmer les accents. */
function decodeCsv(buffer) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(buffer); } catch { return new TextDecoder('windows-1252').decode(buffer); }
}

export function importScreen(ctx) {
  const state = { parsed: null, mapping: null };
  const body = h('div', { class: 'stack' });
  const errors = h('p', { class: 'error', role: 'alert' });
  const picker = filePicker({ id: 'csv-file', accept: '.csv,text/csv,text/plain' });
  const file = picker.input;

  file.addEventListener('change', async () => {
    errors.textContent = '';
    const f = file.files[0];
    if (!f) return;
    await guarded(errors, async () => {
      const parsed = parseCsv(decodeCsv(await f.arrayBuffer()));
      if (!parsed.headers.length || !parsed.rows.length) throw new Error('Ce fichier ne contient aucune ligne à importer.');
      state.parsed = parsed;
      state.mapping = guessMapping(parsed.headers);
      drawMapping();
    });
  });

  function drawMapping() {
    const selects = FIELDS.map((f) => {
      const sel = h('select', { id: `map-${f.id}` }, h('option', { value: '-1' }, '— ignorer —'),
        state.parsed.headers.map((hd, i) => h('option', { value: String(i), selected: state.mapping[f.id] === i }, hd || `Colonne ${i + 1}`)));
      sel.addEventListener('change', () => { state.mapping[f.id] = Number(sel.value); });
      return field(f.required ? `${f.label} (obligatoire)` : f.label, sel);
    });
    fill(body, 
      h('p', { class: 'muted' }, `${state.parsed.rows.length} ligne${state.parsed.rows.length > 1 ? 's' : ''} lue${state.parsed.rows.length > 1 ? 's' : ''}. Vérifiez à quelle colonne correspond chaque information.`),
      ...selects,
      h('button', { class: 'btn primary', type: 'button', onClick: () => guarded(errors, async () => {
        if (state.mapping.name < 0) throw new Error('Indiquez la colonne du nom du vin.');
        drawPreview(buildImportPlan(ctx.data, state.parsed, state.mapping));
      }) }, 'Voir l’aperçu'));
  }

  function drawPreview(plan) {
    const cave = ctx.data.caves[0].id;
    let caveId = cave;
    const casier = h('input', { type: 'text', value: 'À ranger', id: 'imp-casier', autocomplete: 'off' });
    const caveChoice = ctx.data.caves.length > 1 ? chipGroup({ options: ctx.data.caves.map((c) => ({ value: c.id, label: c.name })), value: cave, label: 'Cave', onChange: (v) => { caveId = v; } }) : null;
    const list = (title, items) => items.length ? section(`${title} (${items.length})`, h('ul', { class: 'plain small' }, items.slice(0, 15).map((x) => h('li', {}, `Ligne ${x.line} : ${x.reason}`)), items.length > 15 ? h('li', { class: 'muted' }, `… et ${items.length - 15} autres`) : null)) : null;
    const withStock = plan.items.filter((i) => i.quantity > 0 || i.extras.some((x) => x.quantity > 0)).length;
    const mergeBottles = plan.merges.reduce((n, m) => n + m.quantity, 0);
    const mergeTastings = plan.merges.filter((m) => m.tasting).length;
    const mergeBox = h('input', { type: 'checkbox', id: 'imp-merge' });
    const plural = (n, w) => `${n} ${w}${n > 1 ? 's' : ''}`;
    const label = () => (mergeBox.checked && plan.merges.length ? (plan.items.length ? `Importer ${plural(plan.items.length, 'vin')} et compléter ${plural(plan.merges.length, 'fiche')}` : `Compléter ${plural(plan.merges.length, 'fiche')}`) : `Importer ${plural(plan.items.length, 'vin')}`);
    const canGo = () => plan.items.length > 0 || (mergeBox.checked && plan.merges.length > 0);
    const go = h('button', { class: 'btn primary', type: 'button', disabled: !canGo(), onClick: () => busy(go, 'Import en cours…', () => guarded(errors, async () => {
      const merged = mergeBox.checked ? plan.merges.length : 0;
      await ctx.update((d) => applyImportPlan(d, plan, { caveId, casier: casier.value.trim() || 'À ranger', mergeExisting: mergeBox.checked }, ctx.now()));
      fill(body, h('div', { class: 'done' }, h('div', { class: 'popup-icon ok' }, icon('check')), h('h2', {}, [plan.items.length ? `${plural(plan.items.length, 'vin')} importé${plan.items.length > 1 ? 's' : ''}` : null, merged ? `${plural(merged, 'fiche')} complétée${merged > 1 ? 's' : ''}` : null].filter(Boolean).join(' · ')),
        h('p', { class: 'muted' }, 'Pensez à faire une sauvegarde. Votre fichier CSV reste sur votre appareil : ne le placez pas dans le dossier du projet.')),
      h('div', { class: 'actions' }, h('button', { class: 'btn primary', type: 'button', onClick: () => ctx.tab('cave') }, 'Voir ma cave')));
    })) }, label());
    mergeBox.addEventListener('change', () => { go.disabled = !canGo(); go.textContent = label(); });
    fill(body, 
      h('div', { class: 'card' }, h('strong', {}, `${plan.items.length} à ajouter`),
        h('p', { class: 'muted' }, `${withStock} avec du stock · ${plan.items.filter((i) => i.tasting).length} avec une note · ${plan.duplicates.length} doublon${plan.duplicates.length > 1 ? 's' : ''} ignoré${plan.duplicates.length > 1 ? 's' : ''} · ${plan.rejected.length} ligne${plan.rejected.length > 1 ? 's' : ''} rejetée${plan.rejected.length > 1 ? 's' : ''}`)),
      plan.merges.length ? section('Vins déjà dans l’appli', h('p', { class: 'muted' }, `${plural(plan.merges.length, 'ligne')} concernent des vins que vous avez déjà : ${plural(mergeBottles, 'bouteille')} et ${plural(mergeTastings, 'note')} à y ajouter. Par défaut, ces lignes sont ignorées.`),
        h('label', { class: 'check' }, mergeBox, h('span', {}, 'Ajouter ces bouteilles et ces notes aux fiches existantes')),
        h('p', { class: 'field-hint' }, 'Attention : importer deux fois le même fichier avec cette case cochée compterait les bouteilles deux fois.')) : null,
      withStock || mergeBottles ? section('Où ranger les bouteilles ?', caveChoice ? caveChoice.element : null, field('Casier', casier, 'Les vins sans quantité sont importés comme vins notés hors cave.')) : null,
      plan.items.length ? section('À ajouter', h('ul', { class: 'plain small' }, plan.items.slice(0, 10).map((i) => h('li', {}, [i.wine.name, i.wine.vintage].filter(Boolean).join(' · '))), plan.items.length > 10 ? h('li', { class: 'muted' }, `… et ${plan.items.length - 10} autres`) : null)) : null,
      state.mapping.type < 0 ? h('p', { class: 'callout' }, 'Aucune colonne « type » choisie : les vins sont importés comme « rouge ». Corrigez-les ensuite dans leurs fiches, ou choisissez la colonne du type.') : null,
      list('Lignes rejetées', plan.rejected), list('Doublons ignorés', plan.duplicates), list('À vérifier', plan.warnings),
      go, h('button', { class: 'btn link', type: 'button', onClick: drawMapping }, 'Modifier les colonnes'));
  }

  return h('main', { class: 'screen' }, topbar('Import CSV', { onBack: ctx.back }),
    h('p', { class: 'lead' }, 'Choisissez votre export (par exemple celui de Vivino). Le fichier est lu sur cet appareil, rien n’est envoyé.'),
    h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Fichier CSV'), picker.element), body, errors, footer());
}
