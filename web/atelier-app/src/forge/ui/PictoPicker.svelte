<script>
  // Choix d'un pictogramme : recherche par mot-clé (français ou anglais), couleur, aperçu.
  // Retourne l'image colorée en data URL via onpick({ image, picto, color }).
  import { loadPictoLibrary, PICTO_COLORS, PICTO_LICENSE, PICTOS, pictoDataUrl, searchPictos, suitColor } from '../reference/pictos.js';

  let { onpick } = $props();
  let dialog = $state();
  let query = $state('');
  let selected = $state(null);
  let color = $state('#263a40');
  let busy = $state(false);
  let error = $state('');

  let library = $state.raw(PICTOS);
  let libraryError = $state('');

  const results = $derived(searchPictos(query, 240, library));

  export function open({ picto = null, color: initial = null, suit = '' } = {}) {
    query = '';
    selected = picto;
    color = initial ?? suitColor(suit);
    error = '';
    dialog.showModal();
    loadPictoLibrary().then(list => { library = list; libraryError = ''; }).catch(problem => { libraryError = problem.message; });
    setTimeout(() => dialog.querySelector('input[type=search]')?.focus(), 0);
  }

  async function confirm() {
    if (!selected) return;
    busy = true;
    error = '';
    try {
      const image = await pictoDataUrl(selected, color);
      dialog.close();
      onpick?.({ image, picto: selected, color });
    } catch (problem) {
      error = problem.message;
    } finally {
      busy = false;
    }
  }
</script>

<dialog bind:this={dialog} class="forge-confirm forge-picto-dialog" aria-labelledby="forge-picto-title">
  <form method="dialog" onsubmit={event => { event.preventDefault(); confirm(); }}>
    <div class="forge-dialog-head">
      <h2 id="forge-picto-title">Pictogramme</h2>
      <input class="forge-search" type="search" placeholder="Rechercher : feu, bouclier, saut, ours…" bind:value={query} aria-label="Rechercher un pictogramme" />
      <button type="button" class="forge-action" onclick={() => dialog.close()}>Fermer</button>
    </div>

    <div class="forge-picto-body">
      <ul class="forge-picto-grid" aria-label="Résultats">
        {#each results as picto (picto.id)}
          <li>
            <button type="button" class="forge-picto-cell" aria-pressed={selected?.id === picto.id} title={`${picto.label}${picto.usedFor.length ? ` — déjà utilisé pour : ${picto.usedFor.slice(0, 3).join(', ')}` : ''}`} onclick={() => (selected = picto)}>
              <span class="picto-glyph" style:--src={`url(${picto.file})`} style:--c={color}></span>
            </button>
          </li>
        {:else}
          <li class="forge-group-note">Aucun pictogramme pour « {query} ».</li>
        {/each}
      </ul>

      <aside class="forge-picto-side">
        <div class="forge-picto-preview" style:--c={color}>
          {#if selected}<span class="picto-glyph" style:--src={`url(${selected.file})`}></span>{/if}
        </div>
        <p class="forge-picto-name">{selected ? selected.label : 'Choisissez un pictogramme'}</p>
        <div class="forge-picto-colors" role="radiogroup" aria-label="Couleur">
          {#each PICTO_COLORS as item (item.id)}
            <button type="button" class="forge-color" role="radio" aria-checked={color === item.value} title={item.label} style:--c={item.value} onclick={() => (color = item.value)}></button>
          {/each}
          <label class="forge-color-custom" title="Couleur personnalisée">
            <input type="color" value={color} oninput={event => (color = event.currentTarget.value)} />
          </label>
        </div>
        {#if error}<p class="forge-field-error" role="alert">{error}</p>{/if}
        {#if libraryError}<p class="forge-field-error" role="alert">{libraryError}</p>{/if}
        <p class="forge-picto-license">{selected ? selected.credit : PICTO_LICENSE}</p>
        <p class="forge-picto-license">{library.length} pictogrammes · <a href="/pictos/LICENSES.txt" target="_blank" rel="noopener">licences</a></p>
      </aside>
    </div>

    <div class="forge-confirm-actions">
      <button type="button" class="button" onclick={() => dialog.close()}>Annuler</button>
      <button type="submit" class="button primary" disabled={!selected || busy}>{busy ? 'Préparation…' : 'Choisir'}</button>
    </div>
  </form>
</dialog>
