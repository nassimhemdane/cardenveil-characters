import * as ko from "knockout";

export class EventLog {
  public Events = ko.observableArray<string>([]);

  private inverses: Array<() => void> = [];
  public UndoLast = () => {
    if (!this.Events().length || !this.inverses.length) return false;
    this.inverses.shift()?.();
    this.Events.shift();
    return true;
  };

  public AddEvent = (event: string, undo?: () => void) => {
    this.inverses.unshift(undo);
    if(this.inverses.length>100)this.inverses.pop();
    this.Events.unshift(event);
  };

  public LogHPChange = (damage: number, combatantNames: string) => {
    if (damage > 0) {
      this.AddEvent(`${damage} damage applied to ${combatantNames}.`);
    }
    if (damage < 0) {
      this.AddEvent(`${-damage} HP restored to ${combatantNames}.`);
    }
  };
}
