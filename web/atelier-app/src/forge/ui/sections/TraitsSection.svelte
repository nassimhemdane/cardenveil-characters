<script>
  import { PENALTIES, RACE_MECHANICS, STATS, matchRace } from '../../reference/index.js';
  import { blankItem } from '../../model/sheet.js';
  import { integer, racialCalculations } from '../../rules/derive.js';
  import { malusCount } from '../../rules/diagnose.js';
  import Field from '../Field.svelte';
  import Tip from '../Tip.svelte';

  let { sheet, update, updateMany, confirm, pickRace, readonly = false } = $props();

  const match = $derived(matchRace(sheet.identity?.race));
  const race = $derived(match?.race ?? null);
  const mechanics = $derived(race ? RACE_MECHANICS[race.id] ?? {} : {});
  const racial = $derived(racialCalculations(sheet));
  const bonuses = $derived(mechanics.bonuses ?? []);
  const traits = $derived(sheet.narrative?.traitsSpeciaux ?? []);
  const feats = $derived(sheet.feats ?? []);
  const penalties = $derived(STATS.map(stat => ({ stat, count: malusCount(integer(sheet.stats?.[stat.id]) ?? 10) })).filter(item => item.count > 0));
  let lastRacial = $state(null);
  $effect(() => { race?.id; lastRacial = null; });

  const snapshot = value => $state.snapshot(value) ?? [];
  const filled = value => String(value ?? '').trim() !== '';

  function applyRacial() {
    lastRacial = racial.map(change => ({ path: change.path, value: change.from ?? '' }));
    updateMany(racial.map(({ path, value }) => ({ path, value })));
  }
  function undoRacial() { updateMany(lastRacial); lastRacial = null; }
  async function removeAt(path, list, index, label) {
    const item = list[index];
    const hasContent = typeof item === 'string' ? filled(item) : Object.values(item ?? {}).some(filled);
    if (hasContent && !(await confirm({ title: `Retirer ${label}`, message: 'Cet élément sera retiré de la fiche.', confirmLabel: 'Retirer', danger: true }))) return;
    update(path, snapshot(list).filter((_, position) => position !== index));
  }
</script>

<div class="forge-traits">
  <Tip>La race apporte des <strong>traits permanents</strong>, lus directement dans les règles. Certains sont chiffrés (PV du Nain, tokens de Social de l'Humain, maîtrises en plus) : le bouton « Appliquer les bonus raciaux » les écrit dans la fiche. Les <strong>traits spéciaux</strong> sont du texte libre : passifs négociés avec le MJ, malus tirés, particularités. Les <strong>feats</strong> sont des passifs uniques.</Tip>

  <div class="forge-race-card">
    <span class="forge-race-portrait">{#if race?.image}<img src={race.image} alt="" />{/if}</span>
    <div class="forge-race-main">
      {#if race}
        <p class="forge-race-title"><strong>{race.label}</strong>{#if !match.exact}<span class="forge-optional">reconnue d'après « {sheet.identity.race} »</span>{/if}</p>
      {:else if filled(sheet.identity?.race)}
        <p class="forge-race-title"><strong>{sheet.identity.race}</strong><span class="forge-optional">ne correspond à aucune race des règles</span></p>
      {:else}
        <p class="forge-race-title"><span class="forge-unnamed">Aucune race</span></p>
      {/if}
      {#if mechanics.defenses?.length}
        <div class="forge-chips">{#each mechanics.defenses as defense}<span class="chip">{defense.kind} : {defense.damage}</span>{/each}</div>
      {/if}
      {#if !readonly}<button type="button" class="forge-action" onclick={() => pickRace?.()}>{race ? 'Changer de race' : 'Choisir une race'}</button>{/if}
    </div>
    {#if race && (bonuses.length || mechanics.extraSkills)}
      <div class="forge-racial">
        <p class="section-label">Bonus chiffrés</p>
        <ul>
          {#each bonuses as bonus}
            {@const pending = racial.find(change => change.path === bonus.path)}
            <li><strong>{bonus.label}</strong> {bonus.effect}{#if pending}<span class="forge-optional">{pending.from === '' ? 'vide' : pending.from} → {pending.value}</span>{:else}<span class="forge-derived-ok">✓</span>{/if}</li>
          {/each}
          {#if mechanics.extraSkills}<li><strong>Maîtrises</strong> +{mechanics.extraSkills}, au-delà du plafond <span class="forge-optional">section Compétences</span></li>{/if}
        </ul>
        {#if !readonly && racial.length}<button type="button" class="button" onclick={applyRacial}>Appliquer les bonus raciaux ({racial.length})</button>{/if}
        {#if lastRacial}<button type="button" class="forge-action" onclick={undoRacial}>Annuler</button>{/if}
      </div>
    {/if}
  </div>

  {#if race}
    <ul class="forge-trait-list">
      {#each race.traits as trait}
        <li>{#if trait.title}<strong>{trait.title}.</strong>{' '}{/if}{trait.text}</li>
      {/each}
    </ul>
    {#each mechanics.notes ?? [] as note}<p class="forge-group-note">{note}</p>{/each}
  {/if}

  <div class="forge-two-columns">
    <div>
      <p class="section-label forge-subtitle">Traits spéciaux</p>
      <ul class="forge-editable-list">
        {#each traits as _, index}
          <li>
            <Field {sheet} {update} path={`narrative.traitsSpeciaux.${index}`} multiline rows={2} {readonly} />
            {#if !readonly}<button type="button" class="forge-action forge-action-danger" aria-label="Retirer ce trait" onclick={() => removeAt('narrative.traitsSpeciaux', traits, index, 'ce trait')}>×</button>{/if}
          </li>
        {/each}
      </ul>
      {#if !readonly}<button type="button" class="forge-action" onclick={() => update('narrative.traitsSpeciaux', [...snapshot(traits), ''])}>+ Trait</button>{/if}
    </div>
    <div>
      <p class="section-label forge-subtitle">Feats</p>
      <ul class="forge-editable-list">
        {#each feats as _, index}
          <li class="forge-feat">
            <div class="forge-feat-fields">
              <Field {sheet} {update} path={`feats.${index}.title`} placeholder="Titre" compact {readonly} />
              <Field {sheet} {update} path={`feats.${index}.description`} multiline rows={2} placeholder="Effet" {readonly} />
            </div>
            {#if !readonly}<button type="button" class="forge-action forge-action-danger" aria-label="Retirer ce feat" onclick={() => removeAt('feats', feats, index, 'ce feat')}>×</button>{/if}
          </li>
        {/each}
      </ul>
      {#if !readonly}<button type="button" class="forge-action" onclick={() => update('feats', [...snapshot(feats), blankItem('feats')])}>+ Feat</button>{/if}
    </div>
  </div>

  {#if penalties.length}
    <p class="section-label forge-subtitle">Malus de caractéristiques</p>
    <p class="forge-group-note">À tirer au d6 dans la table de la caractéristique (relancer un doublon), puis à reporter dans les traits spéciaux.</p>
    {#each penalties as { stat, count }}
      <details class="forge-penalty" data-stat={stat.id}>
        <summary><strong>{stat.label}</strong> : {count} malus à tirer</summary>
        <ol>{#each PENALTIES[stat.id] ?? [] as penalty}<li><strong>{penalty.title}</strong>{#if penalty.details.length} — {penalty.details.join(' ')}{/if}</li>{/each}</ol>
      </details>
    {/each}
  {/if}
</div>
