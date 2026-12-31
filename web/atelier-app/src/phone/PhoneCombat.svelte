<script>
  import ActionDiamonds from '../vendor/ActionDiamonds.svelte';
  import Stepper from './Stepper.svelte';
  import { attackWeaponsFor } from '../shared/racialAttacks.js';
  import { attackPreview, pickAttackWeapon } from '../vendor/attackRoll.js';
  import { computeDerived, effectiveStats, isDiceFormula, isImageUrl, sanitizeHtml, suitColor, suitSymbol, weaponTagInfo } from '../vendor/characterSheet.js';
  let { sheet, race, attack, attackBusy, attackResult, updateSheet, roll, openSheet, advantage = $bindable(0), engagement = $bindable(0) } = $props();
  let weaponName = $state(''), finesse = $state({}), amplitude = $state(false);
  const signed = n => (n >= 0 ? `+${n}` : `${n}`);
  let stats = $derived(effectiveStats(sheet)), calc = $derived(computeDerived(sheet));
  let choice = $derived(pickAttackWeapon(attackWeaponsFor(sheet), weaponName));
  let weapon = $derived(choice.weapon);
  let options = $derived({ finesse: finesse[weapon?.nom], amplitude });
  let preview = $derived(weapon ? attackPreview(weapon, stats, { advantage, engagement, bonus: calc.bonusAttaque, race, ...options }) : null);
  let previewText = $derived(preview ? `${preview.diceCount}d${preview.sides}${preview.keep === 'max' ? ' · garder le max' : preview.keep === 'min' ? ' · garder le min' : ''} · bonus ${signed(preview.weaponBonus)}` : '');
  let values = $derived([['Parade', calc.parade], ['Armure', calc.armure], ['Vitesse', `${calc.mouvement} m`], ['Seuil miss', calc.seuilMiss], ['Bonus att.', signed(calc.bonusAttaque)]]);
  const toggleAction = key => updateSheet(s => ({ ...s, actionChecks: { ...s.actionChecks, [key]: !s.actionChecks?.[key] } }));
</script>

<div class="phone-scroll">
  <section class="phone-panel">
    <div class="phone-values">{#each values as [label, value]}<div><small>{label}</small><strong>{value}</strong></div>{/each}</div>
    <div class="sheet-frame phone-diamonds"><ActionDiamonds checks={sheet.actionChecks} onToggle={toggleAction} class="flex items-center justify-center gap-1.5" /></div>
  </section>
  <section class="phone-panel">
    <strong>Attaque</strong>
    {#if !weapon}<p>Aucune arme équipée. Ajoutez-en une dans l’onglet Inventaire de la fiche.</p><button onclick={openSheet}>Ouvrir la fiche</button>
    {:else}
      <div class="phone-weapons">{#each choice.equipped as w}<button aria-pressed={weapon.nom === w.nom} onclick={() => { weaponName = w.nom; amplitude = false; }}><span>{w.nom || 'Sans nom'}</span><b>{w.de}</b></button>{/each}</div>
      {#if weaponTagInfo(weapon).length}<p class="phone-tags">{weaponTagInfo(weapon).map(t => t.label).join(' · ')}</p>{/if}
      {#if preview}
        {#if preview.taggedFinesse || typeof finesse[weapon.nom] === 'boolean'}<label class="phone-check"><input type="checkbox" checked={preview.finesse} onchange={e => finesse = { ...finesse, [weapon.nom]: e.currentTarget.checked }} /> Finesse (Agilité)</label>{/if}
        {#if preview.amplitude}<label class="phone-check"><input type="checkbox" bind:checked={amplitude} /> À portée maximale (3 m)</label>{/if}
        <Stepper label="Avantage" value={advantage} min={-7} max={7} format={v => v ? signed(v) : 'Neutre'} onchange={v => advantage = v} />
        <Stepper label="Engagement" value={engagement} min={0} max={7} format={v => v || 'Aucun'} onchange={v => engagement = v} />
        <p aria-live="polite">{previewText}</p>
        <button class="phone-primary" disabled={attackBusy} onclick={() => attack(weapon, { ...options, pause: 1500, summary: true })}>{attackBusy ? 'Attaque en cours…' : 'Attaquer'}</button>
      {:else}<p>Le dé de cette arme n’est pas valide. Corrigez-le dans la fiche.</p>{/if}
      {#if attackResult}<output class="phone-result"><strong>{attackResult.miss ? 'Raté' : `${attackResult.total} dégâts`}</strong><p>{attackResult.breakdown?.join('\n')}</p></output>{/if}
    {/if}
  </section>
  <section class="phone-panel">
    <strong>Capacités</strong>
    {#each sheet.capacities ?? [] as capacity}
      {@const formula = capacity?.value?.main}
      <details class="phone-capacity"><summary>{#if isImageUrl(capacity.image)}<img src={capacity.image} alt="" loading="lazy" />{/if}<span><b>{capacity.name || 'Sans nom'}</b><small>{capacity.usage || '—'}</small></span><em style={`color:${suitColor(capacity.cost?.color)}`}>{capacity.cost?.total ?? 0} {suitSymbol(capacity.cost?.color)}</em></summary>
        <div class="phone-html">{@html sanitizeHtml(capacity.description)}</div>
        {#if formula && isDiceFormula(formula, stats)}<button class="phone-primary" onclick={() => roll(capacity.name || 'Capacité', formula)}>Lancer {formula}</button>{/if}
      </details>
    {:else}<p>Cette fiche n’a pas encore de capacité.</p>{/each}
  </section>
</div>
