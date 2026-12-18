/** Shared existing Atelier order: parry, then armor capped at half (rounded down). */
export function resolveImpact(amount,armor=0,parry=0,type=''){
 const raw=Math.max(0,Math.floor(amount));
 const reduction=type==='psychique'?0:Math.max(0,parry);
 const after=Math.max(0,raw-reduction);
 const armorReduction=type==='psychique'?0:Math.min(Math.max(0,armor),Math.floor(after/2));
 return {raw,parry:reduction,armor:armorReduction,damage:Math.max(0,after-armorReduction)};
}
