// Lecture d'une capacité formelle (ontologie V0.4, schéma universel) en lignes françaises lisibles :
// ce que la machine a compris, pour que l'utilisateur le vérifie avant d'ajouter la capacité.
import LABELS from '../reference/ontology-labels.generated.json' with { type: 'json' };

const REFS = {
  'ability.base_damage': 'dégâts de base', 'attribute.modifier': 'Mod', 'attribute.score': 'caractéristique',
  'skill.bonus': 'bonus de compétence', 'ability.raw_value': 'valeur de la capacité', 'ability.save_dc': 'DC de la capacité',
  'attack.damage': 'dégâts de l’attaque', 'movement.speed': 'vitesse', 'vitality.hp': 'PV', 'vitality.max_hp': 'PV max',
  'vitality.temp_hp': 'PV temporaires', 'event.amount': 'montant de l’événement', 'roll.result': 'résultat du jet',
};
const OPERATORS = { add: '+', subtract: '−', multiply: '×', divide: '÷' };
const SELECTORS = {
  self: 'soi', selected: 'la cible choisie', current: 'la cible', event_source: 'l’auteur de l’événement',
  event_target: 'la cible de l’événement', event_actor: 'l’auteur de l’événement', event_affected: 'la créature affectée',
  all: 'tous', world: 'le monde', created: 'l’entité créée', bound: 'la cible liée', event_roll: 'le jet', roll: 'le jet',
};
const RELATIONS = { ally: 'alliées', enemy: 'ennemies', any: '', self: '', neutral: 'neutres' };
const SHAPES = { point: 'point', circle: 'cercle', sphere: 'sphère', cone: 'cône', line: 'ligne', rectangle: 'rectangle', ring: 'anneau', path: 'trajet', control_zone: 'zone de contrôle', whole_scene: 'toute la scène', cube: 'cube', boundary: 'limite', custom: 'zone' };
const MOVES = { push: 'repousse', pull: 'attire', teleport: 'téléporte', jump: 'saut', fly: 'vol', walk: 'déplacement', run: 'course', forced: 'déplacement forcé', swap: 'échange de place', levitate: 'lévitation' };
const UNITS = { round: 'round', turn: 'tour', second: 's', minute: 'min', hour: 'h', day: 'jour', rest: 'repos', event: 'événement' };
const CHECKS = { save: 'Jet de sauvegarde', skill: 'Jet de compétence', attack: 'Jet d’attaque', opposed: 'Jet opposé', contextual: 'Jet', random: 'Jet aléatoire' };

const label = (domain, id) => (id && typeof id === 'object' ? term(id) : LABELS[domain]?.[id] ?? id);
const of = text => (/^[aeiouyéèêàâîôûœh]/i.test(String(text)) ? `d’${text}` : `de ${text}`);
function term(value) { return value?.domain ? LABELS[value.domain]?.[value.id] ?? value.id : ''; }

export function expression(value) {
  if (value == null) return '';
  if (typeof value !== 'object') return String(value);
  switch (value.kind) {
    case 'constant': return String(value.value);
    case 'ref': return REFS[value.ref] ?? value.ref;
    case 'dice': {
      const count = expression(value.count);
      return `${/[\s×÷+−]/.test(count) ? `(${count})` : count}d${expression(value.sides)}`;
    }
    case 'calc': {
      const args = (value.args ?? []).map(expression);
      if (OPERATORS[value.operator]) return args.join(` ${OPERATORS[value.operator]} `);
      return `${value.operator}(${args.join(', ')})`;
    }
    case 'parameter': return value.id;
    case 'binding': return value.ref;
    case 'term': return term(value.term);
    case 'count': return `nombre de ${selector(value.selector)}`;
    case 'unknown': return `? (${value.reason})`;
    default: return '…';
  }
}

export function area(value) {
  if (!value) return '';
  const sizes = [['radius_m', 'rayon'], ['diameter_m', 'diamètre'], ['length_m', 'longueur'], ['width_m', 'largeur'], ['side_m', 'côté'], ['range_m', 'portée']]
    .filter(([key]) => value[key]).map(([key, name]) => `${name} ${expression(value[key])} m`);
  return [SHAPES[value.shape] ?? value.shape, sizes.join(', ')].filter(Boolean).join(' ');
}

export function selector(value) {
  if (!value) return '';
  if (value.kind === 'area') {
    const who = [value.entity_kind === 'creature' ? 'créatures' : value.entity_kind ?? 'cibles', RELATIONS[value.relation] ?? ''].filter(Boolean).join(' ');
    return `${who} dans ${area(value.area)}`;
  }
  const base = SELECTORS[value.kind] ?? value.kind;
  const extra = [value.relation && RELATIONS[value.relation] ? `(${RELATIONS[value.relation]})` : '', value.max_targets ? `jusqu’à ${expression(value.max_targets)}` : ''].filter(Boolean).join(' ');
  return [base, extra].filter(Boolean).join(' ');
}

