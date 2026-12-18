import { NativeCapacity, RollProse } from "./NativeNpcStatBlock";
import { payAfterRoll } from "./ActionPayment";
import { GiveItemTool } from "./GiveItemTool";
import { PlayerSecondary } from "./PlayerSecondary";
import { CompactEquipment } from "./CompactEquipment";
import * as React from "react";
import {
  CardenveilCreature,
  cardenveilModifier
} from "../../common/CardenveilCreature";
import {
  rollCardenveilDice,
  rollNpcTargetedAttack,
  rollNpcWithEdge
} from "../CardenveilRules/DiceEngine";
import { CurrentSettings } from "../Settings/Settings";
import { CardenveilRuleOptions } from "../../common/Settings";
import {
  consumeCardenveilAbility,
  triggerIsReady
} from "../CardenveilRules/EncounterRules";
import { EventLogContext } from "../Widgets/EventLogContext";
import {
  CardenveilRollResult,
  NpcAttackResult
} from "../CardenveilRules/DiceEngine";
import { CardenveilEncounterContext } from "../CardenveilRules/EncounterContext";
import { buildAbilityRollOptions } from "../CardenveilRules/AbilityRoll";
import { TextEnricherContext } from "../TextEnricher/TextEnricher";
import { DiceDisplayContext } from "./DiceDisplay";
import { NativeNpcStatBlock } from "./NativeNpcStatBlock";
import { CardenveilDamageRoller } from "./CardenveilDamageRoller";
import { BaseDamageProvider, BaseAttackPanel } from "./WeaponAttack";
import { CombatantSheetContext } from "../CardenveilRules/SheetContext";
import { ActionEconomyPanel } from "../CardenveilRules/ActionEconomyPanel";
import { AtelierWidget } from "./AtelierWidget";
import { HumanFields } from "./HumanFields";
import { FreeResources } from "./FreeResources";
import { DefenseSummary } from "./HumanFields";
import { StructuredData } from "./StructuredData";
import { PlayerResourcesPanel } from "../CardenveilRules/PlayerResourcesPanel";

const signed = (value: number) => (value >= 0 ? `+${value}` : `${value}`);

