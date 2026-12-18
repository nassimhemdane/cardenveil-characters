import {
  PlayerViewCombatantState,
  PlayerViewHealthState
} from "../../common/PlayerViewCombatantState";
import { HpVerbosityOption } from "../../common/PlayerViewSettings";
import { env } from "../Environment";
import { CurrentSettings } from "../Settings/Settings";
import { Combatant } from "./Combatant";
import {
  cardenveilModifier,
  DefaultCardenveilPlayerViewVisibility
} from "../../common/CardenveilCreature";

export function ToPlayerViewCombatantState(
  combatant: Combatant
): PlayerViewCombatantState {
  const sendImage = env.HasEpicInitiative;
  const creature = combatant.StatBlock().Cardenveil;
  const visibility = {
    ...DefaultCardenveilPlayerViewVisibility(),
    ...(creature?.playerViewVisibility || {})
  };
  return {
    Name:
      creature && !visibility.name
        ? "Créature inconnue"
        : combatant.DisplayName(),
    Id: combatant.Id,
    HPDisplay: creature && !visibility.hp ? "" : GetHPDisplay(combatant),
    HPColor: creature && !visibility.hp ? "auto" : GetHPColor(combatant),
    HealthState:
      creature && !visibility.hp
        ? undefined
        : GetDisplayedHealthState(combatant),
    Initiative: combatant.Initiative(),
    IsPlayerCharacter: combatant.IsPlayerCharacter(),
    Tags: combatant
      .Tags()
      .filter(
        t =>
          (!creature || visibility.effects) &&
          t.NotExpired() &&
          !t.HiddenFromPlayerView
      )
      .map(t => {
        return {
          Text: t.Text,
          DurationRemaining: t.DurationRemaining(),
          DurationTiming: t.DurationTiming,
          DurationCombatantId: t.DurationCombatantId
        };
      }),
    ImageURL: creature && visibility.name
      ? combatant.StatBlock().ImageURL || creature.identity.portrait || (creature.sourceCharacter as any)?.portrait || ""
      : !creature && sendImage ? combatant.StatBlock().ImageURL : "",
    AC: combatant.RevealedAC()
      ? creature?.combat.passiveArmor ?? combatant.StatBlock().AC.Value
      : undefined,
    Color: combatant.Color(),
    ReactionsSpent: combatant.ReactionsSpent(),
    CardenveilDetails: creature
      ? {
          stats: visibility.stats
            ? Object.fromEntries(
                Object.entries(creature.stats).map(([name, stat]) => [
                  name,
                  { score: stat.score, modifier: cardenveilModifier(stat) }
                ])
              )
            : undefined,
          abilities: visibility.abilities
            ? creature.abilities
                .filter(ability => ability.actionType !== "reaction-legendaire")
                .map(ability => ({
                  id: ability.id,
                  name: ability.name,
                  description: ability.description,
                  actionType: ability.actionType,
                  tier: ability.tier
                }))
            : undefined,
          effects: visibility.effects
            ? creature.effects
                .filter(effect => effect.visibleToPlayers)
                .map(effect => ({
                  id: effect.id,
                  name: effect.name,
                  duration: effect.duration
                }))
            : undefined
        }
      : undefined
  };
}

function GetHPDisplay(combatant: Combatant): string {
  if (combatant.CurrentHP() == null || combatant.MaxHP() == null) return "PV non renseignés";
  const hpVerbosity = GetHPVerbosity(combatant);
  const maxHP = combatant.MaxHP(),
    currentHP = combatant.CurrentHP(),
    temporaryHP = combatant.TemporaryHP();
  if (hpVerbosity == HpVerbosityOption.ActualHP) {
    if (temporaryHP) {
      return `${currentHP}+${temporaryHP}/${maxHP}`;
    } else {
      return `${currentHP}/${maxHP}`;
    }
  }
  if (hpVerbosity == HpVerbosityOption.HideAll) {
    return "";
  }
  if (hpVerbosity == HpVerbosityOption.DamageTaken) {
    return (currentHP - maxHP).toString();
  }
  const tier = healthTier(currentHP, maxHP);
  return "<span class='" + tier.state + "HP'>" + tier.label + "</span>";
}

export function healthTier(hp: number, max: number) {
  if (hp <= 0) return {state:"defeated", label:"Defeated"} as const;
  if (hp >= max) return {state:"healthy", label:"Healthy"} as const;
  if (hp >= max * .75) return {state:"hurt", label:"Hurt"} as const;
  if (hp >= max * .5) return {state:"wounded", label:"Wounded"} as const;
  if (hp >= max * .25) return {state:"bloodied", label:"Bloodied"} as const;
  return {state:"critical", label:"Near death"} as const;
}

function GetHPColor(combatant: Combatant) {
  if (combatant.CurrentHP() == null || combatant.MaxHP() == null) return "auto";
  const maxHP = combatant.MaxHP(),
    currentHP = combatant.CurrentHP();
  const hpVerbosity = GetHPVerbosity(combatant);
  if (
    hpVerbosity == HpVerbosityOption.MonochromeLabel ||
    hpVerbosity == HpVerbosityOption.HideAll ||
    hpVerbosity == HpVerbosityOption.DamageTaken
  ) {
    return "auto";
  }
  const green = Math.floor((currentHP / maxHP) * 170);
  const red = Math.floor(((maxHP - currentHP) / maxHP) * 170);
  return "rgb(" + red + "," + green + ",0)";
}

function GetDisplayedHealthState(
  combatant: Combatant
): PlayerViewHealthState | undefined {
  if (combatant.CurrentHP() == null || combatant.MaxHP() == null) return undefined;
  const hpVerbosity = GetHPVerbosity(combatant);
  if (
    hpVerbosity == HpVerbosityOption.HideAll ||
    hpVerbosity == HpVerbosityOption.DamageTaken
  ) {
    return undefined;
  }

  const currentHP = combatant.CurrentHP();
  const maxHP = combatant.MaxHP();
  return healthTier(currentHP,maxHP).state;
}

function GetHPVerbosity(combatant: Combatant): HpVerbosityOption {
  return combatant.IsPlayerCharacter()
    ? CurrentSettings().PlayerView.PlayerHPVerbosity
    : CurrentSettings().PlayerView.MonsterHPVerbosity;
}
