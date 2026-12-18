<script>
  // Ajout ou modification d'un objet, comme dans l'Atelier : catalogue → formulaire prérempli →
  // « Ajouter » / « Ajouter et équiper ». Les données restent dans le format rpsheet.
  import { GEAR_SLOTS, ITEM_TYPES, SLOT_STAT_FIELDS, catalogGroups, findTemplate, isGear, isRanged, isWeapon, itemFromTemplate, propertyTags, weaponParade } from '../rules/equipment.js';
  import { prefs } from '../store/prefs.svelte.js';

  let { onadd, onsave } = $props();
  let dialog = $state();
  let step = $state('catalogue');     // 'catalogue' | 'form'
  let draft = $state(null);
  let editIndex = $state(null);
  let query = $state('');
  let slotHint = $state('');

  const groups = catalogGroups();
  const shownGroups = $derived(groups.map(group => ({ ...group, items: group.items.filter(item => !query.trim() || item.nom.toLowerCase().includes(query.trim().toLowerCase())) })).filter(group => group.items.length));
  const kind = $derived(draft ? (isWeapon(draft) ? 'arme' : isGear(draft) ? 'equipement' : draft.type === 'Consommable' ? 'consommable' : 'divers') : '');
  const gearSlot = $derived(kind === 'equipement' ? (slotHint || draft?.slot || '') : '');
  const tags = $derived(kind === 'arme' ? propertyTags(draft?.attributs) : []);

  export function open({ item = null, index = null } = {}) {
    editIndex = index;
    query = '';
    if (item) {
      draft = JSON.parse(JSON.stringify(item));
      slotHint = isGear(item) ? (item.slot || '') : '';
      step = 'form';
    } else {
      draft = null;
      slotHint = '';
      step = 'catalogue';
    }
    dialog.showModal();
  }

  function choose(template, kindId) {
    draft = itemFromTemplate(template, kindId);
    slotHint = draft.slotHint ?? '';
    delete draft.slotHint;
    step = 'form';
  }
  function setGear(key, value) { draft.equipmentData = { ...draft.equipmentData, [key]: value }; }
  function finish(equip) {
    if (!draft) return;
    const item = JSON.parse(JSON.stringify(draft));
    if (kind === 'arme' && item.parade === '' && !isRanged(item)) item.parade = weaponParade(item.degats);
    if (kind === 'equipement') item.equipmentData.nom = item.name;
    dialog.close();
    if (editIndex === null) onadd?.({ item, equip, slot: gearSlot });
    else onsave?.({ index: editIndex, item, slot: gearSlot });
  }
</script>

