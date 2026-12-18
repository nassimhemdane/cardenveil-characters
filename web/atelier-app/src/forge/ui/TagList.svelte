<script>
  // Liste de textes courts (résistances, sens, propriétés…) : puces retirables + saisie avec suggestions.
  import { readPath } from '../rules/derive.js';
  import { prefs } from '../store/prefs.svelte.js';

  let { sheet, update, path, label, suggestions = [], placeholder = 'Ajouter…', readonly = false, help = '' } = $props();
  const values = $derived(readPath(sheet, path) ?? []);
  let draft = $state('');
  const listId = $derived(`forge-tags-${path.replace(/[^a-z0-9]+/gi, '-')}`);

  function add(text) {
    const items = String(text ?? '').split(/[,;]/).map(item => item.trim()).filter(Boolean);
    if (!items.length) return;
    update(path, [...values, ...items.filter(item => !values.includes(item))]);
    draft = '';
  }
  function keydown(event) {
    if (event.key === 'Enter' || event.key === ',') { event.preventDefault(); add(draft); }
    if (event.key === 'Backspace' && !draft && values.length) update(path, values.slice(0, -1));
  }
</script>

<div class="forge-field forge-taglist">
  {#if label}<span class="forge-field-label">{label}</span>{/if}
  <div class="forge-tags-box" class:is-readonly={readonly}>
    {#each values as value, index (index)}
      <span class="chip">{value}{#if !readonly}<button type="button" aria-label={`Retirer ${value}`} onclick={() => update(path, values.filter((_, position) => position !== index))}>×</button>{/if}</span>
    {/each}
    {#if !readonly}
      <input bind:value={draft} list={listId} {placeholder} onkeydown={keydown} onblur={() => add(draft)} autocomplete="off" />
    {:else if !values.length}<span class="forge-optional">—</span>{/if}
  </div>
  {#if help && prefs.tutorial}<span class="forge-field-help">{help}</span>{/if}
</div>
{#if suggestions.length}<datalist id={listId}>{#each suggestions as item}<option value={item}></option>{/each}</datalist>{/if}
