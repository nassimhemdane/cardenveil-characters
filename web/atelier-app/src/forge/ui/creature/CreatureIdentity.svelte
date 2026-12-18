<script>
  import { SIZES, TIERS } from '../../model/npc.js';
  import { CREATURE_BANK } from '../../rules/npc.js';
  import { pictoDataUrl, pictoFromImage } from '../../reference/pictos.js';
  import { readPortrait } from '../../model/portrait.js';
  import Field from '../Field.svelte';
  import Tip from '../Tip.svelte';
  import PictoPicker from '../PictoPicker.svelte';
  import Portrait from '../Portrait.svelte';

  let { npc, update, schema, readonly = false } = $props();
  let picker = $state();
  let portraitInput = $state();
  let error = $state('');
  const types = CREATURE_BANK.vocabulary.types;

  async function choosePortrait(event) {
    const [file] = event.currentTarget.files ?? [];
    event.currentTarget.value = '';
    if (!file) return;
    error = '';
    try { update('portrait', await readPortrait(file, 384)); } catch (problem) { error = problem.message; }
  }
  function openPicto() {
    const current = pictoFromImage(npc.portrait);
    picker.open({ picto: current?.picto ?? null, color: current?.color ?? '#263a40' });
  }
</script>

<div class="forge-identity">
  <Tip>Le <strong>tier</strong> fixe le gabarit : Sbire (1 action, 10 partout), Mineur (action + réaction), Standard (action, bonus, réaction, 1 rupture, pioche 1–2), Majeur et Boss (ressources libres, 2–3 ruptures, pioche 2–5), Calamité (tout libre). Le <strong>niveau</strong> est le niveau de puissance ; le type et la taille sont descriptifs. Le portrait peut être une image ou un pictogramme.</Tip>
  <div class="forge-identity-body">
    <div class="forge-identity-portrait">
      <Portrait src={npc.portrait} name={npc.identity?.nom} size="lg" />
      {#if !readonly}
        <div class="forge-identity-portrait-actions">
          <button type="button" class="forge-action" onclick={openPicto}>Pictogramme…</button>
          <button type="button" class="forge-action" onclick={() => portraitInput.click()}>Image…</button>
          {#if npc.portrait}<button type="button" class="forge-action" onclick={() => update('portrait', null)}>Retirer</button>{/if}
        </div>
        <input bind:this={portraitInput} type="file" accept="image/*" hidden onchange={choosePortrait} />
      {/if}
      {#if error}<p class="forge-field-error" role="alert">{error}</p>{/if}
    </div>
    <div class="forge-identity-fields">
      <div class="forge-grid forge-grid-identity">
        <Field sheet={npc} {update} {schema} path="identity.nom" label="Nom" wide placeholder="Nom de la créature" {readonly} />
        <label class="forge-field">
          <span class="forge-field-label">Tier</span>
          <select value={npc.identity?.tier ?? ''} disabled={readonly} onchange={event => update('identity.tier', event.currentTarget.value ? Number(event.currentTarget.value) : null)}>
            <option value="">—</option>
            {#each TIERS as tier}<option value={tier.id} selected={npc.identity?.tier === tier.id}>T{tier.id} · {tier.name}</option>{/each}
          </select>
        </label>
        <Field sheet={npc} {update} {schema} path="identity.niveau" label="Niveau" compact {readonly} title="Niveau de puissance, indicatif. Médiane du bestiaire par tier : 2, 4, 7, 10, 15, 20." />
        <Field sheet={npc} {update} {schema} path="identity.typeCreature" label="Type" list="forge-creature-types" {readonly} placeholder="Humanoïde, Bête, Mort-vivant…" />
        <label class="forge-field">
          <span class="forge-field-label">Taille</span>
          <select value={npc.identity?.taille ?? 'M'} disabled={readonly} onchange={event => update('identity.taille', event.currentTarget.value)}>
            {#each SIZES as [id, label]}<option value={id} selected={(npc.identity?.taille ?? 'M') === id}>{label}</option>{/each}
          </select>
        </label>
      </div>
      <Field sheet={npc} {update} {schema} path="notes" label="Description" hint="facultatif" multiline rows={2} {readonly} placeholder="Apparence, comportement, ce qui la distingue…" />
    </div>
  </div>
</div>

<PictoPicker bind:this={picker} onpick={({ image }) => update('portrait', image)} />
<datalist id="forge-creature-types">{#each types as type}<option value={type}></option>{/each}</datalist>
