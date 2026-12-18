import { CombatantCommander } from "./CombatantCommander";
import { Command } from "./Command";
import { commandLabel } from "../../common/I18n";
import { CurrentSettings } from "../Settings/Settings";

const label = (id: string) => commandLabel(id, CurrentSettings()?.Cardenveil?.Language);

export const BuildCombatantCommandList: (
  c: CombatantCommander
) => Command[] = c => [
  new Command({
    id: "apply-damage",
    description: label("apply-damage"),
    actionBinding: c.ApplyDamage,
    fontAwesomeIcon: "fist-raised"
  }),
  new Command({
    id: "apply-healing",
    description: label("apply-healing"),
    actionBinding: c.ApplyHealing,
    fontAwesomeIcon: "heart",
    defaultShowOnActionBar: false
  }),
  new Command({
    id: "cardenveil-group-save",
    description: label("cardenveil-group-save"),
    actionBinding: c.RollCardenveilGroupSave,
    fontAwesomeIcon: "shield-alt",
    defaultShowOnActionBar: true
  }),
  new Command({
    id: "apply-temporary-hp",
    description: label("apply-temporary-hp"),
    actionBinding: c.AddTemporaryHP,
    fontAwesomeIcon: "medkit",
    defaultShowOnActionBar: false
  }),
  new Command({
    id: "add-tag",
    description: label("add-tag"),
    actionBinding: c.AddTag,
    fontAwesomeIcon: "tag",
    defaultShowOnActionBar: false,
    defaultShowInCombatantRow: true
  }),
  new Command({
    id: "update-notes",
    description: label("update-notes"),
    actionBinding: c.UpdateNotes,
    fontAwesomeIcon: "file-alt",
    defaultShowOnActionBar: false
  }),
  new Command({
    id: "remove",
    description: label("remove"),
    actionBinding: c.Remove,
    fontAwesomeIcon: "times"
  }),
  new Command({
    id: "set-alias",
    description: label("set-alias"),
    actionBinding: c.SetAlias,
    fontAwesomeIcon: "i-cursor"
  }),
  new Command({
    id: "toggle-reaction",
    description: label("toggle-reaction"),
    actionBinding: c.ToggleSpentReaction,
    fontAwesomeIcon: "reply",
    defaultShowOnActionBar: false
  }),
  new Command({
    id: "toggle-hidden",
    description: label("toggle-hidden"),
    actionBinding: c.ToggleHidden,
    fontAwesomeIcon: "eye",
    defaultShowOnActionBar: false,
    defaultShowInCombatantRow: true
  }),
  new Command({
    id: "toggle-reveal-ac",
    description: label("toggle-reveal-ac"),
    actionBinding: c.ToggleRevealedAC,
    fontAwesomeIcon: "shield-alt",
    defaultShowOnActionBar: false
  }),
  new Command({
    id: "edit-statblock",
    description: label("edit-statblock"),
    actionBinding: c.EditOwnStatBlock,
    fontAwesomeIcon: "edit",
    defaultShowOnActionBar: false
  }),
  new Command({
    id: "quick-edit-statblock",
    description: label("quick-edit-statblock"),
    actionBinding: c.QuickEditOwnStatBlock,
    fontAwesomeIcon: "magic",
    defaultShowOnActionBar: true
  }),
  new Command({
    id: "set-initiative",
    description: label("set-initiative"),
    actionBinding: c.EditInitiative,
    fontAwesomeIcon: "stopwatch",
    defaultShowOnActionBar: false
  }),
  new Command({
    id: "link-initiative",
    description: label("link-initiative"),
    actionBinding: c.LinkInitiative,
    fontAwesomeIcon: "link",
    defaultShowOnActionBar: false
  }),
  new Command({
    id: "move-down",
    description: label("move-down"),
    actionBinding: c.MoveDown,
    fontAwesomeIcon: "angle-double-down"
  }),
  new Command({
    id: "move-up",
    description: label("move-up"),
    actionBinding: c.MoveUp,
    fontAwesomeIcon: "angle-double-up"
  }),
  new Command({
    id: "select-next",
    description: label("select-next"),
    actionBinding: c.SelectNext,
    fontAwesomeIcon: "arrow-down",
    defaultShowOnActionBar: false
  }),
  new Command({
    id: "select-previous",
    description: label("select-previous"),
    actionBinding: c.SelectPrevious,
    fontAwesomeIcon: "arrow-up",
    defaultShowOnActionBar: false
  }),
  new Command({
    id: "duplicate-combatant",
    description: label("duplicate-combatant"),
    actionBinding: c.Duplicate,
    fontAwesomeIcon: "clone",
    defaultShowOnActionBar: false
  })
];
