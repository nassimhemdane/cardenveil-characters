<script>
  // Publication sur le site (catalogue des personnages ou bestiaire) : choix des fiches à écraser (copies modifiées) et à ajouter (créés dans la Forge).
  import { KINDS, STATUS } from '../model/records.js';
  import { ID_PATTERN, candidates, creatureMissing, publish, publishedCreatures, publishedSheets, rememberPassword, savedPassword, status } from '../store/publish.js';
  import { publishExtras } from '../store/prep.js';

  let { store, confirm, notify } = $props();
  let dialog;
  let phase = $state('idle'); // idle | loading | ready | publishing | done | error
  let message = $state('');
  let configured = $state(true);
  let published = new Map();
  let rows = $state([]);
  let password = $state('');
  let result = $state(null);
  let kind = $state(KINDS.CHARACTER);
  const creature = $derived(kind === KINDS.CREATURE);
  const noun = count => `${count} ${creature ? 'créature' : 'personnage'}${count > 1 ? 's' : ''}`;

  /** @param focus enregistrement à cocher seul (publication depuis son éditeur). */
  export async function open(wanted = KINDS.CHARACTER, focus = null) {
    kind = wanted;
    rows = [];
    dialog.showModal();
    phase = 'loading';
    result = null;
    message = '';
    password = savedPassword();
    try {
      const [state, catalogue] = await Promise.all([
        status().catch(() => ({ configured: false })),
        fetch(creature ? '/data/bestiaire/all.json' : '/data/characters.json', { cache: 'no-store' }).then(response => {
          if (!response.ok) throw new Error(`catalogue indisponible (${response.status})`);
          return response.json();
        }),
      ]);
      configured = state.configured;
      published = creature ? publishedCreatures(catalogue) : publishedSheets(catalogue);
      rows = candidates(store.records, published, kind).map(item => ({ ...item, selected: focus ? item.record.id === focus : item.mode === 'overwrite' }));
      phase = 'ready';
    } catch (error) {
      phase = 'error';
      message = `Impossible de lire ${creature ? 'le bestiaire' : 'le catalogue'} du site : ${error.message}`;
    }
  }

  // Un nouveau personnage dont l'identifiant existe déjà sur le site le remplace.
  const modeOf = row => (row.mode === 'add' && published.has(row.id) ? 'overwrite' : row.mode);
  const ids = $derived(rows.filter(row => row.selected).map(row => row.id));
  const problem = row => {
    if (creature) {
      const missing = creatureMissing(row.record.sheet);
      if (missing.length) return `À remplir avant de publier : ${missing.join(', ')}.`;
    }
    if (row.mode !== 'add') return '';
    if (!ID_PATTERN.test(row.id)) return 'Identifiant : lettres minuscules, chiffres et tirets.';
    if (ids.filter(id => id === row.id).length > 1) return 'Identifiant en double dans la sélection.';
    return '';
  };
  const selected = $derived(rows.filter(row => row.selected));
  const blocked = $derived(selected.some(row => problem(row)));
  const overwrites = $derived(rows.filter(row => row.mode === 'overwrite'));
  const additions = $derived(rows.filter(row => row.mode === 'add'));

  async function submit() {
    if (!selected.length || blocked || !password) return;
    const replaced = selected.filter(row => modeOf(row) === 'overwrite');
    const ok = await confirm({
      title: 'Publier sur le site',
      message: `${noun(selected.length)} à publier${replaced.length ? `, dont ${replaced.length} qui ${replaced.length > 1 ? 'remplaceront' : 'remplacera'} la version actuelle du site (${replaced.map(row => row.name).join(', ')})` : ''}. Le site sera à jour dans quelques minutes ; l'ancienne version reste dans l'historique du dépôt.`,
      confirmLabel: 'Publier',
      danger: replaced.length > 0,
    });
    if (!ok) return;
    phase = 'publishing';
    try {
      await status(password);
      rememberPassword(password);
      const items = selected.map(row => {
        const extras = publishExtras($state.snapshot(row.record));
        if (creature) return { kind, sheet: $state.snapshot(row.record.sheet), id: row.id, mode: modeOf(row), name: row.name, ...extras };
        return {
          sheet: $state.snapshot(row.record.sheet), id: row.id, mode: modeOf(row), name: row.name,
          catalog: extras.metadata ?? published.get(row.id)?.catalog ?? null, ...extras,
        };
      });
      result = await publish(items, password, { onProgress: text => { message = text; } });
      for (const row of selected) await store.markPublished(row.record.id, row.id);
      phase = 'done';
      notify(`${noun(selected.length)} publié${creature ? 'e' : ''}${selected.length > 1 ? 's' : ''} : le site sera à jour dans quelques minutes.`, 'success');
    } catch (error) {
      phase = 'ready';
      message = error.message;
    }
  }
</script>

