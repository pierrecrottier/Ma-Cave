// Référentiel (D4) : cépages, appellations, lieux (pays, régions, sous-régions), types de vin et genres de spiritueux.
// On peut tout créer, renommer et supprimer ; les corrections sont gardées chiffrées avec la cave.
import { h, fill } from './dom.js';
import { icon } from './icons.js';
import { topbar, field, chipGroup, guarded, footer, section, confirmDialog, promptDialog, openSheet, wineRow, emptyState } from './widgets.js';
import {
  listRef, correctRef, resetRef, refNames, refUsage, addRef, renameRef, removeRef, setParent, setRegionCountry, placeTree, childrenOf,
} from '../referentiel.js';
import { parentOf } from '../places.js';
import { DISHES } from '../data/referentiel.js';
import { buildItems, typeLabel } from '../query.js';
import { fold } from '../util.js';

const plural = (n, word) => `${n} ${word}${n > 1 ? 's' : ''}`;
const dishLabel = (id) => DISHES.find((d) => d.id === id)?.label ?? id;
const KINDS = [
  { value: 'grapes', label: 'Cépages' }, { value: 'appellations', label: 'Appellations' }, { value: 'places', label: 'Lieux' },
  { value: 'wineTypes', label: 'Types de vin' }, { value: 'spiritKinds', label: 'Spiritueux' },
];
const SEARCH = { grapes: 'Chercher un cépage…', appellations: 'Chercher une appellation…', places: 'Chercher un pays, une région…', wineTypes: 'Chercher un type…', spiritKinds: 'Chercher un genre…' };
const NOUN = { grapes: 'cépage', appellations: 'appellation', countries: 'pays', regions: 'lieu', wineTypes: 'type de vin', spiritKinds: 'genre de spiritueux' };
const COUNT_WORD = { grapes: ['cépage', 'cépages'], appellations: ['appellation', 'appellations'], places: ['lieu', 'lieux'], wineTypes: ['type', 'types'], spiritKinds: ['genre', 'genres'] };

/** La valeur réelle de la liste pour un écran : « Lieux » regroupe pays et régions. */
const realKind = (v) => (v.kind === 'places' ? (v.sub ?? 'regions') : v.kind);

function selectOf(options, value) {
  const el = h('select', {}, options.map((o) => h('option', { value: o.value }, o.label)));
  el.value = value;
  return el;
}

