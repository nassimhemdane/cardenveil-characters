import * as React from "react";
import {
  CardenveilPlayerCard,
  CardenveilPlayerState,
  CardenveilStatName,
  DefaultCardenveilPlayerState
} from "../../common/CardenveilCreature";
import { Combatant } from "../Combatant/Combatant";
import { useSubscription } from "../Combatant/linkComponentToObservables";

type CardZone = keyof CardenveilPlayerState["cards"];

export function movePlayerCard(
  state: CardenveilPlayerState,
  cardId: string,
  from: CardZone,
  to: CardZone
): CardenveilPlayerState {
  const card = state.cards[from].find(candidate => candidate.id === cardId);
  if (!card || from === to) return state;
  return {
    ...state,
    cards: {
      ...state.cards,
      [from]: state.cards[from].filter(candidate => candidate.id !== cardId),
      [to]: [...state.cards[to], card]
    }
  };
}

const tokenLabels: Record<CardenveilStatName, string> = {
  force: "Force",
  agilite: "Agilité",
  esprit: "Esprit",
  social: "Social"
};

export function PlayerResourcesPanel({
  combatant,
  tokensOnly = false
}: {
  combatant: Combatant;
  tokensOnly?: boolean;
}) {
  const block = useSubscription(combatant.StatBlock);
  const creature = block.Cardenveil;
  if (!creature?.playerCharacter) return null;
  const state = creature.playerState || DefaultCardenveilPlayerState();
  const update = (playerState: CardenveilPlayerState) =>
    combatant.StatBlock({
      ...block,
      Cardenveil: { ...creature, playerState }
    });
  const move = (card: CardenveilPlayerCard, from: CardZone, to: CardZone) =>
    update(movePlayerCard(state, card.id, from, to));
  const changeToken = (name: CardenveilStatName, delta: number) => {
    const token = state.tokens[name] || { current: 0 };
    const current = Math.max(
      0,
      Math.min(token.maximum ?? Number.MAX_SAFE_INTEGER, token.current + delta)
    );
    update({
      ...state,
      tokens: { ...state.tokens, [name]: { ...token, current } }
    });
  };
  const draw = () => {
    const card = state.cards.drawPile[0];
    if (card) move(card, "drawPile", "hand");
  };

  return (
    <section className="c-cardenveil-player-panel">
      <h4>{tokensOnly ? "Jetons" : "Cartes et tokens"}</h4>
      <div className="c-cardenveil-player-panel__tokens">
        {(Object.keys(tokenLabels) as CardenveilStatName[]).map(name => (
          <div key={name}>
            <span>{tokenLabels[name]}</span>
            <button
              type="button"
              onClick={() => changeToken(name, -1)}
              aria-label={`Retirer un token ${tokenLabels[name]}`}
            >
              −
            </button>
            <strong>
              {state.tokens[name]?.current || 0}
              {state.tokens[name]?.maximum != null
                ? ` / ${state.tokens[name].maximum}`
                : ""}
            </strong>
            <button
              type="button"
              onClick={() => changeToken(name, 1)}
              aria-label={`Ajouter un token ${tokenLabels[name]}`}
            >
              +
            </button>
          </div>
        ))}
      </div>
      {!tokensOnly && (
        <>
          <div className="c-cardenveil-player-panel__deck">
            <button
              type="button"
              onClick={draw}
              disabled={!state.cards.drawPile.length}
            >
              Piocher ({state.cards.drawPile.length})
            </button>
            <span>Défausse {state.cards.discard.length}</span>
            <span>Utilisées {state.cards.used.length}</span>
          </div>
          <CardZoneView
            title="Main"
            cards={state.cards.hand}
            actions={card => (
              <>
                <button
                  type="button"
                  onClick={() => move(card, "hand", "used")}
                >
                  Utiliser
                </button>
                <button
                  type="button"
                  onClick={() => move(card, "hand", "crystallized")}
                >
                  Cristalliser
                </button>
                <button
                  type="button"
                  onClick={() => move(card, "hand", "discard")}
                >
                  Défausser
                </button>
              </>
            )}
          />
          <CardZoneView
            title="Cristallisées"
            cards={state.cards.crystallized}
            actions={card => (
              <button
                type="button"
                onClick={() => move(card, "crystallized", "hand")}
              >
                Reprendre
              </button>
            )}
          />
          <CardZoneView
            title="Utilisées"
            cards={state.cards.used}
            actions={card => (
              <button
                type="button"
                onClick={() => move(card, "used", "discard")}
              >
                Défausser
              </button>
            )}
          />
          {state.totem && (
            <article>
              <strong>Totem · {state.totem.name}</strong>
              {state.totem.description && <p>{state.totem.description}</p>}
              {state.totem.effects.length > 0 && (
                <ul>
                  {state.totem.effects.map((effect, index) => (
                    <li key={index}>{effect}</li>
                  ))}
                </ul>
              )}
            </article>
          )}
        </>
      )}
    </section>
  );
}

function CardZoneView({
  title,
  cards,
  actions
}: {
  title: string;
  cards: CardenveilPlayerCard[];
  actions: (card: CardenveilPlayerCard) => React.ReactNode;
}) {
  if (!cards.length) return null;
  return (
    <div className="c-cardenveil-player-panel__cards">
      <strong>
        {title} ({cards.length})
      </strong>
      {cards.map(card => (
        <article key={card.id}>
          <span>
            {card.suit ? `${card.suit} · ` : ""}
            {card.name}
          </span>
          <div>{actions(card)}</div>
        </article>
      ))}
    </div>
  );
}
