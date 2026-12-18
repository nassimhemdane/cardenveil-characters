import { CardenveilCreature } from "../../common/CardenveilCreature";

export interface BossEventContext {
  round: number;
  hpCurrent: number;
  hpMaximum: number;
  allyDefeated: boolean;
  conditions: string[];
}

export function evaluateBossEvents(creature: CardenveilCreature, context: BossEventContext): CardenveilCreature["events"] {
  const hpPercent = context.hpMaximum > 0 ? context.hpCurrent / context.hpMaximum * 100 : 0;
  return (creature.events || []).map(event => {
    if (event.confirmed || event.ready) return event;
    const trigger = event.trigger.toLocaleLowerCase();
    const percent = trigger.match(/(\d+(?:[.,]\d+)?)\s*%/);
    const round = trigger.match(/(?:round|ronde|tour\s+global)\s*[:#-]?\s*(\d+)/);
    const conditionMentioned = context.conditions.some(condition =>
      trigger.includes(condition.toLocaleLowerCase()));
    const ready = !!(
      (percent && hpPercent <= Number(percent[1].replace(",", "."))) ||
      (round && context.round >= Number(round[1])) ||
      (/(mort|défaite|defaite).*(allié|allie)|ally.*(dead|defeated)/.test(trigger) && context.allyDefeated) ||
      (/(condition|état|etat)/.test(trigger) && conditionMentioned)
    );
    return ready ? { ...event, ready: true } : event;
  });
}
