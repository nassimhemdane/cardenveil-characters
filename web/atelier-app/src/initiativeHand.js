// Exact amount first, then least excess, then fewest cards. Keep locked cards.
export function choosePayment(player, amount, color) {
  if (!Number.isFinite(amount) || amount<=0) return [];
  const available = player.hand.filter(c=>!c._pending &&
    !player.grayedCards?.includes(c.id) && (!color || (c.isRed ? "red" : "black")===color));
  const sums = new Map([[0, []]]);
  for (const card of available) {
    for (const [sum, cards] of [...sums]) {
      if (sum>=amount || cards.length >= player.hand.length-(player.spiritBounds || 0)) continue;
      const next = sum + card.numericValue + 1;
      if (!sums.has(next) || sums.get(next).length > cards.length+1)
        sums.set(next,[...cards,card]);
    }
  }
  const total = Math.min(...[...sums.keys()].filter(n=>n>=amount));
  return sums.get(total) || [];
}
