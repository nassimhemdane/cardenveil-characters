<script>
  import { onMount } from 'svelte';
  import { STATUS, isExisting } from '../model/records.js';
  import { NPC_SCHEMA, TIER_RULES } from '../model/npc.js';
  import { npcChecklist, npcDiagnostics, npcPending } from '../rules/npc.js';
  import { withLocks, withSheetLocks } from '../rules/distribution.js';
  import { importFile } from '../model/io.js';
  import { prefs } from '../store/prefs.svelte.js';
  import { STATUS_LABELS, formatDate } from './format.js';
  import Portrait from './Portrait.svelte';
  import SectionShell from './SectionShell.svelte';
  import ImportMergeDialog from './ImportMergeDialog.svelte';
  import CreatureIdentity from './creature/CreatureIdentity.svelte';
  import CreatureStats from './creature/CreatureStats.svelte';
  import CreatureAbstract from './creature/CreatureAbstract.svelte';
  import CreatureProfile from './creature/CreatureProfile.svelte';
  import CreatureDefenses from './creature/CreatureDefenses.svelte';
  import CreatureWeapons from './creature/CreatureWeapons.svelte';
  import CreatureTraits from './creature/CreatureTraits.svelte';
  import CreatureCapacities from './creature/CreatureCapacities.svelte';
  import PrepSection from './sections/PrepSection.svelte';
  import CreatureSummary from './creature/CreatureSummary.svelte';

  let { store, actions, id } = $props();

  const record = $derived(store.find(id));
  const npc = $derived(record?.sheet);
  const isDraft = $derived(actions.editable(record));
  const locked = $derived(isExisting(record) && record?.status === STATUS.DRAFT && !isDraft);
  const name = $derived(npc?.identity?.nom?.trim() ?? '');
  const tier = $derived(TIER_RULES[npc?.identity?.tier]);
  const facts = $derived([tier ? `T${npc.identity.tier} ${tier.name}` : '', npc?.identity?.typeCreature ?? ''].filter(Boolean));

  const SAVE_LABELS = { saved: 'Enregistré', pending: 'Modifications…', saving: 'Enregistrement…', error: 'Échec de l\'enregistrement' };
  // Une saisie sur une valeur calculée du profil abstrait la fixe (rules/distribution.js).
  const updateMany = changes => store.updateMany(id, withLocks(store.find(id).sheet, changes));
  const update = (path, value) => updateMany([{ path, value }]);
  // Créature publiée : sa page dans le bestiaire.
  const siteId = $derived(/^creature:([a-z0-9-]+)$/.exec(record?.origin?.key ?? '')?.[1] ?? '');
  const setSheet = next => store.setSheet(id, withSheetLocks($state.snapshot(store.find(id).sheet), next));

  let importInput = $state();
  let mergeDialog = $state();
  async function pickImport(event) {
    const [file] = event.currentTarget.files ?? [];
    event.currentTarget.value = '';
    if (!file) return;
    const { sheets, errors } = await importFile(file);
    errors.forEach(message => actions.notify(message, 'error'));
    const creatures = sheets.filter(item => item.kind === 'creature');
    if (sheets.length && !creatures.length) actions.notify('Ce fichier contient des personnages, pas des créatures.', 'error');
    if (creatures.length) mergeDialog.open($state.snapshot(npc), creatures, file.name, []);
  }
  function applyImport({ sheet: next, before, changes, mode }) {
    setSheet(next);
    actions.notify(`${mode.label} : ${changes.length} champ${changes.length > 1 ? 's' : ''} mis à jour.`, 'success', { label: 'Annuler', run: () => setSheet(before) });
  }

  // « Synchroniser » : règles (initiative, mouvement, seuils) et suggestions du tier non renseignées.
  const pending = $derived(isDraft && npc ? npcPending(npc) : []);
  function synchronize() {
    const changes = pending;
    if (!changes.length) return;
    const undo = changes.map(change => ({ path: change.path, value: change.from ?? null }));
    updateMany(changes.map(({ path, value }) => ({ path, value })));
    actions.notify(`${changes.length} valeur${changes.length > 1 ? 's' : ''} synchronisée${changes.length > 1 ? 's' : ''} : ${changes.slice(0, 4).map(change => change.label).join(', ')}${changes.length > 4 ? '…' : ''}.`, 'success', { label: 'Annuler', run: () => updateMany(undo) });
  }

  const SECTIONS = [
    { id: 'identite', label: 'Identité' },
    { id: 'caracteristiques', label: 'Caractéristiques' },
    { id: 'abstrait', label: 'Profil abstrait' },
    { id: 'profil', label: 'Profil de combat' },
    { id: 'defenses', label: 'Défenses et compétences' },
    { id: 'armes', label: 'Armes et équipement' },
    { id: 'traits', label: 'Traits, directive et phases' },
    { id: 'capacites', label: 'Capacités' },
    { id: 'synthese', label: 'Synthèse et validation' },
    { id: 'site', label: 'Préparation pour le site' },
  ];
  const STEPS = [
    ['identite', 'Nom, tier (Sbire → Calamité), type, taille.'],
    ['caracteristiques', 'Quatre caractéristiques, 45 + niveau points, de 6 à 24.'],
    ['abstrait', 'Équivalent joueurs : PV, dégâts et actions s\'en déduisent, puis s\'ajustent.'],
    ['profil', 'PV fixes, armure 0–5, initiative, ressources et ruptures selon le tier.'],
    ['defenses', 'Résistances, immunités, vulnérabilités, compétences.'],
    ['armes', 'Une attaque de base au moins : dé, caractéristique, type.'],
    ['traits', 'Traits passifs, déplacements, sens, directive de combat.'],
    ['capacites', 'Attaque gratuite, Assauts (rouge) et Manœuvres (noir), coûts 2 / 5 / 9.'],
    ['synthese', 'Vérifier les avertissements du tracker, exporter, valider.'],
    ['site', 'Archiver les images, résumer et trouver les pictogrammes avant de publier.'],
  ];
  let active = $state(SECTIONS[0].id);
  const checks = $derived(npc ? npcChecklist(npc) : []);
  const diagnostics = $derived(npc ? npcDiagnostics(npc) : []);
  const progress = sectionId => {
    const items = checks.filter(item => item.section === sectionId);
    if (!items.length) return undefined;
    return items.every(item => item.done) ? 'done' : 'partial';
  };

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
  const common = $derived({ npc, update, updateMany, setSheet, schema: NPC_SCHEMA, readonly: !isDraft, confirm: actions.confirm, notify: actions.notify, diagnostics });
