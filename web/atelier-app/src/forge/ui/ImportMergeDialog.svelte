<script>
  // Import d'un JSON dans le personnage ouvert : choix de la priorité, aperçu des changements.
  import { MERGE_MODES, mergeImport } from '../model/merge.js';

  let { onapply } = $props();

  let dialog;
  let existing = $state(null);
  let candidates = $state([]);
  let fileName = $state('');
  let notices = $state([]);
  let selected = $state(0);
  let mode = $state('imported');
  let showAll = $state(false);

  const candidate = $derived(candidates[selected] ?? null);
  const imported = $derived(candidate?.sheet ?? null);
  const results = $derived(existing && candidate
    ? Object.fromEntries(MERGE_MODES.map(item => [item.id, mergeImport(existing, candidate, item.id)]))
    : {});
  const changes = $derived(results[mode]?.changes ?? []);
  const shown = $derived(showAll ? changes : changes.slice(0, 30));

  /** Ouvre la fenêtre pour une fiche existante et les fiches lues dans le fichier. */
  export function open(sheet, sheets, name, messages = []) {
    existing = JSON.parse(JSON.stringify(sheet));
    candidates = sheets;
    fileName = name;
    notices = messages;
    selected = 0;
    mode = 'imported';
    showAll = false;
    dialog.showModal();
  }

  const LABELS = {
    identity: 'Identité', stats: 'Caractéristiques', derived: 'Dérivées', defense: 'Défense', resources: 'Ressources',
    skills: 'Compétences', narrative: 'Narratif', equipment: 'Équipement', totem: 'Totem', capacities: 'Capacités',
    weapons: 'Armes', inventoryItems: 'Inventaire', feats: 'Feats', abilityControls: 'Capacités (réglages)',
    weaponMasteries: 'Maîtrises d\'armes', elementalMasteries: 'Maîtrises élémentaires', notes: 'Description',
    portrait: 'Portrait', progression: 'Progression', inventory: 'Inventaire (texte)', id: 'Identifiant',
  };
  const label = path => {
    const [head, ...rest] = path.split('.');
    return [LABELS[head] ?? head, ...rest].join(' › ');
  };
  function show(value) {
    if (value === undefined) return 'absent';
    if (value === null || value === '') return 'vide';
    if (Array.isArray(value)) return value.length ? `liste de ${value.length}` : 'liste vide';
    if (typeof value === 'object') return 'objet';
    if (typeof value === 'boolean') return value ? 'oui' : 'non';
    const text = String(value).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
    if (text.startsWith('data:')) return 'image';
    return text.length > 48 ? `${text.slice(0, 48)}…` : text || 'vide';
  }
  const count = id => results[id]?.changes.length ?? 0;

  function apply() {
    const result = results[mode];
    if (!result) return;
    dialog.close();
    onapply?.({ sheet: result.sheet, before: existing, changes: result.changes, mode: MERGE_MODES.find(item => item.id === mode) });
  }
</script>

<dialog bind:this={dialog} class="forge-confirm forge-import" aria-labelledby="forge-import-title">
  <form method="dialog" onsubmit={event => { event.preventDefault(); apply(); }}>
    <h2 id="forge-import-title">Importer un JSON dans ce personnage</h2>
    <p class="forge-import-file">
      {fileName}
      {#if candidates.length === 1 && imported?.identity?.nom} — {imported.identity.nom}{/if}
    </p>

    {#if candidates.length > 1}
      <label class="forge-field">
        <span class="forge-field-label">Fiche à importer ({candidates.length} dans le fichier)</span>
        <select bind:value={selected}>
          {#each candidates as candidate, index}<option value={index}>{candidate.sheet.identity?.nom || `Fiche ${index + 1}`}</option>{/each}
        </select>
      </label>
    {/if}
    {#each notices as notice}<p class="forge-group-note">{notice}</p>{/each}

    <fieldset class="forge-import-modes">
      <legend class="section-label">Priorité</legend>
      {#each MERGE_MODES as item (item.id)}
        <label class="forge-import-mode" data-checked={mode === item.id ? 'true' : undefined}>
          <input type="radio" name="forge-import-mode" value={item.id} bind:group={mode} />
          <span>
            <strong>{item.label}</strong>
            <span class="forge-import-desc">{item.description}</span>
          </span>
          <span class="forge-import-count">{count(item.id)} champ{count(item.id) > 1 ? 's' : ''}</span>
        </label>
      {/each}
    </fieldset>

    <div class="forge-import-preview">
      <p class="section-label">Aperçu des changements</p>
      {#if changes.length}
        <ul>
          {#each shown as change (change.path)}
            <li>
              <span class="forge-import-path">{label(change.path)}</span>
              <span class="forge-import-from">{show(change.from)}</span>
              <span aria-hidden="true">→</span>
              <span class="forge-import-to">{show(change.to)}</span>
            </li>
          {/each}
        </ul>
        {#if changes.length > shown.length}
          <button type="button" class="forge-action" onclick={() => (showAll = true)}>Voir les {changes.length - shown.length} autres</button>
        {/if}
      {:else}
        <p class="forge-group-note">Aucun champ ne changerait avec cette priorité.</p>
      {/if}
    </div>

    <div class="forge-confirm-actions">
      <button type="button" class="button" onclick={() => dialog.close()}>Annuler</button>
      <button type="submit" class="button primary" class:forge-danger={mode === 'replace'} disabled={!changes.length}>
        {mode === 'replace' ? 'Remplacer la fiche' : 'Importer'}
      </button>
    </div>
  </form>
</dialog>
