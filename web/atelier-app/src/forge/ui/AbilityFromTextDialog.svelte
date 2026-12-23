<script>
  // Capacité depuis un texte : on décrit la capacité en langage naturel ; Gemini la traduit dans le formalisme
  // de l'ontologie Cardenveil V0.4 (vérifié sans modèle), puis la rédige en capacité de fiche à partir de ce formel.
  // Avec target = 'totem', même chemin pour le Totem du personnage (nom + fonctionnement).
  import { SUITS, USAGES } from '../reference/index.js';
  import { activationLine, programLines } from '../model/formalReading.js';
  import { translateAbility } from '../store/prep.js';
  import { rememberPassword, savedPassword } from '../store/publish.js';

  let { onadd } = $props();
  let dialog;
  let text = $state('');
  let password = $state(savedPassword());
  let asking = $state(!savedPassword());
  let busy = $state(false);
  let error = $state('');
  let result = $state(null);
  let capacity = $state(null);
  let totem = $state(null);
  let target = $state('capacity');
  let replacing = $state(false);
  let sheetContext = null;
  const isTotem = $derived(target === 'totem');

  const STATS = ['Force', 'Agilité', 'Esprit', 'Social'];
  const lines = $derived(result ? programLines(result.ability.program) : []);

  export function open(sheet, kind = 'capacity') {
    sheetContext = sheet ?? null;
    target = kind === 'totem' ? 'totem' : 'capacity';
    replacing = target === 'totem' && Boolean(sheet?.totem?.nom || sheet?.totem?.description);
    totem = null;
    text = '';
    error = '';
    result = null;
    capacity = null;
    password = savedPassword();
    asking = !password;
    dialog.showModal();
    setTimeout(() => dialog.querySelector('textarea')?.focus(), 0);
  }

  async function translate() {
    if (!text.trim()) return;
    if (!password) { asking = true; return; }
    busy = true;
    error = '';
    try {
      result = await translateAbility(text, sheetContext, password, target);
      if (isTotem) totem = { ...result.totem };
      else capacity = { ...result.capacity, value: { ...result.capacity.value } };
      rememberPassword(password);
      asking = false;
    } catch (problem) {
      error = problem.message;
      if (/mot de passe/i.test(problem.message)) { password = ''; asking = true; }
    } finally {
      busy = false;
    }
  }

  function add() {
    if (isTotem) onadd?.($state.snapshot(totem), $state.snapshot(result.ability), 'totem');
    else onadd?.($state.snapshot(capacity), $state.snapshot(result.ability), 'capacity');
    dialog.close();
  }
</script>

