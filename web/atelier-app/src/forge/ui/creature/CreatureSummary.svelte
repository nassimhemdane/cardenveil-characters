<script>
  import { STATS } from '../../reference/index.js';
  import { CAPACITY_CODES, TIER_RULES } from '../../model/npc.js';
  import { integer, modifier } from '../../rules/numbers.js';
  import { actionEconomy } from '../../rules/distribution.js';
  import Tip from '../Tip.svelte';

  let { npc, record, actions, checks = [], diagnostics = [], readonly = false } = $props();
  const done = $derived(checks.filter(item => item.done).length);
  const tier = $derived(TIER_RULES[npc.identity?.tier]);
  const signed = value => (value >= 0 ? `+${value}` : `${value}`);
  const shown = value => value !== undefined && value !== null && String(value).trim() !== '';
  const SECTIONS = { identite: 'Identité', caracteristiques: 'Caractéristiques', profil: 'Profil de combat', defenses: 'Défenses', armes: 'Armes', traits: 'Traits', capacites: 'Capacités', synthese: 'Synthèse' };
  const jump = id => document.getElementById(`section-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const codeClass = code => (code?.startsWith('R') ? 'code-r' : code?.startsWith('N') ? 'code-n' : 'code-at');
  /** Économie d'action : 1 avec A + BA + R, +1 par Action, +0,5 par Bonus Action ou Réaction en plus, +1 avec actions et réactions légendaires. */
  const economy = $derived.by(() => {
    const [actionCount, bonusActions, reactions] = ['actions', 'bonusActions', 'reactions'].map(key => integer(npc.resources?.[key]));
    return [actionCount, bonusActions, reactions].includes(null) ? '—' : String(actionEconomy({ actions: actionCount, bonusActions, reactions }) + (npc.resources.legendaryActions && npc.resources.legendaryReactions ? 1 : 0)).replace('.', ',');
  });
  const capacityCosts = $derived((npc.capacities ?? []).reduce((sum, capacity) => sum + (CAPACITY_CODES[capacity.code]?.cost ?? 0), 0));
</script>

<div class="forge-summary">
  <Tip>Relisez la fiche avec l'œil du tracker : les avertissements ci-dessous sont ceux qu'il afficherait à l'import. Un encounter difficile vise 1,5 × l'économie d'action des joueurs, 60 % de leurs PV en dégâts par round, et des PV effectifs abattus à 80 % en trois tours ; chaque contrôle dur vaut 1 action perdue par cible (0,5 pour un soft CC, 0,25 pour un malus léger) à compenser en actions, dégâts ou PV. Puis <strong>exportez</strong> le JSON (lisible par le bestiaire et le tracker Initiative) ou <strong>validez</strong>.</Tip>
  <div class="forge-summary-sheet">
    <p class="forge-summary-title"><strong>{npc.identity?.nom?.trim() || 'Sans nom'}</strong>{#if tier}<span class="chip rank-{npc.identity.tier}">T{npc.identity.tier} {tier.name}</span>{/if}{#if shown(npc.identity?.niveau)}<span>Niveau {npc.identity.niveau}</span>{/if}{#if shown(npc.identity?.typeCreature)}<span>{npc.identity.typeCreature}</span>{/if}</p>
    <div class="forge-summary-stats">
      {#each STATS as stat}{@const score = integer(npc.stats?.[stat.id])}<span data-stat={stat.id}><small>{stat.short}</small>{score ?? '—'}{#if score !== null}{' '}<em>({signed(modifier(score))})</em>{/if}</span>{/each}
    </div>
    <dl class="forge-summary-values">
      {#each [['derived.pvMax', 'PV max'], ['defense.armure', 'Armure'], ['derived.initiative', 'Initiative'], ['derived.mouvement', 'Mouvement'], ['derived.zoneControle', 'Zone'], ['passives.pioche', 'Pioche'], ['legendaryBreaks.nombre', 'Ruptures']] as [path, label]}
        {@const value = path.split('.').reduce((node, key) => node?.[key], npc)}
        {#if shown(value)}<div><dt>{label}</dt><dd>{value}</dd></div>{/if}
      {/each}
      <div><dt>A · BA · R</dt><dd>{npc.resources?.actions ?? '—'} · {npc.resources?.bonusActions ?? '—'} · {npc.resources?.reactions ?? '—'}</dd></div>
      <div><dt>Économie d'action</dt><dd>{economy}</dd></div>
    </dl>
    {#if (npc.weapons ?? []).length}<p><span class="forge-field-label">Armes</span> {npc.weapons.map(weapon => `${weapon.nom} d${weapon.de}${weapon.bonusDegats ? ` +${weapon.bonusDegats}` : ''}`).join(', ')}</p>{/if}
    {#if (npc.capacities ?? []).length}
      <p class="forge-field-label">Capacités <span class="forge-optional">coûts cumulés {capacityCosts}</span></p>
      <ul class="forge-summary-caps">{#each npc.capacities as capacity}<li><span class="code-badge {codeClass(capacity.code)}">{capacity.code ?? '—'}</span> {capacity.name || 'Sans nom'} <span class="forge-optional">{capacity.usage}</span></li>{/each}</ul>
    {/if}
  </div>

  <div class="forge-summary-check">
    <p class="section-label">À compléter <span class="forge-count">{done} / {checks.length}</span></p>
    <ul class="forge-checklist">
      {#each checks as item (item.id)}
        <li data-done={item.done ? 'true' : 'false'}><span class="forge-check-mark" aria-hidden="true">{item.done ? '✓' : '○'}</span><button type="button" class="forge-link" onclick={() => jump(item.section)}>{item.label}</button>{#if item.detail}<span class="forge-optional">{item.detail}</span>{/if}</li>
      {/each}
    </ul>
    {#if diagnostics.length}
      <p class="section-label forge-subtitle">Avertissements du tracker et des règles</p>
      <ul class="forge-diagnostics">{#each diagnostics as issue}<li data-severity={issue.severity}><button type="button" class="forge-link" onclick={() => jump(issue.section)}>{SECTIONS[issue.section] ?? issue.section}</button> — {issue.message}</li>{/each}</ul>
    {/if}
    <p class="forge-group-note">Ces points sont indicatifs : le tracker conserve toujours les valeurs explicites.</p>
    <div class="forge-summary-actions">
      <span class="forge-optional">{readonly ? 'Créature validée' : 'Brouillon enregistré automatiquement dans ce navigateur'}</span>
      <button type="button" class="button" onclick={() => actions.exportSheet(record.id)}>Exporter en JSON</button>
      {#if !readonly}<button type="button" class="button primary" onclick={() => actions.validate(record.id)}>Valider la créature</button>{/if}
    </div>
  </div>
</div>
