import { Command } from "./Command";
import { EncounterCommander } from "./EncounterCommander";
import { commandLabel } from "../../common/I18n";
import { CurrentSettings } from "../Settings/Settings";

const label = (id: string) => commandLabel(id, CurrentSettings()?.Cardenveil?.Language);

export const BuildEncounterCommandList = (
  c: EncounterCommander,
  saveEncounterFn: () => void
): Command[] =>
  [
    new Command({
      id: "toggle-menu",
      description: label("toggle-menu"),
      actionBinding: c.ToggleToolbarWidth,
      fontAwesomeIcon: "chevron-right",
      lockOnActionBar: true
    }),
    new Command({
      id: "start-encounter",
      description: label("start-encounter"),
      actionBinding: c.StartEncounter,
      fontAwesomeIcon: "play"
    }),
    new Command({
      id: "reroll-initiative",
      description: label("reroll-initiative"),
      actionBinding: c.RerollInitiative,
      fontAwesomeIcon: "sync",
      defaultShowOnActionBar: false
    }),
    new Command({
      id: "end-encounter",
      description: label("end-encounter"),
      actionBinding: c.EndEncounter,
      fontAwesomeIcon: "stop"
    }),
    new Command({
      id: "clear-encounter",
      description: label("clear-encounter"),
      actionBinding: c.ClearEncounter,
      fontAwesomeIcon: "trash",
      defaultShowOnActionBar: false
    }),
    new Command({
      id: "clean-encounter",
      description: label("clean-encounter"),
      actionBinding: c.CleanEncounter,
      fontAwesomeIcon: "broom"
    }),
    new Command({
      id: "open-library",
      description: label("open-library"),
      actionBinding: c.ShowLibraries,
      fontAwesomeIcon: "book-medical"
    }),
    new Command({
      id: "open-library-manager",
      description: label("open-library-manager"),
      actionBinding: c.ToggleLibraryManager,
      fontAwesomeIcon: "book-open",
      defaultShowOnActionBar: false
    }),
    new Command({
      id: "roll-dice",
      description: label("roll-dice"),
      actionBinding: c.PromptRollDice,
      fontAwesomeIcon: "dice",
      defaultShowOnActionBar: false
    }),
    new Command({
      id: "quick-add",
      description: label("quick-add"),
      actionBinding: c.QuickAddStatBlock,
      fontAwesomeIcon: "bolt",
      defaultShowOnActionBar: false
    }),
    new Command({
      id: "restore-all-player-character-hp",
      description: label("restore-all-player-character-hp"),
      actionBinding: c.RestoreAllPlayerCharacterHP,
      fontAwesomeIcon: "clinic-medical",
      defaultShowOnActionBar: false
    }),
    new Command({
      id: "player-window",
      description: label("player-window"),
      actionBinding: c.LaunchPlayerView,
      fontAwesomeIcon: "users"
    }),
    typeof document.documentElement.requestFullscreen == "function" &&
      new Command({
        id: "toggle-full-screen",
        description: label("toggle-full-screen"),
        actionBinding: c.ToggleFullScreen,
        fontAwesomeIcon: "expand",
        defaultShowOnActionBar: false
      }),
    new Command({
      id: "next-turn",
      description: label("next-turn"),
      actionBinding: c.NextTurn,
      fontAwesomeIcon: "step-forward"
    }),
      new Command({
        id: "next-turn-space",
        description: label("next-turn-space"),
        actionBinding: c.NextTurn,
        fontAwesomeIcon: "step-forward",
        defaultShowOnActionBar: false
      }),
    new Command({
      id: "previous-turn",
      description: label("previous-turn"),
      actionBinding: c.PreviousTurn,
      fontAwesomeIcon: "step-backward",
      defaultShowOnActionBar: false
    }),
    new Command({
      id: "save-encounter",
      description: label("save-encounter"),
      actionBinding: saveEncounterFn,
      fontAwesomeIcon: "save"
    }),
    new Command({
      id: "settings",
      description: label("settings"),
      actionBinding: c.ShowSettings,
      fontAwesomeIcon: "cog",
      lockOnActionBar: true
    })
  ].filter(c => c) as Command[];
