<script>
  import { SECTIONS, STATS, SKILLS, findRace } from '../../reference/index.js';
  import { integer, modifier, readPath } from '../../rules/derive.js';
  import { checklist, deviations } from '../../rules/summary.js';
  import Tip from '../Tip.svelte';

  let { sheet, record, actions, readonly = false } = $props();

  const items = $derived(checklist(sheet));
  const issues = $derived(deviations(sheet));
  const done = $derived(items.filter(item => item.done).length);
  const race = $derived(findRace(sheet.identity?.race));
  const trained = $derived(SKILLS.filter(skill => sheet.skills?.[skill.id]?.trained === true));
  const sectionLabel = id => SECTIONS.find(section => section.id === id)?.label ?? id;
  const signed = value => (value >= 0 ? `+${value}` : `${value}`);
  const KEY_VALUES = [['derived.pvMax', 'PV max'], ['derived.mouvement', 'Mouvement'], ['derived.initiative', 'Initiative'], ['derived.perceptionPassive', 'Perception passive'], ['defense.parade', 'Parade'], ['defense.armure', 'Armure']];
  const shown = value => value !== undefined && value !== null && String(value).trim() !== '';

  const jump = id => document.getElementById(`section-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
</script>

<div class="forge-summary">
  <Tip>Relisez la fiche, synchronisez les calculs, puis <strong>exportez</strong> le JSON (lisible par l'Atelier et les pages du site) ou <strong>validez</strong> le personnage. La validation est votre décision : les écarts listés sont indicatifs.</Tip>
  <div class="forge-summary-sheet">
    <p class="forge-summary-title">
      <strong>{sheet.identity?.nom?.trim() || 'Sans nom'}</strong>
      {#if shown(sheet.identity?.race)}<span>{race?.label ?? sheet.identity.race}</span>{/if}
      {#if shown(sheet.identity?.niveau)}<span>Niveau {sheet.identity.niveau}</span>{/if}
    </p>
    <div class="forge-summary-stats">
      {#each STATS as stat}
        {@const score = integer(sheet.stats?.[stat.id])}
        <span data-stat={stat.id}><small>{stat.short}</small>{score ?? '—'}{#if score !== null}{' '}<em>({signed(modifier(score))})</em>{/if}</span>
      {/each}
    </div>
    <dl class="forge-summary-values">
      {#each KEY_VALUES as [path, label]}
        {#if shown(readPath(sheet, path))}<div><dt>{label}</dt><dd>{readPath(sheet, path)}</dd></div>{/if}
      {/each}
    </dl>
    {#if trained.length}<p><span class="forge-field-label">Maîtrises</span> {trained.map(skill => skill.label).join(', ')}</p>{/if}
    {#if shown(sheet.totem?.nom)}<p><span class="forge-field-label">Totem</span> {sheet.totem.nom}</p>{/if}
    {#if sheet.capacities?.length}<p><span class="forge-field-label">Capacités</span> {sheet.capacities.map(capacity => capacity.name || 'Sans nom').join(', ')}</p>{/if}
  </div>

  <div class="forge-summary-check">
    <p class="section-label">À compléter <span class="forge-count">{done} / {items.length}</span></p>
    <ul class="forge-checklist">
      {#each items as item (item.id)}
        <li data-done={item.done ? 'true' : 'false'}>
          <span class="forge-check-mark" aria-hidden="true">{item.done ? '✓' : '○'}</span>
          <button type="button" class="forge-link" onclick={() => jump(item.section)}>{item.label}</button>
          {#if item.detail}<span class="forge-optional">{item.detail}</span>{/if}
        </li>
      {/each}
    </ul>

    {#if issues.length}
      <p class="section-label forge-subtitle">Écarts aux règles de création</p>
      <ul class="forge-diagnostics">
        {#each issues as issue}
          <li data-severity={issue.severity}><button type="button" class="forge-link" onclick={() => jump(issue.section)}>{sectionLabel(issue.section)}</button> — {issue.message}</li>
        {/each}
      </ul>
    {/if}
    <p class="forge-group-note">Ces points sont indicatifs : la validation reste votre décision, par exemple pour un personnage de campagne.</p>

    <div class="forge-summary-actions">
      <span class="forge-optional">{readonly ? 'Personnage validé' : 'Brouillon enregistré automatiquement dans ce navigateur'}</span>
      <button type="button" class="button" onclick={() => actions.exportSheet(record.id)}>Exporter en JSON</button>
      {#if !readonly}<button type="button" class="button primary" onclick={() => actions.validate(record.id)}>Valider le personnage</button>{/if}
    </div>
  </div>
</div>
