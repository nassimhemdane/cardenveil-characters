import * as ko from "knockout";
import { find, max, sortBy } from "lodash";
import * as React from "react";
import * as Sentry from "@sentry/browser";

import * as _ from "lodash";

import { CombatStats } from "../../common/CombatStats";
import { CombatantState } from "../../common/CombatantState";
import {
  EncounterSaveDefaults,
  EncounterState
} from "../../common/EncounterState";
import { PersistentCharacter } from "../../common/PersistentCharacter";
import { PlayerViewCombatantState } from "../../common/PlayerViewCombatantState";
import { StatBlock } from "../../common/StatBlock";
import { probablyUniqueString } from "../../common/Toolbox";
import { Combatant } from "../Combatant/Combatant";
import {
  GetOrRollMaximumHP,
  VariantMaximumHP
} from "../Combatant/GetOrRollMaximumHP";
import { ToPlayerViewCombatantState } from "../Combatant/ToPlayerViewCombatantState";
import { env } from "../Environment";
import { PlayerViewClient } from "../PlayerView/PlayerViewClient";
import { IRules } from "../Rules/Rules";
import { CurrentSettings } from "../Settings/Settings";
import { LegacySynchronousLocalStore } from "../Utility/LegacySynchronousLocalStore";
import {
  DifficultyCalculator,
  EncounterDifficulty
} from "../Widgets/DifficultyCalculator";
import { EncounterFlow } from "./EncounterFlow";
import { UpdatePersistentCharacter } from "../Library/Libraries";
import { Library } from "../Library/useLibrary";
import { restoreEncounterCreature } from "../CardenveilRules/RestoreEncounterCreature";
import axios from "axios";
import { AutoPopulatedNotes } from "./AutoPopulatedNotes";
import { ConvertStringsToNumbersWhereNeeded } from "../StatBlockEditor/ConvertStringsToNumbersWhereNeeded";
import { evaluateBossEvents } from "../CardenveilRules/BossEvents";
import { defaultGmHand } from "../../common/NpcEncounter";
import { cloneNative } from "../../common/CardenveilNpc";

export class Encounter {
  public NpcGmHand = ko.observable(defaultGmHand());
  public NpcPlayerCount = ko.observable<number | null>(null);
  public TemporaryBackgroundImageUrl = ko.observable<string>(null);
  public SaveEncounterDefaults = ko.observable<EncounterSaveDefaults | null>(
    null
  );

  private lastVisibleActiveCombatantId: string | null = null;
  private historyStates: EncounterState<CombatantState>[] = [];
  private historyIndex = -1;
  private historyStarted = false;
  private restoringHistory = false;
  public CanUndo = ko.observable(false);
  public CanRedo = ko.observable(false);

  constructor(
    private playerViewClient: PlayerViewClient,
    private promptEditCombatantInitiative: (combatantId: string) => void,
    public Rules: IRules
  ) {
    this.Difficulty = ko.pureComputed(() => {
      const enemyChallengeRatings = this.combatants()
        .filter(c => !c.IsPlayerCharacter())
        .filter(c => c.StatBlock().Challenge)
        .map(c => c.StatBlock().Challenge.toString());
      const playerLevels = this.combatants()
        .filter(c => c.IsPlayerCharacter())
        .filter(c => c.StatBlock().Challenge)
        .map(c => c.StatBlock().Challenge.toString());
      return DifficultyCalculator.Calculate(
        enemyChallengeRatings,
        playerLevels
      );
    });

    this.GetPlayerView.subscribe(newPlayerView => {
      if (!this.playerViewClient) {
        return;
      }
      this.playerViewClient.UpdateEncounter(env.EncounterId, newPlayerView);
    });
  }

  private combatants = ko.observableArray<Combatant>([]);
  public Combatants = ko.pureComputed(() => this.combatants());
  public CombatantCountsByName: KnockoutObservable<{
    [name: string]: number;
  }> = ko.observable({});
  public ActiveCombatantStatBlock: KnockoutComputed<React.ReactElement<any>>;
  public Difficulty: ko.PureComputed<EncounterDifficulty>;

