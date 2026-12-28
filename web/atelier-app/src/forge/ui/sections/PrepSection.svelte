<script>
  // Préparation pour le site : archiveur d'images, résumé et difficulté (Gemini), pictogrammes
  // (étape 1 : Gemini annote les capacités dans l'ontologie ; étape 2 : picto_model choisit les icônes).
  import { archiveSheetImages } from '../../model/imageArchive.js';
  import { KINDS } from '../../model/records.js';
  import { loadModel, mapCharacter, mappingEntry } from '../../pictos/model.js';
  import { STEPS, STEP_LABELS, annotate, generateMetadata, publicId, signatures, stepState } from '../../store/prep.js';
  import { rememberPassword, savedPassword } from '../../store/publish.js';
  import Tip from '../Tip.svelte';

  let { store, record, actions, editable = false } = $props();

  const sheet = $derived(record.sheet);
  const creature = $derived(record.kind === KINDS.CREATURE);
  const id = $derived(publicId(record));
  const states = $derived(Object.fromEntries(Object.values(STEPS).map(step => [step, stepState(record, step)])));
  const STATE_LABELS = { done: 'Fait', stale: 'À refaire', todo: 'À faire', none: 'Sans objet' };
  const DIFFICULTIES = [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5];
  const SUIT_COLORS = { spade: '#27408b', heart: '#b3263a', diamond: '#c46a0a', club: '#1f7a4a', red: '#b42332', black: '#222521' };

  let busy = $state('');
  let password = $state(savedPassword());
  let asking = $state(false);
  const metadata = $derived(record.prep?.metadata?.value ?? null);
  const vocabulary = $derived(record.prep?.metadata?.vocabulary ?? []);
  const pictos = $derived(record.prep?.pictos ?? null);

  const snapshot = () => $state.snapshot(store.find(record.id).sheet);

  async function withPassword(run) {
    if (!password) { asking = true; return; }
    try {
      await run(password);
      rememberPassword(password);
      asking = false;
    } catch (error) {
      if (/mot de passe/i.test(error.message)) { password = ''; asking = true; }
      throw error;
    }
  }

  async function step(name, run) {
    busy = name;
    try { await run(); }
    catch (error) { actions.notify(`${STEP_LABELS[name]} : ${error.message}`, 'error'); }
    finally { busy = ''; }
  }

  const archive = () => step(STEPS.IMAGES, async () => {
    const before = snapshot();
    const changes = await archiveSheetImages(before);
    if (changes.length) store.updateMany(record.id, changes);
    const after = snapshot();
    const size = value => (typeof value === 'string' ? value.length : 0);
    const saved = changes.reduce((total, change) => total + size(change.value), 0);
    await store.setPrep(record.id, STEPS.IMAGES, { signature: signatures[STEPS.IMAGES](after), at: new Date().toISOString(), count: changes.length });
    actions.notify(changes.length ? `${changes.length} image${changes.length > 1 ? 's' : ''} archivée${changes.length > 1 ? 's' : ''} (${Math.round(saved * 0.75 / 1024)} Ko au total).` : 'Images déjà au format d’archive.', 'success');
  });

  const summarize = () => step(STEPS.METADATA, () => withPassword(async key => {
    const current = snapshot();
    const result = await generateMetadata(current, key);
    await store.setPrep(record.id, STEPS.METADATA, {
      value: result.metadata, vocabulary: result.vocabulary ?? [], model: result.model,
      signature: signatures[STEPS.METADATA](current), at: new Date().toISOString(),
    });
    actions.notify('Résumé et difficulté proposés par Gemini : relisez-les avant de publier.', 'success');
  }));

  function editMetadata(field, value) {
    const current = record.prep.metadata;
    store.setPrep(record.id, STEPS.METADATA, { ...$state.snapshot(current), value: { ...$state.snapshot(current.value), [field]: value }, published: false });
  }
  const toggleClass = (name, on) => editMetadata('class', on ? [...metadata.class, name] : metadata.class.filter(item => item !== name));

  const findPictos = () => step(STEPS.PICTOS, () => withPassword(async key => {
    const current = snapshot();
    const [{ annotation, warnings }, model] = await Promise.all([annotate(current, id, key), loadModel()]);
    const result = mapCharacter(model, annotation);
    const names = new Map((current.capacities ?? []).map((capacity, index) => [`${id}:capacity:${index + 1}`, capacity?.name ?? '']));
    names.set(`${id}:totem:1`, current.totem?.nom ?? '');
    const mapping = {};
    for (const item of result.items) {
      const key = item.ability_id.includes(':totem:') ? 'totem' : item.ability_id.split(':').pop();
      const entry = mappingEntry(names.get(item.ability_id), item);
      if (entry) mapping[key] = entry;
    }
    await store.setPrep(record.id, STEPS.PICTOS, {
      annotation, result, mapping, model: result.model, annotator: annotation.annotator,
      signature: signatures[STEPS.PICTOS](current), at: new Date().toISOString(),
    });
    warnings.forEach(text => actions.notify(text));
    actions.notify(`${Object.keys(mapping).length} pictogramme${Object.keys(mapping).length > 1 ? 's' : ''} choisi${Object.keys(mapping).length > 1 ? 's' : ''} par picto_model.`, 'success');
  }));

  const pictoRows = $derived((() => {
    if (!pictos?.mapping) return [];
    const rows = (sheet.capacities ?? []).map((capacity, index) => ({ key: String(index + 1), name: capacity?.name || `Capacité ${index + 1}`, suit: capacity?.cost?.color }));
    if (sheet.totem?.nom || sheet.totem?.description) rows.push({ key: 'totem', name: sheet.totem?.nom || 'Totem', suit: 'totem' });
    const primary = new Map((pictos.annotation?.items ?? []).map(item => [item.ability_id.includes(':totem:') ? 'totem' : item.ability_id.split(':').pop(),
      item.themes.filter(theme => theme.role === 'primary').map(theme => theme.concept).join(', ')]));
    return rows.map(row => ({ ...row, entry: pictos.mapping[row.key] ?? null, concepts: primary.get(row.key) ?? '' }));
  })());
