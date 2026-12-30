// Navigation de l'appli : une pile d'écrans alignée sur l'historique du navigateur, pour que le bouton Retour
// du téléphone remonte d'un écran à la fois. Invariant : position dans l'historique = taille de la pile − 1.
// `history` et `render` sont fournis par l'appli (et simulés dans les tests).
export function createNavigator({ history, render }) {
  let stack = [];
  let ignore = 0; // nombre de retours d'historique que l'appli a provoqués elle-même
  let renderAfter = false;

  const depth = () => Math.max(0, stack.length - 1);

  /** Remplace la pile et remet l'historique à la bonne hauteur : on ne garde jamais d'entrées « fantômes ». */
  function setStack(next) {
    const from = depth();
    const to = next.length - 1;
    stack = next;
    if (to > from) {
      for (let d = from + 2; d <= to + 1; d++) history.pushState({ d }, '');
      render();
    } else if (to < from) {
      ignore += 1;
      renderAfter = true;
      history.go(-(from - to));
    } else {
      render();
    }
  }

  return {
    get stack() { return stack; },
    top: () => stack.at(-1),
    go(name, params = {}) { stack.push({ name, params }); history.pushState({ d: stack.length }, ''); render(); },
    /** « Retour » de l'appli : on laisse l'historique reculer, l'écran suit dans onPopState. */
    back() { if (stack.length > 1) history.go(-1); else setStack([{ name: 'home', params: {} }]); },
    /** Remonte de n écrans d'un coup (niveaux de la carte), avec un seul affichage. */
    up(n) { setStack(stack.slice(0, Math.max(1, stack.length - n))); },
    /** Même écran avec d'autres paramètres : ni pile ni historique ne changent. */
    replace(name, params) {
      const top = stack.at(-1);
      const y = typeof window !== 'undefined' ? window.scrollY : 0;
      stack[stack.length - 1] = { name, params: params ?? (top.name === name ? top.params : {}) };
      render(top.name === name ? y : 0);
    },
    tab(name) { setStack([{ name, params: {} }]); },
    reset(name, params = {}) { setStack([{ name: 'home', params: {} }, { name, params }]); },
    /** Verrouillage : la pile est vidée et l'historique revient à sa base, sans rien afficher. */
    clear() {
      const d = depth();
      stack = [];
      if (d > 0) { ignore += 1; history.go(-d); }
    },
    /** À appeler à chaque `popstate`. `dialogsOpen` / `closeDialogs` : feuilles et boîtes de dialogue ouvertes. */
    onPopState({ dialogsOpen, closeDialogs }) {
      if (ignore > 0) {
        ignore -= 1;
        if (renderAfter && ignore === 0) { renderAfter = false; render(); }
        return;
      }
      if (dialogsOpen()) { closeDialogs(); ignore += 1; history.go(1); return; }
      if (stack.length > 1) { stack.pop(); render(); }
    },
  };
}
