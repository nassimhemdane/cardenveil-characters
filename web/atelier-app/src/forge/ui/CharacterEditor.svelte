<script>
  import { onMount } from 'svelte';
  import { MODES, STATUS, isExisting } from '../model/records.js';
  import { SECTIONS } from '../reference/index.js';
  import { checklist } from '../rules/summary.js';
  import { synchronization } from '../rules/sync.js';
  import { importFile } from '../model/io.js';
  import { prefs } from '../store/prefs.svelte.js';
  import { STATUS_LABELS, formatDate } from './format.js';
  import Portrait from './Portrait.svelte';
  import SectionShell from './SectionShell.svelte';
  import ImportMergeDialog from './ImportMergeDialog.svelte';
  import RacePicker from './RacePicker.svelte';
  import IdentitySection from './sections/IdentitySection.svelte';
  import StatsSection from './sections/StatsSection.svelte';
  import DerivedSection from './sections/DerivedSection.svelte';
  import SkillsSection from './sections/SkillsSection.svelte';
  import TraitsSection from './sections/TraitsSection.svelte';
  import TotemSection from './sections/TotemSection.svelte';
  import EquipmentSection from './sections/EquipmentSection.svelte';
  import NarrativeSection from './sections/NarrativeSection.svelte';
  import SummarySection from './sections/SummarySection.svelte';
  import PrepSection from './sections/PrepSection.svelte';
  const PREP_SECTION = { id: 'site', label: 'Préparation pour le site', ready: true };

  let { store, actions, id } = $props();

  const record = $derived(store.find(id));
  // Personnage publié : sa page sur le site (/personnages/<id>/).
  const siteId = $derived(/^character:([a-z0-9-]+)$/.exec(record?.origin?.key ?? '')?.[1] ?? '');
  const sitePage = $derived(siteId ? `/personnages/${siteId}/` : '');
  const sheet = $derived(record?.sheet);
  const mode = $derived(record?.mode ?? 'aventure');
  const isDraft = $derived(actions.editable(record));
  const locked = $derived(isExisting(record) && record?.status === STATUS.DRAFT && !isDraft);
  const name = $derived(sheet?.identity?.nom?.trim() ?? '');
  const facts = $derived([sheet?.identity?.race, String(sheet?.identity?.niveau ?? '').trim() ? `Niveau ${sheet.identity.niveau}` : ''].filter(value => String(value ?? '').trim()));

  const SAVE_LABELS = { saved: 'Enregistré', pending: 'Modifications…', saving: 'Enregistrement…', error: 'Échec de l\'enregistrement' };
  const update = (path, value) => store.update(id, path, value);
  const updateMany = changes => store.updateMany(id, changes);
  const setSheet = next => store.setSheet(id, next);

  // Import d'un JSON dans ce personnage, avec choix de la priorité.
  let importInput = $state();
  let mergeDialog = $state();
  async function pickImport(event) {
    const [file] = event.currentTarget.files ?? [];
    event.currentTarget.value = '';
    if (!file) return;
    const { sheets, errors } = await importFile(file);
    errors.forEach(message => actions.notify(message, 'error'));
    if (sheets.length) mergeDialog.open($state.snapshot(sheet), sheets, file.name, [...new Set(sheets.flatMap(item => item.notices))]);
  }
  function applyImport({ sheet: next, before, changes, mode: merge }) {
    setSheet(next);
    actions.notify(`${merge.label} : ${changes.length} champ${changes.length > 1 ? 's' : ''} mis à jour.`, 'success', { label: 'Annuler', run: () => setSheet(before) });
  }

  // Race : une seule fenêtre pour Identité et Race/traits.
  let racePicker = $state();
  const pickRace = () => racePicker.open(sheet?.identity?.race ?? '');

  // « Synchroniser » : calculs, équipement, bonus raciaux et coûts des capacités, en une fois.
  const pendingSync = $derived(isDraft && sheet ? synchronization(sheet) : []);
  function synchronize() {
    const changes = pendingSync;
    if (!changes.length) return;
    const undo = changes.map(change => ({ path: change.path, value: change.from ?? '' }));
    updateMany(changes.map(({ path, value }) => ({ path, value })));
    const names = changes.slice(0, 4).map(change => change.label).join(', ');
    actions.notify(`${changes.length} valeur${changes.length > 1 ? 's' : ''} synchronisée${changes.length > 1 ? 's' : ''} : ${names}${changes.length > 4 ? '…' : ''}.`, 'success', { label: 'Annuler', run: () => updateMany(undo) });
  }

  let active = $state(SECTIONS[0].id);
  const checks = $derived(sheet ? checklist(sheet) : []);
  const progress = sectionId => {
    const items = checks.filter(item => item.section === sectionId);
    if (!items.length) return undefined;
    return items.every(item => item.done) ? 'done' : 'partial';
  };

  const STEPS = [
    ['identite', 'Nom, race, alignement.'],
    ['caracteristiques', '52 points, valeurs paires de 0 à 18.'],
    ['derivees', 'PV, mouvement, initiative… calculés puis synchronisés.'],
    ['competences', '4 maîtrises, selon les modificateurs.'],
    ['traits', 'Traits de la race, bonus chiffrés, feats.'],
    ['totem', 'Le Totem, puis les capacités qui l\'exploitent.'],
    ['equipement', 'Armes et pièces, équipées depuis le sac.'],
    ['narratif', 'Background, Goal, 4 aspects.'],
    ['synthese', 'Relire, exporter, valider.'],
  ];

  onMount(() => {
    const observer = new IntersectionObserver(entries => {
      const visible = entries.filter(entry => entry.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
      if (visible[0]) active = visible[0].target.dataset.section;
    }, { rootMargin: '-100px 0px -60% 0px' });
    document.querySelectorAll('.forge-section').forEach(node => observer.observe(node));
    return () => observer.disconnect();
  });

  function jump(event, sectionId) {
    event?.preventDefault();
    document.getElementById(`section-${sectionId}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    active = sectionId;
  }
</script>

<ImportMergeDialog bind:this={mergeDialog} onapply={applyImport} />
<RacePicker bind:this={racePicker} onpick={race => update('identity.race', race.label)} />

{#if !record}
  <div class="empty-state forge-missing">
    <p class="forge-empty-title">Ce personnage est introuvable.</p>
    <p>Il a peut-être été supprimé, ou enregistré dans un autre navigateur.</p>
    <button type="button" class="button" onclick={actions.list}>Retour à mes personnages</button>
  </div>
{:else}
  <div class="forge-editor" data-status={record.status}>
    <header class="forge-band">
      <a class="forge-back" href="#/">← Mes personnages</a>
      <div class="forge-band-identity">
        <Portrait src={sheet.portrait} name={name} size="sm" />
        <div>
          <p class="forge-band-name">{#if name}{name}{:else}<span class="forge-unnamed">Sans nom</span>{/if}</p>
          {#if facts.length}<p class="forge-band-facts">{facts.join(' · ')}</p>{/if}
        </div>
      </div>
      <div class="forge-band-state">
        <span class="forge-modes" role="radiogroup" aria-label="Cadre de jeu">
          {#each MODES as item (item.id)}
            <button type="button" class="chip" class:active={mode === item.id} role="radio" aria-checked={mode === item.id} disabled={!item.ready || !isDraft}
              title={item.ready ? item.label : `${item.label} — ${item.note}`} onclick={() => item.ready && store.setMode(id, item.id)}>{item.label}{#if !item.ready} <small>bientôt</small>{/if}</button>
          {/each}
        </span>
        <label class="forge-tutorial-toggle" title="Affiche des explications sur les champs, les calculs et les étapes de création">
          <input type="checkbox" checked={prefs.tutorial} onchange={event => (prefs.tutorial = event.currentTarget.checked)} /> Tutoriel
        </label>
        <span class="forge-status" data-status={record.status}>{STATUS_LABELS[record.status]}</span>
        {#if isDraft}<span class="forge-save" data-state={store.saveState} aria-live="polite">{SAVE_LABELS[store.saveState]}</span>{/if}
      </div>
      <div class="forge-band-actions">
        {#if isDraft}
          <button type="button" class="forge-action forge-sync" data-pending={pendingSync.length ? 'true' : undefined} disabled={!pendingSync.length}
            title={pendingSync.length ? `Écrit dans la fiche : ${pendingSync.map(change => `${change.label} → ${change.value}`).join(' ; ')}` : 'Toutes les valeurs calculées sont à jour'}
            onclick={synchronize}>{pendingSync.length ? `Synchroniser (${pendingSync.length})` : '✓ Synchronisé'}</button>
          <button type="button" class="forge-action" onclick={() => importInput.click()} title="Importer un JSON dans ce personnage, en choisissant la priorité">Importer</button>
          <input bind:this={importInput} type="file" accept=".json,application/json" hidden onchange={pickImport} />
        {/if}
        <button type="button" class="forge-action" onclick={() => actions.exportSheet(id)}>Exporter</button>
        {#if sitePage}<a class="forge-action" href={sitePage} target="_blank" rel="noopener" title="La fiche publiée de ce personnage, sur la page Personnages du site">Voir sur le site</a>{/if}
        <a class="forge-action" href={`/initiative/?forge=${encodeURIComponent(id)}`} title="Ajoute cette fiche au combat en cours de l'Initiative">Ouvrir dans l'Initiative</a>
        <button type="button" class="forge-action" onclick={() => actions.sendToChatgpt(id)} title="Rend la fiche lisible par ChatGPT (connecteur Forge), pour qu'il la retouche">Envoyer à ChatGPT</button>
        <button type="button" class="forge-action" onclick={async () => { const copy = await actions.duplicate(id); if (copy) actions.open(copy.id); }}>Dupliquer</button>
        {#if isDraft}
          <button type="button" class="forge-action forge-action-danger" onclick={() => actions.remove(id)}>Supprimer</button>
          <button type="button" class="button primary" onclick={() => actions.validate(id)}>Valider</button>
        {:else if !record.readOnly && !locked}
          <button type="button" class="button" onclick={() => actions.reopen(id)}>Repasser en brouillon</button>
        {/if}
      </div>
    </header>

    {#if record.readOnly}
      <p class="forge-banner" role="note">Ce personnage a été enregistré par une version plus récente de la Forge : il est affiché en lecture seule.</p>
    {:else if locked}
      <p class="forge-banner" role="note">Ce personnage vient du site : lecture seule. Cochez « Modifier les PJ et PNJ existants » dans la liste pour la modifier, ou dupliquez-la.</p>
    {:else if !isDraft}
      <p class="forge-banner" role="note">Personnage validé {formatDate(record.validatedAt)}. La fiche est en lecture seule : repassez-la en brouillon pour la modifier, ou dupliquez-la pour en faire une variante.</p>
    {/if}

    <div class="forge-layout">
      <nav class="forge-toc" aria-label="Sections du personnage">
        <ol>
          {#each SECTIONS as section, index}
            <li>
              <a href={`#section-${section.id}`} aria-current={active === section.id ? 'true' : undefined} data-progress={progress(section.id)} onclick={event => jump(event, section.id)}>
                <span class="forge-toc-number">{index + 1}</span>{section.label}
              </a>
            </li>
          {/each}
          <li>
            <a href="#section-site" aria-current={active === 'site' ? 'true' : undefined} onclick={event => jump(event, 'site')}>
              <span class="forge-toc-number">{SECTIONS.length + 1}</span>{PREP_SECTION.label}
            </a>
          </li>
        </ol>
      </nav>

      <div class="forge-sections">
        {#if prefs.tutorial}
          <aside class="forge-steps" aria-label="Étapes de création">
            <p class="section-label">Créer un personnage, dans l'ordre</p>
            <ol>
              {#each STEPS as [sectionId, text], index}
                <li><button type="button" class="forge-link" onclick={() => jump(null, sectionId)}>{SECTIONS[index].label}</button> <span>{text}</span></li>
              {/each}
            </ol>
            <p class="forge-steps-note">Chaque section peut être reprise à tout moment. En mode <strong>Aventure</strong>, il n'y a ni progression ni maîtrises d'armes ou de couleurs : ces axes appartiennent au mode Campagne, encore en conception. Décochez « Tutoriel » dans le bandeau pour masquer ces explications.</p>
          </aside>
        {/if}
        {#each SECTIONS as section, index (section.id)}
          <SectionShell {section} {index}>
            {#if section.id === 'identite'}
              <IdentitySection {sheet} {update} {pickRace} readonly={!isDraft} />
            {:else if section.id === 'caracteristiques'}
              <StatsSection {sheet} {update} readonly={!isDraft} />
            {:else if section.id === 'derivees'}
              <DerivedSection {sheet} {update} {updateMany} {synchronize} pendingCount={pendingSync.length} readonly={!isDraft} />
            {:else if section.id === 'competences'}
              <SkillsSection {sheet} {updateMany} readonly={!isDraft} />
            {:else if section.id === 'traits'}
              <TraitsSection {sheet} {update} {updateMany} {pickRace} confirm={actions.confirm} readonly={!isDraft} />
            {:else if section.id === 'totem'}
              <TotemSection {sheet} {update} {setSheet} {mode} confirm={actions.confirm} notify={actions.notify} readonly={!isDraft} />
            {:else if section.id === 'equipement'}
              <EquipmentSection {sheet} {update} {setSheet} confirm={actions.confirm} readonly={!isDraft} />
            {:else if section.id === 'narratif'}
              <NarrativeSection {sheet} {update} readonly={!isDraft} />
            {:else if section.id === 'synthese'}
              <SummarySection {sheet} {record} {actions} readonly={!isDraft} />
            {/if}
          </SectionShell>
        {/each}
        <SectionShell section={PREP_SECTION} index={SECTIONS.length}>
          <PrepSection {store} {record} {actions} editable={isDraft} />
        </SectionShell>
      </div>
    </div>
  </div>
{/if}