</script>

<div class="forge-prep">
  <Tip>Ces trois outils préparent la publication sur le site. Ils sont facultatifs : la fenêtre « {creature ? 'Publier dans le bestiaire' : 'Publier sur le site'} » signale ce qui n'a pas été fait. Le résumé et l'annotation des capacités sont faits par <strong>Gemini</strong> ; le choix des pictogrammes par <strong>picto_model</strong>, un modèle sans IA générative qui ne voit que l'annotation.</Tip>

  {#if asking}
    <label class="forge-prep-password">
      <span>Mot de passe de publication (demandé pour utiliser Gemini)</span>
      <input type="password" bind:value={password} autocomplete="current-password" />
    </label>
  {/if}

  <article class="forge-prep-step" data-state={states.images}>
    <header>
      <h3>{STEP_LABELS.images}</h3>
      <span class="forge-prep-state" data-state={states.images}>{STATE_LABELS[states.images]}</span>
    </header>
    <p>Réduit le portrait à 1400 px et les autres images à 512 px s'ils sont plus grands, en PNG sans perte : aucune compression visible.</p>
    <button type="button" class="button" disabled={!editable || busy !== '' || states.images === 'none'} onclick={archive}>
      {busy === 'images' ? 'Archivage…' : 'Archiver les images'}
    </button>
    {#if !editable && states.images !== 'none'}<p class="forge-prep-note">Fiche en lecture seule : l'archiveur modifie les images.</p>{/if}
  </article>

  <article class="forge-prep-step" data-state={states.metadata}>
    <header>
      <h3>{STEP_LABELS.metadata}</h3>
      <span class="forge-prep-state" data-state={states.metadata}>{STATE_LABELS[states.metadata]}</span>
    </header>
    <p>{creature ? 'Gemini lit la fiche et propose une description de la créature, un résumé de sa façon de combattre et la difficulté à la jouer pour le MJ, sans rien inventer.' : 'Gemini lit la fiche et propose le résumé du lore, le résumé du gameplay, la difficulté et la classe du catalogue, sans rien inventer.'}</p>
    <button type="button" class="button" disabled={busy !== ''} onclick={summarize}>
      {busy === 'metadata' ? 'Gemini rédige…' : metadata ? 'Régénérer avec Gemini' : 'Générer avec Gemini'}
    </button>
    {#if metadata}
      <div class="forge-prep-fields">
        <label><span>{creature ? 'Description' : 'Résumé du lore'}</span><textarea rows="2" value={metadata.loreSummary} onchange={event => editMetadata('loreSummary', event.currentTarget.value.replace(/\s+/g, ' ').trim())}></textarea></label>
        <label><span>{creature ? 'Façon de combattre' : 'Résumé du gameplay'}</span><textarea rows="2" value={metadata.gameplaySummary} onchange={event => editMetadata('gameplaySummary', event.currentTarget.value.replace(/\s+/g, ' ').trim())}></textarea></label>
        <label><span>Difficulté</span>
          <select value={metadata.difficulty == null ? '' : String(metadata.difficulty)} onchange={event => editMetadata('difficulty', event.currentTarget.value ? Number(event.currentTarget.value) : null)}>
            <option value="">Non évaluée</option>
            {#each DIFFICULTIES as value}<option value={String(value)}>{String(value).replace('.', ',')} / 5</option>{/each}
          </select>
        </label>
        {#if vocabulary.length}
          <fieldset><legend>Classe</legend>
            {#each vocabulary as name}
              <label class="forge-prep-check"><input type="checkbox" checked={metadata.class.includes(name)} onchange={event => toggleClass(name, event.currentTarget.checked)} />{name}</label>
            {/each}
          </fieldset>
        {/if}
      </div>
    {/if}
  </article>

  <article class="forge-prep-step" data-state={states.pictos}>
    <header>
      <h3>{STEP_LABELS.pictos}</h3>
      <span class="forge-prep-state" data-state={states.pictos}>{STATE_LABELS[states.pictos]}</span>
    </header>
    <p>Étape 1 : Gemini traduit chaque capacité et le totem en concepts de l'ontologie V0.4, sans voir aucune icône. Étape 2 : picto_model choisit un pictogramme par capacité, sans doublon, à partir de ces seuls concepts. {creature ? 'Ils remplacent les pictogrammes choisis par défaut sur la page du bestiaire et la fiche PDF.' : 'Ils s\'affichent en mode « Pictogrammes » sur le site.'}</p>
    <button type="button" class="button" disabled={busy !== '' || states.pictos === 'none'} onclick={findPictos}>
      {busy === 'pictos' ? 'Recherche…' : pictos ? 'Relancer' : 'Trouver les pictogrammes'}
    </button>
    {#if pictoRows.length}
      <ul class="forge-prep-pictos">
        {#each pictoRows as row (row.key)}
          <li>
            {#if row.entry}
              <span class="forge-prep-picto" style={`--picto: url("${row.entry.icon}"); --suit: ${SUIT_COLORS[row.suit] ?? '#a8801f'}`} role="img" aria-label={row.entry.credit}>
                {#if row.entry.badge}<img class="forge-prep-badge" src={row.entry.badge} alt="" />{/if}
              </span>
            {:else}<span class="forge-prep-picto is-empty" aria-hidden="true"></span>{/if}
            <span class="forge-prep-picto-text"><strong>{row.name}</strong><small>{row.entry ? row.entry.credit : 'Aucun concept utilisable'}{row.concepts ? ` · ${row.concepts}` : ''}</small></span>
          </li>
        {/each}
      </ul>
    {/if}
  </article>
</div>
