<script>
  import { onMount } from 'svelte';
  import { Upload, Search, Download } from '@lucide/svelte';
  import { exportSheet, install, installed, isIos, watchInstall } from './phoneMode.js';
  import BottomSheet from './BottomSheet.svelte';
  import { isImageUrl, raceLabel } from '../vendor/characterSheet.js';
  let { game, sheet, saved, catalogue, loading, loadCatalogue, openCharacter, importFile, reset, onexit, ondone } = $props();
  let query = $state(''), confirming = $state(null), busy = $state(false), picker = $state(null), browsing = $state(false), installable = $state(false);
  // Light portraits made by the site build; the full portrait is the fallback.
  let thumbnails = $state.raw(null);
  function browse() {
    browsing = true; loadCatalogue();
    thumbnails ?? fetch('/data/thumbnails.json').then(r => r.ok ? r.json() : {}).catch(() => ({})).then(list => thumbnails = list);
  }
  const plain = text => String(text ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  let found = $derived(catalogue.filter(c => plain(`${c.identity?.nom} ${raceLabel(c.identity?.race)}`).includes(plain(query.trim()))));
  onMount(() => watchInstall(value => installable = value));
  async function run(action) {
    confirming = null; browsing = false; busy = true;
    try { if (await action()) ondone(); } finally { busy = false; }
  }
  // Nothing to lose on an empty sheet: load straight away.
  function ask(request) { if (sheet?.identity?.nom || request.always) confirming = request; else run(request.action); }
  function chooseFile(event) {
    const file = event.currentTarget.files[0]; event.currentTarget.value = '';
    if (file) ask({ title: 'Remplacer le personnage ?', text: `« ${sheet?.identity?.nom} » sera remplacé par le contenu de ${file.name}. La main actuelle est conservée.`, label: 'Importer', action: () => importFile(file) });
  }
</script>

<div class="phone-scroll" aria-busy={busy}>
  <section class="phone-panel">
    <strong>Personnage</strong>
    <input class="phone-file" bind:this={picker} type="file" aria-label="Fichier du personnage" onchange={chooseFile} />
    <button class="phone-primary" disabled={busy} onclick={() => picker.click()}><Upload size={18} /> {busy ? 'Chargement…' : 'Importer un fichier'}</button>
    <p>Fiche .rpsheet.json ou archive .zip enregistrée sur ce téléphone.</p>
    <button disabled={busy} onclick={browse}><Search size={18} /> Choisir dans le catalogue</button>
    {#if sheet?.identity?.nom}<button disabled={busy} onclick={() => exportSheet($state.snapshot(sheet))}><Download size={18} /> Sauvegarder ma fiche</button>{/if}
  </section>
  <details class="phone-panel phone-journal"><summary><strong>Journal d’actions</strong><small>{game.logs.length}</small></summary><ol>{#each [...game.logs].reverse() as entry (entry.id)}<li><time>{new Date(entry.ts).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</time><span>{entry.msg}</span></li>{:else}<li>Aucune action.</li>{/each}</ol></details>
  {#if !installed() && (installable || isIos())}<section class="phone-panel"><strong>Installer sur ce téléphone</strong>
    {#if installable}<p>Une icône sur l’écran d’accueil, le plein écran et le jeu hors connexion.</p><button onclick={install}>Installer Cardenveil</button>
    {:else}<p>Dans Safari, touchez Partager puis « Sur l’écran d’accueil » pour jouer en plein écran. L’application installée peut avoir sa propre sauvegarde : gardez une copie avec « Sauvegarder ma fiche » avant de changer.</p>{/if}</section>{/if}
  <section class="phone-panel">
    <strong>Session</strong><p>{saved || 'Sauvegarde locale'}</p>
    <a class="phone-link" href="/regles/">Consulter les règles</a>
    <button onclick={onexit}>Quitter le mode téléphone</button>
    <button class="phone-danger" onclick={() => ask({ always: true, title: 'Tout réinitialiser ?', text: 'La fiche, les cartes, les jetons et le journal enregistrés sur ce téléphone seront effacés.', label: 'Tout effacer', danger: true, action: reset })}>Réinitialiser</button>
  </section>
</div>
{#if browsing}<BottomSheet title="Catalogue" onclose={() => browsing = false}>
    <label class="phone-search"><Search size={18} /><input type="search" bind:value={query} placeholder="Chercher dans le catalogue" aria-label="Chercher dans le catalogue" /></label>
    <div class="phone-catalogue">
      {#each thumbnails ? found : [] as c (c.id)}<button disabled={busy} onclick={() => ask({ title: `Jouer ${c.identity.nom} ?`, text: `« ${sheet?.identity?.nom} » sera remplacé sur ce téléphone. La main actuelle est conservée.`, label: 'Charger', action: () => openCharacter(c) })}>{#if isImageUrl(c.portrait)}<img src={thumbnails[c.id] ?? c.portrait} alt="" width="44" height="44" loading="lazy" decoding="async" />{:else}<i></i>{/if}<span><b>{c.identity.nom}</b><small>{raceLabel(c.identity.race) || '—'} · Niv. {c.identity.niveau || 1}</small></span></button>
      {:else}<p>{loading || !thumbnails ? 'Chargement du catalogue…' : catalogue.length ? 'Aucun personnage ne correspond.' : 'Catalogue indisponible.'}</p>{/each}
    </div>
</BottomSheet>{/if}
{#if confirming}<BottomSheet title={confirming.title} onclose={() => confirming = null}><p>{confirming.text}</p><div class="phone-row"><button onclick={() => confirming = null}>Annuler</button><button class={confirming.danger ? 'phone-danger' : 'phone-primary'} onclick={() => run(confirming.action)}>{confirming.label}</button></div></BottomSheet>{/if}