  public EncounterFlow = new EncounterFlow(this);

  private getGroupBonusForCombatant(combatant: Combatant) {
    if (combatant.InitiativeGroup() == null) {
      return combatant.InitiativeBonus();
    }

    const groupBonuses = this.combatants()
      .filter(c => c.InitiativeGroup() == combatant.InitiativeGroup())
      .map(c => c.InitiativeBonus());

    return max(groupBonuses) || combatant.InitiativeBonus();
  }

  private getCombatantSortIteratees(
    stable: boolean
  ): ((c: Combatant) => number | string)[] {
    if (stable) {
      return [c => -c.Initiative()];
    } else {
      return [
        c => -c.Initiative(),
        c => -this.getGroupBonusForCombatant(c),
        c => -c.InitiativeBonus(),
        c => (c.IsPlayerCharacter() ? 0 : 1),
        c => c.InitiativeGroup(),
        c => c.StatBlock().Name,
        c => c.IndexLabel()
      ];
    }
  }

  public SortByInitiative = (stable = false) => {
    const sortedCombatants = sortBy(
      this.combatants(),
      this.getCombatantSortIteratees(stable)
    );
    this.combatants(sortedCombatants);
  };

  public ImportEncounter = encounter => {
    this.NpcGmHand(encounter.NpcGmHand || defaultGmHand());
    this.NpcPlayerCount(encounter.NpcPlayerCount ?? null);
    const deepMerge = (a, b) => _.extend(true, {}, a, b);
    const defaultAdd = statBlock => {
      if (statBlock.TotalInitiativeModifier !== undefined) {
        statBlock.InitiativeModifier = statBlock.TotalInitiativeModifier;
      }
      const mergedStatBlock = deepMerge(StatBlock.Default(), statBlock);
      ConvertStringsToNumbersWhereNeeded(mergedStatBlock);
      this.AddCombatantFromStatBlock(mergedStatBlock);
    };
    if (encounter.Combatants) {
      encounter.Combatants.forEach(c => {
        if (c.Player == "npc") {
          c.Player = "";
        }

        const statBlock = c.StatBlock ?? c;

        if (c.Id) {
          axios
            .get(`/statblocks/${c.Id}`)
            .then(r => r.data)
            .then(statBlockFromLibrary => {
              const modifiedStatBlockFromLibrary = deepMerge(
                statBlockFromLibrary,
                statBlock
              );
              ConvertStringsToNumbersWhereNeeded(modifiedStatBlockFromLibrary);
              this.AddCombatantFromStatBlock(modifiedStatBlockFromLibrary);
            })
            .catch(_ => defaultAdd(statBlock));
        } else {
          defaultAdd(statBlock);
        }
      });
    }
  };

  public AddCombatantFromState = (combatantState: CombatantState) => {
    if (combatantState.StatBlock?.Cardenveil?.npcDefinition)
      combatantState = JSON.parse(JSON.stringify(combatantState));
    if (this.combatants().some(c => c.Id == combatantState.Id)) {
      combatantState.Id = probablyUniqueString();
    }

    const combatant = new Combatant(combatantState, this);
    this.combatants.push(combatant);

    combatant.UpdateIndexLabel();

    if (this.EncounterFlow.State() === "active") {
      this.promptEditCombatantInitiative(combatant.Id);
    }

    combatant.Tags().forEach(tag => {
      if (tag.HasDuration) {
        this.EncounterFlow.AddDurationTag(tag);
      }
    });

    return combatant;
  };

