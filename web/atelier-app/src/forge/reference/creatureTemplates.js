// Modèles de capacités de créature, par tier et caractéristique dominante.
//
// Chaque genre a un code (AT, R1-R3, N1-N3), un usage et une description abstraite ; le tier choisit
// les genres disponibles (nombre proche de la médiane du bestiaire : 2, 4, 7, 10, 13, 13) et la
// caractéristique dominante donne la nuance. Les dégâts et les DC par défaut sont les médianes du
// bestiaire publié pour le code et le mode (DB = dégâts de base d'une arme, VB = (N × Mod) d6).
import { blankNpcItem } from '../model/npc.js';
import { CREATURE_BANK, applyCapacityCode, defaultDamage, defaultDc, dominantStat } from '../rules/npc.js';
import { expectedDc } from '../rules/balance.js';
import { statLabel } from './index.js';

const angle = (force, agilite, esprit, social) => ({ force, agilite, esprit, social, flat: force });
const SAVE_BY_STAT = { force: 'athletisme', agilite: 'acrobaties', esprit: 'arcanes', social: 'perspicacite', flat: 'acrobaties' };

/** Les genres, dans l'ordre d'apparition par tier (`minTier`). */
export const CREATURE_KINDS = [
  {
    id: 'base-attack', nature: 'degats', name: 'Attaque de base', code: 'AT', usage: 'Action', minTier: 1, picto: 'lorc--bloody-sword', damage: 'DB',
    text: 'Attaque directe avec l\'arme principale, sans effet additionnel. Portée de l\'arme.',
    angle: angle('Coup lourd : la créature frappe de tout son poids.', 'Frappe rapide : la créature attaque puis se replace.', 'Trait : l\'attaque part à distance.', 'Attaque d\'un serviteur ou d\'une arme guidée.'),
    tip: 'Chaque créature a une attaque de base gratuite (AT). Dégâts de base : 2,5 DB en médiane.',
  },
  {
    id: 'second-attack', nature: 'degats', name: 'Attaque secondaire', code: 'AT', usage: 'Bonus Action', minTier: 1, picto: 'lorc--claw-slashes', damage: 'DB', secondaryWeapon: true,
    text: 'Auto-attaque avec une arme de mêlée secondaire (griffes, queue, dague).',
    angle: angle('Deuxième coup brutal.', 'Enchaînement rapide.', 'Frappe de l\'ombre ou du familier.', 'Un allié ou un serviteur frappe à sa place.'),
    tip: 'La seule bonus action autorisée par les règles : une auto-attaque de mêlée.',
  },
  {
    id: 'reinforced', nature: 'degats', name: 'Frappe renforcée', code: 'R1', usage: 'Action', minTier: 2, picto: 'lorc--charged-arrow', damage: 'VB',
    text: 'X d6 (valeur brute) à une cible, plus un effet mineur (saignement, recul, marque).',
    angle: angle('Impact : la cible est repoussée.', 'Précision : la cible est marquée.', 'Brûlure ou gel élémentaire.', 'La cible est intimidée.'),
    tip: 'Premier Assaut (R1, coût 2) : plus fort que l\'attaque de base, toujours ciblé (MISS / CRIT actifs).',
  },
  {
    id: 'parry', nature: 'protection', name: 'Parade', code: 'N1', usage: 'Réaction', minTier: 2, picto: 'delapouite--roman-shield', trigger: 'Une attaque cible la créature.',
    text: 'Réduit les dégâts de l\'attaque subie de la moitié de la parade de l\'arme.',
    angle: angle('Encaisse le coup.', 'Esquive sur le côté.', 'Barrière magique.', 'Un serviteur s\'interpose.'),
    tip: 'Réaction de mêlée des règles : Parade, ou Attaque d\'opportunité quand l\'ennemi quitte la zone de contrôle.',
  },
  {
    id: 'zone', nature: 'degats', name: 'Frappe de zone', code: 'R2', usage: 'Action', minTier: 2, picto: 'lorc--mine-explosion', damage: 'VB', save: 'Moitié des dégâts.', aoe: true,
    text: 'X d6 à chaque créature dans une zone. Sauvegarde : moitié des dégâts. Aucun MISS ni CRIT.',
    angle: angle('Onde de choc autour de la créature.', 'Trajectoire : la zone est une ligne.', 'Souffle ou projection élémentaire.', 'Cri : la zone est un cône devant elle.'),
    tip: 'Toute attaque de zone impose une sauvegarde ; le DC suit le tier (médiane du bestiaire).',
  },
  {
    id: 'control', nature: 'hard-cc', name: 'Contrôle', code: 'N2', usage: 'Action', minTier: 3, picto: 'lorc--crossed-chains', save: 'Aucun effet.', hard: true,
    text: 'Une cible est immobilisée, à terre ou étourdie jusqu\'à la fin de son prochain tour. Sauvegarde : aucun effet.',
    angle(stat) { return `Sauvegarde de ${SAVE_BY_STAT[stat] === 'athletisme' ? 'Force (Athlétisme)' : SAVE_BY_STAT[stat] === 'acrobaties' ? 'Agilité (Acrobaties)' : SAVE_BY_STAT[stat] === 'arcanes' ? 'Esprit (Arcanes)' : 'Social (Perspicacité)'}.`; },
    tip: 'Un contrôle dur vaut 1 action perdue par cible (EAL 1.0) : compensez en actions, dégâts ou PV effectifs.',
  },
  {
    id: 'reposition', nature: 'utilitaire', name: 'Repositionnement', code: 'N1', usage: 'Bonus Action', minTier: 3, picto: 'lorc--teleport',
    text: 'Déplacement de la moitié du mouvement sans provoquer d\'attaque d\'opportunité.',
    angle: angle('Charge vers une cible.', 'Désengagement et repli.', 'Téléportation courte.', 'Échange de place avec un serviteur.'),
    tip: 'La mobilité évite les attaques d\'opportunité et place la créature : utile même pour un lanceur.',
  },
  {
    id: 'assault', nature: 'degats', name: 'Assaut ciblé', code: 'R1', usage: 'Bonus Action', minTier: 3, picto: 'delapouite--eye-target', damage: 'DB',
    text: 'X DB à une cible déjà touchée ce tour.',
    angle: angle('Deuxième coup sur la même cible.', 'Exploite l\'ouverture.', 'Détonation sur la marque.', 'Ordre à un serviteur de frapper la cible.'),
    tip: 'Assaut en bonus action : les créatures publiées en ont souvent un, en plus de l\'auto-attaque.',
  },
  {
    id: 'persistent', nature: 'soft-cc', name: 'Emprise persistante', code: 'N2', usage: 'Action', minTier: 4, picto: 'lorc--curling-vines', concentration: true, save: 'Aucun effet.',
    text: 'Tant que la concentration est maintenue, une zone gêne les créatures qui y entrent ou y commencent leur tour.',
    angle: angle('Terrain brisé : terrain difficile.', 'Pièges : désavantage.', 'Zone élémentaire : dégâts légers.', 'Aura de peur : les créatures hésitent.'),
    tip: 'Une seule concentration à la fois ; elle tombe si la créature subit un contrôle.',
  },
  {
    id: 'unleash', nature: 'degats', name: 'Déchaînement', code: 'R3', usage: 'Action', minTier: 4, picto: 'lorc--eruption', damage: 'VB', save: 'Moitié des dégâts.', aoe: true,
    text: 'X d6 en grande zone. Sauvegarde : moitié des dégâts. Une fois par combat, ou au passage d\'une phase.',
    angle: angle('Séisme ou piétinement.', 'Tourbillon de lames.', 'Déflagration élémentaire.', 'Hurlement qui brise le moral.'),
    tip: 'Assaut de rang 3 (coût 9) : le pic de burst. Surveillez le burst maximal par round (19d6 au premier round).',
  },
  {
    id: 'signature', nature: 'utilitaire', name: 'Manœuvre signature', code: 'N3', usage: 'Action', minTier: 4, picto: 'lorc--extraction-orb',
    text: 'Effet unique qui définit la créature : change les règles du combat, invoque, transforme ou vole des ressources.',
    angle: angle('Brise les armes ou l\'armure.', 'Vole une carte ou un token.', 'Altère une enseigne ou une valeur de carte.', 'Retourne un allié contre les joueurs.'),
    tip: 'La manœuvre de rang 3 est ce qu\'on retient de la créature. Décrivez-la clairement : toute condition inventée doit être définie.',
  },
  {
    id: 'riposte', nature: 'degats', name: 'Riposte', code: 'R2', usage: 'Réaction', minTier: 5, picto: 'lorc--quick-slash', damage: 'DB', trigger: 'Une attaque d\'opportunité est déclenchée.',
    text: 'Quand une créature quitte la zone de contrôle ou rate son attaque : X DB.',
    angle: angle('Riposte brutale.', 'Contre-attaque fluide.', 'Décharge de représailles.', 'Un serviteur punit l\'ennemi.'),
    tip: 'Réaction offensive : les Boss et Majeurs agissent souvent hors de leur tour.',
  },
  {
    id: 'shield', nature: 'protection', name: 'Protection', code: 'N2', usage: 'Réaction', minTier: 5, picto: 'delapouite--barrier', trigger: 'Un allié à portée est ciblé par une attaque.',
    text: 'Annule ou divise par deux les dégâts d\'une attaque contre la créature ou un allié.',
    angle: angle('Interposition.', 'Déviation.', 'Bouclier arcanique.', 'Le serviteur encaisse.'),
    tip: 'Les défenses prolongent le combat : comptez-les à facteur ½ dans les PV effectifs.',
  },
  {
    id: 'legendary', nature: 'degats', name: 'Action légendaire', code: 'R3', usage: 'Action légendaire', minTier: 5, picto: 'lorc--crown-of-thorns', damage: 'VB',
    text: 'Jouée à la fin du tour d\'un autre combattant : X d6 à une cible ou déplacement puis attaque de base.',
    angle: angle('Charge dévastatrice.', 'Bond et frappe.', 'Sort rapide.', 'Commandement : deux serviteurs agissent.'),
    tip: 'Nombre d\'actions légendaires par round égal à la valeur de la fiche ; jamais la même deux fois sauf mention.',
  },
];