<dialog bind:this={dialog} class="forge-confirm forge-item-dialog" aria-labelledby="forge-item-title">
  <form method="dialog" onsubmit={event => { event.preventDefault(); finish(false); }}>
    {#if step === 'catalogue'}
      <div class="forge-dialog-head">
        <h2 id="forge-item-title">Ajouter un objet</h2>
        <input class="forge-search" type="search" placeholder="Filtrer le catalogue…" bind:value={query} aria-label="Filtrer le catalogue" />
        <button type="button" class="forge-action" onclick={() => dialog.close()}>Fermer</button>
      </div>
      {#if prefs.tutorial}<p class="forge-tip is-compact">Choisissez une entrée du catalogue des règles : le formulaire est prérempli (dé, dégâts, propriétés). Une arme vierge ou un objet vierge permettent d'écrire un objet unique.</p>{/if}
      <div class="forge-catalogue">
        {#each shownGroups as group (group.group)}
          <section class="forge-catalogue-group">
            <h3>{group.group}</h3>
            <div class="forge-catalogue-items">
              {#each group.items as entry (entry.nom)}
                <button type="button" class="forge-catalogue-item" onclick={() => choose(entry, group.kind)} title={entry.proprietes ?? entry.effet ?? ''}>
                  <strong>{entry.nom}</strong>
                  {#if entry.de}<span>{entry.de}{entry.degats ? ` ${entry.degats}` : ''}</span>{:else if entry.effet}<span>{entry.effet}</span>{:else if entry.proprietes}<span>{entry.proprietes}</span>{/if}
                </button>
              {/each}
            </div>
          </section>
        {/each}
        <section class="forge-catalogue-group">
          <h3>Vierge</h3>
          <div class="forge-catalogue-items">
            <button type="button" class="forge-catalogue-item" onclick={() => choose(null, 'arme')}><strong>Arme unique</strong><span>à décrire</span></button>
            <button type="button" class="forge-catalogue-item" onclick={() => choose(null, 'armure')}><strong>Pièce d'équipement</strong><span>à décrire</span></button>
            <button type="button" class="forge-catalogue-item" onclick={() => choose(null, 'consommable')}><strong>Consommable</strong><span>à décrire</span></button>
            <button type="button" class="forge-catalogue-item" onclick={() => choose(null, 'divers')}><strong>Objet divers</strong><span>à décrire</span></button>
          </div>
        </section>
      </div>
    {:else if draft}
      <div class="forge-dialog-head">
        <h2 id="forge-item-title">{editIndex === null ? 'Nouvel objet' : 'Modifier l\'objet'}</h2>
        {#if editIndex === null}<button type="button" class="forge-action" onclick={() => (step = 'catalogue')}>← Catalogue</button>{/if}
        <button type="button" class="forge-action" onclick={() => dialog.close()}>Fermer</button>
      </div>
      <div class="forge-grid forge-grid-compact">
        <label class="forge-field is-wide"><span class="forge-field-label">Nom</span><input bind:value={draft.name} oninput={() => { if (kind === 'arme') draft.weaponName = draft.name; }} /></label>
        <label class="forge-field"><span class="forge-field-label">Type</span>
          <select bind:value={draft.type}>{#each ITEM_TYPES as type}<option value={type}>{type}</option>{/each}</select>
        </label>
        {#if kind === 'arme'}
          <label class="forge-field"><span class="forge-field-label">Famille</span><input bind:value={draft.family} list="forge-weapon-families" /></label>
          <label class="forge-field"><span class="forge-field-label">Dé et dégâts</span><input bind:value={draft.degats} placeholder="1d8 tranchant" /></label>
          <label class="forge-field"><span class="forge-field-label">Parade (dé ÷ 2)</span><input bind:value={draft.parade} inputmode="numeric" placeholder={String(weaponParade(draft.degats) || '')} /></label>
          <label class="forge-field is-wide"><span class="forge-field-label">Propriétés</span><input bind:value={draft.attributs} placeholder="Finesse, Légère, Garde" /></label>
          {#if tags.length}<p class="forge-tags is-wide">{#each tags as tag}<span class="chip" title={tag.desc}>{tag.label}</span>{/each}</p>{/if}
          {#if draft.family === 'Catalyseurs'}<label class="forge-field"><span class="forge-field-label">Couleur du catalyseur</span><input bind:value={draft.catalystColor} placeholder="heart, diamond, club, spade" /></label>{/if}
        {:else if kind === 'equipement'}
          <label class="forge-field"><span class="forge-field-label">Emplacement</span>
            <select bind:value={slotHint}><option value="">—</option>{#each GEAR_SLOTS as [id, label]}<option value={id}>{label}</option>{/each}</select>
          </label>
          {#each SLOT_STAT_FIELDS[gearSlot] ?? [] as [key, label]}
            <label class="forge-field"><span class="forge-field-label">{label}</span><input value={draft.equipmentData?.[key] ?? ''} inputmode="numeric" oninput={event => setGear(key, /^-?\d+$/.test(event.currentTarget.value.trim()) ? Number(event.currentTarget.value) : event.currentTarget.value)} /></label>
          {/each}
          <label class="forge-field"><span class="forge-field-label">Enchantement</span><input value={draft.equipmentData?.enchantement ?? ''} oninput={event => setGear('enchantement', event.currentTarget.value)} /></label>
        {:else}
          <label class="forge-field is-wide"><span class="forge-field-label">Effet</span><input bind:value={draft.attributs} /></label>
        {/if}
        <label class="forge-field"><span class="forge-field-label">Rareté / prix</span><input bind:value={draft.raretePrix} /></label>
        <label class="forge-field is-wide"><span class="forge-field-label">Description</span><textarea rows="2" bind:value={draft.description}></textarea></label>
      </div>
      {#if kind === 'arme' && draft.familySummary}<p class="forge-group-note">{draft.familySummary}</p>{/if}
      <div class="forge-confirm-actions">
        <button type="button" class="button" onclick={() => dialog.close()}>Annuler</button>
        {#if editIndex === null}
          <button type="submit" class="button" disabled={!draft.name.trim()}>Ajouter au sac</button>
          {#if kind === 'arme' || (kind === 'equipement' && gearSlot)}
            <button type="button" class="button primary" disabled={!draft.name.trim()} onclick={() => finish(true)}>Ajouter et équiper</button>
          {/if}
        {:else}
          <button type="submit" class="button primary" disabled={!draft.name.trim()}>Enregistrer</button>
        {/if}
      </div>
    {/if}
  </form>
</dialog>
<datalist id="forge-weapon-families">
  {#each ['Épées droites', 'Épées courbes', 'Haches', 'Massues', 'Armes à allonge', 'Arcs', 'Arbalètes', 'Catalyseurs', 'Boucliers', 'Armes uniques'] as family}<option value={family}></option>{/each}
</datalist>
