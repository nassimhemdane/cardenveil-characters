<script>
  import './phone.css';
  import { onMount } from 'svelte';
  import { Spade, Dices, Swords, ScrollText, Menu, Maximize, X } from '@lucide/svelte';
  import CharacterSheet from '../vendor/CharacterSheet.svelte';
  import { effectiveStats, isImageUrl, parseDiceSpec, raceLabel, racePvBonus, rollDice, saveCharacterSheet, toNumber } from '../vendor/characterSheet.js';
  import { roll3D, diceEvents } from '../diceService.js';
  import { ACTOR, PARTNER } from '../session.js';
  import { canFullscreen, closeFullscreen, goOffline, guardBack, keepPictures, occupyPage, openFullscreen, pulse, watchBack } from './phoneMode.js';
  import BottomSheet from './BottomSheet.svelte';
  import Stepper from './Stepper.svelte';
  import PhoneHand from './PhoneHand.svelte';
  import PhoneDice from './PhoneDice.svelte';
  import PhoneCombat from './PhoneCombat.svelte';
  import PhoneMenu from './PhoneMenu.svelte';
  let {
    game, player, sheet, offline, saved, revision, dispatch, onexit,
    selected, pick, reorder, restore, beginExchange, pendingExchange, finishExchange, rest,
    attack, attackBusy, attackResult, catalogue, loading, loadCatalogue, openCharacter, importFile, reset,
    error = $bindable(''), exchangeCard = $bindable(''), restDiscard = $bindable([]), advantage = $bindable(0), engagement = $bindable(0),
  } = $props();
  const TABS = [['hand', 'Main', Spade], ['dice', 'Dés', Dices], ['combat', 'Combat', Swords], ['sheet', 'Fiche', ScrollText], ['menu', 'Menu', Menu]];
  // A first visit has no character yet: start where one can be loaded.
  // svelte-ignore state_referenced_locally
  let tab = $state(sheet?.identity?.nom ? remembered() ?? 'hand' : 'menu');
  // svelte-ignore state_referenced_locally
  let sheetOpened = $state(tab === 'sheet'), stateOpen = $state(false), fullscreen = $state(!!document.fullscreenElement), last = $state(null), amount = $state(5);
  let pvMax = $derived(toNumber(sheet?.derived?.pvMax) + racePvBonus(sheet ?? {}));
  let pv = $derived(toNumber(sheet?.derived?.pvActuels));
  let ratio = $derived(pvMax > 0 ? Math.max(0, Math.min(1, pv / pvMax)) : 0);
  const TAB_KEY = 'cardenveil-atelier-phone-tab';
  // The browser may drop a page in the background: come back to the same screen.
  function remembered() { try { const id = sessionStorage.getItem('cardenveil-atelier-phone-tab'); return TABS.some(t => t[0] === id) ? id : null; } catch { return null; } }
  function show(id) { tab = id; if (id === 'sheet') sheetOpened = true; if (id !== 'hand') guardBack(); try { sessionStorage.setItem(TAB_KEY, id); } catch { /* private browsing */ } }

  // Undo is offered until anything else changes the game, so it never erases a later action.
  let undo = $state.raw(null);
  let canUndo = $derived(undo && game === undo.after);
  function undoable(label, action) {
    const before = $state.snapshot(game), previous = game;
    dispatch(action);
    if (game !== previous) undo = { label, before, after: game };
  }
  $effect(() => { if (!undo) return; const timer = setTimeout(() => undo = null, 8000); return () => clearTimeout(timer); });
  // Back with no panel open: close settled dice, then return to the hand.
  function back() {
    if (document.querySelector('.dice-overlay')) { document.querySelector('.dice-overlay-header button:not(:disabled)')?.click(); return true; }
    if (tab !== 'hand') { show('hand'); return true; }
    return false;
  }
  $effect(() => { keepPictures(sheet); });

  // Saves run one after the other so that quick taps never overwrite each other.
  let saving = Promise.resolve();
  function updateSheet(change) {
    saving = saving.then(() => saveCharacterSheet(ACTOR, 'local', change($state.snapshot(sheet)))).catch(e => { error = `Sauvegarde impossible : ${e.message}`; });
  }
  const setPv = change => updateSheet(s => {
    const maximum = toNumber(s.derived?.pvMax) + racePvBonus(s);
    return { ...s, derived: { ...s.derived, pvActuels: Math.max(0, Math.min(maximum, change(toNumber(s.derived?.pvActuels), maximum))) } };
  });
  async function throwDice(label, request, data, meta = {}) {
    try {
      const result = await roll3D({ label, playerId: ACTOR, portrait: sheet?.portrait || '', portraitIsImage: isImageUrl(sheet?.portrait), ...data });
      const total = result.total ?? data.total;
      pulse(25);
      last = { label, request, formula: data.formula, total, ...meta };
      dispatch({ type: 'USE_CAPACITY', capacityName: label, formula: data.formula, total, rolls: result.rolls ?? data.rolls });
    } catch (e) { error = e.message; }
  }
  function roll(label, formula, { keep = '', zoomCrit = false } = {}) {
    const spec = parseDiceSpec(formula, effectiveStats(sheet));
    if (!spec) { error = 'Formule de dés invalide.'; return; }
    return throwDice(label, formula, { formula: spec.formula, diceSpec: keep ? [{ count: 2, sides: 20 }] : spec.terms, modifier: spec.modifier, keep, zoomCrit }, { keep, zoomCrit });
  }
  // Same limit as the compact sheet: beyond 50 dice, no physics simulation.
  function rollFlat(label, count) {
    const formula = `${count}d6`;
    if (count <= 50) return roll(label, formula);
    const { rolls } = rollDice(formula);
    return throwDice(label, formula, { formula, rolls, diceTypes: rolls.map(() => 6), total: rolls.reduce((a, b) => a + b, 0) });
  }
  onMount(() => {
    goOffline(); if (tab !== 'hand') guardBack();
    const stopBack = watchBack(back), rolling = () => guardBack();
    diceEvents.addEventListener('roll', rolling);
    const release = occupyPage(), sync = () => fullscreen = !!document.fullscreenElement;
    document.addEventListener('fullscreenchange', sync);
    // Browsers only open fullscreen from a touch: after a reload, use the first one.
    document.addEventListener('click', openFullscreen, { once: true });
    return () => { stopBack(); diceEvents.removeEventListener('roll', rolling); release(); document.removeEventListener('fullscreenchange', sync); document.removeEventListener('click', openFullscreen); closeFullscreen(); };
  });
  $effect(() => { if (!error) return; const timer = setTimeout(() => error = '', 6000); return () => clearTimeout(timer); });
