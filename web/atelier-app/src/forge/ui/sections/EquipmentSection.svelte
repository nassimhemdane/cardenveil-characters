<script>
  // Équipement comme dans l'Atelier : catalogue, sac, mains et emplacements. Format rpsheet.
  import { GEAR_SLOTS, HANDS, SLOT_FIELDS, SLOT_STAT_FIELDS, addItem, equipItem, handSlots, isGear, isTwoHanded, isWeapon, itemFromWeaponLine, removeItem, unequipItem } from '../../rules/equipment.js';
  import Field from '../Field.svelte';
  import ItemPicker from '../ItemPicker.svelte';
  import Tip from '../Tip.svelte';

  let { sheet, update, setSheet, confirm, readonly = false } = $props();
  let picker = $state();

  const items = $derived(sheet.inventoryItems ?? []);
  const hands = $derived(handSlots(sheet));
  const gearAt = slot => items.findIndex(item => isGear(item) && item.slot === slot);
  const bag = $derived(items.map((item, index) => ({ item, index })).filter(({ item }) => !(isWeapon(item) && ['main', 'off'].includes(item.slot)) && !(isGear(item) && SLOT_FIELDS[item.slot])));
  /** Lignes d'armes importées sans objet (anciennes fiches). */
  const legacyWeapons = $derived((sheet.weapons ?? []).filter(line => line?.nom && !items.some(item => isWeapon(item) && (item.weaponName || item.name) === line.nom)));

  const gearStats = (item, slot) => (SLOT_STAT_FIELDS[slot] ?? []).filter(([key]) => String(item.equipmentData?.[key] ?? '').trim() !== '').map(([key, name]) => `${name} ${item.equipmentData[key]}`).concat(item.equipmentData?.enchantement ? [item.equipmentData.enchantement] : []).join(' · ');
  const snapshot = () => $state.snapshot(sheet);

  function onadd({ item, equip, slot }) {
    const added = addItem(snapshot(), item);
    let next = added.sheet;
    if (equip) next = equipItem(next, added.index, isWeapon(item) ? 'main' : slot);
    setSheet(next);
  }
  function onsave({ index, item, slot }) {
    const next = snapshot();
    next.inventoryItems[index] = item;
    if (isGear(item) && SLOT_FIELDS[item.slot] && item.slot !== slot) next.inventoryItems[index].slot = '';
    setSheet(slot && isGear(item) && item.slot === slot ? equipItem(next, index, slot) : next);
  }
  async function remove(index) {
    const item = items[index];
    if (!(await confirm({ title: 'Jeter l\'objet', message: `${item?.name || 'Cet objet'} sera retiré de la fiche.`, confirmLabel: 'Jeter', danger: true }))) return;
    setSheet(removeItem(snapshot(), index));
  }
  function adoptLegacy(line) {
    setSheet(addItem(snapshot(), itemFromWeaponLine(line)).sheet);
  }
</script>