<dialog bind:this={dialog} class="forge-confirm forge-ability-text" aria-labelledby="forge-ability-text-title">
  <form method="dialog" onsubmit={event => { event.preventDefault(); if (!result) translate(); }}>
    <h2 id="forge-ability-text-title">{isTotem ? 'Totem depuis un texte' : 'Capacité depuis un texte'}</h2>
    {#if isTotem}
      <p>Décrivez le Totem comme vous le raconteriez au MJ : la carte bloquée ou défaussée, puis ce qu'il fait. Gemini le traduit dans le formalisme de l'ontologie Cardenveil (vérifié automatiquement), puis le rédige au format des fiches.</p>
      {#if replacing}<p class="forge-prep-note">Le nom et le fonctionnement du Totem actuel seront remplacés ; son image est conservée.</p>{/if}
    {:else}
      <p>Décrivez la capacité comme vous la raconteriez au MJ. Gemini la traduit dans le formalisme de l'ontologie Cardenveil (vérifié automatiquement), puis la rédige au format des fiches. Le coût de base est fixé à 10.</p>
    {/if}
    <label class="forge-chatgpt-url">
      <span>{isTotem ? 'Votre Totem' : 'Votre capacité'}</span>
      <textarea rows="4" bind:value={text} disabled={busy}
        placeholder={isTotem
          ? "Ex. : Je bloque une carte : mes ombres prennent vie. Jusqu'à la fin de mon prochain tour, chaque ennemi qui entre dans ma zone de contrôle fait un jet de Perspicacité ou devient Apeuré."
          : "Ex. : Je projette une vague de sang en cône de 6 m ; les ennemis ratent un jet d'Athlétisme → dégâts de base nécrotiques, repoussés de 3 m et à terre. Action."}></textarea>
    </label>
    {#if asking}
      <label class="forge-chatgpt-url"><span>Mot de passe de publication (demandé pour utiliser Gemini)</span><input type="password" bind:value={password} autocomplete="current-password" /></label>
    {/if}
    {#if error}<p class="forge-publish-problem" role="alert">{error}</p>{/if}

    {#if result && (capacity || totem)}
      <section class="forge-ability-formal" aria-label="Lecture formelle">
        <h3>Ce que la machine a compris</h3>
        <p class="forge-ability-activation">{activationLine(result.ability)}</p>
        <ul>{#each lines as line}<li style={`--depth: ${line.depth}`}>{line.text}</li>{/each}</ul>
        {#if result.ability.unresolved?.length}
          <p class="forge-publish-problem">Non exprimé dans l'ontologie :</p>
          <ul class="forge-publish-alerts">{#each result.ability.unresolved as clause}<li>{clause}</li>{/each}</ul>
        {/if}
        {#if result.errors?.length}
          <p class="forge-publish-problem">Écarts restants avec l'ontologie ({result.errors.length}) :</p>
          <ul class="forge-publish-alerts">{#each result.errors.slice(0, 6) as problem}<li>{problem}</li>{/each}</ul>
        {/if}
        <details><summary>Forme formelle (JSON, ontologie V0.4)</summary><pre>{JSON.stringify(result.ability, null, 2)}</pre></details>
      </section>

      {#if isTotem && totem}
      <section class="forge-ability-fields" aria-label="Totem de la fiche">
        <h3>Totem de la fiche</h3>
        <label><span>Nom du Totem</span><input bind:value={totem.nom} /></label>
        <label><span>Fonctionnement</span><textarea rows="5" bind:value={totem.description}></textarea></label>
      </section>
      {:else if capacity}
      <section class="forge-ability-fields" aria-label="Capacité de la fiche">
        <h3>Capacité de la fiche</h3>
        <label><span>Nom</span><input bind:value={capacity.name} /></label>
        <label><span>Description</span><textarea rows="4" bind:value={capacity.description}></textarea></label>
        <div class="forge-ability-grid">
          <label><span>Utilisation</span><input bind:value={capacity.usage} list="forge-ability-usages" /></label>
          <label><span>Couleur</span>
            <select bind:value={capacity.color}>{#each SUITS as suit}<option value={suit.id}>{suit.glyph} {suit.label}</option>{/each}</select>
          </label>
          <label><span>Incantation</span>
            <select bind:value={capacity.incantation}>{#each STATS as stat}<option value={stat}>{stat}</option>{/each}</select>
          </label>
          <label><span>Valeur</span><input bind:value={capacity.value.main} /></label>
          <label><span>Bonus</span><input bind:value={capacity.value.bonus} /></label>
          <label><span>Sauvegarde</span><input bind:value={capacity.save} /></label>
        </div>
        <datalist id="forge-ability-usages">{#each USAGES as usage}<option value={usage}></option>{/each}</datalist>
        <p class="forge-prep-note">Coût de base 10 ; la réduction d'incantation et le coût total sont calculés par la Forge.</p>
      </section>
      {/if}
    {/if}

    <div class="forge-confirm-actions">
      {#if result}
        <button type="button" class="button" disabled={busy} onclick={translate}>{busy ? 'Traduction…' : 'Retraduire'}</button>
        <button type="button" class="button primary" disabled={busy || !(isTotem ? totem?.nom?.trim() : capacity?.name?.trim())} onclick={add}>{isTotem ? (replacing ? 'Remplacer le Totem' : 'Mettre comme Totem') : 'Ajouter au personnage'}</button>
      {:else}
        <button type="submit" class="button primary" disabled={busy || !text.trim()}>{busy ? 'Traduction… (10 à 60 s)' : 'Traduire'}</button>
      {/if}
      <button type="button" class="button" disabled={busy} onclick={() => dialog.close()}>Fermer</button>
    </div>
  </form>
</dialog>
