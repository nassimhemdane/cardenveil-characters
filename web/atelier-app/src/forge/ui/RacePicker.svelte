<script>
  // Choix de la race : grille des races des règles, avec illustration et premier trait.
  import { RACES, RACE_MECHANICS } from '../reference/index.js';
  import { prefs } from '../store/prefs.svelte.js';

  let { onpick } = $props();
  let dialog = $state();
  let current = $state('');
  let query = $state('');

  const shown = $derived(RACES.filter(race => !query.trim() || race.label.toLowerCase().includes(query.trim().toLowerCase())));
  const summary = race => race.traits.map(trait => trait.title || trait.text.split('.')[0]).filter(Boolean).slice(0, 2).join(' · ');

  export function open(selected = '') {
    current = selected;
    query = '';
    dialog.showModal();
  }
  function pick(race) {
    dialog.close();
    onpick?.(race);
  }
</script>

<dialog bind:this={dialog} class="forge-confirm forge-race-dialog" aria-labelledby="forge-race-title">
  <form method="dialog" onsubmit={event => event.preventDefault()}>
    <div class="forge-dialog-head">
      <h2 id="forge-race-title">Choisir une race</h2>
      <input class="forge-search" type="search" placeholder="Filtrer…" bind:value={query} aria-label="Filtrer les races" />
      <button type="button" class="forge-action" onclick={() => dialog.close()}>Fermer</button>
    </div>
    {#if prefs.tutorial}
      <p class="forge-tip is-compact">La race donne des traits permanents et parfois des bonus chiffrés (PV, tokens, maîtrises). Elle ne change pas vos caractéristiques. La Race bestiale se construit avec le MJ.</p>
    {/if}
    <ul class="forge-race-grid">
      {#each shown as race (race.id)}
        <li>
          <button type="button" class="forge-race-card" aria-pressed={current === race.label} onclick={() => pick(race)}>
            <span class="forge-race-image">{#if race.image}<img src={race.image} alt="" loading="lazy" />{/if}</span>
            <span class="forge-race-name">{race.label}</span>
            <span class="forge-race-summary">{summary(race)}</span>
            {#if RACE_MECHANICS[race.id]?.extraSkills}<span class="forge-race-bonus">+{RACE_MECHANICS[race.id].extraSkills} maîtrise{RACE_MECHANICS[race.id].extraSkills > 1 ? 's' : ''}</span>{/if}
          </button>
        </li>
      {/each}
    </ul>
  </form>
</dialog>
