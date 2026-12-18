import { NativeObject } from "./CardenveilNpc";

export interface GmCard {
  id: string;
  color: "red" | "black";
  value: number;
}
export interface GmHandState {
  deck: GmCard[];
  hand: GmCard[];
  discard: GmCard[];
  lastDrawRound: number;
}
export const defaultGmHand = (): GmHandState => ({
  deck: [],
  hand: [],
  discard: [],
  lastDrawRound: 0
});

export function payNpcCards(
  state: GmHandState,
  cost: NativeObject | null,
  ids: string[]
): GmHandState | null {
  if (!cost) return null;
  const amount = cost?.total;
  if (amount == null) return null;
  if (amount === 0) return state;
  if (
    !Number.isFinite(amount) ||
    amount < 0 ||
    !Array.isArray(ids) ||
    new Set(ids).size !== ids.length
  )
    return null;
  const selected = ids
    .map(id => state.hand.find(card => card.id === id))
    .filter((card): card is GmCard => !!card);
  if (selected.length !== ids.length) return null;
  if (selected.some(card => !card || (cost.color && card.color !== cost.color)))
    return null;
  if (selected.reduce((sum, card) => sum + card.value, 0) < amount) return null;
  return {
    ...state,
    hand: state.hand.filter(card => !ids.includes(card.id)),
    discard: [...state.discard, ...selected]
  };
}

export function drawNpcRound(
  state: GmHandState,
  players: number,
  draw: number,
  discardIds: string[],
  round: number
): GmHandState | null {
  if (
    !Number.isInteger(players) ||
    players < 0 ||
    !Number.isInteger(draw) ||
    draw < 0 ||
    state.lastDrawRound === round
  )
    return null;
  if (
    new Set(discardIds).size !== discardIds.length ||
    discardIds.some(id => !state.hand.some(card => card.id === id))
  )
    return null;
  const kept = state.hand.filter(card => !discardIds.includes(card.id));
  if (kept.length > players * 2 || draw > state.deck.length) return null;
  return {
    deck: state.deck.slice(draw),
    hand: [...kept, ...state.deck.slice(0, draw)],
    discard: [
      ...state.discard,
      ...state.hand.filter(card => discardIds.includes(card.id))
    ],
    lastDrawRound: round
  };
}

export function spendNpcResources(
  economy: NativeObject,
  cost: NativeObject
): NativeObject | null {
  const result = { ...economy };
  const requests = {
    action: cost.actions ?? 0,
    bonusAction: cost.bonusActions ?? 0,
    reaction: cost.reactions ?? 0
  };
  if (
    Object.values(requests).some(
      value => !Number.isInteger(value) || Number(value) < 0
    )
  )
    return null;
  // Most constrained resource first. A pays A/B/R; B pays B/R; R pays R.
  for (const [kind, fallbacks] of [
    ["action", ["action"]],
    ["bonusAction", ["bonusAction", "action"]],
    ["reaction", ["reaction", "bonusAction", "action"]]
  ] as Array<[string, string[]]>) {
    let remaining = requests[kind];
    for (const key of fallbacks) {
      if (remaining === 0) break;
      if (!Number.isFinite(result[key])) continue;
      const spend = Math.min(remaining, Math.max(0, result[key]));
      result[key] -= spend;
      remaining -= spend;
    }
    if (remaining > 0) return null;
  }
  return result;
}