export function CardenveilStatBlock(props: React.ComponentProps<typeof PlayerBody>) {
  if (props.creature.npcDefinition) return <NativeNpcStatBlock {...props}/>;
  return <BaseDamageProvider creature={props.creature}><PlayerBody {...props}/></BaseDamageProvider>;
}
function PlayerBody({
  creature,
  onChange
}: {
  creature: CardenveilCreature;
  onChange?: (creature: CardenveilCreature) => void;
}) {
  const textEnricher = React.useContext(TextEnricherContext);
  const combatant = React.useContext(CombatantSheetContext);

  const statLabels = {
    force: "Force",
    agilite: "Agilité",
    esprit: "Esprit",
    social: "Social"
  };
  const trainedSkills = Object.entries(creature.skills || {}).filter(
    ([, skill]) => skill.trained || skill.overrideBonus != null
  );
  const abilityGroups: Array<[string, CardenveilCreature["abilities"]]> = [
    [
      "Actions",
      creature.abilities.filter(ability => ability.actionType === "action")
    ],
    [
      "Actions bonus",
      creature.abilities.filter(ability => ability.actionType === "bonus")
    ],
    [
      "Réactions",
      creature.abilities.filter(ability => ability.actionType === "reaction")
    ],
    [
      "Actions légendaires",
      creature.abilities.filter(ability => ability.actionType === "legendaire")
    ],
    [
      "Traits",
      creature.abilities.filter(ability =>
        ["passive", "automatique", "environnementale", "antre"].includes(
          ability.actionType
        )
      )
    ]
  ];
  const source: any = creature.sourceCharacter || {},
    totem = source.totem || creature.playerState?.totem;
  const traits = Array.from(
    new Set(
      creature.combat.passiveTraits.filter(
        trait => !!trait.trim() && !/^Totem\s*[—:-]/i.test(trait)
      )
    )
  );
  const statItems = Object.entries(creature.stats).map(([key, stat]) => ({
    key,
    label: statLabels[key],
    value: stat.score,
    modifier: cardenveilModifier(stat),
    expression: signed(cardenveilModifier(stat))
  }));
  return (
    <div
      className="c-cardenveil-statblock c-v2-player"
      data-schema={creature.schema}
    >
      <AtelierWidget
        kind="stats"
        model={{
          items: statItems,
          onroll: item => textEnricher.Roll(item.expression)
        }}
        fallback={
          <div className="c-cardenveil-statblock__stats">
            {statItems.map(item => (
              <div key={item.key}>
                <span>{item.label}</span>
                <b>
                  {item.value} {textEnricher.EnrichModifier(item.modifier)}
                </b>
              </div>
            ))}
          </div>
        }
      />
      <PlayerSecondary creature={creature} />
      <DefenseSummary creature={creature} />
      {creature.identity.combatPhilosophy?.trim() && (
        <div className="c-sheet-directive"><b>Doctrine</b> 
          {textEnricher.EnrichText(creature.identity.combatPhilosophy)}
        </div>
      )}

      {combatant && creature.playerCharacter && (
        <details>
          <summary>Jetons</summary>
          <PlayerResourcesPanel combatant={combatant} tokensOnly />
        </details>
      )}
      {traits.length > 0 && (
        <section>
          <h4>PASSIFS</h4>
          {traits.map((trait, index) => (
            <details key={index}>
              <summary>
                {trait.split(/[.!\n]/)[0].slice(0, 60) || "Trait"}
              </summary>
              <RollProse creature={creature} description={trait}/>
            </details>
          ))}
        </section>
      )}
      {totem && (totem.nom || totem.name || totem.description) && (
        <section>
          <h4>TOTEM</h4>
          <details>
            <summary>{totem.nom || totem.name || "Totem"}</summary>
            <RollProse creature={creature} description={totem.description || ""}/>
          </details>
        </section>
      )}
      <BaseAttackPanel creature={creature} onChange={onChange} />
      {abilityGroups
        .filter(([, abilities]) => abilities.length > 0)
        .map(([title, abilities]) => (
          <section key={title}>
            <h4>{title.toUpperCase()}</h4>
            {abilities.map(ability => (
              <NativeCapacity key={ability.id} creature={creature}
                ability={{...ability, cost: {total:ability.card?.finalCost, color:ability.card?.suit}, usage: title}}
                mainButton={<CardenveilAbilityRoll creature={creature} ability={ability} onChange={onChange}/>}
              />
            ))}
          </section>
        ))}
      {trainedSkills.length > 0 && (
        <details>
          <summary>Compétences</summary>
          {trainedSkills.map(([name, skill]) => (
            <span key={name}>
              {name}
              {skill.overrideBonus != null
                ? ` ${signed(skill.overrideBonus)}`
                : ""}{" "}
              ·{" "}
            </span>
          ))}
        </details>
      )}
      {creature.bossPhases?.length > 0 && (
        <details>
          <summary>Phases</summary>
          {creature.bossPhases.map(phase => (
            <article key={phase.id}>
              <b>{phase.name}</b>
              {textEnricher.EnrichText(phase.description || "")}
              <HumanFields
                value={{
                  round: phase.round,
                  hpPercentAtMost: phase.hpPercentAtMost
                }}
              />
            </article>
          ))}
        </details>
      )}
      {creature.sourceCharacter && (
        <section>
          <h4>ÉQUIPEMENT</h4>
          <CompactEquipment source={source} />
        </section>
      )}
      <GiveItemTool creature={creature} onChange={onChange} />
      {source.narrative && (
        <details>
          <summary>Profil narratif</summary>
          <HumanFields value={source.narrative} />
        </details>
      )}
    </div>
  );
}

