<script>
  import { tick } from 'svelte';
  import { KINDS, STATUS, isExisting, summarize } from '../model/records.js';
  import { TIER_RULES } from '../model/npc.js';
  import { STATUS_LABELS, formatDate } from './format.js';
  import Portrait from './Portrait.svelte';

  let { record, actions, editable = record.status === STATUS.DRAFT } = $props();
  const summary = $derived(summarize(record));
  const isDraft = $derived(record.status === STATUS.DRAFT);
  const locked = $derived(isExisting(record) && isDraft && !editable);
  const creature = $derived(record.kind === KINDS.CREATURE);
  const href = $derived(`#/${creature ? 'c' : 'p'}/${encodeURIComponent(record.id)}`);
  const facts = $derived(creature ? [
    summary.tier !== undefined ? `T${summary.tier} ${TIER_RULES[summary.tier]?.name ?? ''}`.trim() : null,
    summary.level !== undefined ? `Niveau ${summary.level}` : null,
    summary.type,
  ].filter(Boolean) : [
    summary.race,
    summary.level !== undefined ? `Niveau ${summary.level}` : null,
    summary.totem ? `Totem : ${summary.totem}` : null,
    summary.player ? `Joueur : ${summary.player}` : null,
  ].filter(Boolean));

  let renaming = $state(false);
  let draftName = $state('');
  let input = $state();

  async function startRename() {
    draftName = summary.name ?? '';
    renaming = true;
    await tick();
    input?.select();
  }
  function commit() {
    if (!renaming) return;
    renaming = false;
    if (draftName.trim() !== (summary.name ?? '')) actions.rename(record.id, draftName.trim());
  }
  function keydown(event) {
    if (event.key === 'Enter') { event.preventDefault(); commit(); }
    if (event.key === 'Escape') { renaming = false; }
  }
</script>

<li class="forge-row" data-status={record.status}>
  <a class="forge-row-portrait" {href} tabindex="-1" aria-hidden="true"><Portrait src={summary.portrait} name={summary.name} /></a>
  <div class="forge-row-main">
    {#if renaming}
      <label class="forge-rename">
        <span class="visually-hidden">Nouveau nom</span>
        <input bind:this={input} bind:value={draftName} onblur={commit} onkeydown={keydown} placeholder="Nom du personnage" />
      </label>
    {:else}
      <a class="forge-row-name" {href}>
        {#if summary.name}{summary.name}{:else}<span class="forge-unnamed">Sans nom</span>{/if}
      </a>
    {/if}
    {#if facts.length}<p class="forge-row-facts">{facts.join(' · ')}</p>{/if}
    <p class="forge-row-meta">
      {#if isExisting(record)}<span class="forge-status" data-status="site">Site</span>{/if}
      <span class="forge-status" data-status={record.status}>{STATUS_LABELS[record.status]}</span>
      {#if isDraft}Modifié {formatDate(record.updatedAt)}{:else}Validé {formatDate(record.validatedAt)}{/if}
    </p>
  </div>
  <div class="forge-row-actions">
    <a class="button" {href}>{editable ? 'Modifier' : 'Consulter'}</a>
    {#if editable}
      <button type="button" class="forge-action" onclick={startRename}>Renommer</button>
    {/if}
    <button type="button" class="forge-action" onclick={() => actions.duplicate(record.id)}>Dupliquer</button>
    <button type="button" class="forge-action" onclick={() => actions.exportSheet(record.id)}>Exporter</button>
    {#if record.kind !== 'creature' && /^character:[a-z0-9-]+$/.test(record.origin?.key ?? '')}<a class="forge-action" href={`/personnages/${record.origin.key.slice(10)}/`} target="_blank" rel="noopener">Voir sur le site</a>{/if}
    <a class="forge-action" href={`/initiative/?forge=${encodeURIComponent(record.id)}`}>Initiative</a>
    {#if editable}
      <button type="button" class="forge-action" onclick={() => actions.validate(record.id)}>Valider</button>
      <button type="button" class="forge-action forge-action-danger" onclick={() => actions.remove(record.id)}>Supprimer</button>
    {:else if locked}
      <button type="button" class="forge-action forge-action-danger" onclick={() => actions.remove(record.id)} title="Retire la copie locale ; la fiche du site n'est pas touchée">Retirer</button>
    {:else}
      <button type="button" class="forge-action" onclick={() => actions.reopen(record.id)}>Repasser en brouillon</button>
    {/if}
  </div>
</li>