</script>

<ImportMergeDialog bind:this={mergeDialog} onapply={applyImport} />

{#if !record}
  <div class="empty-state forge-missing">
    <p class="forge-empty-title">Cette créature est introuvable.</p>
    <button type="button" class="button" onclick={() => actions.list('creature')}>Retour à mes créatures</button>
  </div>
{:else}
  <div class="forge-editor forge-creature" data-status={record.status}>
    <header class="forge-band">
      <a class="forge-back" href="#/creatures">← Mes créatures</a>
      <div class="forge-band-identity">
        <Portrait src={npc.portrait} name={name} size="sm" />
        <div>
          <p class="forge-band-name">{#if name}{name}{:else}<span class="forge-unnamed">Sans nom</span>{/if}</p>
          {#if facts.length}<p class="forge-band-facts">{facts.join(' · ')}</p>{/if}
        </div>
      </div>
      <div class="forge-band-state">
        <label class="forge-tutorial-toggle" title="Affiche des explications sur les champs, les règles et les étapes">
          <input type="checkbox" checked={prefs.tutorial} onchange={event => (prefs.tutorial = event.currentTarget.checked)} /> Tutoriel
        </label>
        <span class="forge-status" data-status={record.status}>{STATUS_LABELS[record.status]}</span>
        {#if isDraft}<span class="forge-save" data-state={store.saveState} aria-live="polite">{SAVE_LABELS[store.saveState]}</span>{/if}
      </div>
      <div class="forge-band-actions">
        {#if isDraft}
          <button type="button" class="forge-action forge-sync" data-pending={pending.length ? 'true' : undefined} disabled={!pending.length}
            title={pending.length ? `Écrit dans la fiche : ${pending.map(change => `${change.label} → ${change.value}`).join(' ; ')}` : 'Règles et suggestions du tier à jour'}
            onclick={synchronize}>{pending.length ? `Synchroniser (${pending.length})` : '✓ Synchronisé'}</button>
          <button type="button" class="forge-action" onclick={() => importInput.click()} title="Importer un JSON cardenveil-npc dans cette créature">Importer</button>
          <input bind:this={importInput} type="file" accept=".json,application/json" hidden onchange={pickImport} />
        {/if}
        <button type="button" class="forge-action" onclick={() => actions.exportSheet(id)}>Exporter</button>
        <a class="forge-action" href={`/initiative/?forge=${encodeURIComponent(id)}`} title="Ajoute cette fiche au combat en cours de l'Initiative">Ouvrir dans l'Initiative</a>
        {#if siteId}<a class="forge-action" href={`/bestiaire/${siteId}/`} target="_blank" rel="noopener" title="La fiche publiée de cette créature, dans le bestiaire du site">Voir sur le site</a>{/if}
        <a class="forge-action" href="/bestiaire/?collection=forge" title="Vos créatures apparaissent dans le bestiaire, collection « Ma Forge »">Voir dans le bestiaire</a>
        <button type="button" class="forge-action" onclick={() => actions.openPublish('creature', id)} title="Ajoute cette créature au bestiaire du site, ou met à jour sa fiche">Publier dans le bestiaire</button>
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
      <p class="forge-banner" role="note">Cette créature a été enregistrée par une version plus récente de la Forge : affichage en lecture seule.</p>
    {:else if locked}
      <p class="forge-banner" role="note">Cette créature vient du site : lecture seule. Cochez « Modifier les PJ et PNJ existants » dans la liste pour la modifier, ou dupliquez-la.</p>
    {:else if !isDraft}
      <p class="forge-banner" role="note">Créature validée {formatDate(record.validatedAt)}. Repassez-la en brouillon pour la modifier, ou dupliquez-la.</p>
    {/if}

    <div class="forge-layout">
      <nav class="forge-toc" aria-label="Sections de la créature">
        <ol>
          {#each SECTIONS as section, index}
            <li><a href={`#section-${section.id}`} aria-current={active === section.id ? 'true' : undefined} data-progress={progress(section.id)} onclick={event => jump(event, section.id)}><span class="forge-toc-number">{index + 1}</span>{section.label}</a></li>
          {/each}
        </ol>
      </nav>
      <div class="forge-sections">
        {#if prefs.tutorial}
          <aside class="forge-steps" aria-label="Étapes de création">
            <p class="section-label">Créer une créature, dans l'ordre</p>
            <ol>{#each STEPS as [sectionId, text], index}<li><button type="button" class="forge-link" onclick={() => jump(null, sectionId)}>{SECTIONS[index].label}</button> <span>{text}</span></li>{/each}</ol>
            <p class="forge-steps-note">Le fichier exporté est celui du bestiaire et du tracker Initiative : il s'ouvre dans <strong>/initiative/</strong> par « Importer ». Les avertissements listés en synthèse sont ceux que le tracker afficherait. Décochez « Tutoriel » pour masquer ces explications.</p>
          </aside>
        {/if}
        {#each SECTIONS as section, index (section.id)}
          <SectionShell {section} {index}>
            {#if section.id === 'identite'}<CreatureIdentity {...common} />
            {:else if section.id === 'caracteristiques'}<CreatureStats {...common} />
            {:else if section.id === 'abstrait'}<CreatureAbstract {...common} />
            {:else if section.id === 'profil'}<CreatureProfile {...common} {synchronize} pendingCount={pending.length} />
            {:else if section.id === 'defenses'}<CreatureDefenses {...common} />
            {:else if section.id === 'armes'}<CreatureWeapons {...common} />
            {:else if section.id === 'traits'}<CreatureTraits {...common} />
            {:else if section.id === 'capacites'}<CreatureCapacities {...common} />
            {:else if section.id === 'synthese'}<CreatureSummary {...common} {record} {actions} {checks} />
            {:else}<PrepSection {store} {record} {actions} editable={isDraft} />{/if}
          </SectionShell>
        {/each}
      </div>
    </div>
  </div>
{/if}