export function referentielScreen(ctx) {
  const v = ctx.view.ref;
  const redraw = () => ctx.replace('referentiel');
  const items = buildItems(ctx.data, ctx.year);
  const errors = h('p', { class: 'error', role: 'alert' });
  const go = (kind, name, sub = null) => { v.kind = kind; v.name = name; v.sub = sub; v.edit = false; redraw(); };

  // ----- création -----
  async function createSheet(preset = {}) {
    const name = h('input', { type: 'text', autocomplete: 'off', 'data-autofocus': true });
    const err = h('p', { class: 'error', role: 'alert' });
    const fieldsBox = h('div', { class: 'stack' });
    let level = preset.parent ? 'sub' : 'regions';
    const countries = refNames(ctx.data, 'countries');
    const regions = refNames(ctx.data, 'regions');
    const country = selectOf([{ value: '', label: 'Pays non renseigné' }, ...countries.map((c) => ({ value: c, label: c }))], preset.country ?? '');
    const parent = selectOf(regions.map((r) => ({ value: r, label: r })), preset.parent ?? regions[0] ?? '');
    const place = h('input', { type: 'text', autocomplete: 'off', list: 'ref-places', placeholder: 'Facultatif (une région, une autre appellation)' });
    const placeList = h('datalist', { id: 'ref-places' }, [...refNames(ctx.data, 'regions'), ...refNames(ctx.data, 'appellations')].map((n) => h('option', { value: n })));
    const levelChips = v.kind === 'places' ? chipGroup({ options: [{ value: 'countries', label: 'Pays' }, { value: 'regions', label: 'Région' }, { value: 'sub', label: 'Sous-région' }], value: level, label: 'Niveau', onChange: (x) => { level = x; drawFields(); } }) : null;
    function drawFields() {
      fill(fieldsBox,
        ...(v.kind === 'appellations' ? [field('Contenue dans', place), placeList] : []),
        ...(v.kind === 'places' && level === 'regions' ? [field('Pays', country)] : []),
        ...(v.kind === 'places' && level === 'sub' ? [field('Contenue dans la région', parent)] : []));
    }
    drawFields();
    const title = v.kind === 'places' ? 'Nouveau lieu' : `Nouveau ${NOUN[v.kind]}`;
    const created = await openSheet(title, (close) => h('form', { class: 'stack', onSubmit: async (e) => {
      e.preventDefault();
      err.textContent = '';
      await guarded(err, async () => {
        const text = name.value;
        if (v.kind === 'places') {
          const kind = level === 'countries' ? 'countries' : 'regions';
          const opts = level === 'regions' ? { country: country.value } : level === 'sub' ? { parent: parent.value } : {};
          await ctx.update((d) => addRef(d, kind, text, opts, ctx.now()));
          close({ kind: v.kind, sub: kind, name: refNames(ctx.data, kind).find((n) => fold(n) === fold(text)) });
          return;
        }
        const opts = v.kind === 'appellations' ? { parent: place.value } : {};
        await ctx.update((d) => addRef(d, v.kind, text, opts, ctx.now()));
        close({ kind: v.kind, sub: null, name: refNames(ctx.data, v.kind).find((n) => fold(n) === fold(text)) });
      });
    } },
    levelChips ? h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Niveau'), levelChips.element) : null,
    field('Nom', name), fieldsBox, err,
    h('div', { class: 'actions row' }, h('button', { class: 'btn', type: 'button', onClick: () => close(null) }, 'Annuler'), h('button', { class: 'btn primary', type: 'submit' }, 'Créer'))), { className: 'compact' });
    if (created?.name) go(created.kind, created.name, created.sub);
  }

  // ----- liste -----
  if (!v.name) {
    const q = h('input', { type: 'search', value: v.q ?? '', placeholder: SEARCH[v.kind], 'aria-label': 'Chercher dans le référentiel', autocomplete: 'off' });
    const ul = h('ul', { class: 'plain' });
    const count = h('p', { class: 'muted', role: 'status' });
    const row = (label, onClick, { sub = '', tag = '', depth = 0 } = {}) => h('li', { class: `depth-${depth}` }, h('button', { class: 'row', type: 'button', onClick },
      h('span', { class: 'row-main' }, h('span', { class: 'row-title' }, label), sub ? h('span', { class: 'row-sub' }, sub) : null), tag ? h('span', { class: 'tag' }, tag) : icon('chevron')));
    const used = (kind, name) => { const n = refUsage(ctx.data, kind, name); return n ? plural(n, 'fiche') : ''; };
    const entries = () => {
      if (v.kind === 'grapes') return listRef(ctx.data, 'grapes').map((e) => ({ label: e.name, tag: e.corrected ? 'Corrigé' : '', go: () => go('grapes', e.name) }));
      if (v.kind === 'appellations') return listRef(ctx.data, 'appellations').map((e) => ({ label: e.name, sub: parentOf(e.name), tag: e.corrected ? 'Corrigé' : '', go: () => go('appellations', e.name) }));
      if (v.kind === 'wineTypes' || v.kind === 'spiritKinds') return refNames(ctx.data, v.kind).map((n) => ({ label: typeLabel(n), sub: used(v.kind, n), go: () => go(v.kind, n) }));
      return placeTree(ctx.data).flatMap((g) => {
        const out = [];
        if (g.country) out.push({ label: g.country, sub: used('countries', g.country), depth: 0, go: () => go('places', g.country, 'countries'), strong: true });
        else out.push({ label: 'Pays non renseigné', depth: 0, header: true });
        const walk = (node, depth) => { out.push({ label: node.name, sub: used('regions', node.name), depth, go: () => go('places', node.name, 'regions') }); node.children.forEach((c) => walk(c, depth + 1)); };
        g.regions.forEach((r) => walk(r, 1));
        return out;
      });
    };
    const all = entries();
    const draw = () => {
      v.q = q.value;
      const t = fold(q.value);
      const rows = all.filter((e) => !t || fold(e.label).includes(t));
      const real = all.filter((e) => !e.header).length;
      count.textContent = t ? `${rows.filter((e) => !e.header).length} sur ${real}` : `${real} ${COUNT_WORD[v.kind][real > 1 ? 1 : 0]}`;
      fill(ul, ...(rows.length ? rows.map((e) => (e.header
        ? h('li', { class: 'muted group-note' }, e.label)
        : row(e.label, e.go, { sub: e.sub, tag: e.tag, depth: t ? 0 : e.depth ?? 0 }))) : [h('li', { class: 'muted' }, 'Aucun résultat.')]));
    };
    q.addEventListener('input', draw);
    draw();
    return h('main', { class: 'screen' }, topbar('Référentiel', { onBack: ctx.back }),
      chipGroup({ options: KINDS, value: v.kind, label: 'Référentiel', onChange: (k) => { v.kind = k; v.q = ''; v.sub = null; redraw(); } }).element,
      h('div', { class: 'actions' }, h('button', { class: 'btn primary', type: 'button', onClick: () => createSheet() }, icon('plus'), 'Ajouter')),
      h('label', { class: 'searchbox' }, icon('search'), q), count, ul,
      v.kind === 'places' ? h('p', { class: 'field-hint' }, 'Les régions sont rangées par pays ; une sous-région est dans sa région. Choisir une région dans un filtre ou sur la carte inclut ce qu’elle contient.') : null,
      v.kind === 'wineTypes' || v.kind === 'spiritKinds' ? h('p', { class: 'field-hint' }, 'Un type utilisé par des fiches ne peut pas être supprimé : renommez-le, ou fusionnez-le avec un autre en lui donnant le même nom.') : null,
      v.kind === 'grapes' || v.kind === 'appellations' ? h('p', { class: 'field-hint' }, 'Valeurs préparées pour cette appli, à relire : corrigeables, gardées chiffrées avec la cave. Les cépages sont ceux de la liste commune, celle des fiches et du profil de goût.') : null,
      footer());
  }

  // ----- détail -----
  const kind = realKind(v);
  const current = refNames(ctx.data, kind).find((n) => fold(n) === fold(v.name));
  const close = () => { v.name = null; v.sub = null; v.edit = false; redraw(); };
  if (!current) return h('main', { class: 'screen' }, topbar('Référentiel', { onBack: close }), emptyState('Cette valeur n’existe plus.'), footer());
  const ref = (kind === 'grapes' || kind === 'appellations') ? (listRef(ctx.data, kind).find((e) => e.name === current) ?? { name: current, profile: '', pairings: [], corrected: false }) : null;
  const usage = refUsage(ctx.data, kind, current);
  const label = (kind === 'wineTypes' || kind === 'spiritKinds') ? typeLabel(current) : current;

  const rename = async () => {
    const text = await promptDialog({ title: `Renommer ${kind === 'countries' ? 'ce pays' : kind === 'regions' ? 'ce lieu' : `ce ${NOUN[kind]}`}`, label: 'Nouveau nom', value: label, confirm: 'Renommer' });
    if (text === null || text === '' || text === label) return;
    const clash = refNames(ctx.data, kind).find((n) => fold(n) === fold(text) && fold(n) !== fold(current));
    if (clash && !(await confirmDialog({ title: 'Fusionner avec « ' + clash + ' » ?', message: `« ${clash} » existe déjà. Les fiches qui utilisent « ${current} » passeront à « ${clash} », et « ${current} » disparaîtra.`, confirm: 'Fusionner' }))) return;
    await guarded(errors, async () => {
      await ctx.update((d) => renameRef(d, kind, current, text, ctx.now()));
      v.name = clash ?? refNames(ctx.data, kind).find((n) => fold(n) === fold(text)) ?? text;
      redraw();
    });
  };
  const remove = async () => {
    errors.textContent = '';
    if (usage) { errors.textContent = `« ${label} » est utilisé par ${plural(usage, 'fiche')} : renommez-le, ou fusionnez-le avec un autre en lui donnant le même nom.`; return; }
    if (!(await confirmDialog({ title: `Supprimer « ${label} » ?`, message: 'Cette valeur disparaît des listes proposées. Aucune fiche ne l’utilise : elles ne sont pas touchées.', confirm: 'Supprimer', danger: true }))) return;
    await guarded(errors, async () => { await ctx.update((d) => removeRef(d, kind, current, ctx.now())); close(); });
  };
  const manage = h('div', { class: 'actions' },
    h('button', { class: 'btn', type: 'button', onClick: rename }, icon('edit'), 'Renommer'),
    h('button', { class: 'btn danger', type: 'button', onClick: remove }, 'Supprimer'));
  const usageLine = h('p', { class: 'muted' }, usage ? `Utilisé par ${plural(usage, 'fiche')}.` : 'Aucune fiche ne l’utilise.');
  const placeButton = (name, sub, extra = '') => h('li', {}, h('button', { class: 'row', type: 'button', onClick: () => go('places', name, sub) },
    h('span', { class: 'row-main' }, h('span', { class: 'row-title' }, name), extra ? h('span', { class: 'row-sub' }, extra) : null), icon('chevron')));

  // changer le lieu qui en contient un autre
  const changeParent = async (name) => {
    const input = h('input', { type: 'text', autocomplete: 'off', list: 'ref-parents', value: parentOf(name), placeholder: 'Aucun', 'data-autofocus': true });
    const places = [...refNames(ctx.data, 'regions'), ...refNames(ctx.data, 'appellations')];
    const err = h('p', { class: 'error', role: 'alert' });
    const done = await openSheet('Contenu dans…', (closeSheet) => h('form', { class: 'stack', onSubmit: async (e) => {
      e.preventDefault();
      await guarded(err, async () => { await ctx.update((d) => setParent(d, name, input.value.trim(), ctx.now())); closeSheet(true); });
    } },
    field('Lieu qui contient « ' + name + ' »', input, 'Tapez pour chercher. Laissez vide : aucun lieu ne le contient.'),
    h('datalist', { id: 'ref-parents' }, places.filter((n) => fold(n) !== fold(name)).map((n) => h('option', { value: n }))), err,
    h('div', { class: 'actions row' }, h('button', { class: 'btn', type: 'button', onClick: () => closeSheet(false) }, 'Annuler'), h('button', { class: 'btn primary', type: 'submit' }, 'Enregistrer'))), { className: 'compact' });
    if (done) redraw();
  };

  if (kind === 'grapes' || kind === 'appellations') {
    const mine = items.filter((i) => i.stock > 0 && (kind === 'grapes' ? i.wine.grapes.some((g) => fold(g) === fold(current)) : fold(i.wine.appellation) === fold(current)));
    if (v.edit) {
      const profile = h('textarea', { rows: '4', id: 'ref-profile' }, ref.profile);
      const dishes = chipGroup({ options: DISHES.map((d) => ({ value: d.id, label: d.label })), value: ref.pairings, multi: true, label: 'Accords' });
      return h('main', { class: 'screen' }, topbar('Corriger ces valeurs', { onBack: () => { v.edit = false; redraw(); } }),
        h('h2', { class: 'fiche-name' }, ref.name),
        h('div', { class: 'stack' }, field(kind === 'grapes' ? 'Profil du cépage' : 'Profil de l’appellation', profile),
          h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Accords'), dishes.element), errors,
          h('button', { class: 'btn primary', type: 'button', onClick: () => guarded(errors, async () => {
            await ctx.update((d) => correctRef(d, kind, ref.name, { profile: profile.value, pairings: dishes.get() }, ctx.now()));
            v.edit = false; redraw();
          }) }, 'Enregistrer'),
          h('button', { class: 'btn', type: 'button', onClick: () => { v.edit = false; redraw(); } }, 'Annuler'),
          ref.corrected ? h('button', { class: 'btn link', type: 'button', onClick: () => guarded(errors, async () => {
            await ctx.update((d) => resetRef(d, kind, ref.name, ctx.now())); v.edit = false; redraw();
          }) }, 'Revenir à la valeur d’origine') : null),
        footer());
    }
    return h('main', { class: 'screen' }, topbar('Référentiel', { onBack: close }),
      h('h2', { class: 'fiche-name' }, ref.name, ref.corrected ? h('span', { class: 'tag' }, 'Corrigé') : null),
      section(kind === 'grapes' ? 'Profil du cépage' : 'Profil de l’appellation', h('p', {}, ref.profile || 'Pas encore de description : touchez « Corriger » pour en ajouter une.')),
      kind === 'appellations' ? section('Contenue dans', h('p', {}, parentOf(current) || 'Aucun lieu ne la contient.'),
        h('button', { class: 'btn small', type: 'button', onClick: () => changeParent(current) }, icon('edit'), 'Changer')) : null,
      section('Accords', ref.pairings.length ? h('div', { class: 'chips' }, ref.pairings.map((d) => h('span', { class: 'chip static' }, dishLabel(d)))) : h('p', { class: 'muted' }, 'Aucun accord renseigné.')),
      section('Dans votre cave', mine.length
        ? [h('p', {}, `${plural(mine.reduce((n, i) => n + i.stock, 0), 'bouteille')} · ${plural(mine.length, 'vin')}`), h('div', { class: 'list' }, mine.map((i) => wineRow(i, { onOpen: (id) => ctx.go('fiche', { wineId: id }) })))]
        : h('p', { class: 'muted' }, 'Aucune bouteille pour l’instant.')),
      h('div', { class: 'actions' }, h('button', { class: 'btn', type: 'button', onClick: () => { v.edit = true; redraw(); } }, icon('edit'), 'Corriger ces valeurs')),
      usageLine, errors, manage, footer());
  }

  if (kind === 'countries') {
    const regionsIn = childrenOf(ctx.data, current, 'countries').sort((a, b) => a.localeCompare(b, 'fr'));
    return h('main', { class: 'screen' }, topbar('Référentiel', { onBack: close }),
      h('h2', { class: 'fiche-name' }, current), h('p', { class: 'muted' }, 'Pays'),
      section('Régions', regionsIn.length ? h('ul', { class: 'plain' }, regionsIn.map((r) => placeButton(r, 'regions'))) : h('p', { class: 'muted' }, 'Aucune région dans ce pays.'),
        h('button', { class: 'btn small', type: 'button', onClick: () => createSheet({ country: current }) }, icon('plus'), 'Ajouter une région')),
      usageLine, errors, manage, footer());
  }

  if (kind === 'regions') {
    const eff = placeTree(ctx.data);
    const group = eff.find((g) => g.country && (function find(nodes) { return nodes.some((n) => fold(n.name) === fold(current) || find(n.children)); })(g.regions));
    const inside = childrenOf(ctx.data, current).sort((a, b) => a.localeCompare(b, 'fr'));
    const changeCountry = async () => {
      const countries = refNames(ctx.data, 'countries');
      const select = selectOf([{ value: '', label: 'Pays non renseigné' }, ...countries.map((c) => ({ value: c, label: c }))], group?.country ?? '');
      const err = h('p', { class: 'error', role: 'alert' });
      const done = await openSheet('Pays de la région', (closeSheet) => h('form', { class: 'stack', onSubmit: async (e) => {
        e.preventDefault();
        await guarded(err, async () => { await ctx.update((d) => setRegionCountry(d, current, select.value, ctx.now())); closeSheet(true); });
      } }, field('Pays', select), err,
      h('div', { class: 'actions row' }, h('button', { class: 'btn', type: 'button', onClick: () => closeSheet(false) }, 'Annuler'), h('button', { class: 'btn primary', type: 'submit' }, 'Enregistrer'))), { className: 'compact' });
      if (done) redraw();
    };
    return h('main', { class: 'screen' }, topbar('Référentiel', { onBack: close }),
      h('h2', { class: 'fiche-name' }, current), h('p', { class: 'muted' }, parentOf(current) ? 'Sous-région' : 'Région'),
      section('Pays', h('p', {}, group?.country || 'Non renseigné'), h('button', { class: 'btn small', type: 'button', onClick: changeCountry }, icon('edit'), 'Changer')),
      section('Contenue dans', h('p', {}, parentOf(current) || 'Aucune : c’est une région de premier niveau.'), h('button', { class: 'btn small', type: 'button', onClick: () => changeParent(current) }, icon('edit'), 'Changer')),
      section('Contient', inside.length ? h('ul', { class: 'plain' }, inside.map((n) => {
        const isRegion = refNames(ctx.data, 'regions').some((r) => fold(r) === fold(n));
        return isRegion ? placeButton(n, 'regions') : h('li', {}, h('button', { class: 'row', type: 'button', onClick: () => go('appellations', n) }, h('span', { class: 'row-main' }, h('span', { class: 'row-title' }, n), h('span', { class: 'row-sub' }, 'Appellation')), icon('chevron')));
      })) : h('p', { class: 'muted' }, 'Rien pour l’instant.'),
        h('button', { class: 'btn small', type: 'button', onClick: () => createSheet({ parent: current }) }, icon('plus'), 'Ajouter une sous-région')),
      usageLine, errors, manage, footer());
  }

  // types de vin et genres de spiritueux
  return h('main', { class: 'screen' }, topbar('Référentiel', { onBack: close }),
    h('h2', { class: 'fiche-name' }, label), h('p', { class: 'muted' }, kind === 'wineTypes' ? 'Type de vin' : 'Genre de spiritueux'),
    usageLine, errors, manage,
    h('p', { class: 'field-hint' }, usage ? 'Pour le retirer, renommez-le ou fusionnez-le avec un autre type : les fiches suivent.' : ''), footer());
}
