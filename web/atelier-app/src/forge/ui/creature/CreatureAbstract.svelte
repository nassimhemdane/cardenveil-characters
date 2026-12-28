<script>
  // Profil abstrait en trois fenêtres : puissance (équivalent joueurs), répartition (résistance, dégâts,
  // actions), budget de dégâts par ressource. Chacune se déduit de la précédente et reste modifiable
  // (rules/distribution.js). Les capacités s'équilibrent sur ces valeurs.
  import { abstractChanges, offensiveBudget, statBudget, vitality } from '../../rules/balance.js';
  import { GAUGE_LIMIT, MANAGED_PATHS, PER_PLAYER, actionEconomy, damageTotal, distributionOf, newDistribution, totalsFor } from '../../rules/distribution.js';
  import { integer } from '../../rules/numbers.js';
  import { CREATURE_BANK, npcSuggestions } from '../../rules/npc.js';
  import AutoField from './AutoField.svelte';
  import Field from '../Field.svelte';
  import Tip from '../Tip.svelte';

  let { npc, update, updateMany, setSheet, notify, schema, readonly = false } = $props();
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
  const fmt = value => (value === null || value === undefined ? '—' : String(Math.round(value * 100) / 100).replace('.', ','));

  const distribution = $derived(distributionOf(npc));
  const players = $derived(npc.abstract?.equivalentPj);
  const totals = $derived(players > 0 ? totalsFor(players) : null);
  const damage = $derived(damageTotal(npc) ?? offensive.global);
  const counts = $derived({ actions: integer(npc.resources?.actions), bonusActions: integer(npc.resources?.bonusActions), reactions: integer(npc.resources?.reactions) });
  const economy = $derived(Object.values(counts).every(value => value !== null) ? actionEconomy(counts) : null);
  const balanced = $derived(offensive.global !== null && damage !== null && Math.abs(offensive.global - damage) < 0.06);
  const manual = path => distribution?.manuel.includes(path) ?? false;
  const fixedCount = $derived(distribution ? distribution.manuel.length + (distribution.degats === null ? 0 : 1) : 0);
  const read = path => path.split('.').reduce((node, key) => node?.[key], npc);
  const setDistribution = change => update('abstract.repartition', { ...$state.snapshot(distribution), ...change });
  const share = (key, weight) => (offensive.global && offensive.units[key] !== null && offensive.counts[key] !== null
    ? Math.round(100 * weight * offensive.units[key] * offensive.counts[key] / offensive.global) : null);

  /** Rien de saisi à la main : le premier équivalent joueurs peut remplir le profil sans rien écraser. */
  function untouched() {
    const suggested = Object.fromEntries(npcSuggestions(npc).map(item => [item.path, item.value]));
    return MANAGED_PATHS.every(path => { const value = read(path); return value === null || value === undefined || value === '' || (!path.startsWith('abstract.') && Number(value) === Number(suggested[path])); });
  }
  function setPlayers(path, value) {
    if (value > 0 && !npc.abstract?.repartition && untouched()) updateMany([{ path, value }, { path: 'abstract.repartition', value: newDistribution() }]);
    else update(path, value);
  }
  function toggle(on) {
    if (!on) { update('abstract.repartition', null); return; }
    const before = $state.snapshot(npc);
    update('abstract.repartition', newDistribution());
    notify?.('PV, actions et budget de dégâts calculés sur l\'équivalent joueurs.', 'success', { label: 'Annuler', run: () => setSheet(before) });
  }
</script>

