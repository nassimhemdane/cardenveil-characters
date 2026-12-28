import * as ko from "knockout";

import { AutoRerollInitiativeOption } from "../../common/Settings";
import { Combatant } from "../Combatant/Combatant";
import { Tag } from "../Combatant/Tag";
import { CurrentSettings } from "../Settings/Settings";
import { CombatTimer } from "../Widgets/CombatTimer";
import { GetTimerReadout } from "../Widgets/GetTimerReadout";
import { Encounter } from "./Encounter";
import {
  rechargeLimitedUses,
  tickEffects
} from "../CardenveilRules/EncounterRules";

export class EncounterFlow {
  public ActiveCombatant: KnockoutObservable<Combatant> =
    ko.observable<Combatant>();
  public TurnTimer = new CombatTimer();
  public CombatTimer = new CombatTimer();
  public State: KnockoutObservable<"active" | "inactive"> = ko.observable<
    "active" | "inactive"
  >("inactive");
  public CardenveilPhase: KnockoutObservable<"gm" | "players"> = ko.observable<
    "gm" | "players"
  >("gm");
  /** True while the new-round initiative prompt is open: the round waits for it. */
  public AwaitingReroll = ko.observable(false);
  public CardenveilActedCombatantIds = ko.observableArray<string>([]);
  private cardenveilPhaseHistory: Array<{
    phase: "gm" | "players";
    round: number;
    activeId?: string;
    actedIds: string[];
  }> = [];

  private durationTags: Tag[] = [];

  constructor(private encounter: Encounter) {}

  public StateIcon = ko.pureComputed(() =>
    this.State() === "active" ? "fa-play" : "fa-pause"
  );
  public StateTip = ko.pureComputed(() =>
    this.State() === "active" ? "Encounter Active" : "Encounter Inactive"
  );

  public TurnTimerReadout = ko.pureComputed(() =>
    GetTimerReadout(this.TurnTimer.ElapsedSeconds())
  );

  public StartEncounter = () => {
    if (this.encounter.Combatants().length == 0) {
      console.warn("Can't start an encounter with no combatants");
      return;
    }
    if (this.isCardenveilEncounter()) {
      if (this.State() === "inactive") {
        this.CombatTimer.SetElapsedRounds(1);
        this.prepareCardenveilRound(true);
      }
      this.State("active");
      this.activateFirstInCurrentCardenveilPhase();
      this.TurnTimer.Start();
      this.CombatTimer.Start();
      return;
    }
    this.encounter.SortByInitiative();
    if (this.State() == "inactive") {
      this.CombatTimer.SetElapsedRounds(1);
      this.resetCardenveilActions();
    }
    this.State("active");
    this.ActiveCombatant(this.encounter.Combatants()[0]);
    this.ActiveCombatant().CombatTimer.Start();
    this.ActiveCombatant().CombatTimer.IncrementCombatRounds();
    this.activateCardenveilTurn(this.ActiveCombatant(), true);
    this.TurnTimer.Start();
    this.CombatTimer.Start();
  };

  public EndEncounter = () => {
    this.State("inactive");

    if (this.ActiveCombatant() != null) {
      this.ActiveCombatant().CombatTimer.Pause();
    }

    this.CombatTimer.Pause();
    this.TurnTimer.Stop();
    this.ActiveCombatant(null);
    this.encounter.TemporaryBackgroundImageUrl(null);
  };

  public NextTurn = async (promptRerollInitiative: () => Promise<void>) => {
    if (this.isCardenveilEncounter()) {
      await this.nextCardenveilTurn(promptRerollInitiative);
      this.TurnTimer.Reset();
      return;
    }
    if (this.AwaitingReroll()) return;
    const activeCombatant = this.ActiveCombatant();

    this.durationTags
      .filter(
        t =>
          t.HasDuration &&
          t.DurationCombatantId == activeCombatant.Id &&
          t.DurationTiming == "EndOfTurn"
      )
      .forEach(t => t.Decrement());

    let nextIndex = this.encounter.Combatants().indexOf(activeCombatant) + 1;
    if (nextIndex >= this.encounter.Combatants().length) {
      nextIndex = 0;
      const reroll = this.rerollForNewRound(promptRerollInitiative);
      if (reroll && !(await reroll)) return;
      this.CombatTimer.IncrementCombatRounds();
      this.resetCardenveilActions();
      this.tickCardenveilEffects("global-round");
      this.encounter.Combatants().forEach(combatant => {
        const block = combatant.StatBlock();
        if (!block.Cardenveil) return;
        const creature = rechargeLimitedUses(block.Cardenveil, "round");
        combatant.StatBlock({
          ...block,
          Cardenveil: {
            ...creature,
            combat: {
              ...creature.combat,
              legendaryActions: {
                ...creature.combat.legendaryActions,
                current: creature.combat.legendaryActions.maximum
              },
              legendaryReactions: {
                ...creature.combat.legendaryReactions,
                current: creature.combat.legendaryReactions.maximum
              }
            }
          }
        });
      });
    }

    const nextCombatant = this.encounter.Combatants()[nextIndex];
    this.ActiveCombatant(nextCombatant);

    activeCombatant.CombatTimer.Pause();
    nextCombatant.CombatTimer.IncrementCombatRounds();
    nextCombatant.CombatTimer.Start();

    this.durationTags
      .filter(
        t =>
          t.HasDuration &&
          t.DurationCombatantId == nextCombatant.Id &&
          t.DurationTiming == "StartOfTurn"
      )
      .forEach(t => t.Decrement());

    nextCombatant.ReactionsSpent(0);
    this.activateCardenveilTurn(nextCombatant, true);

    this.TurnTimer.Reset();
  };