<dialog bind:this={dialog} class="forge-confirm forge-publish" aria-labelledby="forge-publish-title">
  <form method="dialog" onsubmit={event => { if (phase === 'ready') { event.preventDefault(); submit(); } }}>
    <h2 id="forge-publish-title">{creature ? 'Publier dans le bestiaire' : 'Publier sur le site'}</h2>
    {#if phase === 'loading'}
      <p>Comparaison avec le site…</p>
    {:else if phase === 'error'}
      <p role="alert">{message}</p>
    {:else if phase === 'done'}
      <p>Publication enregistrée. Cloudflare reconstruit le site : {creature ? 'le bestiaire, les fiches PDF' : 'le catalogue, les fiches A4, les téléchargements'} et l'Initiative seront à jour dans 3 à 5 minutes.</p>
      {#if result?.url}<p><a href={result.url} target="_blank" rel="noopener">Voir la modification dans le dépôt</a></p>{/if}
      {#if !creature}<p class="forge-publish-note">Les traductions anglaises des textes modifiés et les pictogrammes des capacités nouvelles ou renommées restent à refaire : en attendant, le site anglais affiche le texte français et la fiche montre l'illustration.</p>{/if}
    {:else}
      {#if !configured}
        <p role="alert">La publication n'est pas encore configurée sur ce site : ajoutez les secrets <code>FORGE_PUBLISH_PASSWORD</code> et <code>GITHUB_TOKEN</code> dans Cloudflare Pages (voir web/README.md).</p>
      {/if}
      {#if !rows.length}
        <p>Rien à publier : {creature ? "aucune créature du site n'a été modifiée dans la Forge, et vous n'avez pas créé de créature." : "aucun personnage du site n'a été modifié dans la Forge, et vous n'avez pas créé de personnage."}</p>
      {:else}
        <p>Cochez ce qu'il faut publier. Une copie modifiée <strong>écrase</strong> la version du site ; une fiche créée dans la Forge est <strong>ajoutée</strong> au {creature ? 'bestiaire' : 'catalogue'}.</p>
        {#each [['Modifiés : remplacent la version du site', overwrites], [creature ? 'Nouvelles : ajoutées au bestiaire' : 'Nouveaux : ajoutés au catalogue', additions]] as [title, group]}
          {#if group.length}
            <fieldset class="forge-publish-group">
              <legend>{title}</legend>
              {#each group as row (row.record.id)}
                <div class="forge-publish-row">
                  <label class="forge-publish-pick">
                    <input type="checkbox" bind:checked={row.selected} disabled={phase === 'publishing'} />
                    <span class="forge-publish-name">{row.name}</span>
                    <span class="forge-publish-badge" data-mode={modeOf(row)}>{modeOf(row) === 'overwrite' ? 'Écrase' : 'Nouveau'}</span>
                    {#if row.record.status === STATUS.DRAFT}<span class="forge-publish-draft">brouillon</span>{/if}
                  </label>
                  {#if row.alerts?.length}
                    <ul class="forge-publish-alerts" role="note" aria-label={`À faire pour ${row.name}`}>
                      {#each row.alerts as alert}<li>{alert}</li>{/each}
                    </ul>
                  {/if}
                  {#if row.mode === 'overwrite'}
                    <p class="forge-publish-changes">Modifié : {row.changes.join(', ')}</p>
                  {:else}
                    <label class="forge-publish-id">
                      <span>Adresse sur le site : {creature ? '/bestiaire/' : '/personnages/'}</span>
                      <input bind:value={row.id} spellcheck="false" disabled={phase === 'publishing'} aria-label={`Identifiant de ${row.name}`} />
                    </label>
                    {#if published.has(row.id)}<p class="forge-publish-changes">Existe déjà sur le site : remplacera « {published.get(row.id).name} ».</p>{/if}
                  {/if}
                  {#if row.selected && problem(row)}<p class="forge-publish-problem" role="alert">{problem(row)}</p>{/if}
                </div>
              {/each}
            </fieldset>
          {/if}
        {/each}
        <label class="forge-chatgpt-url">
          <span>Mot de passe de publication</span>
          <input type="password" bind:value={password} autocomplete="current-password" disabled={phase === 'publishing'} />
        </label>
      {/if}
      {#if message}<p class:forge-publish-problem={phase !== 'publishing'} role={phase === 'publishing' ? 'status' : 'alert'}>{message}</p>{/if}
    {/if}
    <div class="forge-confirm-actions">
      {#if phase === 'ready' && rows.length}
        <button type="submit" class="button primary" disabled={!selected.length || blocked || !password || !configured}>
          Publier {selected.length ? noun(selected.length) : ''}
        </button>
      {/if}
      {#if phase === 'publishing'}<button type="button" class="button primary" disabled>Publication…</button>{/if}
      <button type="button" class="button" disabled={phase === 'publishing'} onclick={() => dialog.close()}>Fermer</button>
    </div>
  </form>
</dialog>
