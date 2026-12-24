<script>
  import { KINDS, STATUS, isExisting, sortRecords } from '../model/records.js';
  import { prefs } from '../store/prefs.svelte.js';
  import CharacterRow from './CharacterRow.svelte';

  let { store, actions, kind = KINDS.CHARACTER } = $props();
  let fileInput = $state();
  let dragging = $state(false);
  let loading = $state(false);
  let query = $state('');

  const creature = $derived(kind === KINDS.CREATURE);
  const received = $derived(actions.chatgpt().toForge);
  const inboxError = $derived(actions.chatgpt().error);
  const sentCount = $derived(actions.chatgpt().toChatgpt.length);
  const when = time => new Date(time).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });
  const ofKind = $derived(sortRecords(store.records).filter(record => (record.kind ?? KINDS.CHARACTER) === kind));
  const mine = $derived(ofKind.filter(record => !isExisting(record)));
  const plain = text => String(text ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const existing = $derived(ofKind.filter(isExisting)
    .sort((a, b) => plain(a.sheet.identity?.nom).localeCompare(plain(b.sheet.identity?.nom))));
  const shown = $derived(query.trim() ? existing.filter(record => plain(record.sheet.identity?.nom).includes(plain(query.trim()))) : existing);
  async function loadExisting() {
    loading = true;
    try { await actions.loadExisting(); } finally { loading = false; }
  }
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
      <button type="button" class="button" disabled={loading} onclick={loadExisting}
        title="Charge dans ce navigateur tous les personnages du catalogue et tous les PNJ du bestiaire">{loading ? 'Chargement…' : 'Charger les PJ et PNJ existants'}</button>
      <button type="button" class="button" onclick={() => actions.openPublish(kind)} title={creature ? 'Choisir les créatures modifiées à écraser et les nouvelles à ajouter au bestiaire du site' : 'Choisir les personnages modifiés à écraser et les nouveaux à ajouter au catalogue du site'}>{creature ? 'Publier dans le bestiaire' : 'Publier sur le site'}</button>
      <button type="button" class="button" onclick={() => actions.openChatGpt()} title="Connecter ChatGPT pour qu'il crée des fiches dans votre Forge">ChatGPT{received.length ? ` (${received.length})` : ''}</button>
      <label class="forge-existing-toggle" title="Décoché : les fiches du site sont en lecture seule (consultation, export, duplication)">
        <input type="checkbox" checked={prefs.editExisting} onchange={event => { prefs.editExisting = event.currentTarget.checked; }} />
        Modifier les PJ et PNJ existants
      </label>
    </div>
  </header>

  <nav class="forge-kinds" aria-label="Type de fiche">
    <a href="#/" class="chip" class:active={!creature} aria-current={!creature ? 'page' : undefined}>Personnages <small>{counts[KINDS.CHARACTER]}</small></a>
    <a href="#/creatures" class="chip" class:active={creature} aria-current={creature ? 'page' : undefined}>Créatures <small>{counts[KINDS.CREATURE]}</small></a>
  </nav>

  {#if received.length || inboxError}
    <section class="forge-register forge-received" aria-labelledby="forge-received">
      <h2 id="forge-received" class="forge-register-title"><span class="section-label">Reçues de ChatGPT</span><span class="forge-count">{received.length}</span></h2>
      {#if inboxError}<p class="forge-register-empty" role="alert">Boîte d'envoi indisponible : {inboxError}</p>{/if}
      <ul class="forge-rows">
        {#each received as item (item.id)}
          <li class="forge-row">
            <div class="forge-row-main">
              <span class="forge-row-name">{item.name || 'Sans nom'}</span>
              <p class="forge-row-meta">{item.kind === KINDS.CREATURE ? 'PNJ' : 'Personnage'} · reçu {when(item.created)} · expire {when(item.expires)}</p>
            </div>
            <div class="forge-row-actions">
              <button type="button" class="button primary" onclick={() => actions.receive(item.id)}>Importer en brouillon</button>
              <button type="button" class="forge-action forge-action-danger" onclick={() => actions.discardReceived(item.id)}>Ignorer</button>
            </div>
          </li>
        {/each}
      </ul>
    </section>
  {/if}
  {#if sentCount}<p class="forge-register-empty">{sentCount} fiche{sentCount > 1 ? 's' : ''} envoyée{sentCount > 1 ? 's' : ''} à ChatGPT (lisible{sentCount > 1 ? 's' : ''} pendant 7 jours).</p>{/if}

  {#if !mine.length && !existing.length}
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
        <ul class="forge-rows">{#each drafts as record (record.id)}<CharacterRow {record} {actions} editable={actions.editable(record)} />{/each}</ul>
      {:else}<p class="forge-register-empty">Aucun brouillon en cours.</p>{/if}
    </section>
    <section class="forge-register" aria-labelledby="forge-validated">
      <h2 id="forge-validated" class="forge-register-title"><span class="section-label">Validés</span><span class="forge-count">{validated.length}</span></h2>
      {#if validated.length}
        <ul class="forge-rows">{#each validated as record (record.id)}<CharacterRow {record} {actions} editable={actions.editable(record)} />{/each}</ul>
      {:else}<p class="forge-register-empty">Aucune fiche validée. Un brouillon devient validé lorsque vous le décidez.</p>{/if}
    </section>
  {/if}

  {#if existing.length}
    <section class="forge-register" aria-labelledby="forge-existing">
      <h2 id="forge-existing" class="forge-register-title"><span class="section-label">{creature ? 'PNJ du bestiaire' : 'PJ du catalogue'}</span><span class="forge-count">{existing.length}</span></h2>
      <p class="forge-register-empty">{prefs.editExisting ? 'Modification autorisée : vos changements restent dans ce navigateur tant que vous ne publiez pas.' : 'Lecture seule. Cochez « Modifier les PJ et PNJ existants » pour les modifier, ou dupliquez une fiche.'}</p>
      <label class="forge-existing-search"><span class="visually-hidden">Rechercher</span><input type="search" bind:value={query} placeholder="Rechercher par nom" /></label>
      {#if shown.length}
        <ul class="forge-rows">{#each shown as record (record.id)}<CharacterRow {record} {actions} editable={actions.editable(record)} />{/each}</ul>
      {:else}<p class="forge-register-empty">Aucune fiche ne correspond.</p>{/if}
    </section>
  {/if}

  {#if dragging}<div class="forge-drop-hint" aria-hidden="true">Déposer le fichier pour l'importer</div>{/if}
</section>
