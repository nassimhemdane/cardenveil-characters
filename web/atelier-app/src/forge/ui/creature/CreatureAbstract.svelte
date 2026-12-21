<script>
  // Profil abstrait (guide de conversion) : équivalent joueurs, budget de vitalité et ses corrections,
  // budgets unitaires du budget offensif. Les capacités s'équilibrent sur ces valeurs.
  import { abstractChanges, offensiveBudget, statBudget, vitality } from '../../rules/balance.js';
  import { CREATURE_BANK } from '../../rules/npc.js';
  import Field from '../Field.svelte';
  import Tip from '../Tip.svelte';

  let { npc, update, updateMany, notify, schema, readonly = false } = $props();
  const pending = $derived(abstractChanges(npc));
  const auto = $derived(npc.abstract?.equilibrageAuto === true);
  function syncNow() {
    const changes = pending;
    if (!changes.length) return;
    const undo = changes.map(change => ({ path: change.path, value: change.from ?? null }));
    updateMany(changes.map(({ path, value }) => ({ path, value })));
    notify?.(`${changes.length} valeur${changes.length > 1 ? 's' : ''} synchronisée${changes.length > 1 ? 's' : ''} sur le profil abstrait : ${changes.slice(0, 4).map(change => change.label).join(', ')}${changes.length > 4 ? '…' : ''}.`, 'success', { label: 'Annuler', run: () => updateMany(undo) });
  }
  const offensive = $derived(offensiveBudget(npc));
  const life = $derived(vitality(npc));
  const budget = $derived(statBudget(npc.identity?.niveau));
  const medians = $derived(CREATURE_BANK.tiers[String(npc.identity?.tier ?? '')]);
  const fmt = value => (value === null || value === undefined ? '—' : Number.isInteger(value) ? String(value) : value.toFixed(1));
</script>

<div class="forge-abstract">
  <Tip title="Le profil abstrait fixe la puissance ; les capacités en découlent.">Renseignez l'<strong>équivalent joueurs</strong> (nombre de PJ autour duquel la créature est équilibrée, fractionnaire possible), le <strong>budget de vitalité</strong> (PV avant corrections) et le <strong>budget offensif</strong> : un budget unitaire en d6 par Action, par Bonus Action et par Réaction. Le budget global vaut A × bA + BA × bBA + 0,5 × R × bR (les réactions comptent pour moitié). Exemple du guide, dragon bleu adulte : 4 actions à 14 d6, 2 bonus actions à 6 d6, 2 réactions à 12 d6 = 80 d6. Le budget de caractéristiques vaut 45 + niveau. Les soins passifs retirent la moitié des PV récupérés sur 3 rounds ; une réduction générale des dégâts retire la moitié des PV économisés (50 dégâts par PJ et par round). Les capacités sont ensuite équilibrées dans la section Capacités.</Tip>

  <div class="forge-abstract-sync">
    <label class="forge-check">
      <input type="checkbox" checked={auto} disabled={readonly} onchange={event => update('abstract.equilibrageAuto', event.currentTarget.checked)} />
      <span>Synchroniser automatiquement les PV et les dégâts sur ce profil</span>
    </label>
    {#if !auto && !readonly}
      <button type="button" class="forge-action forge-sync" data-pending={pending.length ? 'true' : undefined} disabled={!pending.length}
        title={pending.length ? pending.map(change => change.label).join(' ; ') : 'PV, dégâts et DC suivent déjà le profil abstrait'}
        onclick={syncNow}>{pending.length ? `Synchroniser maintenant (${pending.length})` : '✓ Conforme au profil'}</button>
    {/if}
    <p class="forge-group-note">{auto ? 'Activé : à chaque modification, les PV max (vitalité corrigée), la valeur des dégâts de chaque capacité (selon son budget et sa nature) et les DC sont recalculés. Une valeur saisie à la main est remplacée.' : 'PV max = vitalité corrigée ; valeur des dégâts = budget de la capacité selon sa nature (dégâts, contrôle léger ou lourd…) ; DC = caractéristique associée.'}</p>
  </div>

  <div class="forge-abstract-grid">
    <div class="forge-abstract-group">
      <p class="section-label">Puissance</p>
      <div class="forge-grid forge-grid-compact">
        <Field sheet={npc} {update} {schema} path="abstract.equivalentPj" label="Équivalent joueurs" compact {readonly} placeholder="1, 1,5, 3…" />
        <div class="forge-field"><span class="forge-field-label">Budget de caractéristiques</span><span class="forge-abstract-value">{budget === null ? '— (niveau manquant)' : `${budget} = 45 + ${npc.identity.niveau}`}</span></div>
      </div>
    </div>
    <div class="forge-abstract-group">
      <p class="section-label">Vitalité</p>
      <div class="forge-grid forge-grid-compact">
        <Field sheet={npc} {update} {schema} path="abstract.budgetVitalite" label="Budget de vitalité (PV)" compact {readonly} placeholder={medians?.pvMax ? `méd. ${medians.pvMax}` : ''} />
        <Field sheet={npc} {update} {schema} path="abstract.regenerationParRound" label="Régénération / round" compact {readonly} placeholder="0" />
        <Field sheet={npc} {update} {schema} path="abstract.reductionDegats" label="Réduction générale (0–1)" compact {readonly} placeholder="0,5" />
        <Field sheet={npc} {update} {schema} path="abstract.reductionRounds" label="… pendant (rounds)" compact {readonly} placeholder="0 à 3" />
      </div>
      {#if life}
        <p class="forge-abstract-result">
          <span class="forge-calc-mark" aria-hidden="true">ƒ</span> PV finaux <strong>{life.final}</strong>
          <span class="forge-optional">= {life.budget}{#if life.healing} − ½ × {life.healing} (régénération sur 3 rounds){/if}{#if life.saved} − ½ × {life.saved} (protection){/if}</span>
        </p>
      {/if}
    </div>
    <div class="forge-abstract-group">
      <p class="section-label">Budget offensif (d6 par utilisation)</p>
      <div class="forge-grid forge-grid-compact">
        <Field sheet={npc} {update} {schema} path="abstract.budgetOffensif.action" label={`Par Action${offensive.counts.action !== null ? ` (× ${offensive.counts.action})` : ''}`} compact {readonly} placeholder="13" />
        <Field sheet={npc} {update} {schema} path="abstract.budgetOffensif.bonusAction" label={`Par Bonus Action${offensive.counts.bonusAction !== null ? ` (× ${offensive.counts.bonusAction})` : ''}`} compact {readonly} placeholder="8" />
        <Field sheet={npc} {update} {schema} path="abstract.budgetOffensif.reaction" label={`Par Réaction${offensive.counts.reaction !== null ? ` (× ${offensive.counts.reaction} × ½)` : ''}`} compact {readonly} placeholder="12" />
      </div>
      <p class="forge-abstract-result">
        <span class="forge-calc-mark" aria-hidden="true">ƒ</span> Budget global <strong>{fmt(offensive.global)} d6</strong> par round
        {#if offensive.global === null}<span class="forge-optional">renseignez les ressources (section Profil) et les trois budgets unitaires</span>{/if}
      </p>
      <p class="forge-group-note">Par capacité : budget unitaire × multiplicateur du code (AT 0,75 ; rang 1 ×1 ; rang 2 ×1,3 ; rang 3 ×1,6) × part offensive (dégâts purs 100 %, contrôle léger 50 %, contrôle lourd 0 %) ; un soin actif coûte le double.</p>
    </div>
  </div>
</div>