export function duration(value) {
  if (!value) return '';
  if (value.kind === 'instant') return 'instantané';
  if (value.kind === 'fixed') {
    const amount = expression(value.amount);
    const unit = UNITS[value.unit] ?? value.unit ?? '';
    return `pendant ${amount} ${Number(amount) > 1 && /^(round|tour|jour|repos)$/.test(unit) ? `${unit}s` : unit}`.trim();
  }
  if (value.kind === 'until') return value.end_event ? `jusqu’à : ${label('event', value.end_event)}` : 'jusqu’à une fin non précisée';
  if (value.kind === 'maintained') return 'tant qu’elle est maintenue';
  if (value.kind === 'permanent') return 'permanent';
  return '';
}

function effect(node) {
  const parts = [label('operation', node.operation)];
  if (node.operation === 'damage') parts.push(`${expression(node.amount)}${node.damage_type?.kind === 'term' ? ` ${term(node.damage_type.term)}` : ''}`);
  else if (node.operation === 'apply' || node.operation === 'remove') parts.push(node.state?.term ? term(node.state.term) : node.state?.id ?? '');
  else if (node.operation === 'move') parts.push(`${MOVES[node.mode] ?? node.mode}${node.amount ? ` ${expression(node.amount)} m` : ''}`);
  else if (node.property) parts.push(`${label('property', node.property)}${node.amount ? ` ${expression(node.amount)}` : node.value ? ` = ${expression(node.value)}` : ''}`);
  else if (node.event) parts.push(label('event', node.event));
  if (node.rule_id) parts.push(`la règle « ${node.rule_id.replace(/_/g, ' ')} »${node.value ? ` (${expression(node.value)})` : ''}`);
  if (node.target) parts.push(`→ ${selector(node.target)}`);
  if (node.duration) parts.push(`(${duration(node.duration)})`);
  if (node.note) parts.push(`— ${node.note}`);
  return parts.filter(Boolean).join(' ');
}

/** Lignes { depth, text } du programme. */
export function programLines(node, depth = 0, out = []) {
  if (!node || typeof node !== 'object') return out;
  const push = text => out.push({ depth, text });
  switch (node.kind) {
    case 'effect': push(effect(node)); break;
    case 'sequence': case 'parallel': (node.steps ?? []).forEach(step => programLines(step, depth, out)); break;
    case 'for_each': push(`Pour chaque : ${selector(node.selector)}`); programLines(node.body, depth + 1, out); break;
    case 'check': {
      const check = node.check ?? {};
      const subject = check.skill ? term(check.skill) : check.attribute ? term(check.attribute) : '';
      push(`${CHECKS[check.kind] ?? 'Jet'}${subject ? ` ${of(subject)}` : ''}${check.dc ? ` (DC ${expression(check.dc)})` : ''}`);
      out.push({ depth: depth + 1, text: 'Réussite :' }); programLines(node.success, depth + 2, out);
      out.push({ depth: depth + 1, text: 'Échec :' }); programLines(node.failure, depth + 2, out);
      break;
    }
    case 'if': push('Si la condition est remplie :'); programLines(node.then, depth + 1, out); if (node.else) { push('Sinon :'); programLines(node.else, depth + 1, out); } break;
    case 'on': push(`Quand : ${label('event', node.event)} (${selector(node.subject)})`); programLines(node.body, depth + 1, out); break;
    case 'choice': push('Au choix :'); (node.options ?? []).forEach(option => programLines(option.body ?? option, depth + 1, out)); break;
    case 'loop': push(`Répéter ${expression(node.count)} fois :`); programLines(node.body, depth + 1, out); break;
    case 'scope': { const text = duration(node.lifetime) || 'pendant la durée'; push(`${text[0].toUpperCase()}${text.slice(1)} :`); programLines(node.body, depth + 1, out); break; }
    case 'let': programLines(node.body, depth, out); break;
    case 'noop': if (node.note) push(node.note); break;
    default: break;
  }
  return out;
}

/** En-tête : coût d'activation, déclencheur, concentration, familles. */
export function activationLine(ability) {
  const activation = ability?.activation ?? {};
  const costs = (activation.costs ?? []).map(cost => term(cost.action)).filter(Boolean).join(' + ');
  return [
    costs || (activation.mode === 'passive' ? 'Passif' : ''),
    activation.trigger && activation.trigger !== 'activation' ? `déclencheur : ${label('event', activation.trigger)}` : '',
    activation.concentration ? 'concentration' : '',
    (ability?.families ?? []).map(family => label('family', family)).join(', '),
  ].filter(Boolean).join(' · ');
}
