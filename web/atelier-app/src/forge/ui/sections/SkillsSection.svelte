<script>
  import { statLabel } from '../../reference/index.js';
  import { derive, integer, modifier } from '../../rules/derive.js';
  import { canTrain, skillReport } from '../../rules/skills.js';
  import Tip from '../Tip.svelte';

  let { sheet, updateMany, readonly = false } = $props();

  const report = $derived(skillReport(sheet));
  const entries = $derived(Object.fromEntries(derive(sheet).filter(entry => entry.rule.group === 'skills').map(entry => [entry.rule.path.split('.')[1], entry])));
  const signed = value => (value === null || value === undefined ? '—' : value > 0 ? `+${value}` : `${value}`);

  function toggle(skill) {
    const trained = sheet.skills?.[skill.id]?.trained === true;
    if (!trained && !canTrain(sheet, skill.id, report).ok) return;
    const score = integer(sheet.stats?.[skill.stat]);
    const changes = [{ path: `skills.${skill.id}.trained`, value: !trained }];
    if (score !== null) changes.push({ path: `skills.${skill.id}.bonus`, value: modifier(score) * (trained ? 1 : 2) });
    updateMany(changes);
  }
</script>

<div class="forge-skills">
  <Tip>Vous maîtrisez <strong>4 compétences</strong> à la création. Le modificateur d'une compétence est celui de sa caractéristique, <strong>doublé</strong> si elle est maîtrisée. Une caractéristique ne peut pas avoir plus de maîtrises que son modificateur : avec un modificateur de 0, aucune. L'Humain (+2) et le Demi-Elfe (+1) peuvent dépasser ce plafond. Les bonus de la fiche suivent le calcul automatiquement.</Tip>
  <div class="forge-skills-head">
    <p class="forge-skills-count" data-state={report.remaining === 0 ? 'ok' : report.remaining < 0 ? 'over' : 'open'}>
      <strong>{report.trained}</strong> / {report.budget} maîtrises
      {#if report.extra}<span class="forge-optional">dont {report.extra} de la race ({report.race.label}), qui peuvent dépasser le plafond</span>{/if}
    </p>
  </div>

  <div class="forge-skill-groups">
    {#each report.groups as group (group.stat)}
      <section class="forge-skill-group" data-stat={group.stat} aria-label={statLabel(group.stat)}>
        <header>
          <h3>{statLabel(group.stat)}</h3>
          <span class="forge-skill-cap" data-over={group.overflow > 0 ? 'true' : undefined}>
            {#if group.cap === null}—{:else}{group.trained} / {group.cap}{/if}
          </span>
        </header>
        <ul>
          {#each group.skills as skill (skill.id)}
            {@const trained = sheet.skills?.[skill.id]?.trained === true}
            {@const availability = canTrain(sheet, skill.id, report)}
            {@const entry = entries[skill.id]}
            <li>
              <button
                type="button"
                class="forge-skill"
                aria-pressed={trained}
                aria-disabled={readonly || (!trained && !availability.ok) ? 'true' : undefined}
                data-state={trained ? 'active' : availability.ok ? 'inactive' : 'unavailable'}
                title={[skill.description, skill.combat && `Combat : ${skill.combat}`, !trained && availability.reason].filter(Boolean).join('\n')}
                onclick={() => !readonly && toggle(skill)}
              >
                <span class="forge-mastery" aria-hidden="true"></span>
                <span class="forge-skill-name">{skill.label}</span>
                <span class="forge-skill-mod" title={`${entry?.rule.formula ?? ''}${entry && entry.status !== 'match' ? ` — fiche : ${entry.stored === '' ? 'vide' : entry.stored}` : ''}`}>{signed(entry?.computed)}</span>
              </button>
              {#if trained && entry?.status === 'differs'}
                <span class="forge-skill-stored" title="Bonus enregistré dans la fiche, différent du calcul">⚠ fiche {signed(integer(entry.stored) ?? entry.stored)}</span>
              {/if}
            </li>
          {/each}
        </ul>
        {#if !readonly && report.trained < report.budget}
          {@const blocked = group.skills.filter(skill => sheet.skills?.[skill.id]?.trained !== true).map(skill => canTrain(sheet, skill.id, report)).find(result => !result.ok)}
          {#if blocked}<p class="forge-skill-reason">{blocked.reason}</p>{/if}
        {/if}
      </section>
    {/each}
  </div>

  {#if report.issues.length}
    <ul class="forge-diagnostics">{#each report.issues as issue}<li data-severity={issue.severity}>{issue.message}</li>{/each}</ul>
  {/if}
  {#if sheet.skills?.nature}
    <p class="forge-group-note">Cette fiche contient aussi l'ancienne clé « nature » ({sheet.skills.nature.trained ? 'maîtrisée' : 'non maîtrisée'}) : elle est conservée telle quelle. Les règles actuelles la regroupent dans Nature-Survie.</p>
  {/if}
</div>
