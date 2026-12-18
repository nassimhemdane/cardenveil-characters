import { Dice } from "../Rules/Dice";

export function splitRolls(text: string, declared: any[] = []) {
  const pattern = /\b(?:(\d+(?:[.,]\d+)?)\s*DB|(\d*)d(\d+)(?:\s*([+-])\s*(\d+))?(?:\s*VB)?)\b/gi;
  const parts: (string | {label:string;component:any})[] = [];
  let start=0, match:RegExpExecArray;
  while ((match=pattern.exec(text))) {
    const [label,db,count,sides,sign,bonus]=match;
    const value = db ? Number(db.replace(",",".")) : Number(count || 1);
    const mode = db ? "DB" : sides==="6" && !bonus ? "VB" : "DICE";
    if (!Number.isFinite(value) || (!db && (value<1 || value>100 || +sides<2 || +sides>1000))) continue;
    const nonDamage=!db && !/VB$/i.test(label) && (/^(?:\s*PV|\s*soins?)/i.test(text.slice(pattern.lastIndex)) ||
      /(?:test|soin|sauvegarde|initiative)\s*(?:de|:)??\s*$/i.test(text.slice(0,match.index)) || sides==="20");
    const component = declared.find(item=>item.mode===mode && item.value===value) ||
      {mode,value,nonDamage,sides:Number(sides),bonus:(sign==="-"?-1:1)*Number(bonus||0),label};
    parts.push(text.slice(start,match.index),{label,component});
    start=pattern.lastIndex;
  }
  parts.push(text.slice(start));
  return parts;
}

export function rollNotation(item:any, advantage:number) {
  const count = item.value + 2*Math.abs(advantage);
  const dice = Dice.RollDiceExpression(`${count}d${item.sides}`).Rolls;
  const retained = advantage ? [...dice].sort((a,b)=>advantage>0?b-a:a-b).slice(0,item.value) : dice;
  return {formula:item.label, sides:item.sides, dice, retained, explosions:[] as number[],
    modifier:item.bonus, total:retained.reduce((a,b)=>a+b,item.bonus),
    miss:false,critical:false};
}
