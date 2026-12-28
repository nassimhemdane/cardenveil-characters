import { CommandSetting } from "./CommandSetting";
import { HpVerbosityOption, PlayerViewSettings } from "./PlayerViewSettings";
import { AppLocale } from "./I18n";

export enum AutoGroupInitiativeOption {
  None = "None",
  ByName = "By Name",
  SideInitiative = "Side Initiative"
}

export enum AutoRerollInitiativeOption {
  No = "No",
  Prompt = "Prompt",
  Automatic = "Automatic"
}

export enum PostCombatStatsOption {
  None = "None",
  EncounterViewOnly = "Encounter view only",
  PlayerViewOnly = "Player view only",
  Both = "Both"
}

export type CustomStatBlockField = {
  name: string;
  type: "string";
  showInEncounterView: boolean;
  defaultValue: string;
  combatantRowHeader?: string;
  combatantRowWidth?: number;
};

export const CardenveilRuleOptions = {
  AcMode: {
    ReferenceOnly: "Référence uniquement",
    Manual: "Résolution manuelle"
  },
  ArmorProfile: {
    NpcPassive: "PNJ · réduction passive",
    PlayerCapped: "PJ · mitigation plafonnée"
  },
  TierAvailability: {
    PerUse: "Jet à chaque utilisation",
    PerTurn: "Jet au déblocage du tour",
    Manual: "Résolution manuelle"
  },
  NpcBonusAction: {
    MeleeOnly: "Auto-attaque de mêlée uniquement",
    Configurable: "Exceptions configurables"
  },
  NegativeFormula: {
    FloorZero: "Minimum zéro",
    AllowNegative: "Autoriser les résultats négatifs"
  },
  LegendaryBreaks: {
    Manual: "Validation MJ manuelle",
    Automatic: "Déclenchement automatique"
  },
  MultiplierRounding: {
    Nearest: "nearest",
    Floor: "floor",
    Ceil: "ceil",
    Truncate: "truncate"
  }
};

export const LanguageOptions = {
  French: "fr",
  English: "en"
};

export interface Settings {
  Commands: CommandSetting[];
  Rules: {
    RollMonsterHp: boolean;
    EnableBossAndMinionHP: boolean;
    AllowNegativeHP: boolean;
    AutoCheckConcentration: boolean;
    AutoGroupInitiative: AutoGroupInitiativeOption;
    AutoRerollInitiative: AutoRerollInitiativeOption;
  };
  TrackerView: {
    DarkMode: boolean;
    DisplayPortraits: boolean;
    DisplayRoundCounter: boolean;
    DisplayTurnTimer: boolean;
    DisplayDifficulty: boolean;
    DisplayHPBar: boolean;
    DisplayCombatantColor: boolean;
    DisplayReactionTracker: boolean;
    PostCombatStats: PostCombatStatsOption;
    DisplayRestoreCombatants: boolean;
  };
  PlayerView: PlayerViewSettings;
  StatBlock: {
    CustomFields: CustomStatBlockField[];
  };
  Cardenveil: {
    DiceDisplay: "simple" | "atelier";
    Language: AppLocale;
    AcMode: string;
    ArmorProfile: string;
    TierAvailability: string;
    NpcBonusAction: string;
    NegativeFormula: string;
    LegendaryBreaks: string;
    MultiplierRounding: string;
    /** False or absent: settings saved before the per-round reroll prompt became the default. */
    RoundRerollDefaulted: boolean;
  };
  PreloadedStatBlockSources: Record<string, boolean | undefined>;
  PreloadedSpellSources: Record<string, boolean | undefined>;
  RecentItemIds: string[];
  Version: string;
}

export function getDefaultSettings(): Settings {
  return {
    Commands: [],
    Rules: {
      RollMonsterHp: false,
      EnableBossAndMinionHP: false,
      AllowNegativeHP: false,
      AutoCheckConcentration: true,
      AutoGroupInitiative: AutoGroupInitiativeOption.None,
      AutoRerollInitiative: AutoRerollInitiativeOption.Prompt
    },
    TrackerView: {
      DarkMode: false,
      DisplayPortraits: false,
      DisplayRoundCounter: false,
      DisplayTurnTimer: false,
      DisplayDifficulty: true,
      DisplayHPBar: false,
      DisplayCombatantColor: false,
      DisplayReactionTracker: false,
      PostCombatStats: PostCombatStatsOption.None,
      DisplayRestoreCombatants: true
    },
    PlayerView: {
      ActiveCombatantOnTop: false,
      AllowPlayerSuggestions: false,
      AllowTagSuggestions: false,
      MonsterHPVerbosity: HpVerbosityOption.ColoredLabel,
      PlayerHPVerbosity: HpVerbosityOption.ActualHP,
      HideMonstersOutsideEncounter: false,
      DarkMode: false,
      DisplayRoundCounter: false,
      DisplayTurnTimer: false,
      DisplayPortraits: false,
      DisplayCombatantColor: false,
      DisplayReactionTracker: false,
      SplashPortraits: false,
      CustomCSS: "",
      CustomStyles: {
        combatantBackground: "",
        combatantText: "",
        activeCombatantIndicator: "",
        font: "",
        headerBackground: "",
        headerText: "",
        mainBackground: "",
        backgroundUrl: ""
      },
      CustomEncounterId: ""
    },
    StatBlock: {
      CustomFields: []
    },
    Cardenveil: {
      RoundRerollDefaulted: true,
      DiceDisplay: "simple",
      Language: "fr",
      AcMode: CardenveilRuleOptions.AcMode.ReferenceOnly,
      ArmorProfile: CardenveilRuleOptions.ArmorProfile.NpcPassive,
      TierAvailability: CardenveilRuleOptions.TierAvailability.Manual,
      NpcBonusAction: CardenveilRuleOptions.NpcBonusAction.Configurable,
      NegativeFormula: CardenveilRuleOptions.NegativeFormula.FloorZero,
      LegendaryBreaks: CardenveilRuleOptions.LegendaryBreaks.Manual,
      MultiplierRounding: CardenveilRuleOptions.MultiplierRounding.Nearest
    },
    PreloadedStatBlockSources: {
      "wotc-srd": true,
      "srd-2024": true
    },
    PreloadedSpellSources: {
      "wotc-srd": true
    },
    RecentItemIds: [],
    Version: process.env.VERSION || "0.0.0"
  };
}
