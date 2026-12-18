<script>
  import {onMount} from 'svelte';
  let dialog;
  onMount(()=>{const previous=document.activeElement;dialog?.focus();return()=>{if(previous?.isConnected)previous.focus();};});
  function dialogKey(event){
    if(event.key==='Escape'){event.stopPropagation();dismiss();}
    if(event.key==='Tab'){
      const controls=[...dialog.querySelectorAll('button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled)')].filter(node=>node.getClientRects().length);
      const first=controls[0],last=controls.at(-1);
      if(event.shiftKey&&(document.activeElement===first||document.activeElement===dialog)){event.preventDefault();last?.focus();}
      else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}
    }
  }
  /**
   * In-sheet "add an item / weapon" popup — same centred-overlay pattern as the
   * capacity expand and equipment-slot popups.
   *
   * Flow: catalogue list (or « vierge ») → **pre-filled form** → « Ajouter ».
   * The form starts from `itemFromTemplate` / `weaponFromTemplate`, so a blank
   * entry is born with a name (the SAC filters on it, which is why unnamed
   * entries never showed up) and a unique weapon can be described before it
   * lands in the sheet.
   *
   * `onPick({ name, isWeapon, quantity, draft })`; `onPick(null)` = dismissed.
   * Editing an existing entry reuses the same form: pass `initialDraft` +
   * `editIndex`, and the payload carries `{ edit: true, index, isWeapon, draft }`.
   * `mode` narrows the list: 'all' (SAC), 'items' (ÉDITION INVENTAIRE),
   * 'weapons' (ÉDITION ARMES).
   */
  import {
    EQUIPMENT_CATALOG,
    FAMILY_ICONS,
    FAMILY_SUMMARIES,
    ITEM_ICONS,
    ITEM_TYPE_OPTIONS,
    SLOT_FIELDS,
    findEquipmentTemplate,
    finesseDefault,
    itemFieldsFor,
    itemFromTemplate,
    weaponFromTemplate,
  } from './characterSheet.js';
  import PropertyTagSelect from './PropertyTagSelect.svelte';

  let {
    onPick,
    readOnly=false,
    hiddenFields=[],
    mode = 'all',
    stats = {},
    initialDraft = null,
    editIndex = null,
    editIsWeapon = null,
  } = $props();

  const BLANK_WEAPON = 'Nouvelle arme';
  const BLANK_ITEM = 'Nouvel objet';
  const INPUT =
    'w-full px-2 py-1 bg-[#242424] border border-[#374151] rounded text-[12px] text-gray-100 focus:outline-none focus:border-indigo-500';
  const LABEL = 'block text-[9px] font-bold text-[#9ca3af] mb-0.5';
  const SCALING_OPTIONS = [
    { value: '', label: '— Aucun —' },
    { value: 'force', label: 'Force' },
    { value: 'agilite', label: 'Agilité' },
    { value: 'esprit', label: 'Esprit' },
    { value: 'social', label: 'Social' }
  ];
  const SLOT_OPTIONS = [
    { value: '', label: '— Aucun —' },
    { value: 'casque', label: 'Casque' },
    { value: 'plastron', label: 'Plastron' },
    { value: 'gantelets', label: 'Gantelets' },
    { value: 'bottes', label: 'Bottes' },
    { value: 'cape', label: 'Cape' },
    { value: 'anneau', label: 'Anneau' },
    { value: 'amulette', label: 'Amulette' }
  ];
  const FIELD_LABELS = {
    enchantement: 'ENCHANTEMENT',
    deflexion: 'DÉFLEXION',
    armure: 'ARMURE',
    volonte: 'VOLONTÉ',
    initiative: 'INITIATIVE',
    vitesse: 'VITESSE'
  };

  const editing = editIndex != null;
  let step = $state(initialDraft ? 'form' : 'list'); // 'list' | 'form'
  let templateName = $state('');
  let isWeapon = $state(editIsWeapon ?? false);
  let draft = $state(/** @type {any} */ (initialDraft ? { ...initialDraft } : null));

  let groups = $derived(
    mode === 'weapons'
      ? EQUIPMENT_CATALOG.filter((grp) => grp.kind === 'arme')
      : mode === 'items'
        ? EQUIPMENT_CATALOG.filter((grp) => grp.kind !== 'arme')
        : EQUIPMENT_CATALOG
  );
  let title = $derived(
    readOnly?'Détails de l’objet':editing
      ? isWeapon ? 'Modifier une arme' : "Modifier un objet"
      : mode === 'weapons' ? 'Ajouter une arme' : mode === 'items' ? 'Ajouter un objet' : 'Ajouter un objet ou une arme'
  );
  let canAdd = $derived(Boolean((isWeapon ? draft?.nom : draft?.name)?.trim()));
  let itemQuantityField = $derived(draft?.type === 'Consommable' || draft?.type === 'Divers');
  let slotFields = $derived(isWeapon ? [] : itemFieldsFor(draft?.type, draft?.slot).filter((f) => SLOT_FIELDS[draft?.slot]?.includes(f)&&!hiddenFields.includes(f)));
  let hasFinesseTag = $derived(isWeapon && (draft?.tags ?? []).includes('finesse'));

  function iconFor(item, group) {
    return ITEM_ICONS[item.nom] ?? FAMILY_ICONS[group.family] ?? '';
  }

  /** Send one payload object (positional args silently dropped a value once). */
  function pick(payload) {
    onPick?.(payload);
  }

  function dismiss() {
    pick(null);
  }

  /** Catalogue row (or blank): open the pre-filled form. */
  function openForm(name, weapon) {
    templateName = name;
    isWeapon = weapon;
    if (weapon) {
      draft = { ...weaponFromTemplate(name), nom: name ? weaponFromTemplate(name).nom : BLANK_WEAPON };
    } else {
      draft = { ...itemFromTemplate(name), name: name ? itemFromTemplate(name).name : BLANK_ITEM };
    }
    step = 'form';
  }

  function setFinesse(checked) {
    if (draft) draft.finesse = checked;
  }

  function submit() {
    if (!canAdd) return;
    if (editing) {
      pick({ edit: true, index: editIndex, isWeapon, draft: { ...draft } });
      return;
    }
    const quantity = itemQuantityField ? draft.quantite : undefined;
    pick({ name: templateName, isWeapon, quantity, draft: { ...draft } });
  }