/** Genres disponibles pour un tier (dans l'ordre), limités à la médiane du bestiaire. */
export function kindsForTier(tier) {
  const available = CREATURE_KINDS.filter(kind => kind.minTier <= (tier || 1));
  const target = CREATURE_BANK.tiers[String(tier)]?.capacites ?? available.length;
  return available.slice(0, Math.max(2, Math.min(available.length, Math.round(target))));
}

/** Les modèles d'une créature : [{ capacity, kind }]. */
export function generateCreatureTemplates(npc, { stat = dominantStat(npc) ?? 'flat' } = {}) {
  const tier = npc?.identity?.tier ?? 1;
  const weapons = npc?.weapons ?? [];
  const main = weapons[0];
  const second = weapons[1] ?? main;
  return kindsForTier(tier).map(kind => {
    const capacity = blankNpcItem('capacities');
    capacity.name = kind.name;
    capacity.code = kind.code;
    capacity.usage = kind.usage;
    capacity.nature = kind.nature;
    capacity.concentration = Boolean(kind.concentration);
    capacity.trigger = kind.trigger ?? null;
    const nuance = typeof kind.angle === 'function' ? kind.angle(stat) : kind.angle[stat] ?? kind.angle.flat;
    capacity.description = `${kind.text} ${nuance}`;
    capacity.incantation = stat === 'flat' ? null : statLabel(stat);
    if (kind.damage) {
      const weapon = kind.secondaryWeapon ? second : main;
      capacity.damage = [{
        mode: kind.damage, value: defaultDamage(kind.code, kind.damage),
        weaponId: kind.damage === 'DB' ? weapon?.id ?? '' : null,
        damageType: kind.damage === 'DB' ? weapon?.typeDegats?.[0] ?? '' : stat === 'esprit' ? 'arcanique' : 'physique',
      }];
    }
    if (kind.save) capacity.save = { skill: SAVE_BY_STAT[stat], dc: expectedDc(npc, capacity) ?? defaultDc(npc), effectOnSuccess: kind.save };
    applyCapacityCode(capacity);
    return { capacity, kind };
  });
}

/** Exemples réels du bestiaire pour un genre. */
export function creatureExamples(kind, limit = 3) {
  const list = CREATURE_BANK.examples[`${kind.code}/${kind.usage}`] ?? [];
  return list.slice(0, limit);
}

export const STAT_PROFILES = [
  { id: 'flat', label: 'Équilibrée' },
  { id: 'force', label: 'Brute (Force)' },
  { id: 'agilite', label: 'Escarmoucheuse (Agilité)' },
  { id: 'esprit', label: 'Lanceuse (Esprit)' },
  { id: 'social', label: 'Meneuse (Social)' },
];