  public AddCombatantFromStatBlock = (
    statBlockJson: Record<string, unknown>,
    hideOnAdd = false,
    variantMaximumHP: VariantMaximumHP = VariantMaximumHP.DEFAULT
  ): void => {
    try {
      const statBlock: StatBlock = { ...StatBlock.Default(), ...statBlockJson };
      if (statBlock.Cardenveil?.npcDefinition) {
        statBlock.Cardenveil = JSON.parse(JSON.stringify(statBlock.Cardenveil));
        const creature = statBlock.Cardenveil;
        creature.combat.hp.current = creature.combat.hp.maximum;
        creature.combat.hp.temporary = 0;
        creature.effects = [];
        creature.activeNpcPhases = [];
        creature.effectiveTurn = 0;
        creature.actionEconomy = {
          ...creature.actionEconomy.maximum,
          maximum: { ...creature.actionEconomy.maximum },
          movementRemaining: creature.combat.speed
        };
        creature.combat.legendaryBreaks.current =
          creature.combat.legendaryBreaks.maximum;
      }
      statBlock.HP = {
        ...statBlock.HP,
        Value: statBlock.Cardenveil?.npcDefinition
          ? statBlock.Cardenveil.combat.hp.maximum
          : GetOrRollMaximumHP(statBlock, variantMaximumHP)
      };

      const initialState: CombatantState = {
        Id: probablyUniqueString(),
        StatBlock: statBlock,
        Alias: "",
        IndexLabel: null,
        CurrentHP: statBlock.HP.Value,
        CurrentNotes: AutoPopulatedNotes(statBlock),
        TemporaryHP: 0,
        Hidden: hideOnAdd,
        RevealedAC: false,
        Initiative: 0,
        Tags: [],
        RoundCounter: 0,
        ElapsedSeconds: 0,
        InterfaceVersion: process.env.VERSION || "unknown"
      };

      this.AddCombatantFromState(initialState);
    } catch (e) {
      console.warn("Couldn't add statblock: " + e);
      console.warn(JSON.stringify(statBlockJson));
      Sentry.captureException(e);
      Sentry.captureMessage(JSON.stringify(statBlockJson));
    }
  };

  public CanAddCombatant = (persistentCharacterId: string) => {
    return !this.combatants().some(
      c => c.PersistentCharacterId == persistentCharacterId
    );
  };

  public AddCombatantFromPersistentCharacter(
    persistentCharacter: PersistentCharacter,
    updatePersistentCharacter: UpdatePersistentCharacter,
    hideOnAdd = false,
    initiativeValue = 0
  ): Combatant | null {
    if (!this.CanAddCombatant(persistentCharacter.Id)) {
      return null;
    }

    const initialState: CombatantState = {
      Id: probablyUniqueString(),
      PersistentCharacterId: persistentCharacter.Id,
      StatBlock: persistentCharacter.StatBlock,
      Alias: "",
      IndexLabel: null,
      CurrentHP: persistentCharacter.CurrentHP,
      CurrentNotes: persistentCharacter.Notes,
      TemporaryHP: 0,
      Hidden: hideOnAdd,
      RevealedAC: false,
      Initiative: persistentCharacter.StatBlock.Cardenveil?.playerCharacter
        ? -50
        : initiativeValue,
      Tags: [],
      RoundCounter: 0,
      ElapsedSeconds: 0,
      InterfaceVersion: persistentCharacter.Version
    };

    const combatant = this.AddCombatantFromState(initialState);

    combatant.AttachToPersistentCharacterLibrary(updatePersistentCharacter);

    return combatant;
  }

  public RemoveCombatant = (combatant: Combatant) => {
    combatant.IsPendingRemoval(true);
  };

  private flushCombatant = (combatant: Combatant) => {
    if (!combatant.IsPendingRemoval()) {
      console.warn("Cannot flush combatant that is not pending removal");
      return;
    }
    this.combatants.remove(combatant);

    const removedCombatantName = combatant.StatBlock().Name;
    const remainingCombatants = this.combatants();

    const allMyFriendsAreGone = remainingCombatants.every(
      c => c.StatBlock().Name != removedCombatantName
    );

    if (allMyFriendsAreGone) {
      const combatantCountsByName = this.CombatantCountsByName();
      delete combatantCountsByName[removedCombatantName];
      this.CombatantCountsByName(combatantCountsByName);
    }

    if (this.combatants().length == 0) {
      this.EncounterFlow.EndEncounter();
    }
  };