</script>

<div
  class="item-add-overlay fixed inset-0 bg-black/75 flex items-center justify-center z-[75] p-4"
  onclick={() => (step === 'form' && !editing ? (step = 'list') : dismiss())}
  onkeydown={(e) => e.key === 'Escape' && (step === 'form' && !editing ? (step = 'list') : dismiss())}
  role="button"
  tabindex="0"
>
  <div
    bind:this={dialog}
    class="item-add-dialog bg-[#1f2937] border border-[#374151] rounded-lg p-4 w-[92%] max-w-md max-h-[86vh] flex flex-col"
    onclick={(e) => e.stopPropagation()}
    onkeydown={dialogKey}
    role="dialog"
    aria-modal="true"
    aria-label={title}
    tabindex="-1"
  >
    <div class="flex items-start gap-3">
      <span class="text-[26px] leading-none shrink-0">{step === 'form' ? (isWeapon ? '🗡' : '🎒') : '🎒'}</span>
      <div class="flex-1 min-w-0">
        <div class="text-[16px] font-bold">{step === 'form' ? title : title}</div>
        <div class="text-[11px] text-[#9ca3af] mt-0.5">
          {step === 'form'
            ? editing
              ? 'Modifie les champs puis valide'
              : templateName
                ? `Prérempli depuis « ${templateName} » — modifie puis ajoute`
                : 'Vierge — complète puis ajoute'
            : 'Ajouté directement à la fiche (pas besoin d\'ÉDITION)'}
        </div>
      </div>
      <button
        onclick={() => (step === 'form' && !editing ? (step = 'list') : dismiss())}
        title={step === 'form' && !editing ? 'Retour à la liste' : 'Fermer'}
        class="w-7 h-7 rounded-full bg-[#111827] border border-[#374151] text-[#9ca3af] hover:text-white text-[12px] font-bold flex items-center justify-center shrink-0 transition-colors"
      >
        ✕
      </button>
    </div>

    {#if step === 'form' && draft}
      <!-- ── Pre-filled form ─────────────────────────────────────────── -->
      <div class="mt-3 space-y-2 overflow-y-auto scrollbar-thin pr-1"><fieldset disabled={readOnly} style="border:0;padding:0;margin:0">
        {#if isWeapon}
          <div class="flex gap-1.5">
            <label class="flex-1 min-w-0">
              <span class={LABEL}>NOM</span>
              <input class={INPUT} bind:value={draft.nom} autofocus />
            </label>
            <label class="w-16 shrink-0">
              <span class={LABEL}>ICÔNE</span>
              <input class="{INPUT} text-center" bind:value={draft.icon} placeholder="🐾" />
            </label>
          </div>
          <div class="flex gap-1.5">
            <label class="w-20 shrink-0">
              <span class={LABEL}>DÉ</span>
              <input class={INPUT} bind:value={draft.de} placeholder="1d8" />
            </label>
            <label class="flex-1 min-w-0">
              <span class={LABEL}>DÉGÂTS</span>
              <input class={INPUT} bind:value={draft.degats} placeholder="tranchant" />
            </label>
            <label class="w-20 shrink-0">
              <span class={LABEL}>BONUS</span>
              <input class={INPUT} bind:value={draft.bonus} placeholder="+2" />
            </label>
          </div>
          <div class="flex gap-1.5">
            <label class="flex-1 min-w-0">
              <span class={LABEL}>CARACTÉRISTIQUE (SCALING)</span>
              <select class={INPUT} bind:value={draft.scaling}>
                {#each SCALING_OPTIONS as option}
                  <option value={option.value}>{option.label}</option>
                {/each}
              </select>
            </label>
            <label class="w-28 shrink-0">
              <span class={LABEL}>RARETÉ / PRIX</span>
              <input class={INPUT} bind:value={draft.raretePrix} placeholder="Commun" />
            </label>
          </div>
          <div>
            <span class={LABEL}>PROPRIÉTÉS</span>
            <PropertyTagSelect tags={draft.tags ?? []} onChange={(tags) => (draft.tags = tags)} />
            {#if hasFinesseTag}
              <label class="flex items-center gap-1.5 mt-1.5 cursor-pointer" title="Une arme Finesse peut scaler avec l'Agilité : coche pour l'utiliser, décoche pour rester sur la Force">
                <input
                  type="checkbox"
                  checked={draft.finesse ?? finesseDefault(stats)}
                  onchange={(e) => setFinesse(e.currentTarget.checked)}
                  class="accent-indigo-500"
                />
                <span class="text-[10px] text-[#9ca3af]">Finesse — scale avec l'Agilité</span>
              </label>
            {/if}
          </div>
          <label class="block">
            <span class={LABEL}>DESCRIPTION</span>
            <textarea rows="2" class={INPUT} bind:value={draft.description}></textarea>
          </label>
        {:else}
          <div class="flex gap-1.5">
            <label class="flex-1 min-w-0">
              <span class={LABEL}>NOM</span>
              <input class={INPUT} bind:value={draft.name} autofocus />
            </label>
            <label class="w-16 shrink-0">
              <span class={LABEL}>ICÔNE</span>
              <input class="{INPUT} text-center" bind:value={draft.icon} placeholder="🧪" />
            </label>
          </div>
          <div class="flex gap-1.5">
            <label class="flex-1 min-w-0">
              <span class={LABEL}>TYPE</span>
              <select class={INPUT} bind:value={draft.type}>
                {#each ITEM_TYPE_OPTIONS as option}
                  <option value={option}>{option}</option>
                {/each}
              </select>
            </label>
            {#if itemQuantityField}
              <label class="w-20 shrink-0">
                <span class={LABEL}>QUANTITÉ</span>
                <input type="number" min="1" max="99" class={INPUT} bind:value={draft.quantite} />
              </label>
            {/if}
          </div>
          <div class="flex gap-1.5">
            <label class="flex-1 min-w-0">
              <span class={LABEL}>EMPLACEMENT</span>
              <select class={INPUT} bind:value={draft.slot}>
                {#each SLOT_OPTIONS as option}
                  <option value={option.value}>{option.label}</option>
                {/each}
              </select>
            </label>
            <label class="w-28 shrink-0">
              <span class={LABEL}>RARETÉ / PRIX</span>
              <input class={INPUT} bind:value={draft.raretePrix} placeholder="Commun" />
            </label>
          </div>
          {#if !draft.slot}
            <label class="block">
              <span class={LABEL}>FAMILLE</span>
              <select class={INPUT} bind:value={draft.family}>
                <option value="">— Aucune —</option>
                {#each Object.keys(FAMILY_SUMMARIES) as family}
                  <option value={family}>{family}</option>
                {/each}
              </select>
            </label>
          {/if}
          {#if draft.type === 'Arme'}
            <label class="block">
              <span class={LABEL}>DÉGÂTS</span>
              <input class={INPUT} bind:value={draft.degats} placeholder="1d6 tranchant" />
            </label>
          {/if}
          <!-- Equipment exposes its slot's own stats (deflexion/armure/…): the
               numbers equipmentStats() sums, instead of one free-text field. -->
          {#if slotFields.length}
            <div class="flex flex-wrap gap-1.5">
              {#each slotFields as field}
                <label class="w-24 shrink-0">
                  <span class={LABEL}>{FIELD_LABELS[field] ?? field.toUpperCase()}</span>
                  <input class={INPUT} bind:value={draft[field]} placeholder="0" />
                </label>
              {/each}
            </div>
          {:else}
            <label class="block">
              <span class={LABEL}>ATTRIBUTS</span>
              <input class={INPUT} bind:value={draft.attributs} placeholder="Effet, propriétés…" />
            </label>
          {/if}
          <label class="block">
            <span class={LABEL}>DESCRIPTION</span>
            <textarea rows="2" class={INPUT} bind:value={draft.description}></textarea>
          </label>
        {/if}
      </fieldset></div>

      {#if readOnly}<button onclick={dismiss}>Fermer</button>{:else}
      <div class="flex gap-1.5 mt-3">
        {#if !editing}
          <button
            onclick={() => (step = 'list')}
            class="flex-1 px-2 py-1.5 bg-[#242424] border border-[#374151] hover:bg-[#374151] rounded-md text-[11px] font-semibold text-[#9ca3af] hover:text-white transition-colors"
          >← Retour</button>
        {/if}
        <button
          onclick={submit}
          disabled={!canAdd}
          title={canAdd ? (editing ? 'Enregistrer' : 'Ajouter à la fiche') : 'Donne un nom à l\'objet'}
          class="flex-1 px-2 py-1.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed rounded-md text-[11px] font-bold text-white transition-colors"
        >{editing ? '✓ Enregistrer' : '＋ Ajouter'}</button>
      </div>{/if}
    {:else}
      <!-- ── Catalogue list ───────────────────────────────────────────── -->
      <div class="mt-3 flex gap-1.5">
        {#if mode !== 'weapons'}
          <button
            onclick={() => openForm('', false)}
            class="flex-1 px-2 py-1.5 bg-[#111827] border border-[#374151] hover:bg-[#374151] rounded-md text-[11px] font-semibold text-indigo-300 transition-colors"
          >
            ＋ Objet vierge
          </button>
        {/if}
        {#if mode !== 'items'}
          <button
            onclick={() => openForm('', true)}
            class="flex-1 px-2 py-1.5 bg-[#111827] border border-[#374151] hover:bg-[#374151] rounded-md text-[11px] font-semibold text-indigo-300 transition-colors"
          >
            🗡 Arme vierge
          </button>
        {/if}
      </div>

      <div class="mt-3 flex-1 overflow-y-auto scrollbar-thin pr-1">
        {#each groups as group}
          <div class="px-1 py-1 text-[9px] font-bold text-[#9ca3af] tracking-wide border-t border-[#374151] mt-1 pt-1.5 first:border-t-0 first:mt-0 first:pt-0">
            {group.group}
          </div>
          {#each group.items as item}
            <button
              onclick={() => openForm(item.nom, group.kind === 'arme')}
              title={item.proprietes || item.effet}
              class="w-full text-left px-2 py-1.5 rounded-md text-[11px] text-gray-100 hover:bg-[#374151] transition-colors flex items-center gap-2"
            >
              <span class="w-4 shrink-0 text-center text-[13px] leading-none">{iconFor(item, group)}</span>
              <span class="truncate flex-1">{item.nom}</span>
              {#if item.de}
                <span class="text-[10px] text-[#9ca3af] shrink-0">{item.de}</span>
              {/if}
            </button>
          {/each}
        {/each}
      </div>
    {/if}
  </div>
</div>

<style>
/* Explicit layout also supports consumers without Tailwind, including Initiative. */
.item-add-overlay{position:fixed;inset:0;z-index:1000;display:flex;flex-direction:row;align-items:center;justify-content:center;padding:16px;background:#0009;max-width:none;max-height:none}
.item-add-dialog{display:flex;flex-direction:column;box-sizing:border-box;width:min(92vw,448px);max-width:448px;max-height:86dvh;overflow:hidden;padding:16px;border:1px solid var(--line,#374151);border-radius:8px;background:var(--surface,#1f2937);color:var(--text,#f3f4f6);font:12px Inter,system-ui,sans-serif}
.item-add-dialog .flex{display:flex;flex-direction:row;gap:6px;align-items:center}.item-add-dialog .flex-col{flex-direction:column}.item-add-dialog .flex-1{flex:1;min-width:0}.item-add-dialog .grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.item-add-dialog .overflow-y-auto{overflow-y:auto;min-height:0;margin-top:12px;flex-shrink:1}.item-add-dialog label{display:block;min-width:0}.item-add-dialog label>span{display:block;font-size:10px;color:var(--muted,#9ca3af);margin-bottom:4px}.item-add-dialog input:not([type=checkbox]),.item-add-dialog select,.item-add-dialog textarea{display:block;box-sizing:border-box;width:100%;padding:6px;border:1px solid var(--line,#374151);border-radius:4px;background:var(--surface2,#242424);color:var(--text,#f3f4f6);font:inherit}.item-add-dialog button{padding:7px 8px;border:1px solid var(--line,#374151);border-radius:5px;background:var(--surface2,#242424);color:inherit;cursor:pointer;font:inherit}.item-add-dialog button:disabled{opacity:.5;cursor:default}.item-add-dialog button.w-full{width:100%;text-align:left;margin:2px 0}.item-add-dialog .mt-3{margin-top:12px}.item-add-dialog .space-y-2>label,.item-add-dialog .space-y-2>div{margin-bottom:8px}.item-add-dialog .w-16{width:64px}.item-add-dialog .w-20{width:80px}.item-add-dialog .w-28{width:112px}.item-add-dialog .text-left{text-align:left}.item-add-dialog .truncate{overflow:hidden;text-overflow:ellipsis}.item-add-dialog .text-center{text-align:center}.item-add-dialog .font-bold{font-weight:650}
</style>
