<script>
  import { KINDS, STATUS, sortRecords } from '../model/records.js';
  import CharacterRow from './CharacterRow.svelte';

  let { store, actions, kind = KINDS.CHARACTER } = $props();
  let fileInput = $state();
  let dragging = $state(false);

  const creature = $derived(kind === KINDS.CREATURE);
  const mine = $derived(sortRecords(store.records).filter(record => (record.kind ?? KINDS.CHARACTER) === kind));
  const drafts = $derived(mine.filter(record => record.status === STATUS.DRAFT));
  const validated = $derived(mine.filter(record => record.status === STATUS.VALIDATED));
  const counts = $derived({
    [KINDS.CHARACTER]: store.records.filter(record => (record.kind ?? KINDS.CHARACTER) === KINDS.CHARACTER).length,
    [KINDS.CREATURE]: store.records.filter(record => record.kind === KINDS.CREATURE).length,
  });

  function pick(event) {
    actions.importFiles(event.currentTarget.files);
    event.currentTarget.value = '';
  }
  function drop(event) {
    event.preventDefault();
    dragging = false;
    actions.importFiles(event.dataTransfer?.files);
  }
</script>

<section
  class="forge-list"
  class:is-dragging={dragging}
  aria-labelledby="forge-title"
  ondragover={event => { event.preventDefault(); dragging = true; }}
  ondragleave={event => { if (!event.currentTarget.contains(event.relatedTarget)) dragging = false; }}
  ondrop={drop}
>
  <header class="forge-list-head">
    <div>
      <p class="eyebrow">Forge</p>
      <h1 id="forge-title">{creature ? 'Mes créatures' : 'Mes personnages'}</h1>
      <p class="lede">
        {#if creature}Créez, reprenez et validez vos créatures. Elles sont enregistrées dans ce navigateur et s'échangent au format natif du bestiaire et du tracker Initiative (<code>cardenveil-npc</code>).
        {:else}Créez, reprenez et validez vos personnages. Ils sont enregistrés dans ce navigateur et s'échangent au format de fiche rpsheet.{/if}
      </p>
    </div>
    <div class="forge-list-actions">
      <button type="button" class="button primary" onclick={() => actions.create(kind)}>{creature ? 'Nouvelle créature' : 'Nouveau personnage'}</button>
      <button type="button" class="button" onclick={() => fileInput.click()}>Importer un JSON</button>
      <input bind:this={fileInput} type="file" accept=".json,application/json" multiple hidden onchange={pick} />
    </div>
  </header>

  <nav class="forge-kinds" aria-label="Type de fiche">
    <a href="#/" class="chip" class:active={!creature} aria-current={!creature ? 'page' : undefined}>Personnages <small>{counts[KINDS.CHARACTER]}</small></a>
    <a href="#/creatures" class="chip" class:active={creature} aria-current={creature ? 'page' : undefined}>Créatures <small>{counts[KINDS.CREATURE]}</small></a>
  </nav>

  {#if !mine.length}
    <div class="empty-state forge-empty">
      <p class="forge-empty-title">{creature ? 'Aucune créature pour l\'instant.' : 'Aucun personnage pour l\'instant.'}</p>
      <p>{creature ? 'Commencez une fiche vierge ou importez une créature du bestiaire (JSON cardenveil-npc).' : 'Commencez une fiche vierge ou importez une fiche existante (.rpsheet.json).'} Vous pouvez aussi déposer le fichier sur cette page.</p>
      <div class="forge-empty-actions">
        <button type="button" class="button primary" onclick={() => actions.create(kind)}>{creature ? 'Nouvelle créature' : 'Nouveau personnage'}</button>
        <button type="button" class="button" onclick={() => fileInput.click()}>Importer un JSON</button>
      </div>
    </div>
  {:else}
    <section class="forge-register" aria-labelledby="forge-drafts">
      <h2 id="forge-drafts" class="forge-register-title"><span class="section-label">Brouillons</span><span class="forge-count">{drafts.length}</span></h2>
      {#if drafts.length}
        <ul class="forge-rows">{#each drafts as record (record.id)}<CharacterRow {record} {actions} />{/each}</ul>
      {:else}<p class="forge-register-empty">Aucun brouillon en cours.</p>{/if}
    </section>
    <section class="forge-register" aria-labelledby="forge-validated">
      <h2 id="forge-validated" class="forge-register-title"><span class="section-label">Validés</span><span class="forge-count">{validated.length}</span></h2>
      {#if validated.length}
        <ul class="forge-rows">{#each validated as record (record.id)}<CharacterRow {record} {actions} />{/each}</ul>
      {:else}<p class="forge-register-empty">Aucune fiche validée. Un brouillon devient validé lorsque vous le décidez.</p>{/if}
    </section>
  {/if}

  {#if dragging}<div class="forge-drop-hint" aria-hidden="true">Déposer le fichier pour l'importer</div>{/if}
</section>
