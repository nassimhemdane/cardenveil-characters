export type AppLocale = "fr" | "en";

const commandLabels: Record<string, Record<AppLocale, string>> = {
  "toggle-menu": { fr: "Élargir ou réduire le menu", en: "Expand or collapse menu" },
  "start-encounter": { fr: "Démarrer la rencontre", en: "Start encounter" },
  "reroll-initiative": { fr: "Relancer les initiatives", en: "Reroll initiative" },
  "end-encounter": { fr: "Terminer la rencontre", en: "End encounter" },
  "clear-encounter": { fr: "Vider la rencontre", en: "Clear encounter" },
  "clean-encounter": { fr: "Retirer les combattants vaincus", en: "Remove defeated combatants" },
  "open-library": { fr: "Bibliothèque", en: "Library" },
  "open-library-manager": { fr: "Gérer la bibliothèque", en: "Manage library" },
  "roll-dice": { fr: "Lancer les dés", en: "Roll dice" },
  "quick-add": { fr: "Ajouter rapidement un combattant", en: "Quick-add combatant" },
  "restore-all-player-character-hp": { fr: "Restaurer les PV de tous les PJ", en: "Restore all player character HP" },
  "player-window": { fr: "Ouvrir la vue joueurs", en: "Open player view" },
  "toggle-full-screen": { fr: "Plein écran", en: "Full screen" },
  "next-turn": { fr: "Tour ou phase suivante", en: "Next turn or phase" },
  "next-turn-space": { fr: "Tour suivant (raccourci secondaire)", en: "Next turn (secondary shortcut)" },
  "previous-turn": { fr: "Tour ou phase précédente", en: "Previous turn or phase" },
  "save-encounter": { fr: "Sauvegarder la rencontre", en: "Save encounter" },
  settings: { fr: "Paramètres", en: "Settings" },
  "apply-damage": { fr: "Infliger des dégâts", en: "Apply damage" },
  "apply-healing": { fr: "Appliquer des soins", en: "Apply healing" },
  "cardenveil-group-save": { fr: "Sauvegarde de groupe Cardenveil", en: "Cardenveil group save" },
  "apply-temporary-hp": { fr: "Ajouter des PV temporaires", en: "Apply temporary HP" },
  "add-tag": { fr: "Ajouter une étiquette", en: "Add tag" },
  "update-notes": { fr: "Modifier les notes persistantes", en: "Update persistent notes" },
  remove: { fr: "Retirer de la rencontre", en: "Remove from encounter" },
  "set-alias": { fr: "Renommer", en: "Rename" },
  "toggle-reaction": { fr: "Basculer la réaction dépensée", en: "Toggle spent reaction" },
  "toggle-hidden": { fr: "Masquer ou révéler dans la vue joueurs", en: "Hide or reveal in player view" },
  "toggle-reveal-ac": { fr: "Afficher ou masquer l'armure dans la vue joueurs", en: "Reveal or hide armor in player view" },
  "edit-statblock": { fr: "Modifier la fiche unique", en: "Edit unique stat block" },
  "quick-edit-statblock": { fr: "Modification rapide du combattant", en: "Quick-edit combatant" },
  "set-initiative": { fr: "Modifier l'initiative", en: "Edit initiative" },
  "link-initiative": { fr: "Lier l'initiative", en: "Link initiative" },
  "move-down": { fr: "Descendre", en: "Move down" },
  "move-up": { fr: "Monter", en: "Move up" },
  "select-next": { fr: "Sélectionner le suivant", en: "Select next" },
  "select-previous": { fr: "Sélectionner le précédent", en: "Select previous" },
  "duplicate-combatant": { fr: "Dupliquer le combattant", en: "Duplicate combatant" }
};

export function normalizeLocale(locale?: string): AppLocale {
  return locale === "en" ? "en" : "fr";
}

export function commandLabel(id: string, locale?: string): string {
  const labels = commandLabels[id];
  return labels ? labels[normalizeLocale(locale)] : id;
}
