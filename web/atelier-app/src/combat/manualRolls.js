import {clone,dispatch} from './engine.js';
import {RollRequired} from './dice.js';

export function probeRoll(state,command,approved=0){
 const base=clone(state);delete base.rollTransaction;delete base.lastManualRoll;
 const control={approved,history:[]};
 try{const result=dispatch(base,command,control);return{...result,history:control.history};}
 catch(e){if(e instanceof RollRequired)return{request:e.request,history:e.history,error:null};throw e;}
}
export function interactiveDispatch(state,command){
 if(['FINISH','RESET'].includes(command.type)){const base=clone(state);delete base.rollTransaction;delete base.lastManualRoll;return dispatch(base,command);}
 const transaction=state.rollTransaction;
 if(command.type==='CANCEL_ROLL'){
  if(transaction?.approved)return{state,error:'Le jet a commencé : terminez les dés préparés.'};
  const next=clone(state);delete next.rollTransaction;return{state:next,error:null};
 }
 if(transaction&&command.type!=='ROLL_DICE')return{state,error:'Terminez le lancer en cours avant une autre action.'};
 if(command.type==='ROLL_DICE'){
  if(!transaction)return{state,error:'Aucun lancer préparé.'};
  return resolve(state,transaction.command,transaction.approved+1);
 }
 if(command.type==='ROLL_INTENT'){
  const plan=probeRoll(state,command.command);
  if(plan.error)return{state,error:plan.error};
  return resolve(state,command.command,plan.request?1:0);
 }
 return resolve(state,command,0);
}
function resolve(state,command,approved){
 const plan=probeRoll(state,command,approved);
 if(plan.error)return{state,error:plan.error};
 if(plan.request){const next=clone(state);next.rollTransaction={command:clone(command),approved,history:plan.history,request:plan.request};return{state:next,error:null};}
 const next=plan.state;delete next.rollTransaction;
 if(plan.history.length)next.lastManualRoll={command:clone(command),history:plan.history};
 return{state:next,error:null};
}
