export class RollRequired extends Error {
 constructor(request,history){super('Lancez les dés pour continuer.');this.request=request;this.history=history;}
}
// Replaying a transaction consumes exactly the original seeded sequence. An unapproved
// pool stops BEFORE drawing a random number or exposing its result.
export function rollPool(s,count,sides,draw,context={}){
 if(!count)return [];
 const control=s._rollControl;
 const request={count,sides,actor:context.actor||'camille',label:context.label||'Jet',bonus:context.bonus||0,advantage:context.advantage||0,...context};
 if(control&&control.history.length>=control.approved)throw new RollRequired(request,control.history);
 const dice=Array.from({length:count},draw);
 if(control)control.history.push({...request,dice});
 return dice;
}
