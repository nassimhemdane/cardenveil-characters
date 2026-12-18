import * as React from "react";
import { EventLog } from "../Widgets/EventLog";
import { Encounter } from "../Encounter/Encounter";
import { SettingsContext } from "../Settings/SettingsContext";
import { useSubscription } from "../Combatant/linkComponentToObservables";
import { EncounterDifficulty } from "../Widgets/DifficultyCalculator";
import ReactMarkdown from "react-markdown";
import { estimateCardenveilBalance } from "../CardenveilRules/BalanceEstimator";

type CombatFooterProps = {
  eventLog: EventLog;
  encounter: Encounter;
};

export function CombatFooter(props: CombatFooterProps) {
  const settingsContext = React.useContext(SettingsContext);
  const allEvents = useSubscription(props.eventLog.Events);
  const elapsedRounds = useSubscription(
    props.encounter.EncounterFlow.CombatTimer.ElapsedRounds
  );
  const encounterDifficulty = useSubscription(props.encounter.Difficulty);
  const combatants = useSubscription(props.encounter.Combatants);
  const cardenveilCreatures = combatants
    .map(combatant => combatant.StatBlock().Cardenveil)
    .filter((creature): creature is NonNullable<typeof creature> => !!creature);
  const cardenveilEstimate =
    cardenveilCreatures.length &&
    !cardenveilCreatures.some(creature => !!creature.npcDefinition)
      ? estimateCardenveilBalance(cardenveilCreatures)
      : null;

  const [fullLogVisible, setFullLogVisible] = React.useState(false);
  const togglerButtonCSS = fullLogVisible ? "fa-caret-down" : "fa-caret-up";

  return (
    <div className="combat-footer">
      {fullLogVisible && <FullEventLog eventsTail={allEvents.slice(1)} />}
      <div className="footer-bar">
        <i
          className={"fa-clickable " + togglerButtonCSS}
          onClick={() => setFullLogVisible(!fullLogVisible)}
        ></i>
        <span className="latest-event">
          <EventLogItem eventMarkdown={allEvents[0]} />
        </span>
        {settingsContext.TrackerView.DisplayTurnTimer && (
          <TurnTimerReadout
            observableReadout={props.encounter.EncounterFlow.TurnTimerReadout}
          />
        )}
        {settingsContext.TrackerView.DisplayRoundCounter && (
          <span className="round-counter">Current Round: {elapsedRounds}</span>
        )}
        {settingsContext.TrackerView.DisplayDifficulty &&
          cardenveilEstimate && (
            <details className="encounter-challenge c-cardenveil-balance">
              <summary title={cardenveilEstimate.warnings.join(" ")}>
                Estimation · actions {cardenveilEstimate.actionRatio.toFixed(2)}
                × · DPR ennemi {cardenveilEstimate.enemyDpr.toFixed(1)} / cible{" "}
                {cardenveilEstimate.targetDpr.toFixed(1)}
              </summary>
              <div>
                <b>Estimation d’équilibrage, sans garantie de difficulté.</b>
              </div>
              <div>
                Burst T1–T4 :{" "}
                {cardenveilEstimate.burstByRound
                  .map(value => value.toFixed(1))
                  .join(" / ")}
              </div>
              <div>
                PV ennemis effectifs :{" "}
                {cardenveilEstimate.enemyEffectiveHp.toFixed(1)}
              </div>
              <div>
                Résolution à 80 % :{" "}
                {cardenveilEstimate.estimatedRounds == null
                  ? "indéterminée"
                  : `${cardenveilEstimate.estimatedRounds.toFixed(1)} rounds`}
              </div>
              <div>
                Actions perdues (EAL) : PJ{" "}
                {cardenveilEstimate.lostPlayerActions.toFixed(2)} · ennemis{" "}
                {cardenveilEstimate.lostEnemyActions.toFixed(2)}
              </div>
              {cardenveilEstimate.warnings.map((warning, index) => (
                <div className="warning" key={`w-${index}`}>
                  {warning}
                </div>
              ))}
              {cardenveilEstimate.adjustments.map((adjustment, index) => (
                <div key={`a-${index}`}>Ajustement : {adjustment}</div>
              ))}
            </details>
          )}
        {settingsContext.TrackerView.DisplayDifficulty &&
          !cardenveilEstimate && (
            <span className="encounter-challenge">
              {cardenveilCreatures.some(creature => !!creature.npcDefinition)
                ? "Budgets PNJ : voir le profil abstrait"
                : getDifficultyString(encounterDifficulty)}
            </span>
          )}
      </div>
    </div>
  );
}

function getDifficultyString(difficulty: EncounterDifficulty) {
  const xpString = difficulty.EarnedExperience + " XP";
  if (difficulty.Difficulty.length == 0) {
    return xpString;
  }
  return difficulty.Difficulty + ": " + xpString;
}

function FullEventLog(props: { eventsTail: string[] }) {
  const eventsEndRef = React.useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    eventsEndRef.current?.scrollIntoView(true);
  };

  React.useEffect(scrollToBottom, []);

  return (
    <ul className="event-log">
      {props.eventsTail.reverse().map((eventMarkdown, index) => (
        <li key={index}>
          <EventLogItem eventMarkdown={eventMarkdown} />
        </li>
      ))}
      <div ref={eventsEndRef} />
    </ul>
  );
}

function TurnTimerReadout(props: {
  observableReadout: KnockoutObservable<string>;
}) {
  const turnTimerReadout = useSubscription(props.observableReadout);

  return <span className="turn-timer">{turnTimerReadout}</span>;
}

function EventLogItem(props: { eventMarkdown: string }) {
  return (
    <ReactMarkdown
      components={{
        a: ({ node, ...props }) => (
          <a {...props} target="_blank" rel="noopener" />
        )
      }}
    >
      {props.eventMarkdown}
    </ReactMarkdown>
  );
}