</script>

<div class="phone-shell">
  <header class="phone-header">
    <button class="phone-who" aria-label="Changer de personnage" onclick={() => show('menu')}>
      <span class="phone-portrait">{#if isImageUrl(sheet?.portrait)}<img src={sheet.portrait} alt="" />{:else}{sheet?.portrait || '?'}{/if}</span>
      <span class="phone-name"><strong>{sheet?.identity?.nom || 'Aucun personnage'}</strong><small>{sheet?.identity?.nom ? `${raceLabel(sheet.identity.race) || '—'} · Niv. ${sheet.identity.niveau || 1}` : 'Touchez pour en charger un'}</small></span>
    </button>
    <button class="phone-pv" aria-label={`Points de vie : ${pv} sur ${pvMax}. Modifier`} onclick={() => stateOpen = true}><span><small>PV</small> <strong>{pv}</strong>/{pvMax}</span><i><b style={`width:${ratio * 100}%`}></b></i></button>
    {#if canFullscreen() && !fullscreen}<button class="phone-icon" aria-label="Plein écran" onclick={openFullscreen}><Maximize size={19} /></button>{/if}
  </header>
  <main class="phone-main">
    {#if offline}<p class="phone-notice" role="status">Hors connexion : cartes, fiche et sauvegarde restent sur ce téléphone.</p>{/if}
    {#if error}<div class="phone-notice is-error" role="alert"><span>{error}</span><button class="phone-icon" aria-label="Fermer le message" onclick={() => error = ''}><X size={18} /></button></div>{/if}
    {#if canUndo}<div class="phone-undo" role="status"><span>{undo.label}</span><button onclick={() => { restore(undo.before); undo = null; }}>Annuler</button></div>{/if}
    {#if tab === 'hand'}<PhoneHand {game} {player} {selected} {dispatch} {undoable} {pick} {reorder} {beginExchange} {pendingExchange} partnerHand={game.players[PARTNER]?.hand ?? []} {finishExchange} {rest} bind:exchangeCard bind:restDiscard />
    {:else if tab === 'dice'}<PhoneDice {sheet} {roll} {rollFlat} {last} />
    {:else if tab === 'combat'}<PhoneCombat {sheet} race={player.race} {attack} {attackBusy} {attackResult} {updateSheet} {roll} openSheet={() => show('sheet')} bind:advantage bind:engagement />
    {:else if tab === 'menu'}<PhoneMenu {game} {sheet} {saved} {catalogue} {loading} {loadCatalogue} {openCharacter} {importFile} {reset} {onexit} ondone={() => show('hand')} />{/if}
    <!-- Kept mounted once opened: changing tabs must not lose an edit in progress. -->
    {#if sheetOpened}<div class="phone-scroll phone-sheet-tab" hidden={tab !== 'sheet'}><div class="sheet-frame">{#key revision}<CharacterSheet playerId={ACTOR} roomId="local" gameState={game} onAction={dispatch} />{/key}</div></div>{/if}
  </main>
  <nav class="phone-nav" aria-label="Mode téléphone">{#each TABS as [id, label, Icon]}<button aria-current={tab === id ? 'page' : undefined} onclick={() => show(id)}><Icon size={22} strokeWidth={1.7} /><span>{label}</span></button>{/each}</nav>
  {#if stateOpen}
    <BottomSheet title="Points de vie et fatigue" onclose={() => stateOpen = false}>
      <output class="phone-pv-total"><strong>{pv}</strong> / {pvMax}</output>
      <Stepper label="Quantité" value={amount} min={1} max={999} onchange={v => amount = v} />
      <div class="phone-segments" role="group" aria-label="Quantités rapides">{#each [1, 5, 10, 20, 50] as n}<button aria-pressed={amount === n} onclick={() => amount = n}>{n}</button>{/each}</div>
      <div class="phone-row"><button class="phone-hurt" disabled={pv <= 0} onclick={() => setPv(v => v - amount)}>− {amount} dégâts</button><button class="phone-heal" disabled={pv >= pvMax} onclick={() => setPv(v => v + amount)}>+ {amount} soins</button></div>
      <button disabled={pv >= pvMax} onclick={() => setPv((_, maximum) => maximum)}>Remettre au maximum</button>
      <Stepper label="Fatigue" value={player.fatigue} min={0} max={3} format={n => n === 3 ? '3 · Mort' : `${n}`} onchange={val => dispatch({ type: 'SET_FATIGUE', val })} />
    </BottomSheet>
  {/if}
</div>