  public PreviousTurn = () => {
    if (this.isCardenveilEncounter()) {
      this.previousCardenveilPhase();
      return;
    }
    const activeCombatant = this.ActiveCombatant();

    this.durationTags
      .filter(
        t =>
          t.HasDuration &&
          t.DurationCombatantId == activeCombatant.Id &&
          t.DurationTiming == "StartOfTurn"
      )
      .forEach(t => t.Increment());

    let previousIndex =
      this.encounter.Combatants().indexOf(activeCombatant) - 1;

    if (previousIndex < 0) {
      previousIndex = this.encounter.Combatants().length - 1;
      this.CombatTimer.DecrementCombatRounds();
    }

    const previousCombatant = this.encounter.Combatants()[previousIndex];
    this.ActiveCombatant(previousCombatant);

    activeCombatant.CombatTimer.DecrementCombatRounds();
    activeCombatant.CombatTimer.Pause();
    previousCombatant.CombatTimer.Start();

    this.durationTags
      .filter(
        t =>
          t.HasDuration &&
          t.DurationCombatantId == previousCombatant.Id &&
          t.DurationTiming == "EndOfTurn"
      )
      .forEach(t => t.Increment());

    this.TurnTimer.Reset();
  };

  public AddDurationTag = (tag: Tag) => {
    this.durationTags.push(tag);
  };

  /** Réinitialise les références éphémères avant la restauration d'un snapshot. */
  public ResetTransientState = () => {
    this.EndEncounter();
    this.durationTags = [];
    this.cardenveilPhaseHistory = [];
  };

  /** Combatants that roll initiative: Cardenveil player characters choose their own order instead. */
  public InitiativeRollers = () =>
    this.encounter
      .Combatants()
      .filter(combatant => !combatant.StatBlock().Cardenveil?.playerCharacter);

  /**
   * Applies the "reroll at each round" option. Returns null when there is nothing to wait for, otherwise
   * a promise telling whether the round may still advance (false if the encounter changed meanwhile).
   */
  private rerollForNewRound = (
    prompt?: () => Promise<void>
  ): Promise<boolean> | null => {
    if (this.State() !== "active") return null;
    const option = CurrentSettings().Rules.AutoRerollInitiative;
    if (option == AutoRerollInitiativeOption.Automatic)
      this.rerollInitiativeWithoutPrompt();
    if (option != AutoRerollInitiativeOption.Prompt || !prompt) return null;
    const round = this.CombatTimer.ElapsedRounds();
    const phase = this.CardenveilPhase();
    this.AwaitingReroll(true);
    return (async () => {
      try {
        await prompt();
      } finally {
        this.AwaitingReroll(false);
      }
      return (
        this.State() === "active" &&
        this.CombatTimer.ElapsedRounds() === round &&
        this.CardenveilPhase() === phase
      );
    })();
  };

  private rerollInitiativeWithoutPrompt = () => {
    const combatants = this.InitiativeRollers();
    combatants.forEach(c => c.Initiative(c.GetInitiativeRoll().finalValue));
    this.encounter.SortByInitiative(false);
  };

  public NextCardenveilPhase = async (
    promptRerollInitiative?: () => Promise<void>
  ) => {
    if (!this.isCardenveilEncounter() || this.AwaitingReroll()) return;
    if (this.CardenveilPhase() === "players") {
      const reroll = this.rerollForNewRound(promptRerollInitiative);
      if (reroll && !(await reroll)) return;
    }
    this.rememberCardenveilPhase();
    const nextPhase = this.CardenveilPhase() === "gm" ? "players" : "gm";
    if (nextPhase === "gm") {
      this.CombatTimer.IncrementCombatRounds();
      this.prepareCardenveilRound(false);
    } else {
      this.CardenveilPhase("players");
      const active = this.ActiveCombatant();
      if (active) active.CombatTimer.Pause();
      this.ActiveCombatant(null);
      this.activateFirstInCurrentCardenveilPhase();
    }
    this.TurnTimer.Reset();
  };

