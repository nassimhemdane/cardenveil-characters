<script>
  import { STATS } from '../../reference/index.js';
  import { STAT_PROFILES } from '../../reference/creatureTemplates.js';
  import { integer, modifier } from '../../rules/numbers.js';
  import { dominantStat, tierBank } from '../../rules/npc.js';
  import { STAT_MAX, STAT_MIN, statBudget } from '../../rules/balance.js';
  import Tip from '../Tip.svelte';

  let { npc, update, readonly = false } = $props();
  const scores = $derived(Object.fromEntries(STATS.map(({ id }) => [id, integer(npc.stats?.[id])])));
  const medians = $derived(tierBank(npc));
  const profile = $derived(STAT_PROFILES.find(item => item.id === (dominantStat(npc) ?? 'flat')));
  const signed = value => (value > 0 ? `+${value}` : `${value}`);
  const set = (id, raw) => { const value = integer(raw); if (value !== null) update(`stats.${id}`, value); };
  const total = $derived(Object.values(scores).reduce((sum, value) => sum + (value ?? 0), 0));
  const budget = $derived(statBudget(npc.identity?.niveau));
</script>

<div class="forge-stats">
  <Tip>Les caractéristiques d'une créature influencent ses jets, ses sauvegardes et ses dégâts, <strong>pas ses PV</strong>. Un Sbire a 10 partout. Un PNJ converti dispose de <strong>45 + niveau</strong> points, chaque caractéristique entre 6 et 24, en préservant le profil relatif de la créature source (Force ← Strength et Constitution ; Esprit ← Intelligence et Wisdom). La caractéristique dominante donne le profil (brute, escarmoucheuse, lanceuse, meneuse) qui oriente les modèles de capacités. Le modificateur vaut ⌊(valeur − 10) ÷ 2⌋ ; la valeur brute d'une capacité est (N × Mod) d6.</Tip>
  <div class="forge-stat-grid">
    {#each STATS as item (item.id)}
      {@const score = scores[item.id]}
      <div class="forge-stat" data-stat={item.id}>
        <span class="forge-stat-label">{item.label}</span>
        <div class="forge-stat-value">
          {#if !readonly}<button type="button" class="forge-step" aria-label={`Retirer 2 en ${item.label}`} disabled={score === null || score <= 0} onclick={() => set(item.id, (score ?? 0) - 2)}>−</button>{/if}
          <input aria-label={item.label} type="number" inputmode="numeric" min="0" value={npc.stats?.[item.id] ?? ''} oninput={event => set(item.id, event.currentTarget.value)} readonly={readonly} />
          {#if !readonly}<button type="button" class="forge-step" aria-label={`Ajouter 2 en ${item.label}`} onclick={() => set(item.id, (score ?? 0) + 2)}>+</button>{/if}
        </div>
        <span class="forge-stat-mod">{#if score !== null}<span class="forge-calc-mark" aria-hidden="true">ƒ</span> Mod. {signed(modifier(score))}{/if}{#if medians?.[item.id] != null}<span class="forge-optional" title="Médiane des créatures publiées de ce tier">méd. {medians[item.id]}</span>{/if}</span>
      </div>
    {/each}
  </div>
  <p class="forge-budget-rule" data-state={budget !== null && total === budget ? 'ok' : undefined}><strong>Profil :</strong> {profile.label} · total <strong>{total}</strong>{#if budget !== null} / {budget} (45 + niveau {npc.identity.niveau}){:else if medians?.budgetCaracteristiques} (médiane du tier : {medians.budgetCaracteristiques}){/if} · chaque caractéristique entre {STAT_MIN} et {STAT_MAX}</p>
</div>