function CardenveilAbilityRoll({
  creature,
  ability,
  onChange
}: {
  creature: CardenveilCreature;
  ability: CardenveilCreature["abilities"][number];
  onChange?: (creature: CardenveilCreature) => void;
}) {
  const [result, setResult] = React.useState<any>(null);
  const addEvent = React.useContext(EventLogContext);
  const actor = React.useContext(CombatantSheetContext);
  const diceDisplay = React.useContext(DiceDisplayContext);
  const { round } = React.useContext(CardenveilEncounterContext);
  const triggerContext = {
    round,
    hpCurrent: creature.combat.hp.current,
    hpMaximum: creature.combat.hp.maximum,
    conditions: creature.effects.map(effect => effect.name)
  };
  const roll = () => {
    const restore=actor?.Encounter?.checkpoint?.();
    const settings = CurrentSettings()?.Cardenveil;
    const options = buildAbilityRollOptions(
      creature,
      ability,
      settings?.MultiplierRounding ||
        CardenveilRuleOptions.MultiplierRounding.Nearest,
      settings?.NegativeFormula ===
        CardenveilRuleOptions.NegativeFormula.AllowNegative
    );
    if (!options) {
      payAfterRoll(actor,ability);
      addEvent?.(`${creature.identity.name} — ${ability.name}`,restore);
      diceDisplay.show({
        actor: creature.identity.name,
        label: ability.name,
        formula: ability.formula || "Résoudre la description",
        rolls: [],
        diceTypes: [],
        total: null
      });
      return;
    }
    const exploding =
      !!options.exploding ||
      !!ability.roll?.exploding ||
      /\[(?:explosif|exploding)\]|\{explosif\}/i.test(
        ability.description || ""
      );
    let nextResult:
      | CardenveilRollResult
      | (NpcAttackResult & {
          alternatives?: number;
          selection?: "normal" | "best" | "worst";
        });
    if (ability.target === "aoe") {
      nextResult = rollCardenveilDice({
        ...options,
        exploding,
        maximumCriticals: ability.roll?.maximumCriticals
      });
    } else if (
      (ability.roll?.advantage || 0) > 0 ||
      (ability.roll?.disadvantage || 0) > 0
    ) {
      const edge = rollNpcWithEdge(
        ability.roll?.advantage || 0,
        ability.roll?.disadvantage || 0,
        () => rollNpcTargetedAttack(options),
        candidate => candidate.total
      );
      nextResult = {
        ...edge.retained,
        alternatives: edge.all.length,
        selection: edge.selection
      };
    } else {
      nextResult = rollNpcTargetedAttack(options);
    }
    payAfterRoll(actor,ability);
    setResult(nextResult);
    const displayedDice = [...nextResult.dice, ...nextResult.explosions];
    diceDisplay.show({
      label: `${creature.identity.name} — ${ability.name}`,
      formula: ability.formula,
      rolls: displayedDice,
      diceTypes: displayedDice.map(() => options.sides),
      unit:"DÉGÂTS",
      total: Math.floor(nextResult.total),
      actor: creature.identity.name,
      category: ability.actionType,
      breakdown: [`Modificateur : ${nextResult.modifier}`],
      keptCount: nextResult.dice.length
    });
    const recorded = formatCardenveilRollEvent(
        creature.identity.name || "Créature",
        ability.name,
        ability.formula,
        nextResult
      );
    if(restore) addEvent?.(recorded,restore); else addEvent?.(recorded);
  };
  const triggerReady = triggerIsReady(ability, triggerContext);
  const usable = true;
  const validFormula =
    buildAbilityRollOptions(creature, ability, "nearest", false) !== null;
  return (
    <div className="c-cardenveil-ability-roll">
      <button type="button" onClick={roll}>
        {validFormula ? `Lancer ${ability.formula}` : "Utiliser"}
      </button>

      {!triggerReady && <small>Déclencheur non satisfait.</small>}
      {triggerReady && !usable && (
        <small>Action, ressource ou usage indisponible.</small>
      )}
    </div>
  );
}

export function formatCardenveilRollEvent(
  creatureName: string,
  abilityName: string,
  formula: string,
  result: CardenveilRollResult &
    Partial<NpcAttackResult> & {
      alternatives?: number;
      selection?: "normal" | "best" | "worst";
    }
): string {
  const parts = [
    `**${creatureName} — ${abilityName}** (${formula})`,
    `dés [${result.dice.join(", ")}]`
  ];
  if (result.resolvedDice) {
    parts.push(
      `${String(
        result.outcome
      ).toUpperCase()} retenus [${result.resolvedDice.join(", ")}]`
    );
  }
  if (result.explosions.length) {
    parts.push(`critiques successifs [${result.explosions.join(", ")}]`);
  }
  if (result.alternatives && result.selection !== "normal") {
    parts.push(
      `${result.selection === "worst" ? "pire" : "meilleur"} de ${
        result.alternatives
      } jets`
    );
  }
  parts.push(
    `modificateur ${signed(result.modifier)}`,
    `total **${result.total}**`
  );
  return parts.join(" · ");
}
