<script>
  // Statistiques dérivées de la création. Les valeurs de jeu (PV actuels, fatigue, seuils…)
  // se tiennent à jour en partie, pas ici.
  import { derive, integer } from '../../rules/derive.js';
  import { intOrText } from '../../model/sheet.js';
  import Tip from '../Tip.svelte';

  let { sheet, update, updateMany, synchronize, pendingCount = 0, readonly = false } = $props();

  const entries = $derived(derive(sheet));
  const main = $derived(entries.filter(entry => !entry.rule.group && !entry.rule.path.startsWith('defense.')));
  const defense = $derived(entries.filter(entry => entry.rule.path.startsWith('defense.')));
  const tokens = $derived(entries.filter(entry => entry.rule.group === 'tokens'));
  let undo = $state(null);

  const write = (entry, raw) => {
    if (entry.rule.group === 'tokens') { const value = integer(raw); if (value !== null) update(entry.rule.path, value); }
    else update(entry.rule.path, intOrText(raw));
  };
  function apply(changes) {
    undo = changes.map(change => ({ path: change.path, value: change.from ?? '' }));
    updateMany(changes.map(({ path, value }) => ({ path, value })));
  }
  function revert() { updateMany(undo); undo = null; }
  const STATUS_TEXT = { racial: 'Conforme au calcul, bonus racial inclus', match: 'Conforme au calcul', differs: 'Diffère du calcul', empty: 'Non renseigné', unavailable: 'Calcul impossible : donnée manquante ou non numérique' };
</script>

{#snippet row(entry)}
  <li class="forge-derived-row" data-status={entry.status} data-stat={entry.rule.group === 'tokens' ? entry.rule.inputs[0] : undefined}>
    <span class="forge-derived-label">{entry.rule.label}</span>
    <label class="forge-derived-input">
      <span class="visually-hidden">{entry.rule.label}, valeur de la fiche</span>
      <input value={entry.stored ?? ''} oninput={event => write(entry, event.currentTarget.value)} inputmode="numeric" readonly={readonly} />
    </label>
    <span class="forge-derived-calc" title={`${entry.rule.formula} — ${entry.rule.source}`}>
      <span class="forge-calc-mark" aria-hidden="true">ƒ</span>
      <strong>{entry.computed ?? '—'}{entry.computed !== null && entry.rule.unit ? ` ${entry.rule.unit}` : ''}</strong>
      <span class="forge-derived-formula">{entry.rule.formula}{#if entry.racial} · {entry.racial.race.label} : {entry.racial.value}{/if}</span>
    </span>
    <span class="forge-derived-state">
      {#if entry.status === 'match'}<span class="forge-derived-ok" title={STATUS_TEXT.match}>✓</span>
      {:else if entry.status === 'racial'}<span class="forge-derived-ok" title={`${STATUS_TEXT.racial} (${entry.racial.race.label} : ${entry.racial.effect})`}>✓ racial</span>
      {:else if !readonly && (entry.status === 'differs' || entry.status === 'empty')}
        <button type="button" class="forge-action" title={STATUS_TEXT[entry.status]} onclick={() => apply([{ path: entry.rule.path, value: entry.computed, from: entry.stored }])}>{entry.status === 'differs' ? '⚠ Appliquer' : 'Remplir'}</button>
      {:else}<span class="forge-derived-note">{entry.status === 'differs' ? '⚠ Diffère' : STATUS_TEXT[entry.status]}</span>{/if}
    </span>
  </li>
{/snippet}

<div class="forge-derived">
  <Tip>Chaque ligne montre ✎ la valeur enregistrée dans la fiche et ƒ ce que les règles calculent. <strong>PV max</strong> = 60 + 5 × Force. <strong>Mouvement</strong> = 5 + ⌊Agilité ÷ 2⌋. <strong>Initiative</strong> = Agilité − 10. <strong>Perception passive</strong> = 10 + mod. de Perception. <strong>Tokens</strong> = max(0, 1 + mod.) par caractéristique. Tout arrondi se fait à l'inférieur. Les bonus de race et d'équipement s'ajoutent quand vous synchronisez. Les PV actuels, la fatigue et les seuils se suivent en jeu, pas ici.</Tip>
  <div class="forge-derived-head">
    <p class="forge-legend"><span><span class="forge-entry-mark">✎</span> fiche</span><span><span class="forge-calc-mark">ƒ</span> calcul</span></p>
    {#if !readonly && pendingCount}<button type="button" class="button" onclick={synchronize}>Synchroniser ({pendingCount})</button>{/if}
    {#if undo}<button type="button" class="forge-action" onclick={revert}>Annuler</button>{/if}
  </div>
  <div class="forge-derived-columns">
    <ul class="forge-derived-list">{#each main as entry (entry.rule.id)}{@render row(entry)}{/each}</ul>
    <div>
      <p class="section-label forge-derived-title">Défense <span class="forge-optional">équipement en main</span></p>
      <ul class="forge-derived-list">{#each defense as entry (entry.rule.id)}{@render row(entry)}{/each}</ul>
      <p class="section-label forge-derived-title">Tokens</p>
      <ul class="forge-derived-list forge-derived-tokens">{#each tokens as entry (entry.rule.id)}{@render row(entry)}{/each}</ul>
    </div>
  </div>
</div>