  public isCardenveilEncounter = () =>
    this.encounter
      .Combatants()
      .some(combatant => !!combatant.StatBlock().Cardenveil);

  public RerollNpcs = () => {
    this.encounter.Combatants().forEach(member=>{
      const creature = member.StatBlock().Cardenveil;
      if (!creature || creature.playerCharacter) return;
      member.InitiativeEntered = true;
      member.Initiative(Math.floor(Math.random()*20)+1+(creature.combat.initiative||0));
    });
    this.encounter.SortByInitiative(true);
  };

  public sameTurn(a: Combatant,b: Combatant) {
    if (!a || !b) return false;
    if (a.Id === b.Id) return true;
    const key=(member:Combatant)=>{
      const npc=member.StatBlock().Cardenveil;
      return npc?.npcDefinition?.identity?.tier===1 ?
        npc.npcGroupId || npc.npcDefinition.id || member.StatBlock().Id : null;
    };
    return !!key(a) && key(a)===key(b) &&
      ["pj","allie"].includes(a.CardenveilRole()) === ["pj","allie"].includes(b.CardenveilRole());
  }

  private prepareCardenveilRound = (rollInitiative: boolean) => {
    this.resetCardenveilActions();
    if (this.State() === "active") this.tickCardenveilEffects("global-round");
    this.CardenveilPhase("gm");
    this.CardenveilActedCombatantIds([]);
    const combatants = this.encounter.Combatants();
    combatants.forEach(combatant => {
      let creature = combatant.StatBlock().Cardenveil;
      if (creature) {
        creature = rechargeLimitedUses(
          creature,
          rollInitiative ? "encounter" : "round"
        );
        combatant.StatBlock({
          ...combatant.StatBlock(),
          Cardenveil: {
            ...creature,
            combat: {
              ...creature.combat,
              legendaryActions: {
                ...creature.combat.legendaryActions,
                current: creature.combat.legendaryActions.maximum
              },
              legendaryReactions: {
                ...creature.combat.legendaryReactions,
                current: creature.combat.legendaryReactions.maximum
              }
            }
          }
        });
      }
      if (rollInitiative && !creature?.playerCharacter && !combatant.InitiativeEntered && !combatant.Initiative()) {
        combatant.Initiative(
          Math.floor(Math.random() * 20) +
            1 +
            (creature?.combat.initiative || 0)
        );
      }
    });
    combatants.sort((left, right) => {
      const leftPlayer = ["pj", "allie"].includes(left.CardenveilRole());
      const rightPlayer = ["pj", "allie"].includes(right.CardenveilRole());
      if (leftPlayer !== rightPlayer) return leftPlayer ? 1 : -1;
      return right.Initiative() - left.Initiative();
    });
    this.encounter.Combatants.notifySubscribers(combatants);
    this.encounter.EvaluateCardenveilEvents();
    if (this.State() === "active") this.activateFirstInCurrentCardenveilPhase();
  };

  private phaseCombatants = () => {
    const members=this.encounter.Combatants().filter(combatant=>{
      const player=["pj","allie"].includes(combatant.CardenveilRole());
      return this.CardenveilPhase()==="players" ? player : !player;
    });
    if(!members.some(m=>m.StatBlock().Cardenveil?.npcDefinition?.identity?.tier===1))return members;
    const order=new Map(members.map(m=>{
      const group=members.filter(other=>this.sameTurn(m,other));
      return [m,group.reduce((sum,c)=>sum+c.Initiative(),0)/group.length] as const;
    }));
    return members.sort((a,b)=>order.get(b)-order.get(a));
  };

  private activateFirstInCurrentCardenveilPhase = () => {
    const first = this.phaseCombatants()[0];
    if (first) this.switchActiveCombatant(first, true);
    else this.ActiveCombatant(null);
  };

  private nextCardenveilTurn = async (
    promptRerollInitiative?: () => Promise<void>
  ) => {
    if (this.AwaitingReroll()) return;
    const next = this.phaseCombatants().find(
      combatant => !this.CardenveilActedCombatantIds().includes(combatant.Id)
    );
    if (next) this.switchActiveCombatant(next, true);
    else await this.NextCardenveilPhase(promptRerollInitiative);
  };