  public CombatantsPendingRemove = ko.computed(() =>
    this.combatants().filter(c => c.IsPendingRemoval())
  );

  public FlushCombatants = () => {
    for (const combatant of this.CombatantsPendingRemove()) {
      this.flushCombatant(combatant);
    }
  };

  public RestoreCombatants = () => {
    for (const combatant of this.combatants()) {
      if (combatant.IsPendingRemoval()) {
        combatant.IsPendingRemoval(false);
      }
    }
  };

  public UpdatePersistentCharacterStatBlock(
    persistentCharacterId: string,
    newStatBlock: StatBlock
  ) {
    const combatant = find(
      this.combatants(),
      c => c.PersistentCharacterId == persistentCharacterId
    );
    if (!combatant) {
      return;
    }
    combatant.StatBlock(newStatBlock);
  }

  public MoveCombatant(combatant: Combatant, index: number) {
    combatant.InitiativeGroup(null);
    this.CleanInitiativeGroups();
    const currentPosition = this.combatants().indexOf(combatant);
    const passedCombatant = this.combatants()[index];
    const initiative = combatant.Initiative();
    let newInitiative = initiative;
    if (
      index > currentPosition &&
      passedCombatant &&
      passedCombatant.Initiative() < initiative
    ) {
      newInitiative = passedCombatant.Initiative();
    }
    if (
      index < currentPosition &&
      passedCombatant &&
      passedCombatant.Initiative() > initiative
    ) {
      newInitiative = passedCombatant.Initiative();
    }

    this.combatants.remove(combatant);
    this.combatants.splice(index, 0, combatant);
    combatant.Initiative(newInitiative);
    return newInitiative;
  }

  public CleanInitiativeGroups() {
    const combatants = this.combatants();
    combatants.forEach(combatant => {
      const group = combatant.InitiativeGroup();
      if (
        group &&
        combatants.filter(c => c.InitiativeGroup() === group).length < 2
      ) {
        combatant.InitiativeGroup(null);
      }
    });
  }

  public EvaluateCardenveilEvents = () => {
    const round = this.EncounterFlow.CombatTimer.ElapsedRounds();
    this.combatants().forEach(combatant => {
      const block = combatant.StatBlock();
      const creature = block.Cardenveil;
      if (!creature?.events?.length) return;
      const playerSide = ["pj", "allie"].includes(combatant.CardenveilRole());
      const allyDefeated = this.combatants().some(
        other =>
          other !== combatant &&
          ["pj", "allie"].includes(other.CardenveilRole()) === playerSide &&
          other.CurrentHP() <= 0
      );
      const events = evaluateBossEvents(creature, {
        round,
        hpCurrent: combatant.CurrentHP(),
        hpMaximum: creature.combat.hp.maximum,
        allyDefeated,
        conditions: creature.effects.map(effect => effect.name)
      });
      if (events.some((event, index) => event !== creature.events[index])) {
        combatant.StatBlock({ ...block, Cardenveil: { ...creature, events } });
      }
    });
  };

  public StartEncounterAutosaves = () => {
    this.ObservableEncounterState.subscribe(_ => {
      //Short circuit this observable so we don't save when seconds update
      const newState = this.FullEncounterState();

      LegacySynchronousLocalStore.Save<EncounterState<CombatantState>>(
        LegacySynchronousLocalStore.AutoSavedEncounters,
        LegacySynchronousLocalStore.DefaultSavedEncounterId,
        newState
      );
    });

    if (!this.historyStarted) {
      this.historyStarted = true;
      this.recordHistorySnapshot(this.FullEncounterState());
      ko.computed(() => this.ObservableEncounterState())
        .extend({ rateLimit: { timeout: 75, method: "notifyWhenChangesStop" } })
        .subscribe(() => this.recordHistorySnapshot(this.FullEncounterState()));
    }
  };

