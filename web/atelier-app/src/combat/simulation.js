// Headless controller: only public, validated commands; no altered stats or dice.
import {createCombat,dispatch,aiCommand,reactionOptions,distance,has,CONFIG,reason} from './engine.js';
import {ability} from './rules.js';
function destination(s){
 const c=s.actors.camille,p=s.actors.paragraphe,target=s.pending?.kind==='move'?s.pending.point:p.pos,points=[];
 for(let x=CONFIG.bounds.left;x<=CONFIG.bounds.right;x+=2)for(let y=CONFIG.bounds.top;y<=CONFIG.bounds.bottom;y+=2){
  const q={x,y},step=distance(c.pos,q),d=distance(target,q);if(step<.1||step>c.movement-.001||d<=15.5||d>20)continue;
  if(has(c,'fear')&&distance(q,p.pos)<distance(c.pos,p.pos))continue;
  const v={x:q.x-c.pos.x,y:q.y-c.pos.y},r={x:p.pos.x-c.pos.x,y:p.pos.y-c.pos.y},t=Math.max(0,Math.min(1,(r.x*v.x+r.y*v.y)/(step*step))),near=distance(p.pos,{x:c.pos.x+t*v.x,y:c.pos.y+t*v.y});
  if(near<3.1)continue;points.push({q,score:-Math.abs(d-19)-step*.03});
 }
 return points.sort((a,b)=>b.score-a.score)[0]?.q;
}
export function playerCommand(s){
 const c=s.actors.camille,p=s.actors.paragraphe,free=c.hand.filter(v=>v.id!==c.crowCard),all=[...free,...c.crystallized],cards=all.map(v=>v.id);
 if(s.pending){
  const options=reactionOptions(s).filter(v=>!v.reason).map(v=>v.id);
  if(s.pending.kind==='waltz')return{type:'REACT',id:options.includes('waltzReturn')?'waltzReturn':'pass'};
  const point=destination(s);
  if(point&&c.resources.reaction>0&&c.segments<c.segmentLimit&&!s.intervened&&options.includes('precipitate'))return{type:'REACT',id:'precipitate',command:{type:'MOVE',point}};
  if(s.pending.kind==='attack'&&options.includes('parry')){const payment=c.resources.reaction?'reaction':c.resources.bonus?'bonus':null;if(payment)return{type:'REACT',id:'parry',payment};}
  return{type:'REACT',id:'pass'};
 }
 if(c.drawAvailable&&c.hand.length<3+c.spiritBounds)return{type:'DRAW'};
 if(!c.crow&&c.hand.length)return{type:'TOTEM',cardId:c.hand[0].id};
 if(!c.crow&&c.tokens.force&&c.hand.length<3)return{type:'DRAW',force:true};
 if(c.hp<90&&c.potion&&c.resources.bonus)return{type:'CAST',id:'potion'};
 if(c.resources.action&&!reason(s,'camille',ability('attack'),{}))return{type:'CAST',id:'attack'};
 if(s.lastAttack?.round===s.round&&s.lastAttack.actor==='camille'){
  if(c.tokens.force&&!c.tokenUsed.force)return{type:'TOKEN_COMBAT',key:'force'};
  if(c.tokens.esprit&&!c.tokenUsed.esprit&&s.lastAttack.magical)return{type:'TOKEN_COMBAT',key:'esprit'};
 }
 if(c.resources.bonus&&!has(p,'marked')&&!reason(s,'camille',ability('omen'),{cards}))return{type:'CAST',id:'omen',cards};
 if(c.segments<c.segmentLimit&&distance(c.pos,p.pos)<16){const point=destination(s);if(point)return{type:'MOVE',point};}
 return{type:'END'};
}
export function simulate(seed,limit=2500){let state=createCombat(seed,{primary:'focus',secondary:'dagger'}),commands=[],error=null;
 for(let i=0;i<limit&&!state.result;i++){
  const cmd=state.pending||state.phase==='Joueurs'?playerCommand(state):aiCommand(state),result=dispatch(state,cmd);
  if(result.error){error={seed,command:cmd,error:result.error};break;}commands.push(cmd);state=result.state;
 }
 return{seed,result:state.result,rounds:state.round,error,commands,state};
}
