<script>
  import { ChevronLeft, ChevronRight } from '@lucide/svelte';
  import CardFace from '../shared/CardFace.svelte';
  import BottomSheet from './BottomSheet.svelte';
  import Stepper from './Stepper.svelte';
  import { pulse } from './phoneMode.js';
  import { SUITS_INFO, handCap, maxTokensFor, fatiguePenaltyFor } from '../vendor/deck.js';
  import { STAT_LABELS, STAT_COLORS } from '../vendor/characterSheet.js';
  let { game, player, selected, dispatch, pick, reorder, beginExchange, pendingExchange, partnerHand, finishExchange, rest, undoable, exchangeCard = $bindable(''), restDiscard = $bindable([]) } = $props();
  const PER_ROW = 6;
  const cardUse = {
    force: ['Piocher une carte', 'Même si la main est pleine.'],
    agilite: ['Changer l’enseigne', 'Remplace la carte sélectionnée par une carte de l’enseigne choisie.'],
    esprit: ['Ajouter un emplacement', 'Un emplacement d’Esprit permet de cristalliser une carte.'],
    social: ['Échanger une carte', 'Propose la carte sélectionnée à un allié fictif.'],
  };
  const combatUse = { force: 'Double frappe', agilite: 'Courber', esprit: 'Réverbération', social: 'Attaque alliée' };
  const stats = Object.keys(cardUse);
  const suitColor = card => (card.isRed ? '#dc2626' : '#111827');
  let width = $state(0), token = $state(null), restKind = $state('');
  let cards = $derived([...player.hand.map(card => ({ card, crystal: false })), ...player.crystallized.map(card => ({ card, crystal: true }))]);
  let rows = $derived(Array.from({ length: Math.ceil(cards.length / PER_ROW) }, (_, i) => cards.slice(i * PER_ROW, (i + 1) * PER_ROW)));
  let cardWidth = $derived(Math.min(112, Math.floor((width - 16) / 3)));
  let cap = $derived(maxTokensFor(player));
  let limit = $derived(handCap(player));
  let full = $derived(player.hand.length >= limit);
  let blockedDraw = $derived(full || !!player.pendingHalfling || !!pendingExchange);
  let penalty = $derived(fatiguePenaltyFor(player.race, player.fatigue));
  let current = $derived(cards.find(c => c.card.id === selected) ?? null);
  let grayed = $derived((player.grayedCards ?? []).includes(selected));
  let index = $derived(player.hand.findIndex(c => c.id === selected));
  let canDiscard = $derived(current && (current.crystal || (!grayed && player.hand.length > player.spiritBounds)));
  function place(i, count) {
    const step = count > 1 ? Math.min(cardWidth + 8, (width - cardWidth) / (count - 1)) : 0;
    return (width - step * (count - 1) - cardWidth) / 2 + i * step;
  }
  function spend(action) { token = null; action(); }
  function useCard(key) {
    if (key === 'force') spend(() => dispatch({ type: 'DRAW_FORCE' }));
    else if (key === 'esprit') spend(() => dispatch({ type: 'USE_ESPRIT' }));
    else if (key === 'social') spend(beginExchange);
  }
  function openRest(kind) { restDiscard = []; restKind = kind; }
  const cardName = c => `${c.value}${c.suit}`;
</script>