  private cloneEncounterState = (state: EncounterState<CombatantState>) =>
    JSON.parse(JSON.stringify(state)) as EncounterState<CombatantState>;

  private recordHistorySnapshot = (state: EncounterState<CombatantState>) => {
    if (this.restoringHistory) return;
    const snapshot = this.cloneEncounterState(state);
    const current = this.historyStates[this.historyIndex];
    if (current && JSON.stringify(current) === JSON.stringify(snapshot)) return;
    this.historyStates = this.historyStates.slice(0, this.historyIndex + 1);
    this.historyStates.push(snapshot);
    if (this.historyStates.length > 100) this.historyStates.shift();
    this.historyIndex = this.historyStates.length - 1;
    this.updateHistoryAvailability();
  };

  private updateHistoryAvailability = () => {
    this.CanUndo(this.historyIndex > 0);
    this.CanRedo(
      this.historyIndex >= 0 &&
        this.historyIndex < this.historyStates.length - 1
    );
  };

  public Undo = () => {
    this.recordHistorySnapshot(this.FullEncounterState());
    if (this.historyIndex <= 0) return false;
    this.historyIndex -= 1;
    this.restoreHistorySnapshot(this.historyStates[this.historyIndex]);
    return true;
  };

  public Redo = () => {
    if (
      this.historyIndex < 0 ||
      this.historyIndex >= this.historyStates.length - 1
    )
      return false;
    this.historyIndex += 1;
    this.restoreHistorySnapshot(this.historyStates[this.historyIndex]);
    return true;
  };

  public checkpoint = () => {
    const before = this.cloneEncounterState(this.FullEncounterState());
    const marks = before.Combatants.map(c=>{
      const key="cardenveil-initiative-banners:"+c.Id;
      return [key,localStorage.getItem(key)] as const;
    });
    return () => {
      for (const [key,value] of marks){
        if(value==null)localStorage.removeItem(key);
        else localStorage.setItem(key,value);
      }
      this.restoreHistorySnapshot(before);
      window.dispatchEvent(new Event("initiative-marks-restored"));
    };
  };

  private restoreHistorySnapshot = (
    savedState: EncounterState<CombatantState>
  ) => {
    const state = this.cloneEncounterState(savedState);
    this.restoringHistory = true;
    try {
      this.EncounterFlow.ResetTransientState();
      this.combatants([]);
      this.CombatantCountsByName({});
      state.Combatants.forEach(combatant =>
        this.AddCombatantFromState(combatant)
      );
      this.EncounterFlow.CombatTimer.SetElapsedRounds(state.RoundCounter || 1);
      this.EncounterFlow.CombatTimer.SetElapsedSeconds(
        state.ElapsedSeconds || 0
      );
      this.EncounterFlow.CardenveilPhase(state.CardenveilPhase || "gm");
      this.EncounterFlow.CardenveilActedCombatantIds(
        state.CardenveilActedCombatantIds || []
      );
      this.NpcGmHand(state.NpcGmHand || defaultGmHand());
      this.NpcPlayerCount(state.NpcPlayerCount ?? null);
      this.TemporaryBackgroundImageUrl(state.BackgroundImageUrl || null);
      this.SaveEncounterDefaults(state.SaveEncounterDefaults || null);

      const active = this.combatants().find(
        combatant => combatant.Id === state.ActiveCombatantId
      );
      if (active || state.EncounterActive) {
        this.EncounterFlow.State("active");
        this.EncounterFlow.ActiveCombatant(active);
        active?.CombatTimer.Start();
        this.EncounterFlow.TurnTimer.Start();
        this.EncounterFlow.CombatTimer.Start();
      }
    } finally {
      this.restoringHistory = false;
      this.updateHistoryAvailability();
    }
  };

