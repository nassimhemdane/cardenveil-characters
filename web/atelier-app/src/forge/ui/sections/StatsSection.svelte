<script>
  import { STATS } from '../../reference/index.js';
  import { integer, modifier } from '../../rules/derive.js';
  import { CREATION, diagnoseStats } from '../../rules/diagnose.js';
  import Tip from '../Tip.svelte';

  let { sheet, update, readonly = false } = $props();

  const report = $derived(diagnoseStats(sheet));
  const scores = $derived(Object.fromEntries(STATS.map(({ id }) => [id, integer(sheet.stats?.[id])])));
  const signed = value => (value > 0 ? `+${value}` : `${value}`);
  const issuesFor = id => report.issues.filter(issue => issue.stat === id && issue.severity !== 'info');

  function set(id, raw) {
    const value = integer(raw);
    if (value !== null) update(`stats.${id}`, value);
  }
  const step = (id, delta) => set(id, Math.max(0, (scores[id] ?? 0) + delta));
</script>

<div class="forge-stats">
  <Tip>Répartissez <strong>52 points</strong> entre Force, Agilité, Esprit et Social : chaque valeur doit être <strong>paire</strong>, entre 0 et 18. Le modificateur vaut ⌊(valeur − 10) ÷ 2⌋ : 14 donne +2, 8 donne −1. En dessous de 6, la caractéristique impose des malus permanents tirés au d6. <strong>Force</strong> : PV et armure. <strong>Agilité</strong> : mouvement, initiative, parade. <strong>Esprit</strong> : capacités connues, dégâts magiques. <strong>Social</strong> : échanges de cartes, interactions. Une caractéristique sacrifiée (≤ 6) définit souvent l'archétype autant qu'une caractéristique maximale.</Tip>
  <div class="forge-stat-grid">
    {#each STATS as item (item.id)}
      {@const score = scores[item.id]}
      <div class="forge-stat" data-stat={item.id} data-issue={issuesFor(item.id).length ? 'true' : undefined}>
        <span class="forge-stat-label">{item.label}</span>
        <div class="forge-stat-value">
          {#if !readonly}
            <button type="button" class="forge-step" aria-label={`Retirer 2 en ${item.label}`} disabled={score === null || score <= 0} onclick={() => step(item.id, -2)}>−</button>
          {/if}
          <input
            aria-label={item.label}
            type="number" inputmode="numeric" min="0" step="2"
            value={sheet.stats?.[item.id] ?? ''}
            oninput={event => set(item.id, event.currentTarget.value)}
            readonly={readonly}
          />
          {#if !readonly}
            <button type="button" class="forge-step" aria-label={`Ajouter 2 en ${item.label}`} disabled={score === null} onclick={() => step(item.id, 2)}>+</button>
          {/if}
        </div>
        <span class="forge-stat-mod" title="Modificateur : ⌊(valeur − 10) ÷ 2⌋">
          {#if score !== null}<span class="forge-calc-mark" aria-hidden="true">ƒ</span> Mod. {signed(modifier(score))}{/if}
        </span>
      </div>
    {/each}
  </div>

  <div class="forge-budget" data-state={report.remaining === 0 ? 'ok' : 'open'}>
    <div class="forge-budget-head">
      <span class="section-label">Répartition de création</span>
      <span class="forge-budget-total"><strong>{report.total}</strong> / {CREATION.budget} points</span>
    </div>
    <div class="forge-budget-bar" aria-hidden="true">
      {#each STATS as item (item.id)}
        {@const width = Math.max(0, scores[item.id] ?? 0) / Math.max(CREATION.budget, report.total) * 100}
        <span data-stat={item.id} style:width={`${width}%`}></span>
      {/each}
    </div>
    {#if report.issues.length}
      <ul class="forge-diagnostics">
        {#each report.issues as issue}
          <li data-severity={issue.severity}>{issue.message}</li>
        {/each}
      </ul>
    {/if}
  </div>
</div>
