<script>
  import { RACES, findRace } from '../../reference/index.js';
  import { intOrText } from '../../model/sheet.js';
  import { readPortrait } from '../../model/portrait.js';
  import Field from '../Field.svelte';
  import Portrait from '../Portrait.svelte';
  import Tip from '../Tip.svelte';

  let { sheet, update, pickRace, readonly = false } = $props();
  let portraitInput = $state();
  let portraitError = $state('');
  const race = $derived(findRace(sheet.identity?.race));

  async function choosePortrait(event) {
    const [file] = event.currentTarget.files ?? [];
    event.currentTarget.value = '';
    if (!file) return;
    portraitError = '';
    try { update('portrait', await readPortrait(file)); } catch (error) { portraitError = error.message; }
  }
</script>

<div class="forge-identity">
  <Tip>Donnez d'abord un <strong>nom</strong>, une <strong>race</strong> et un <strong>alignement</strong>. Le niveau n'intervient qu'en Campagne : laissez 1 en Aventure. La description est libre et facultative.</Tip>
  <div class="forge-identity-body">
    <div class="forge-identity-portrait">
      <Portrait src={sheet.portrait} name={sheet.identity?.nom} size="lg" />
      {#if !readonly}
        <div class="forge-identity-portrait-actions">
          <button type="button" class="forge-action" onclick={() => portraitInput.click()}>{sheet.portrait ? 'Changer' : 'Portrait…'}</button>
          {#if sheet.portrait}<button type="button" class="forge-action" onclick={() => update('portrait', '')}>Retirer</button>{/if}
        </div>
        <input bind:this={portraitInput} type="file" accept="image/*" hidden onchange={choosePortrait} />
      {/if}
      {#if portraitError}<p class="forge-field-error" role="alert">{portraitError}</p>{/if}
    </div>

    <div class="forge-identity-fields">
      <div class="forge-grid forge-grid-identity">
        <Field {sheet} {update} path="identity.nom" label="Nom" wide placeholder="Nom du personnage" {readonly} />
        <div class="forge-field forge-race-field">
          <span class="forge-field-label">Race</span>
          <div class="forge-race-input">
            <input value={sheet.identity?.race ?? ''} oninput={event => update('identity.race', event.currentTarget.value)} list="forge-races" readonly={readonly} autocomplete="off" />
            {#if !readonly}<button type="button" class="button" onclick={() => pickRace?.()}>Choisir…</button>{/if}
          </div>
          {#if race?.image}<img class="forge-race-mini" src={race.image} alt="" />{/if}
        </div>
        <label class="forge-field">
          <span class="forge-field-label">Niveau</span>
          <input value={sheet.identity?.niveau ?? ''} inputmode="numeric" oninput={event => update('identity.niveau', intOrText(event.currentTarget.value))} readonly={readonly} />
        </label>
        <Field {sheet} {update} path="identity.alignement" label="Alignement" {readonly} help="Loyal, neutre ou chaotique ; bon, neutre ou mauvais." />
        <Field {sheet} {update} path="identity.joueur" label="Joueur" {readonly} />
      </div>
      <div class="forge-grid forge-grid-compact">
        <Field {sheet} {update} path="identity.age" label="Âge" compact {readonly} />
        <Field {sheet} {update} path="identity.taille" label="Taille" compact {readonly} />
        <Field {sheet} {update} path="identity.poids" label="Poids" compact {readonly} />
        <Field {sheet} {update} path="identity.yeux" label="Yeux" compact {readonly} />
        <Field {sheet} {update} path="identity.peau" label="Peau" compact {readonly} />
        <Field {sheet} {update} path="identity.cheveux" label="Cheveux" compact {readonly} />
      </div>
      <Field {sheet} {update} path="notes" label="Description" hint="facultatif" multiline rows={2} {readonly} placeholder="Allure, attitude, ce qui le distingue…" />
    </div>
  </div>
</div>

<datalist id="forge-races">{#each RACES as item}<option value={item.label}></option>{/each}</datalist>