  public ObservableEncounterState = ko.computed(
    (): EncounterState<CombatantState> => {
      const activeCombatant = this.EncounterFlow.ActiveCombatant();

      return {
        ActiveCombatantId: activeCombatant ? activeCombatant.Id : null,
        RoundCounter: this.EncounterFlow.CombatTimer.ElapsedRounds(),
        //ElapsedSeconds: omitted to avoid repeated re-renders,
        Combatants: this.combatants()
          .filter(c => !c.IsPendingRemoval())
          .map<CombatantState>(c => c.GetState()),
        BackgroundImageUrl: this.TemporaryBackgroundImageUrl(),
        SaveEncounterDefaults: this.SaveEncounterDefaults(),
        CardenveilPhase: this.EncounterFlow.CardenveilPhase(),
        CardenveilActedCombatantIds: [
          ...this.EncounterFlow.CardenveilActedCombatantIds()
        ],
        NpcGmHand: this.NpcGmHand(),
        NpcPlayerCount: this.NpcPlayerCount(),
        EncounterActive: this.EncounterFlow.State() === "active"
      };
    }
  );

  public FullEncounterState = ko.computed(
    (): EncounterState<CombatantState> => {
      return {
        ...this.ObservableEncounterState(),
        ElapsedSeconds: this.EncounterFlow.TurnTimer.ElapsedSeconds(),
        Combatants: this.combatants().map<CombatantState>(c => {
          const combatantState = c.GetState();
          combatantState.ElapsedSeconds = c.CombatTimer.ElapsedSeconds();
          return combatantState;
        })
      };
    }
  );

  public GetPlayerView = ko.computed(
    (): EncounterState<PlayerViewCombatantState> => {
      const activeCombatantId = this.getPlayerViewActiveCombatantId();
      const defaultBackgroundUrl =
        CurrentSettings().PlayerView.CustomStyles.backgroundUrl;
      return {
        ActiveCombatantId: activeCombatantId,
        RoundCounter: this.EncounterFlow.CombatTimer.ElapsedRounds(),
        Combatants: this.getCombatantsForPlayerView(activeCombatantId),
        BackgroundImageUrl:
          this.TemporaryBackgroundImageUrl() || defaultBackgroundUrl,
        CardenveilPhase: this.EncounterFlow.CardenveilPhase(),
        CardenveilActedCombatantIds: [
          ...this.EncounterFlow.CardenveilActedCombatantIds()
        ]
      };
    }
  );

