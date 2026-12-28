<script>
  // Champ générique lié à un chemin de la fiche. La valeur écrite prend le type exigé par le core
  // (texte, entier, entier ou texte) ; une saisie impossible (texte dans un champ entier) est signalée
  // et n'est pas enregistrée. `help` : explication affichée seulement en mode tutoriel.
  import { tick } from 'svelte';
  import { SHEET_SCHEMA, coerce, typeAt } from '../model/sheet.js';
  import { readPath } from '../rules/derive.js';
  import { prefs } from '../store/prefs.svelte.js';

  let {
    sheet, update, path, label, readonly = false, multiline = false, rows = 3,
    placeholder = '', list = undefined, wide = false, hint = '', help = '', compact = false, disabled = false, title = undefined, schema = SHEET_SCHEMA,
    lazy = false, // enregistre à la validation du champ, pour une valeur qu'un calcul réécrit
  } = $props();

  const value = $derived(readPath(sheet, path));
  const node = $derived(typeAt(path, schema));
  const numeric = $derived(['int', 'float'].includes(node?.type) || node?.of?.some(choice => choice.type === 'int' || choice.type === 'float'));
  let invalid = $state(false);

  function write(raw) {
    const next = coerce(path, raw, schema);
    invalid = next === undefined;
    if (!invalid) update(path, next);
  }
  async function commit(event) {
    const input = event.currentTarget;
    write(input.value);
    await tick();
    if (!invalid) input.value = value ?? '';
  }
</script>

<label class="forge-field" class:is-wide={wide} class:is-compact={compact} class:is-invalid={invalid} {title}>
  {#if label}<span class="forge-field-label">{label}{#if hint}<span class="forge-optional">{hint}</span>{/if}</span>{/if}
  {#if multiline}
    <textarea {rows} value={value ?? ''} oninput={event => write(event.currentTarget.value)} {placeholder} readonly={readonly} {disabled}></textarea>
  {:else}
    <input value={value ?? ''} oninput={event => lazy || write(event.currentTarget.value)} onchange={event => lazy && commit(event)} {placeholder} {list} inputmode={numeric ? 'numeric' : undefined} readonly={readonly} {disabled} autocomplete="off" />
  {/if}
  {#if invalid}<span class="forge-field-error" role="alert">Nombre attendu : la saisie n'est pas enregistrée.</span>{/if}
  {#if help && prefs.tutorial}<span class="forge-field-help">{help}</span>{/if}
</label>
