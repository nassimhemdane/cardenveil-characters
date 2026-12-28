import * as React from "react";
import { TrackerViewModel } from "../TrackerViewModel";
import { useSubscription } from "../Combatant/linkComponentToObservables";
import { NpcToStatBlock } from "../Importers/CardenveilNpcImporter";
import { drawNpcRound } from "../../common/NpcEncounter";
import { probablyUniqueString } from "../../common/Toolbox";
import { DefinitionEditor } from "./StructuredData";

export function NpcEncounterPanel({ tracker }: { tracker: TrackerViewModel }) {
  const encounter = tracker.Encounter;
  const participants = useSubscription(encounter.Combatants);
  const hand = useSubscription(encounter.NpcGmHand);
  const playerCount = useSubscription(encounter.NpcPlayerCount);
  const phase = useSubscription(encounter.EncounterFlow.CardenveilPhase);
  const round = useSubscription(
    encounter.EncounterFlow.CombatTimer.ElapsedRounds
  );
  const acted = useSubscription(
    encounter.EncounterFlow.CardenveilActedCombatantIds
  );
  const state = useSubscription(encounter.EncounterFlow.State);
  const [json, setJson] = React.useState(
    '{"templateId":"cardenveil-npc","identity":{"nom":"Nouveau PNJ","tier":2},"derived":{"pvMax":30}}'
  );
  const [deck, setDeck] = React.useState("");
  const [drawOverride, setDrawOverride] = React.useState("");
  const [discard, setDiscard] = React.useState<string[]>([]);
  const [message, setMessage] = React.useState("");
  const players =
    playerCount ??
    participants.filter(combatant => combatant.IsPlayerCharacter()).length;
  const npcs = participants.filter(
    combatant =>
      !combatant.IsPendingRemoval() &&
      combatant.StatBlock().Cardenveil?.npcDefinition
  );
  const draw = npcs.reduce(
    (sum, combatant) =>
      sum +
      (Number(
        combatant.StatBlock().Cardenveil.npcDefinition.passives?.pioche
      ) || 0),
    0
  );
  const add = async (library: boolean) => {
    try {
      const block = NpcToStatBlock(JSON.parse(json));
      setJson(JSON.stringify(block.Cardenveil.npcDefinition, null, 2));
      if (library) await tracker.Libraries.StatBlocks.SaveNewListing(block);
      else encounter.AddCombatantFromStatBlock(block);
      setMessage(
        `${block.Name} : ${
          library ? "modèle enregistré" : "instance ajoutée"
        }, ${block.Cardenveil.npcWarnings.length} avertissement(s).`
      );
    } catch (error) {
      setMessage(String(error.message || error));
    }
  };
  const loadDeck = () => {
    const lines = deck
      .split(/\r?\n/)
      .map(line => line.trim())
      .filter(Boolean);
    if (!lines.length) {
      setMessage("Renseigner la composition du paquet.");
      return;
    }
    const cards = lines.map(line => {
      const match = line.match(/^(rouge|noir|red|black)\s+(\d+)$/i);
      return match && Number(match[2]) >= 1 && Number(match[2]) <= 13
        ? {
            id: probablyUniqueString(),
            color: (["rouge", "red"].includes(match[1].toLowerCase())
              ? "red"
              : "black") as "red" | "black",
            value: Number(match[2])
          }
        : null;
    });
    if (cards.some(card => !card)) {
      setMessage("Une carte par ligne : rouge 4 ou noir 9 (valeur 1 à 13).");
      return;
    }
    encounter.NpcGmHand({ ...hand, deck: cards });
    setMessage("Paquet défini par le MJ.");
  };
  const drawRound = () => {
    const amount = drawOverride === "" ? draw : Number(drawOverride);
    const next = drawNpcRound(
      hand,
      players,
      amount,
      discard,
      Math.max(1, round)
    );
    if (!next) {
      setMessage(
        `Avant la pioche, garder au plus ${
          players * 2
        } cartes ; vérifier le paquet et la pioche déjà effectuée pour ce round.`
      );
      return;
    }
    encounter.NpcGmHand(next);
    setDiscard([]);
    setMessage(`${amount} carte(s) piochée(s).`);
    tracker.EventLog.AddEvent(
      `Main commune MJ : ${
        discard.length
      } carte(s) défaussée(s), ${amount} piochée(s), round ${Math.max(
        1,
        round
      )}.`
    );
  };
  return (
    <section className="c-native-encounter">
      {participants.some(combatant => !!combatant.StatBlock().Cardenveil) && (
        <div className="c-native-phase">
          <strong>
            Round {Math.max(1, round)} ·{" "}
            {phase === "gm" ? "Phase MJ" : "Phase Joueurs"}
          </strong>
          <button
            type="button"
            onClick={() =>
              state === "active"
                ? encounter.EncounterFlow.NextCardenveilPhase(
                    tracker.EncounterCommander.PromptRoundInitiative
                  )
                : encounter.EncounterFlow.StartEncounter()
            }
          >
            {state === "active" ? "Phase suivante" : "Démarrer"}
          </button>
          <div className="c-native-roster">
            {participants
              .filter(combatant => !combatant.IsPendingRemoval())
              .map(combatant => (
                <button
                  key={combatant.Id}
                  type="button"
                  disabled={state !== "active"}
                  onClick={() =>
                    encounter.EncounterFlow.ActivateCardenveilCombatant(
                      combatant
                    )
                  }
                >
                  {combatant.DisplayName()}{" "}
                  {acted.includes(combatant.Id) ? "✓" : ""}
                  {phase === "gm" && combatant.IsPlayerCharacter()
                    ? " · Intervenir"
                    : ""}
                </button>
              ))}
          </div>
        </div>
      )}
      <details>
        <summary>PNJ natifs · Importer, créer et enregistrer</summary>
        <p>
          <a href="/initiative/examples/cardenveil-npc-tests.json" download>
            Télécharger les trois PNJ de test
          </a>{" "}
          · Importer cette liste dans Options → Données locales → PNJ
          Cardenveil.
        </p>
        <DefinitionEditor json={json} onChange={setJson}/>
        <label>
          Ouvrir un JSON
          <input
            type="file"
            accept=".json"
            onChange={async event => {
              const file = event.target.files?.[0];
              if (file) setJson(await file.text());
            }}
          />
        </label>
        <button type="button" onClick={() => add(false)}>
          Ajouter au combat
        </button>
        <button type="button" onClick={() => add(true)}>
          Enregistrer le modèle PNJ
        </button>
      </details>
      {!!npcs.length && (
        <details>
          <summary>
            Main commune du MJ · {hand.hand.length} cartes · Paquet{" "}
            {hand.deck.length}
          </summary>
          <label>
            Nombre de joueurs
            <input
              aria-label="Nombre de joueurs"
              type="number"
              min="0"
              value={playerCount ?? ""}
              placeholder={`Auto : ${players}`}
              onChange={event =>
                encounter.NpcPlayerCount(
                  event.target.value === ""
                    ? null
                    : Math.max(0, Math.trunc(Number(event.target.value)))
                )
              }
            />
          </label>
          <p>
            Plafond avant pioche : {2 * players} cartes. Contribution des PNJ :{" "}
            {draw} carte(s) par round. Aucun Token PNJ.
          </p>
          <fieldset>
            <legend>Cartes à défausser avant la pioche</legend>
            {hand.hand.map(card => (
              <label key={card.id}>
                <input
                  type="checkbox"
                  checked={discard.includes(card.id)}
                  onChange={event =>
                    setDiscard(
                      event.target.checked
                        ? [...discard, card.id]
                        : discard.filter(id => id !== card.id)
                    )
                  }
                />
                {card.color === "red" ? "Rouge" : "Noire"} {card.value}
              </label>
            ))}
          </fieldset>
          <label>
            Pioche manuelle (MJ, facultative)
            <input
              type="number"
              min="0"
              value={drawOverride}
              placeholder={String(draw)}
              onChange={event => setDrawOverride(event.target.value)}
            />
          </label>
          <button type="button" onClick={drawRound}>
            Défausser puis piocher pour le round
          </button>
          <details>
            <summary>Composition du paquet (MJ)</summary>
            <p>
              Une carte par ligne : rouge 4, noir 9. Aucun paquet n'est créé
              automatiquement.
            </p>
            <textarea
              aria-label="Composition du paquet MJ"
              rows={5}
              value={deck}
              onChange={event => setDeck(event.target.value)}
            />
            <button type="button" onClick={loadDeck}>
              Définir le paquet
            </button>
            <button
              type="button"
              onClick={() => {
                const cards = [...hand.deck];
                for (let i = cards.length - 1; i > 0; i--) {
                  const index = Math.floor(Math.random() * (i + 1));
                  [cards[i], cards[index]] = [cards[index], cards[i]];
                }
                encounter.NpcGmHand({ ...hand, deck: cards });
              }}
            >
              Mélanger le paquet
            </button>
            <button
              type="button"
              onClick={() =>
                encounter.NpcGmHand({
                  ...hand,
                  deck: [...hand.deck, ...hand.discard],
                  discard: []
                })
              }
            >
              Remettre la défausse dans le paquet
            </button>
          </details>
        </details>
      )}
      <output role="status">{message}</output>
    </section>
  );
}