<div class="forge-equipment">
  <Tip>L'équipement se gère comme dans l'Atelier : un objet entre dans le <strong>sac</strong>, puis vous l'<strong>équipez</strong> dans une main ou un emplacement. Déflexion, armure, volonté, initiative et vitesse des pièces équipées, ainsi que la garde et la parade des armes en main, sont reportées par « Synchroniser ».</Tip>

  <div class="forge-equipped">
    <div class="forge-equipped-group">
      <p class="section-label">Mains</p>
      {#each HANDS as [hand, name] (hand)}
        {@const index = hands[hand]}
        {@const item = index === null ? null : items[index]}
        <div class="forge-slot-row" data-filled={item ? 'true' : undefined}>
          <span class="forge-slot-label">{name}</span>
          {#if item}
            <span class="forge-slot-item"><strong>{item.name}</strong>{#if item.degats}{' '}<span>{item.degats}</span>{/if}{#if hands.twoHanded && hand === 'main'} <span class="forge-optional">deux mains</span>{/if}</span>
            {#if !readonly}<span class="forge-slot-actions"><button type="button" class="forge-action" onclick={() => picker.open({ item, index })}>Modifier</button><button type="button" class="forge-action" onclick={() => setSheet(unequipItem(snapshot(), index))}>Retirer</button></span>{/if}
          {:else if hands.twoHanded && hand === 'off'}
            <span class="forge-optional">occupée par l'arme à deux mains</span>
          {:else}
            <span class="forge-optional">libre</span>
          {/if}
        </div>
      {/each}
    </div>
    <div class="forge-equipped-group">
      <p class="section-label">Pièces</p>
      {#each GEAR_SLOTS as [slot, name] (slot)}
        {@const index = gearAt(slot)}
        {@const item = index === -1 ? null : items[index]}
        {@const data = sheet.equipment?.[slot] ?? {}}
        <div class="forge-slot-row" data-filled={item || data.nom ? 'true' : undefined}>
          <span class="forge-slot-label">{name}</span>
          {#if item}
            <span class="forge-slot-item"><strong>{item.name}</strong>{' '}<span>{gearStats(item, slot)}</span></span>
            {#if !readonly}<span class="forge-slot-actions"><button type="button" class="forge-action" onclick={() => picker.open({ item, index })}>Modifier</button><button type="button" class="forge-action" onclick={() => setSheet(unequipItem(snapshot(), index))}>Retirer</button></span>{/if}
          {:else if data.nom}
            <span class="forge-slot-item"><strong>{data.nom}</strong> <span class="forge-optional">fiche importée, sans objet dans le sac</span></span>
            {#if !readonly}<span class="forge-slot-actions"><button type="button" class="forge-action" onclick={() => update(`equipment.${slot}`, { ...data, nom: '' })}>Vider</button></span>{/if}
          {:else}
            <span class="forge-optional">vide</span>
          {/if}
        </div>
      {/each}
    </div>
  </div>

  <div class="forge-capacities-head">
    <p class="section-label">Sac</p>
    {#if !readonly}<button type="button" class="button" onclick={() => picker.open()}>+ Ajouter un objet</button>{/if}
  </div>
  {#if bag.length || legacyWeapons.length}
    <ul class="forge-bag">
      {#each bag as { item, index } (index)}
        <li class="forge-bag-item" data-type={item.type}>
          <span class="forge-bag-name"><strong>{item.name || 'Sans nom'}</strong>{#if item.type}{' '}<span class="forge-tag">{item.type}</span>{/if}{#if item.degats}{' '}<span>{item.degats}</span>{:else if item.attributs}{' '}<span>{item.attributs}</span>{/if}</span>
          {#if !readonly}
            <span class="forge-bag-actions">
              {#if isWeapon(item)}
                <button type="button" class="forge-action" onclick={() => setSheet(equipItem(snapshot(), index, 'main'))}>Équiper</button>
                {#if !isTwoHanded(item, sheet.identity?.race)}<button type="button" class="forge-action" onclick={() => setSheet(equipItem(snapshot(), index, 'off'))}>Main secondaire</button>{/if}
              {:else if isGear(item)}
                <select class="forge-mini-select" aria-label="Équiper dans" value="" onchange={event => { if (event.currentTarget.value) setSheet(equipItem(snapshot(), index, event.currentTarget.value)); }}>
                  <option value="">Équiper…</option>
                  {#each GEAR_SLOTS as [slot, name]}<option value={slot}>{name}</option>{/each}
                </select>
              {/if}
              <button type="button" class="forge-action" onclick={() => picker.open({ item, index })}>Modifier</button>
              <button type="button" class="forge-action forge-action-danger" onclick={() => remove(index)}>Jeter</button>
            </span>
          {/if}
        </li>
      {/each}
      {#each legacyWeapons as line (line.nom)}
        <li class="forge-bag-item" data-type="Arme">
          <span class="forge-bag-name"><strong>{line.nom}</strong> <span class="forge-tag">Arme</span>{#if line.de} <span>{line.de}</span>{/if} <span class="forge-optional">ligne d'attaque sans objet</span></span>
          {#if !readonly}<span class="forge-bag-actions"><button type="button" class="forge-action" onclick={() => adoptLegacy(line)}>Créer l'objet</button></span>{/if}
        </li>
      {/each}
    </ul>
  {:else}
    <p class="forge-group-note">Le sac est vide.</p>
  {/if}

  <div class="forge-grid forge-grid-compact forge-subtitle">
    <Field {sheet} {update} path="resources.or" label="Or" {readonly} />
    <Field {sheet} {update} path="resources.rations" label="Rations" {readonly} />
    <Field {sheet} {update} path="inventory.inventaire" label="Notes d'inventaire" {readonly} wide />
  </div>
</div>

<ItemPicker bind:this={picker} {onadd} {onsave} />
