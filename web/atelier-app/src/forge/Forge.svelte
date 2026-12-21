<script>
  import { onMount } from 'svelte';
  import menuTemplate from '../../../navigation.html?raw';
  import '../../../navigation.css';
  import { createForgeStore } from './store/forgeStore.svelte.js';
  import { createIndexedDbRepository, createMemoryRepository } from './store/repository.js';
  import { downloadSheet } from './model/io.js';
  import { KINDS, isEditable } from './model/records.js';
  import { prefs } from './store/prefs.svelte.js';
  import { normalizeSheet } from './rules/sync.js';
  import CharacterList from './ui/CharacterList.svelte';
  import CharacterEditor from './ui/CharacterEditor.svelte';
  import CreatureEditor from './ui/CreatureEditor.svelte';
  import ConfirmDialog from './ui/ConfirmDialog.svelte';

  const siteMenu = menuTemplate.replace('__CURRENT__', '/forge/')
    .replace('href="/forge/"', 'href="/forge/" aria-current="page"');

  const repository = 'indexedDB' in globalThis ? createIndexedDbRepository() : createMemoryRepository();
  // Après chaque modification : bonus de compétence et emplacements (personnage), cohérence (créature).
  // Les fiches chargées depuis le site restent en lecture seule tant que l'option n'est pas cochée.
  const store = createForgeStore(repository, { normalize: normalizeSheet, editExisting: () => prefs.editExisting });

  // Routes : #/ personnages · #/creatures créatures · #/p/<id> éditeur de personnage · #/c/<id> éditeur de créature.
  const parseRoute = hash => {
    const edit = /^#\/(p|c)\/([^/?#]+)/.exec(hash);
    if (edit) return { view: 'edit', kind: edit[1] === 'c' ? KINDS.CREATURE : KINDS.CHARACTER, id: decodeURIComponent(edit[2]) };
    return { view: 'list', kind: /^#\/creatures/.test(hash) ? KINDS.CREATURE : KINDS.CHARACTER };
  };
  let route = $state(parseRoute(location.hash));
  let notices = $state([]);
  let confirmDialog;

  function notify(text, kind = 'info', action = null) {
    const notice = { id: crypto.randomUUID?.() ?? String(Math.random()), text, kind, action };
    notices = [...notices, notice].slice(-3);
    if (kind !== 'error') setTimeout(() => dismiss(notice.id), 6000);
  }
  const dismiss = id => { notices = notices.filter(notice => notice.id !== id); };
  const nameOf = record => record?.sheet?.identity?.nom?.trim() || (record?.kind === KINDS.CREATURE ? 'cette créature sans nom' : 'ce personnage sans nom');
  const editHash = record => `#/${record.kind === KINDS.CREATURE ? 'c' : 'p'}/${encodeURIComponent(record.id)}`;

  const actions = {
    confirm: options => confirmDialog.ask(options),
    notify,
    open: id => { const record = store.find(id); location.hash = record ? editHash(record) : `#/p/${encodeURIComponent(id)}`; },
    list: (kind = route.kind) => { location.hash = kind === KINDS.CREATURE ? '#/creatures' : '#/'; },
    async create(kind = KINDS.CHARACTER) {
      const record = await store.create(kind);
      location.hash = editHash(record);
    },
    async importFiles(files) {
      if (!files?.length) return;
      const report = await store.importFiles([...files]);
      const count = report.created.length;
      if (count) notify(count === 1 ? `${nameOf(report.created[0])} importé comme brouillon.` : `${count} fiches importées comme brouillons.`, 'success');
      report.notices.forEach(text => notify(text));
      report.errors.forEach(text => notify(text, 'error'));
    },
    editable: record => isEditable(record, prefs.editExisting),
    /** Charge tous les PJ du catalogue et tous les PNJ du bestiaire publiés sur le site. */
    async loadExisting() {
      const fetchText = async url => {
        const response = await fetch(url, { cache: 'no-cache' });
        if (!response.ok) throw new Error(`réponse ${response.status}`);
        return response.text();
      };
      const report = await store.loadExisting([
        { url: '/data/characters.json', kind: KINDS.CHARACTER },
        { url: '/data/bestiaire/all.json', kind: KINDS.CREATURE },
      ], fetchText);
      const parts = [];
      if (report.created) parts.push(`${report.created} fiche${report.created > 1 ? 's' : ''} chargée${report.created > 1 ? 's' : ''}`);
      if (report.skipped) parts.push(`${report.skipped} déjà présente${report.skipped > 1 ? 's' : ''}, conservée${report.skipped > 1 ? 's' : ''} telle${report.skipped > 1 ? 's' : ''} quelle${report.skipped > 1 ? 's' : ''}`);
      notify(parts.length ? `Fiches du site : ${parts.join(' ; ')}.` : 'Aucune fiche trouvée sur le site.', report.created ? 'success' : 'info');
      if (report.errors.length) notify(`${report.errors.length} fiche${report.errors.length > 1 ? 's' : ''} non chargée${report.errors.length > 1 ? 's' : ''} : ${report.errors.slice(0, 3).map(text => text.split('\n')[0]).join(' · ')}${report.errors.length > 3 ? '…' : ''}`, 'error');
    },
    exportSheet(id) {
      const record = store.find(id);
      if (record) downloadSheet($state.snapshot(record.sheet));
    },
    async duplicate(id) {
      const copy = await store.duplicate(id);
      if (copy) notify(`Copie créée en brouillon : ${nameOf(copy)}.`, 'success');
      return copy;
    },
    rename: (id, name) => store.rename(id, name),
    async validate(id) {
      const record = store.find(id);
      const ok = await confirmDialog.ask({
        title: record?.kind === KINDS.CREATURE ? 'Valider la créature' : 'Valider le personnage',
        message: `${nameOf(record)} passera en lecture seule. Vous pourrez repasser en brouillon à tout moment pour modifier.`,
        confirmLabel: 'Valider',
      });
      if (ok) { await store.validate(id); notify(`${nameOf(record)} est validé.`, 'success'); }
    },
    async reopen(id) {
      const record = store.find(id);
      const ok = await confirmDialog.ask({ title: 'Repasser en brouillon', message: `${nameOf(record)} redeviendra modifiable et perdra son statut validé.`, confirmLabel: 'Repasser en brouillon' });
      if (ok) await store.reopen(id);
    },
    async remove(id) {
      const record = store.find(id);
      const ok = await confirmDialog.ask({
        title: 'Supprimer',
        message: `${nameOf(record)} sera définitivement supprimé de ce navigateur. Exportez d'abord si vous souhaitez conserver la fiche.`,
        confirmLabel: 'Supprimer',
        danger: true,
      });
      if (!ok) return false;
      await store.remove(id);
      notify(`${nameOf(record)} a été supprimé.`);
      if (route.view === 'edit' && route.id === id) actions.list(record?.kind);
      return true;
    },
  };

  onMount(() => {
    store.load();
    const onHash = () => { store.flush(); route = parseRoute(location.hash); window.scrollTo(0, 0); };
    const flush = () => store.flush();
    const beforeUnload = event => { if (store.saveState === 'pending' || store.saveState === 'saving') { store.flush(); event.preventDefault(); } };
    addEventListener('hashchange', onHash);
    addEventListener('pagehide', flush);
    addEventListener('beforeunload', beforeUnload);
    document.addEventListener('visibilitychange', flush);
    return () => {
      removeEventListener('hashchange', onHash);
      removeEventListener('pagehide', flush);
      removeEventListener('beforeunload', beforeUnload);
      document.removeEventListener('visibilitychange', flush);
    };
  });
</script>

<header class="site-header" id="cv-navigation">{@html siteMenu}</header>

<main class="forge" data-view={route.view}>
  {#if !store.ready}
    <p class="forge-loading">Chargement…</p>
  {:else if store.loadError}
    <div class="empty-state forge-error" role="alert">{store.loadError}</div>
  {:else if route.view === 'edit' && route.kind === KINDS.CREATURE}
    {#key route.id}<CreatureEditor {store} {actions} id={route.id} />{/key}
  {:else if route.view === 'edit'}
    {#key route.id}<CharacterEditor {store} {actions} id={route.id} />{/key}
  {:else}
    <CharacterList {store} {actions} kind={route.kind} />
  {/if}
</main>

<div class="forge-notices" aria-live="polite">
  {#each notices as notice (notice.id)}
    <div class="forge-notice" data-kind={notice.kind} role={notice.kind === 'error' ? 'alert' : 'status'}>
      <p>{notice.text}</p>
      {#if notice.action}<button type="button" class="forge-action" onclick={() => { notice.action.run(); dismiss(notice.id); }}>{notice.action.label}</button>{/if}
      <button type="button" class="forge-notice-close" aria-label="Fermer" onclick={() => dismiss(notice.id)}>×</button>
    </div>
  {/each}
</div>

<ConfirmDialog bind:this={confirmDialog} />
