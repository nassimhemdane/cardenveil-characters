// Vérification d'une capacité formelle (ontologie V0.4, schéma universel, profil cardenveil), sans modèle de langage.
// Portage de Ontologies/cardenveil_ontology_v0.4/validate_v03.py : schéma JSON (sous-ensemble utilisé par
// ability.universal.schema.json) puis invariants sémantiques. Pas d'eval : utilisable dans Cloudflare.

const typeOf = value => (value === null ? 'null' : Array.isArray(value) ? 'array' : Number.isInteger(value) ? 'integer' : typeof value);
const matchesType = (value, type) => {
  const actual = typeOf(value);
  return [].concat(type).some(expected => expected === actual || (expected === 'number' && actual === 'integer'));
};
const DISCRIMINATORS = ['kind', 'operation', 'namespace'];

/** Erreurs de schéma : [{ path, message }]. */
export function schemaErrors(schema, value) {
  const definitions = schema.$defs ?? {};
  const resolve = node => (node?.$ref ? definitions[node.$ref.split('/').pop()] : node);

  // Une branche est visée si ses discriminants (kind, operation, namespace) correspondent à la donnée.
  function aims(rawBranch, data) {
    const branch = resolve(rawBranch);
    if (!branch || !data || typeof data !== 'object') return false;
    if (branch.oneOf) return branch.oneOf.some(item => aims(item, data));
    const properties = branch.properties ?? {};
    const keys = DISCRIMINATORS.filter(key => properties[key]?.const !== undefined);
    return keys.length > 0 && keys.every(key => data[key] === properties[key].const);
  }

  function check(rawNode, data, path, errors) {
    const node = resolve(rawNode);
    if (!node || typeof node !== 'object') return;
    if ('const' in node && data !== node.const) { errors.push({ path, message: `doit valoir ${JSON.stringify(node.const)}` }); return; }
    if (node.enum && !node.enum.includes(data)) { errors.push({ path, message: `valeur ${JSON.stringify(data)} hors vocabulaire` }); return; }
    if (node.type && !matchesType(data, node.type)) { errors.push({ path, message: `type ${typeOf(data)} au lieu de ${[].concat(node.type).join('|')}` }); return; }
    if (node.oneOf) {
      const results = node.oneOf.map(branch => { const branchErrors = []; check(branch, data, path, branchErrors); return branchErrors; });
      const valid = results.filter(result => !result.length).length;
      if (valid === 1) return;
      if (valid > 1) { errors.push({ path, message: 'correspond à plusieurs formes' }); return; }
      // Branche visée : celle dont les discriminants (kind, operation, namespace) correspondent.
      const target = node.oneOf.findIndex(branch => aims(branch, data));
      if (target >= 0) errors.push(...results[target]);
      else {
        const allowed = node.oneOf.map(branch => DISCRIMINATORS.map(key => resolve(branch)?.properties?.[key]?.const).filter(Boolean).join('/')).filter(Boolean);
        errors.push({ path, message: allowed.length ? `forme inconnue ; formes possibles : ${[...new Set(allowed)].join(', ')}` : 'ne correspond à aucune forme' });
      }
      return;
    }
    if (typeof data === 'string' && node.minLength && data.length < node.minLength) errors.push({ path, message: 'texte vide' });
    if (typeof data === 'number' && node.minimum !== undefined && data < node.minimum) errors.push({ path, message: `minimum ${node.minimum}` });
    if (Array.isArray(data)) {
      if (node.minItems && data.length < node.minItems) errors.push({ path, message: `au moins ${node.minItems} élément(s)` });
      if (node.items) data.forEach((item, index) => check(node.items, item, `${path}[${index}]`, errors));
    }
    if (data && typeof data === 'object' && !Array.isArray(data) && (node.properties || node.required || node.additionalProperties !== undefined)) {
      for (const key of node.required ?? []) if (!(key in data)) errors.push({ path, message: `champ obligatoire manquant : ${key}` });
      for (const [key, item] of Object.entries(data)) {
        if (node.properties?.[key]) check(node.properties[key], item, `${path}.${key}`, errors);
        else if (node.additionalProperties === false) errors.push({ path, message: `champ non prévu : ${key}` });
        else if (node.additionalProperties && typeof node.additionalProperties === 'object') check(node.additionalProperties, item, `${path}.${key}`, errors);
      }
    }
  }

  const errors = [];
  check(schema, value, '$', errors);
  return errors;
}

function* walk(value) {
  if (Array.isArray(value)) { for (const item of value) yield* walk(item); return; }
  if (value && typeof value === 'object') {
    yield value;
    for (const item of Object.values(value)) yield* walk(item);
  }
}

const NODE_KINDS = new Set(['effect', 'sequence', 'parallel', 'choice', 'if', 'on', 'for_each', 'loop', 'scope', 'let', 'check', 'noop']);
const constant = value => (value && typeof value === 'object' && value.kind === 'constant' ? value.value : undefined);