  public ActivateCardenveilCombatant = (combatant: Combatant) => {
    const playerInterruption =
      this.CardenveilPhase() === "gm" &&
      ["pj", "allie"].includes(combatant.CardenveilRole());
    if (
      this.State() !== "active" ||
      (!this.phaseCombatants().includes(combatant) && !playerInterruption)
    )
      return false;
    this.switchActiveCombatant(
      combatant,
      !playerInterruption &&
        !this.CardenveilActedCombatantIds().includes(combatant.Id)
    );
    this.TurnTimer.Reset();
    return true;
  };

  private switchActiveCombatant = (
    next: Combatant,
    advanceEffectiveTurn = false
  ) => {
    const active = this.ActiveCombatant();
    if (active && active !== next) active.CombatTimer.Pause();
    this.ActiveCombatant(next);
    next.CombatTimer.IncrementCombatRounds();
    next.CombatTimer.Start();
    next.ReactionsSpent(0);
    if (advanceEffectiveTurn && next.StatBlock().Cardenveil) {
      if (this.CardenveilActedCombatantIds().includes(next.Id)) return;
      this.CardenveilActedCombatantIds.push(next.Id);
      for(const member of this.encounter.Combatants()){
        if(!this.sameTurn(next,member)||this.CardenveilActedCombatantIds().includes(member.Id))continue;
        this.CardenveilActedCombatantIds.push(member.Id);
        this.activateCardenveilTurn(member,true);
      }
      this.tickCardenveilEffects("target-turn", next.Id);
      this.tickCardenveilEffects("source-turn", next.Id);
      const block = next.StatBlock();
      if (!block.Cardenveil) return;
      const creature = { ...rechargeLimitedUses(block.Cardenveil, "turn") };
      creature.effectiveTurn = (creature.effectiveTurn || 0) + 1;
      next.StatBlock({ ...block, Cardenveil: creature });
    }
  };

  private activateCardenveilTurn = (
    combatant: Combatant,
    advanceEffectiveTurn: boolean
  ) => {
    if (!combatant.StatBlock().Cardenveil) return;
    this.tickCardenveilEffects("target-turn", combatant.Id);
    this.tickCardenveilEffects("source-turn", combatant.Id);
    const block = combatant.StatBlock();
    if (!block.Cardenveil) return;
    const creature = { ...rechargeLimitedUses(block.Cardenveil, "turn") };
    if (advanceEffectiveTurn)
      creature.effectiveTurn = (creature.effectiveTurn || 0) + 1;
    combatant.StatBlock({ ...block, Cardenveil: creature });
  };

  private resetCardenveilActions = () => {
    this.encounter.Combatants().forEach(combatant => {
      const block = combatant.StatBlock();
      const creature = block.Cardenveil;
      if (!creature) return;
      const maximum = creature.actionEconomy.maximum || {
        action: Math.max(
          creature.identity.category === "essaim-majeur" ? 2 : 1,
          creature.actionEconomy.action
        ),
        bonusAction: Math.max(1, creature.actionEconomy.bonusAction),
        reaction: Math.max(1, creature.actionEconomy.reaction),
        movementUses: Math.max(1, creature.actionEconomy.movementUses)
      };
      combatant.ReactionsSpent(0);
      combatant.StatBlock({
        ...block,
        Cardenveil: {
          ...creature,
          actionEconomy: {
            ...maximum,
            maximum,
            movementRemaining: creature.combat.speed
          }
        }
      });
    });
  };

  private tickCardenveilEffects = (
    trigger: "target-turn" | "source-turn" | "global-round",
    actorId?: string
  ) => {
    this.encounter.Combatants().forEach(combatant => {
      const block = combatant.StatBlock();
      if (!block.Cardenveil?.effects?.length) return;
      const effects = tickEffects(block.Cardenveil.effects, trigger, actorId);
      if (effects !== block.Cardenveil.effects) {
        combatant.StatBlock({
          ...block,
          Cardenveil: { ...block.Cardenveil, effects }
        });
      }
    });
  };

  private rememberCardenveilPhase = () => {
    this.cardenveilPhaseHistory.push({
      phase: this.CardenveilPhase(),
      round: this.CombatTimer.ElapsedRounds(),
      activeId: this.ActiveCombatant()?.Id,
      actedIds: [...this.CardenveilActedCombatantIds()]
    });
  };

  private previousCardenveilPhase = (): boolean => {
    const prior = this.cardenveilPhaseHistory.pop();
    if (!prior) return false;
    this.CardenveilPhase(prior.phase);
    this.CombatTimer.SetElapsedRounds(prior.round);
    this.CardenveilActedCombatantIds(prior.actedIds);
    const active = this.encounter
      .Combatants()
      .find(combatant => combatant.Id === prior.activeId);
    if (active) this.switchActiveCombatant(active);
    return true;
  };
}
