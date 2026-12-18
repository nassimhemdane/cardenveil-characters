<script>
  import { STATS } from '../../reference/index.js';
  import { blankNpcItem } from '../../model/npc.js';
  import { CREATURE_BANK } from '../../rules/npc.js';
  import { catalogGroups } from '../../rules/equipment.js';
  import Field from '../Field.svelte';
  import TagList from '../TagList.svelte';
  import Tip from '../Tip.svelte';

  let { npc, update, schema, confirm, readonly = false } = $props();
  const weapons = $derived(npc.weapons ?? []);
  const vocab = CREATURE_BANK.vocabulary;
  const catalogue = catalogGroups().filter(group => group.kind === 'arme');
  const snapshot = () => $state.snapshot(weapons);

  function add(template = null) {
    const weapon = blankNpcItem('weapons');
    if (template) {
      weapon.nom = template.nom;
      weapon.de = Number(/d(\d+)/.exec(template.de)?.[1] ?? 0) || null;
      weapon.typeDegats = String(template.degats ?? '').split('/').map(part => part.trim()).filter(Boolean).slice(0, 1);
      weapon.proprietes = String(template.proprietes ?? '').split(',').map(part => part.trim()).filter(Boolean);
      weapon.caracteristique = /distance|finesse/i.test(template.proprietes ?? '') ? 'agilite' : /catalyseur/i.test(template.proprietes ?? '') ? 'esprit' : 'force';
    }
    update('weapons', [...snapshot(), weapon]);
  }
  async function remove(index) {
    if (!(await confirm({ title: 'Retirer l\'arme', message: `${weapons[index]?.nom || 'Cette arme'} sera retirée ; les capacités qui l'utilisent en dégâts de base perdront leur source.`, confirmLabel: 'Retirer', danger: true }))) return;
    update('weapons', snapshot().filter((_, position) => position !== index));
  }
</script>

<div class="forge-weapons">
  <Tip>Chaque créature a au moins une <strong>attaque de base</strong> : un dé (d4 à d12), une caractéristique et un type de dégâts. Le bonus de dégâts est ajouté <strong>en plus</strong> du modificateur de la caractéristique (le tracker ajoute le modificateur lui-même). Les capacités en dégâts de base (DB) pointent vers une arme : « 2,5 DB » = 2,5 fois le dé de l'arme.</Tip>
  <div class="forge-capacities-head">
    <p class="section-label">Armes et attaques naturelles <span class="forge-count">{weapons.length}</span></p>
    {#if !readonly}
      <div class="forge-capacities-tools">
        <select class="forge-mini-select" aria-label="Ajouter depuis le catalogue" value="" onchange={event => { const name = event.currentTarget.value; event.currentTarget.value = ''; if (name) add(catalogue.flatMap(group => group.items).find(item => item.nom === name)); }}>
          <option value="">Catalogue…</option>
          {#each catalogue as group}<optgroup label={group.group}>{#each group.items as item}<option value={item.nom}>{item.nom} ({item.de})</option>{/each}</optgroup>{/each}
        </select>
        <button type="button" class="button" onclick={() => add()}>+ Arme naturelle</button>
      </div>
    {/if}
  </div>
  {#if weapons.length}
    <ul class="forge-editable-list">
      {#each weapons as weapon, index (index)}
        <li class="forge-weapon">
          <div class="forge-grid forge-grid-weapon">
            <Field sheet={npc} {update} {schema} path={`weapons.${index}.nom`} label="Nom" compact {readonly} />
            <label class="forge-field"><span class="forge-field-label">Dé</span>
              <select value={String(weapon.de ?? '')} disabled={readonly} onchange={event => update(`weapons.${index}.de`, event.currentTarget.value ? Number(event.currentTarget.value) : null)}>
                <option value="">—</option>{#each ['4', '6', '8', '10', '12'] as die}<option value={die}>d{die}</option>{/each}
              </select>
            </label>
            <label class="forge-field"><span class="forge-field-label">Caractéristique</span>
              <select value={weapon.caracteristique ?? 'force'} disabled={readonly} onchange={event => update(`weapons.${index}.caracteristique`, event.currentTarget.value)}>
                {#each STATS as stat}<option value={stat.id} selected={(weapon.caracteristique ?? 'force') === stat.id}>{stat.label}</option>{/each}
              </select>
            </label>
            <Field sheet={npc} {update} {schema} path={`weapons.${index}.bonusDegats`} label="Bonus (+ mod.)" compact {readonly} />
            <TagList sheet={npc} {update} path={`weapons.${index}.typeDegats`} label="Types de dégâts" suggestions={vocab.damageTypes} {readonly} />
            <TagList sheet={npc} {update} path={`weapons.${index}.proprietes`} label="Propriétés" suggestions={vocab.weaponProperties} {readonly} />
          </div>
          {#if !readonly}<button type="button" class="forge-action forge-action-danger" aria-label="Retirer l'arme" onclick={() => remove(index)}>×</button>{/if}
        </li>
      {/each}
    </ul>
  {:else}<p class="forge-group-note">Aucune arme : ajoutez au moins une attaque de base.</p>{/if}

  <p class="section-label forge-subtitle">Armure portée et autres objets</p>
  <div class="forge-grid forge-grid-compact">
    <Field sheet={npc} {update} {schema} path="equipment.armure.nom" label="Armure (nom)" {readonly} />
    <Field sheet={npc} {update} {schema} path="equipment.armure.valeur" label="Valeur" compact {readonly} title="À reporter dans Armure (section 3) : c'est la réduction passive." />
    <Field sheet={npc} {update} {schema} path="equipment.armure.deflexion" label="Déflexion" compact {readonly} />
  </div>
  <TagList sheet={npc} {update} path="equipment.autres" label="Autres objets" placeholder="Potion, clé, trésor…" {readonly} />
</div>
