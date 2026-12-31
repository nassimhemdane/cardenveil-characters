import { normalizeRaceName } from '../vendor/characterSheet.js';
/**
 * Racial natural weapons: always available for the attack roll without being
 * an inventory entry (the Khajeet's claws). Appended LAST so an actually
 * equipped main-hand weapon stays the default.
 */
const RACIAL_ATTACKS = {
  khajeet: { nom: 'Griffes', de: '1d6', degats: 'tranchant', proprietes: 'Finesse, Légère, Naturelle', icon: '🐾', bonus: '', equipped: true, hand: 'main', racial: true },
};
export function attackWeaponsFor(sheet) {
  const racial = RACIAL_ATTACKS[String(normalizeRaceName(sheet?.identity?.race) ?? '')];
  return racial ? [...(sheet?.weapons ?? []), racial] : sheet?.weapons ?? [];
}