/** Invariants sémantiques de validate_v03.py (termes du profil, références, arité, dés…). */
export function semanticErrors(ability, { profileTerms, propertyTypes }) {
  const errors = [];
  const profile = ability.profile;
  const nodes = [...walk(ability)];
  const ids = nodes.filter(node => NODE_KINDS.has(node.kind) && 'id' in node).map(node => node.id);
  const parameters = (ability.parameters ?? []).map(parameter => parameter.id);
  const created = new Set(nodes.filter(node => node.operation === 'create').flatMap(node => [node.entity_id, node.bind].filter(Boolean)));
  if (new Set(ids).size !== ids.length) errors.push('identifiant de nœud en double');
  if (new Set(parameters).size !== parameters.length) errors.push('paramètre en double');
  if (ability.status === 'partial' && !(ability.unresolved ?? []).length) errors.push('statut partial sans clause non résolue');
  for (const node of nodes) {
    const keys = Object.keys(node);
    if (keys.length === 3 && ['profile', 'domain', 'id'].every(key => keys.includes(key))) {
      if (node.profile !== profile) errors.push(`terme d'un autre profil : ${node.id}`);
      else if (!profileTerms[node.domain]?.includes(node.id)) errors.push(`terme inconnu du profil ${profile} : ${node.domain}.${node.id}`);
    }
    if (node.kind === 'parameter' && 'id' in node && !('type' in node) && !parameters.includes(node.id)) errors.push(`paramètre non déclaré : ${node.id}`);
    if (node.kind === 'created' && !created.has(node.ref)) errors.push('entité créée inconnue');
    if ('effect_ref' in node && !ids.includes(node.effect_ref)) errors.push('référence d’effet inconnue');
    if ('scope_ref' in node && !ids.includes(node.scope_ref)) errors.push('référence de portée inconnue');
    if (node.kind === 'fixed' && !('amount' in node && 'unit' in node)) errors.push('durée fixe sans quantité ou unité');
    if (node.end_events && !('ends_on' in node)) errors.push('liste d’événements de fin sans politique ends_on');
    if (node.kind === 'calc' && Array.isArray(node.args)) {
      const arity = node.args.length;
      if ((['subtract', 'divide', 'mod'].includes(node.operator) && arity !== 2) || (['floor', 'ceil', 'abs'].includes(node.operator) && arity !== 1)) errors.push('arité de calcul invalide');
      if (['divide', 'mod'].includes(node.operator) && arity === 2 && constant(node.args[1]) === 0) errors.push('division par zéro');
    }
    if (node.kind === 'dice') {
      const count = constant(node.count);
      const sides = typeof node.sides === 'object' ? constant(node.sides) : node.sides;
      if (count !== undefined && !(Number.isInteger(count) && count >= 0)) errors.push('nombre de dés invalide');
      if (sides !== undefined && !(Number.isInteger(sides) && sides >= 2)) errors.push('faces de dé invalides');
    }
    for (const [key, domain] of [['attribute', 'attribute'], ['skill', 'skill'], ['opponent_skill', 'skill'], ['action', 'action'], ['rule_term', 'rule']]) {
      if (node[key] && typeof node[key] === 'object' && 'domain' in node[key] && node[key].domain !== domain) errors.push(`domaine incorrect pour ${key}`);
    }
    if (node.operation === 'damage' && node.damage_type?.kind === 'term' && node.damage_type.term?.domain !== 'damage') errors.push('type de dégâts hors du domaine damage');
    if (node.namespace === 'profile' && !['state', 'elemental_state'].includes(node.term?.domain)) errors.push('état hors des domaines state / elemental_state');
    if (['add', 'subtract', 'multiply', 'clamp', 'restore'].includes(node.operation) && propertyTypes[node.property] && propertyTypes[node.property] !== 'number') errors.push(`opération numérique sur une propriété non numérique : ${node.property}`);
    if (node.operation === 'override' && profile === 'cardenveil' && !profileTerms.rule?.includes(node.rule_id)) errors.push('dérogation à une règle Cardenveil non approuvée');
    if (node.operation === 'set' && node.property === 'attack.damage_type' && !(node.value?.kind === 'term' && node.value.term?.domain === 'damage')) errors.push('type de dégâts attribué sans terme de dégâts');
    if (node.operation === 'move' && !('amount' in node || 'destination' in node)) errors.push('déplacement sans distance ni destination');
    if (node.operation === 'clamp' && !('minimum' in node || 'maximum' in node)) errors.push('borne absente');
  }
  return [...new Set(errors)];
}

/** Champs fixés par le serveur, jamais par le modèle (même fonction que scripts/export_forge_ability.py). */
export function completeAbility(formal, identifier = 'capacite') {
  const unresolved = Array.isArray(formal?.unresolved) ? formal.unresolved.filter(item => typeof item === 'string' && item.trim()) : [];
  return {
    version: '0.3.0',
    id: `forge:${identifier}`,
    profile: 'cardenveil',
    source: { url: 'urn:cardenveil:forge', locator: 'texte libre', origin: 'cardenveil' },
    ...formal,
    unresolved,
    status: unresolved.length ? 'partial' : 'hypothetical',
  };
}

/** Toutes les erreurs (schéma puis sémantique), en texte lisible. */
export function abilityErrors(ability, data) {
  const structural = schemaErrors(data.schema, ability).map(error => `${error.path} : ${error.message}`);
  return structural.length ? structural : semanticErrors(ability, data);
}
