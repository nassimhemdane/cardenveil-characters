<script>
  import { blankNpcItem } from '../../model/npc.js';
  import { CREATURE_BANK, tierOf } from '../../rules/npc.js';
  import Field from '../Field.svelte';
  import TagList from '../TagList.svelte';
  import Tip from '../Tip.svelte';

  let { npc, update, schema, confirm, readonly = false } = $props();
  const traits = $derived(npc.passives?.traits ?? []);
  const phases = $derived(npc.phases ?? []);
  const vocab = CREATURE_BANK.vocabulary;
  const tier = $derived(tierOf(npc));
  const snap = value => $state.snapshot(value) ?? [];
  async function removeAt(path, list, index, label) {
    if (!(await confirm({ title: `Retirer ${label}`, message: 'Cet élément sera retiré de la fiche.', confirmLabel: 'Retirer', danger: true }))) return;
    update(path, snap(list).filter((_, position) => position !== index));
  }
</script>

<div class="forge-traits">
  <Tip>Les <strong>traits</strong> sont les propriétés passives : seuils, régénération, nature de la créature. Les <strong>modes de déplacement</strong> et les <strong>sens</strong> se notent avec leur portée (« Vol : 12 m »). La <strong>directive</strong> dit au MJ comment la créature se bat : priorités de ciblage et condition de défaite ou de fuite. Les <strong>phases</strong> (Majeur, Boss) débloquent ou désactivent des capacités à un seuil de PV. Un <strong>Totem</strong> n'est accessible qu'à partir du T4.</Tip>
  <div class="forge-two-columns">
    <div>
      <p class="section-label forge-subtitle">Traits passifs</p>
      <ul class="forge-editable-list">
        {#each traits as _, index}
          <li class="forge-feat">
            <div class="forge-feat-fields">
              <Field sheet={npc} {update} {schema} path={`passives.traits.${index}.nom`} placeholder="Nom du trait" compact {readonly} />
              <Field sheet={npc} {update} {schema} path={`passives.traits.${index}.description`} multiline rows={2} placeholder="Effet" {readonly} />
            </div>
            {#if !readonly}<button type="button" class="forge-action forge-action-danger" aria-label="Retirer ce trait" onclick={() => removeAt('passives.traits', traits, index, 'ce trait')}>×</button>{/if}
          </li>
        {/each}
      </ul>
      {#if !readonly}<button type="button" class="forge-action" onclick={() => update('passives.traits', [...snap(traits), blankNpcItem('traits')])}>+ Trait</button>{/if}
    </div>
    <div class="forge-grid">
      <TagList sheet={npc} {update} path="passives.modesDeplacement" label="Déplacements" suggestions={vocab.movement.map(mode => `${mode} : 9 m`)} placeholder="Vol : 12 m" {readonly} />
      <TagList sheet={npc} {update} path="passives.sens" label="Sens" suggestions={vocab.senses.map(sense => `${sense} 18 m`)} placeholder="Vision dans le noir 18 m" {readonly} />
      <TagList sheet={npc} {update} path="passives.effetsRegionaux" label="Effets régionaux" placeholder="Brume, tremblements…" {readonly} />
    </div>
  </div>

  <p class="section-label forge-subtitle">Directive de combat</p>
  <div class="forge-grid forge-grid-2">
    <Field sheet={npc} {update} {schema} path="directive.description" label="Comportement" multiline rows={2} placeholder="Charge la cible la plus proche, protège son maître, fuit sous 20 % des PV…" {readonly} />
    <div class="forge-grid">
      <TagList sheet={npc} {update} path="directive.prioritesCiblage" label="Priorités de ciblage" placeholder="Soigneur, cible isolée…" {readonly} />
      <Field sheet={npc} {update} {schema} path="directive.conditionsDefaite" label="Défaite ou fuite" compact placeholder="Fuit à 20 % des PV" {readonly} />
    </div>
  </div>

  {#if (tier?.breaks ?? 0) >= 2 || phases.length}
    <p class="section-label forge-subtitle">Phases</p>
    <ul class="forge-editable-list">
      {#each phases as _, index}
        <li class="forge-feat">
          <div class="forge-grid forge-grid-compact">
            <Field sheet={npc} {update} {schema} path={`phases.${index}.nom`} label="Nom" compact {readonly} />
            <Field sheet={npc} {update} {schema} path={`phases.${index}.declencheur`} label="Déclencheur" compact placeholder="50 % des PV" {readonly} />
            <Field sheet={npc} {update} {schema} path={`phases.${index}.description`} label="Effet" wide multiline rows={2} {readonly} />
          </div>
          {#if !readonly}<button type="button" class="forge-action forge-action-danger" aria-label="Retirer cette phase" onclick={() => removeAt('phases', phases, index, 'cette phase')}>×</button>{/if}
        </li>
      {/each}
    </ul>
    {#if !readonly}<button type="button" class="forge-action" onclick={() => update('phases', [...snap(phases), blankNpcItem('phases')])}>+ Phase</button>{/if}
  {/if}

  {#if (npc.identity?.tier ?? 0) >= 4 || npc.totem}
    <p class="section-label forge-subtitle">Totem</p>
    {#if npc.totem && typeof npc.totem === 'object'}
      <div class="forge-grid forge-grid-2">
        <Field sheet={npc} {update} {schema} path="totem.nom" label="Nom" compact {readonly} />
        <Field sheet={npc} {update} {schema} path="totem.description" label="Fonctionnement" multiline rows={2} {readonly} />
      </div>
      {#if !readonly}<button type="button" class="forge-action forge-action-danger" onclick={() => update('totem', null)}>Retirer le Totem</button>{/if}
    {:else if !readonly}
      <button type="button" class="forge-action" onclick={() => update('totem', { nom: '', description: '' })}>+ Totem</button>
    {/if}
  {/if}
</div>