<div class="phone-play">
  <div class="phone-scroll phone-table">
    {#if player.pendingHalfling}
      <section class="phone-panel"><strong>Halfling : conservez une carte</strong><div class="phone-choice">{#each player.pendingHalfling as card (card.id)}<button class="phone-card" style={`color:${suitColor(card)}`} aria-label={`Conserver ${cardName(card)}`} onclick={() => dispatch({ type: 'HALFLING_CHOOSE', cardId: card.id })}><CardFace value={card.value} symbol={card.suit} /></button>{/each}</div></section>
    {/if}
    {#if pendingExchange}
      <section class="phone-panel"><strong>Allié fictif · échange de {cardName(pendingExchange.fromCard)}</strong><p>Choisissez la carte reçue.</p><div class="phone-choice">{#each partnerHand as card (card.id)}<button class="phone-card" class:is-active={exchangeCard === card.id} style={`color:${suitColor(card)}`} aria-pressed={exchangeCard === card.id} aria-label={cardName(card)} onclick={() => exchangeCard = card.id}><CardFace value={card.value} symbol={card.suit} /></button>{/each}</div><div class="phone-row"><button onclick={() => finishExchange(false)}>Refuser</button><button class="phone-primary" disabled={!exchangeCard} onclick={() => finishExchange(true)}>Accepter</button></div></section>
    {/if}
    <div class="phone-hand" bind:clientWidth={width} aria-label="Main de cartes">
      {#each rows as row, r (r)}
        <div class="phone-hand-row" style={`height:${cardWidth * 1.5}px`}>
          {#each row as { card, crystal }, i (card.id)}
            {@const active = selected === card.id}
            <button class="phone-card phone-hand-card" class:is-active={active} class:crystallized={crystal} data-card-id={card.id} aria-pressed={active} aria-label={`${cardName(card)}${crystal ? ' cristallisée' : ''}`} style={`left:${place(i, row.length)}px;width:${cardWidth}px;z-index:${i + 1};color:${suitColor(card)}`} onclick={() => pick(card)}>
              <CardFace value={card.value} symbol={card.suit} />
              {#if (player.grayedCards ?? []).includes(card.id)}<span class="phone-veil"></span>{/if}
              {#if penalty > 0 && r * PER_ROW + i === cards.length - 1}<span class="phone-penalty">−{penalty}</span>{/if}
            </button>
          {/each}
        </div>
      {:else}<p class="phone-empty">Votre main est vide.<br />Piochez une carte pour commencer.</p>{/each}
    </div>
  </div>

  <div class="phone-controls">
    <div class="phone-card-actions">
      {#if current}
        <button class="phone-icon" aria-label="Déplacer à gauche" disabled={index < 1} onclick={() => reorder(selected, player.hand[index - 1].id)}><ChevronLeft size={20} /></button>
        <button class="is-discard" disabled={!canDiscard} onclick={() => undoable('Carte défaussée', { type: 'DISCARD', cardId: selected, from: current.crystal ? 'crystallized' : 'hand' })}>Défausser</button>
        {#if !current.crystal}
          <button class="is-crystal" disabled={player.spiritBounds < 1} onclick={() => undoable('Carte cristallisée', { type: 'CRYSTALLIZE', cardId: selected })}>Cristalliser</button>
          <button class="is-gray" onclick={() => dispatch({ type: 'TOGGLE_GRAY', cardId: selected })}>{grayed ? 'Débloquer' : 'Bloquer'}</button>
          {#if player.race === 'nimbri'}<button disabled={full} onclick={() => undoable('Carte divisée', { type: 'SPLIT_CARD', cardId: selected })}>Diviser</button>{/if}
        {/if}
        <button class="phone-icon" aria-label="Déplacer à droite" disabled={index < 0 || index >= player.hand.length - 1} onclick={() => reorder(selected, player.hand[index + 1].id)}><ChevronRight size={20} /></button>
      {:else}<p>{cards.length ? 'Touchez une carte pour la jouer.' : ''}</p>{/if}
    </div>
    <div class="phone-tokens" aria-label="Jetons">
      {#each stats as key}<button style={`--stat:${STAT_COLORS[key]}`} aria-label={`Jetons ${STAT_LABELS[key]} : ${player.tokens[key]} sur ${cap[key]}`} onclick={() => token = key}><span>{STAT_LABELS[key]}</span><strong>{player.tokens[key]}<small>/{cap[key]}</small></strong></button>{/each}
    </div>
    <div class="phone-draw-row">
      <button class="phone-draw" disabled={blockedDraw} onclick={() => { dispatch({ type: 'DRAW' }); pulse(); }}>{player.pendingHalfling ? 'Choix en cours…' : pendingExchange ? 'Échange en cours…' : full ? 'Main pleine' : 'Piocher'} {player.hand.length}/{limit}{#if player.spiritBounds > 0}<span title="Emplacements d’Esprit"> ✦×{player.spiritBounds}</span>{/if}</button>
      {#if player.race === 'tieffelin' && player.tieflingDrawEligible}<button aria-label="Pioche Tieffelin" disabled={full} onclick={() => dispatch({ type: 'DRAW_SPADE' })}>♠</button>{/if}
      <button onclick={() => openRest('court')}>Repos</button>
    </div>
  </div>
</div>

{#if token}
  <BottomSheet title={`Jetons ${STAT_LABELS[token]}`} onclose={() => token = null}>
    <Stepper label="Réserve" value={player.tokens[token]} min={0} max={cap[token]} format={v => `${v} / ${cap[token]}`} onchange={val => dispatch({ type: 'SET_TOKENS', token, val })} />
    <div class="phone-use"><strong>Usage carte</strong><p>{cardUse[token][1]}</p>
      {#if token === 'agilite' || token === 'social'}
        {#if index < 0}<p class="phone-hint">Sélectionnez d’abord une carte non cristallisée de votre main.</p>
        {:else if token === 'agilite'}<div class="phone-suits">{#each SUITS_INFO as s}<button disabled={player.tokens.agilite < 1} aria-label={`Changer pour ${s.label}`} style={`color:${suitColor({ isRed: '♥♦'.includes(s.symbol) })}`} onclick={() => spend(() => dispatch({ type: 'USE_AGILITE', cardId: selected, suit: s.symbol }))}>{s.symbol}</button>{/each}</div>{/if}
      {/if}
      {#if token === 'esprit' && player.race === 'illithid'}<button disabled={player.tokens.esprit >= cap.esprit} onclick={() => spend(() => dispatch({ type: 'DEVOUR_MIND' }))}>Dévoration mentale (+1 Esprit)</button>{/if}
      {#if token !== 'agilite'}<button class="phone-primary" disabled={(token === 'social' && (index < 0 || !!pendingExchange)) || (player.tokens[token] < 1 && !(token === 'social' && player.race === 'sporelin'))} onclick={() => useCard(token)}>{cardUse[token][0]}</button>{/if}
    </div>
    <div class="phone-use"><strong>Usage combat</strong><button disabled={player.tokens[token] < 1} onclick={() => { const key = token; spend(() => undoable(`Jeton ${STAT_LABELS[key]} dépensé`, { type: 'SPEND_TOKEN', token: key })); }}>{combatUse[token]}</button></div>
  </BottomSheet>
{/if}

{#if restKind}
  <BottomSheet title="Se reposer" onclose={() => restKind = ''}>
    <div class="phone-segments" role="group" aria-label="Type de repos">{#each ['court', 'long'] as kind}<button aria-pressed={restKind === kind} onclick={() => restKind = kind}>Repos {kind}</button>{/each}</div>
    <p>{restKind === 'long' ? 'PV au maximum, fatigue −2' : 'Moitié des PV récupérée, fatigue −1'}, jetons restaurés et main complétée.</p>
    {#if player.spiritBounds > 0}<p>Vos {player.spiritBounds} premières cartes seront cristallisées. Fermez ce panneau pour réordonner la main.</p>{/if}
    {#if player.hand.length > player.spiritBounds}<strong>Cartes à défausser avant de compléter la main</strong>
      <div class="phone-choice">{#each player.hand.slice(player.spiritBounds) as card (card.id)}{@const chosen = restDiscard.includes(card.id)}<button class="phone-card" class:is-active={chosen} aria-pressed={chosen} aria-label={cardName(card)} style={`color:${suitColor(card)}`} onclick={() => restDiscard = chosen ? restDiscard.filter(id => id !== card.id) : [...restDiscard, card.id]}><CardFace value={card.value} symbol={card.suit} /></button>{/each}</div>{/if}
    <button class="phone-primary" onclick={() => { const kind = restKind; restKind = ''; rest(kind); }}>Confirmer le repos {restKind}</button>
  </BottomSheet>
{/if}
