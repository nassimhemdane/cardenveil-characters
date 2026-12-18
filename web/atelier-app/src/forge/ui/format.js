// Mise en forme partagée par les composants (aucune règle de jeu ici).
const DATE = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
const TIME = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' });

export function formatDate(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const today = new Date();
  const sameDay = date.toDateString() === today.toDateString();
  return sameDay ? `aujourd'hui à ${TIME.format(date)}` : `le ${DATE.format(date)} à ${TIME.format(date)}`;
}

export function initials(name) {
  return String(name ?? '').trim().split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0].toUpperCase()).join('');
}

export const STATUS_LABELS = { draft: 'Brouillon', validated: 'Validé' };
