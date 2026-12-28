// Petit constructeur d'éléments. Tout le texte passe par des nœuds texte : jamais de HTML construit à la main.
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs || {})) {
    if (value === false || value === null || value === undefined) continue;
    if (key === 'class') el.className = value;
    else if (key.startsWith('on') && typeof value === 'function') el.addEventListener(key.slice(2).toLowerCase(), value);
    else if (key === 'value') el.value = value;
    else if (key === 'checked' || key === 'disabled' || key === 'selected') { if (value) el[key] = true; }
    else el.setAttribute(key, value === true ? '' : String(value));
  }
  append(el, children);
  return el;
}

function append(el, children) {
  for (const child of children.flat(Infinity)) {
    if (child === null || child === undefined || child === false) continue;
    el.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
}

/** Remplace le contenu d'un élément ; null et false sont ignorés (replaceChildren natif écrirait « null »). */
export function fill(el, ...children) {
  el.replaceChildren();
  append(el, children);
}

export function mount(root, ...children) {
  root.replaceChildren();
  append(root, children);
  // Après un changement d'écran, le focus va au champ prévu ou au titre (lecteurs d'écran, clavier).
  const target = root.querySelector('[data-autofocus]') || root.querySelector('h1');
  if (target) {
    if (!target.matches('input, button, textarea, select')) target.setAttribute('tabindex', '-1');
    target.focus({ preventScroll: true });
  }
}

/** Désactive un bouton pendant une action asynchrone (le calcul du mot de passe prend un moment). */
export async function busy(button, label, fn) {
  const old = button.textContent;
  button.disabled = true;
  button.textContent = label;
  try {
    return await fn();
  } finally {
    button.disabled = false;
    button.textContent = old;
  }
}