<div class="forge-abstract">
  <Tip title="Trois fenêtres, chacune déduite de la précédente.">
    <strong>1. Puissance.</strong> L'<strong>équivalent joueurs</strong> est le nombre de PJ que la créature affronte à égalité (fractions possibles). Chaque joueur apporte {PER_PLAYER.pv} PV, {PER_PLAYER.d6} d6 de dégâts par round et 1,5 d'économie d'action.<br />
    <strong>2. Répartition.</strong> La jauge échange de la résistance contre des dégâts : 25 % de PV en moins donnent 25 % de d6 en plus. L'économie d'action vaut 1 avec une Action, une Bonus Action et une Réaction ; +1 par Action, +0,5 par Bonus Action ou Réaction en plus. Le calcul ajoute des Actions jusqu'à 3, puis une Réaction et une Bonus Action, puis des Actions jusqu'à 5, et arrondit à l'inférieur.<br />
    <strong>3. Budget de dégâts.</strong> Il est partagé entre les ressources, surtout les Actions. La somme A × bA + BA × bBA + ½ × R × bR redonne le budget : une Réaction ne sert pas à chaque round, elle compte pour moitié.<br />
    <strong>ƒ</strong> marque une valeur calculée. Saisissez un nombre pour la fixer : le reste se recalcule autour. <strong>↺</strong> la rend au calcul.
  </Tip>

  <div class="forge-abstract-sync">
    <label class="forge-check">
      <input type="checkbox" checked={Boolean(distribution)} disabled={readonly || !(players > 0)} onchange={event => toggle(event.currentTarget.checked)} />
      <span>Répartir automatiquement PV, actions et dégâts selon l'équivalent joueurs</span>
    </label>
    {#if !(players > 0)}<p class="forge-group-note">Renseignez d'abord l'équivalent joueurs.</p>
    {:else if !distribution}<p class="forge-group-note">Désactivé : les valeurs ci-dessous sont celles de la fiche. L'activer les remplace par le calcul.</p>
    {:else if fixedCount && !readonly}<button type="button" class="forge-action forge-reset-auto" onclick={() => setDistribution({ degats: null, manuel: [] })}>↺ Tout rendre au calcul ({fixedCount} valeur{fixedCount > 1 ? 's' : ''} fixée{fixedCount > 1 ? 's' : ''})</button>{/if}
  </div>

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
      <p class="section-label">1 · Puissance</p>
      <div class="forge-grid forge-grid-compact">
        <Field sheet={npc} update={setPlayers} {schema} path="abstract.equivalentPj" label="Équivalent joueurs" compact {readonly} placeholder="1, 1,5, 3…" />
        <div class="forge-field"><span class="forge-field-label">Budget de caractéristiques</span><span class="forge-abstract-value">{budget === null ? '— (niveau manquant)' : `${budget} = 45 + ${npc.identity.niveau}`}</span></div>
      </div>
      {#if totals}
        <dl class="forge-abstract-totals">
          <div><dt>PV</dt><dd>{totals.pv}</dd></div>
          <div><dt>Dégâts par round</dt><dd>{totals.d6} d6</dd></div>
          <div><dt>Économie d'action</dt><dd>{fmt(totals.economy)}</dd></div>
        </dl>
        <p class="forge-group-note">Par joueur : {PER_PLAYER.pv} PV, {PER_PLAYER.d6} d6, {fmt(PER_PLAYER.economy)} d'économie d'action.</p>
      {/if}
    </div>

    <div class="forge-abstract-group">
      <p class="section-label">2 · Répartition</p>
      {#if distribution}
        <label class="forge-gauge">
          <span class="forge-gauge-ends"><span>Résistance</span><strong>{distribution.jauge === 0 ? 'Équilibre' : distribution.jauge > 0 ? `+${distribution.jauge} % de dégâts` : `+${-distribution.jauge} % de PV`}</strong><span>Dégâts</span></span>
          <input type="range" min={-GAUGE_LIMIT} max={GAUGE_LIMIT} step="5" value={distribution.jauge} disabled={readonly} aria-label="Résistance ou dégâts" oninput={event => setDistribution({ jauge: Number(event.currentTarget.value) })} />
        </label>
      {/if}
      <div class="forge-grid forge-grid-compact">
        <AutoField label="Budget de vitalité (PV)" value={npc.abstract?.budgetVitalite} manual={manual('abstract.budgetVitalite')} automatic={Boolean(distribution)} {readonly} onset={value => update('abstract.budgetVitalite', value)} placeholder={medians?.pvMax ? `méd. ${medians.pvMax}` : ''} />
        <AutoField label="Dégâts par round (d6)" value={damage} manual={Boolean(distribution) && distribution.degats !== null} automatic={Boolean(distribution)} readonly={readonly || !distribution} onset={value => setDistribution({ degats: value })} />
      </div>
      <div class="forge-grid forge-abstract-thirds">
        {#each [['actions', 'Actions'], ['bonusActions', 'Bonus Actions'], ['reactions', 'Réactions']] as [key, label]}
          <AutoField {label} integer value={npc.resources?.[key]} manual={manual(`resources.${key}`)} automatic={Boolean(distribution)} {readonly} onset={value => update(`resources.${key}`, value)} />
        {/each}
      </div>
      {#if economy !== null}<p class="forge-abstract-result"><span class="forge-calc-mark" aria-hidden="true">ƒ</span> Économie d'action <strong>{fmt(economy)}</strong>{#if totals}<span class="forge-optional">pour {fmt(totals.economy)} visés{economy > totals.economy ? ' : au-dessus' : ''}</span>{/if}</p>{/if}
      <div class="forge-grid forge-abstract-thirds">
        <Field sheet={npc} {update} {schema} path="abstract.regenerationParRound" label="Régénération / round" compact {readonly} placeholder="0" />
        <Field sheet={npc} {update} {schema} path="abstract.reductionDegats" label="Réduction (0–1)" compact {readonly} placeholder="0,5" title="Réduction générale des dégâts : 0,5 = la moitié" />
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
      <p class="section-label">3 · Budget de dégâts (d6 par utilisation)</p>
      {#if distribution}
        <label class="forge-gauge">
          <span class="forge-gauge-ends"><span>Réparti</span><strong>{distribution.partActions} % sur les Actions</strong><span>Actions seules</span></span>
          <input type="range" min="40" max="100" step="5" value={distribution.partActions} disabled={readonly} aria-label="Part des Actions" oninput={event => setDistribution({ partActions: Number(event.currentTarget.value) })} />
        </label>
      {/if}
      <div class="forge-grid forge-abstract-thirds">
        {#each [['action', 'Par Action', 1, ''], ['bonusAction', 'Par Bonus Action', 1, ''], ['reaction', 'Par Réaction', 0.5, ' × ½']] as [key, label, weight, suffix]}
          {@const part = share(key, weight)}
          <AutoField label={`${label}${offensive.counts[key] !== null ? ` (× ${offensive.counts[key]}${suffix})` : ''}`} note={part === null ? '' : `${part} %`} value={npc.abstract?.budgetOffensif?.[key]} manual={manual(`abstract.budgetOffensif.${key}`)} automatic={Boolean(distribution)} {readonly} onset={value => update(`abstract.budgetOffensif.${key}`, value)} />
        {/each}
      </div>
      <p class="forge-abstract-result" data-off={distribution && !balanced ? 'true' : undefined}>
        <span class="forge-calc-mark" aria-hidden="true">ƒ</span> Budget global <strong>{fmt(offensive.global)} d6</strong> par round
        {#if offensive.global === null}<span class="forge-optional">renseignez les ressources et les trois budgets unitaires</span>
        {:else if distribution}<span class="forge-optional">{balanced ? `✓ égal au budget de ${fmt(damage)} d6` : `au lieu de ${fmt(damage)} d6 : rendez une valeur au calcul pour retrouver le budget`}</span>{/if}
      </p>
      <p class="forge-group-note">Par capacité : budget unitaire × multiplicateur du code (AT 0,75 ; rang 1 ×1 ; rang 2 ×1,3 ; rang 3 ×1,6) × part offensive (dégâts purs 100 %, contrôle léger 50 %, contrôle lourd 0 %) ; un soin actif coûte le double.</p>
    </div>
  </div>
</div>