  public LoadEncounterState = (
    encounterState: EncounterState<CombatantState>,
    updatePersistentCharacter: UpdatePersistentCharacter,
    persistentCharacterLibrary: Library<PersistentCharacter>
  ) => {
    this.NpcGmHand(cloneNative(encounterState.NpcGmHand || defaultGmHand()));
    this.NpcPlayerCount(encounterState.NpcPlayerCount ?? null);
    const combatantsInLabelOrder = _.sortBy(
      encounterState.Combatants,
      c => c.IndexLabel
    );
    combatantsInLabelOrder.forEach(async savedCombatant => {
      const combatant = this.AddCombatantFromState(savedCombatant);

      if (combatant.PersistentCharacterId !== null && !combatant.StatBlock().Cardenveil?.instanceEdits) {
        // GetWithTemplate merges into its argument; snapshot before it can
        // overwrite the encounter object shared by the fallback sheet.
        const savedCreature=cloneNative(combatant.StatBlock().Cardenveil);
        const fallback = PersistentCharacter.Initialize(combatant.StatBlock());
        const persistentCharacterListing =
          await persistentCharacterLibrary.GetOrCreateListingById(
            combatant.PersistentCharacterId,
            fallback
          );
        const persistentCharacter =
          await persistentCharacterListing.GetWithTemplate(fallback);

        const latestBlock = persistentCharacter.StatBlock;
        combatant.StatBlock(
          savedCreature
            ? {
                ...latestBlock,
                Cardenveil: restoreEncounterCreature(
                  latestBlock.Cardenveil,
                  savedCreature
                )
              }
            : latestBlock
        );
        combatant.CurrentHP(persistentCharacter.CurrentHP);
        combatant.CurrentNotes(persistentCharacter.Notes);
        combatant.AttachToPersistentCharacterLibrary(updatePersistentCharacter);
      }
    });

    const activeCombatant = _.find(
      this.combatants(),
      c => c.Id == encounterState.ActiveCombatantId
    );

    if (activeCombatant !== undefined) {
      this.EncounterFlow.State("active");
      this.EncounterFlow.ActiveCombatant(activeCombatant);
      this.EncounterFlow.ActiveCombatant().CombatTimer.Start();
      this.EncounterFlow.TurnTimer.Start();
      this.EncounterFlow.CombatTimer.Start();
      this.SortByInitiative();
    }

    this.EncounterFlow.CombatTimer.SetElapsedRounds(
      encounterState.RoundCounter || 1
    );
    this.EncounterFlow.CombatTimer.SetElapsedSeconds(
      encounterState.ElapsedSeconds || 0
    );
    this.EncounterFlow.CardenveilPhase(encounterState.CardenveilPhase || "gm");
    if (encounterState.EncounterActive && !activeCombatant) {
      this.EncounterFlow.State("active");
      this.EncounterFlow.CombatTimer.Start();
      this.EncounterFlow.TurnTimer.Start();
    }
    this.EncounterFlow.CardenveilActedCombatantIds(
      encounterState.CardenveilActedCombatantIds || []
    );
    this.TemporaryBackgroundImageUrl(encounterState.BackgroundImageUrl || null);
    this.SaveEncounterDefaults(encounterState.SaveEncounterDefaults || null);
  };

  public ClearEncounter = () => {
    this.NpcGmHand(defaultGmHand());
    this.NpcPlayerCount(null);
    this.combatants([]);
    this.CombatantCountsByName({});
    this.EncounterFlow.EndEncounter();
    this.SaveEncounterDefaults(null);
  };

  private getPlayerViewActiveCombatantId() {
    const activeCombatant = this.EncounterFlow.ActiveCombatant();
    if (!activeCombatant) {
      this.lastVisibleActiveCombatantId = null;
      return this.lastVisibleActiveCombatantId;
    }

    if (activeCombatant.Hidden()) {
      return this.lastVisibleActiveCombatantId;
    }

    this.lastVisibleActiveCombatantId = activeCombatant.Id;

    return this.lastVisibleActiveCombatantId;
  }

  private getCombatantsForPlayerView(activeCombatantId: string | null) {
    const hideMonstersOutsideEncounter =
      CurrentSettings().PlayerView.HideMonstersOutsideEncounter;

    const combatants = this.combatants().slice();

    const activeCombatantOnTop =
      CurrentSettings().PlayerView.ActiveCombatantOnTop;
    if (activeCombatantOnTop && activeCombatantId && combatants.length > 0) {
      let combatantsMoved = 0;
      while (
        combatants[0].Id != activeCombatantId &&
        combatantsMoved < combatants.length //prevent infinite loop in case we can't find active combatant
      ) {
        combatants.push(combatants.shift() as Combatant);
        combatantsMoved++;
      }
    }

    const visibleCombatants = combatants.filter(c => {
      if (c.Hidden()) {
        return false;
      }
      if (c.IsPendingRemoval()) {
        return false;
      }

      if (
        hideMonstersOutsideEncounter &&
        this.EncounterFlow.State() == "inactive" &&
        !c.IsPlayerCharacter()
      ) {
        return false;
      }
      return true;
    });

    return visibleCombatants.map<PlayerViewCombatantState>(c =>
      ToPlayerViewCombatantState(c)
    );
  }

  public DisplayPlayerViewCombatStats(stats: CombatStats) {
    this.playerViewClient.DisplayCombatStats(env.EncounterId, stats);
  }
}
