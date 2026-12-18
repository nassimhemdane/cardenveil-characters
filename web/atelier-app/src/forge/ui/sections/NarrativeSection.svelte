<script>
  import { ASPECTS, STATS } from '../../reference/index.js';
  import { ASPECT_LIMIT, aspectReport, canWriteAspect } from '../../rules/narrative.js';
  import Field from '../Field.svelte';
  import Tip from '../Tip.svelte';

  let { sheet, update, readonly = false } = $props();
  const report = $derived(aspectReport(sheet));
</script>

<div class="forge-narrative">
  <Tip>Le <strong>Background</strong> dit d'où vient le personnage, le <strong>Goal</strong> ce qu'il veut accomplir. Choisissez ensuite <strong>4 aspects parmi 8</strong> : ils ne donnent pas de bonus fixes, mais le MJ s'en sert pour accorder un avantage quand la situation s'y prête. Restez cohérent avec les caractéristiques : une caractéristique faible donne un aspect instable ou fragile.</Tip>
  <div class="forge-grid forge-grid-2">
    <Field {sheet} {update} path="narrative.background" label="Background" hint="passé, métier, origine" multiline rows={3} {readonly} />
    <Field {sheet} {update} path="narrative.objectif" label="Goal" hint="objectif, motivation" multiline rows={3} {readonly} />
  </div>

  <div class="forge-capacities-head">
    <p class="section-label">Aspects <span class="forge-count">{report.count} / {ASPECT_LIMIT}</span></p>
  </div>
  {#if report.issues.length}
    <ul class="forge-diagnostics">{#each report.issues as issue}<li data-severity={issue.severity}>{issue.message}</li>{/each}</ul>
  {/if}
  <div class="forge-aspect-grid">
    {#each STATS as stat (stat.id)}
      <section class="forge-aspect-group" data-stat={stat.id} aria-label={stat.label}>
        <h3>{stat.label}</h3>
        {#each ASPECTS.filter(aspect => aspect.stat === stat.id) as aspect (aspect.id)}
          {@const availability = canWriteAspect(sheet, aspect.id, report)}
          {@const chosen = report.chosen.includes(aspect.id)}
          <div class="forge-aspect" data-state={chosen ? 'active' : availability.ok ? 'inactive' : 'unavailable'}>
            <Field {sheet} {update} path={`narrative.${aspect.id}`} label={aspect.label} multiline rows={2}
              placeholder={`« ${aspect.example} »`} title={availability.ok ? aspect.description : availability.reason}
              help={availability.ok ? aspect.description : availability.reason}
              readonly={readonly} disabled={!readonly && !availability.ok} />
          </div>
        {/each}
      </section>
    {/each}
  </div>
</div>
