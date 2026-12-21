// Préférences de la Forge (ce navigateur) : mode tutoriel, modification des fiches du site.
const KEY = 'forge:prefs';

function load() {
  try { return { tutorial: true, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return { tutorial: true }; }
}

let state = $state(load());

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* stockage indisponible */ }
}

export const prefs = {
  get tutorial() { return state.tutorial; },
  set tutorial(value) { state.tutorial = Boolean(value); save(); },
  /** Autorise la modification des PJ et PNJ chargés depuis le site (décoché : lecture seule). */
  get editExisting() { return Boolean(state.editExisting); },
  set editExisting(value) { state.editExisting = Boolean(value); save(); },
};
