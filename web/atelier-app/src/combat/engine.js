import {resolveImpact} from './impact.js';
import camille from './camille.json' with {type:'json'};
import {CONFIG,MAP,SUITS,WEAPONS,CAMILLE_ABILITIES,UNIVERSAL,MONSTER_ABILITIES,SENTINEL_ABILITIES,ability,CONDITIONS} from './rules.js';
import {freshTable} from '../vttState.js';
import {ensureInventory,assignItem} from './inventory.js';
import {rollPool,RollRequired} from './dice.js';
import {handCap} from '../vendor/deck.js';

export const clone=value=>JSON.parse(JSON.stringify(value));
export const mod=score=>Math.floor((score-10)/2);
export const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const reachDistance=(a,b)=>Math.hypot(a.pos.x-b.pos.x,a.pos.y-b.pos.y,(a.altitude||0)-(b.altitude||0));
export const has=(actor,id)=>actor.conditions.some(c=>c.id===id);
const need=(value,message)=>{if(!value)throw new Error(message);};
export const enemies=s=>Object.values(s.actors).filter(a=>a.id!=='camille');
const npcActor=s=>s.actors[s.activeNPC]||s.actors.paragraphe;
const pendingEnemy=s=>s.actors[s.pending?.kind==='waltz'?s.pending.target:s.pending?.actor]||npcActor(s);
const enemy=(s,a)=>a.id==='camille'?(enemies(s).find(v=>v.hp>0)||s.actors.paragraphe):s.actors.camille;
export const knowledgeFor=(s,id)=>id==='camille'?3:s.actors.camille.knowledgeByTarget?.[id]??(id==='paragraphe'?s.actors.camille.knowledge:0);
export const npcAbilities=a=>a.id==='sentinelle'?SENTINEL_ABILITIES:MONSTER_ABILITIES;
export const weapon=a=>WEAPONS.find(w=>w.id===a.weapons[a.activeWeapon])||WEAPONS[0];
export const control=a=>a.id==='paragraphe'&&!a.dummy?CONFIG.monsterControl:1.5*(a.crow?1.5:1);
export const maxMove=a=>a.speed*(a.crow?1.5:1);
const inBounds=p=>Number.isFinite(p?.x)&&Number.isFinite(p?.y)&&p.x>=CONFIG.bounds.left&&p.x<=CONFIG.bounds.right&&p.y>=CONFIG.bounds.top&&p.y<=CONFIG.bounds.bottom;
export function random(s){s.rng=(Math.imul(s.rng,1664525)+1013904223)>>>0;return s.rng/4294967296;}
export function die(s,sides){if(s.testDice?.length){const n=s.testDice.shift();need(n>=1&&n<=sides,'Dé injecté invalide.');return n;}return 1+Math.floor(random(s)*sides);}
function event(s,type,text,detail={}){s.events.push({id:++s.serial,round:s.round,phase:s.phase,type,text,detail});}
export function d20(s,bonus=0,adv=0,context={}){const dice=rollPool(s,1+Math.abs(adv),20,()=>die(s,20),{bonus,advantage:adv,label:'Test au d20',...context}),natural=adv<0?Math.min(...dice):Math.max(...dice);return{dice,natural,total:natural+bonus,bonus};}
const success=(roll,dc)=>roll.natural===20||(roll.natural!==1&&roll.total>=dc);
function check(s,a,skill,dc,adv=0){const bonus=a.skills[skill]??mod(a.stats[skill]??10),r=d20(s,bonus,adv,{actor:a.id,label:skill,dc});r.dc=dc;r.success=success(r,dc);event(s,'save',`${a.name} : ${skill}, ${r.total} contre ${dc} — ${r.success?'réussite':'échec'}.`,{...r,source:a.id,target:a.id,from:clone(a.pos)});return r;}
function advantage(a,t){return Number(has(t,'blind'))+Number(has(t,'prone'))+Number(has(t,'exposed'))+Number(t.conditions.some(c=>c.id==='marked'&&c.source===a.id))+Number(has(a,'targeted')&&a.id==='camille'&&weapon(a).range>3)-Number(has(a,'blind'))-Number(has(a,'fear'))-Number(has(t,'dodge'));}
export function areaContains(shape,origin,aim,target,range){
 const dx=target.x-origin.x,dy=target.y-origin.y,d=Math.hypot(dx,dy);if(shape==='circle')return d<=range+.001;
 const angle=Math.atan2(aim.y-origin.y,aim.x-origin.x),along=dx*Math.cos(angle)+dy*Math.sin(angle),across=-dx*Math.sin(angle)+dy*Math.cos(angle);
 if(shape==='cone')return d<=range+.001&&along>=0&&Math.abs(Math.atan2(across,along))<=Math.PI/6+.001;
 return along>=-.001&&along<=range+.001&&Math.abs(across)<=.75;
}

// Weapon dice and NPC pools have deliberately different resolution rules.
export function weaponRoll(s,a,t,{secondary=false,multiplier=1,engage=false,extraAdv=0}={}){
 const dual=a.weapons.every(id=>id!=='focus'),w=secondary&&dual?WEAPONS.find(w=>w.id===a.weapons[1-a.activeWeapon])||weapon(a):weapon(a);
 let adv=advantage(a,t)+extraAdv+(a.channel?.until>=s.round&&w.catalyst?1:0)-(engage?1:0);
 if(w.range>3&&distance(a.pos,t.pos)<=control(t))adv--;
 const bonus=(secondary&&!dual?0:mod(a.stats[w.stat]))*(engage?2:1),steps=[];let total=0,crits=0;
 for(let depth=0;depth<128;depth++){
  const rolls=rollPool(s,1+2*Math.abs(adv),w.sides,()=>die(s,w.sides),{actor:a.id,target:t.id,label:depth?'Relance critique':w.name,bonus,advantage:adv,weapon:w.id,multiplier,critical:!w.brute,depth}),kept=adv<0?Math.min(...rolls):Math.max(...rolls),crit=!w.brute&&kept===w.sides;
  steps.push({rolls,kept,crit,advantage:adv});
  if(depth===0&&kept<=1&&!crit)return{total:0,miss:true,steps,crits:0,type:w.type};
  total+=kept;if(!crit)break;crits++;adv=Math.max(0,adv-1);need(depth<127,'Chaîne critique trop longue ; état non appliqué.');
 }
 total=Math.max(0,Math.floor((total+bonus*(1+(w.agile?crits:0)))*multiplier));
 return{total,steps,crits,bonus,multiplier,miss:false,type:w.type};
}
export function monsterRoll(s,a,t,def,extraAdv=0){
 const adv=advantage(a,t)+extraAdv,attempts=[];
 for(let k=0;k<1+2*Math.abs(adv);k++){
  const dice=rollPool(s,def.dice,6,()=>die(s,6),{actor:a.id,target:t.id,label:def.name,advantage:adv,attempt:k+1}),first=dice[0];
  const outcome=def.shape?'hit':first<=a.miss?'miss':first>=a.crit?'crit':'hit';
  attempts.push({dice,outcome,total:outcome==='miss'?def.dice:outcome==='crit'?def.dice*6:dice.reduce((v,n)=>v+n,0)});
 }
 const kept=attempts.reduce((a,b)=>(adv<0?b.total<a.total:b.total>a.total)?b:a);
 return{...kept,attempts,type:def.type||'contondant',miss:kept.outcome==='miss'};
}
function rawRoll(s,count,adv=0){const attempts=Array.from({length:1+2*Math.abs(adv)},()=>rollPool(s,Math.max(0,Math.floor(count)),6,()=>die(s,6),{label:'Dégâts supplémentaires',advantage:adv})),totals=attempts.map(d=>d.reduce((a,b)=>a+b,0));return {attempts,total:adv<0?Math.min(...totals):Math.max(...totals)};}
function condition(s,t,id,source,duration=1,extra={}){
 t.conditions=t.conditions.filter(c=>c.id!==id);
 t.conditions.push({id,source,applied:s.round,expires:s.round+duration,sourceStart:s.actors[source]?.turnStart||0,targetEnd:t.turnEnd+1,...extra});
 event(s,'condition',`${t.name} : ${CONDITIONS[id]||id}.`,{id,source,target:t.id,from:clone(s.actors[source]?.pos||t.pos),to:clone(t.pos),duration});
 if(id==='blind'&&t.id!=='camille'&&s.actors.camille.crow&&enemies(s).filter(a=>a.hp>0).every(a=>has(a,'blind')))condition(s,s.actors.camille,'hidden','camille',999,{effect:'crow'});
}
function clearCondition(s,a,id){if(!has(a,id))return;a.conditions=a.conditions.filter(c=>c.id!==id);if(id==='levitate')a.altitude=0;if(id==='blind'&&a.id!=='camille'&&s.actors.camille.conditions.some(c=>c.id==='hidden'&&c.effect==='crow'))clearCondition(s,s.actors.camille,'hidden');event(s,'expire',`${a.name} : fin de ${CONDITIONS[id]||id}.`,{id,source:a.id,target:a.id,from:clone(a.pos),to:clone(a.pos)});}
function expire(s){for(const a of Object.values(s.actors))for(const c of [...a.conditions]){
  const ended=c.turnDuration?(a.turnEnd>=c.targetEnd&&s.actors[c.source].turnStart>c.sourceStart):s.round>c.expires;
  if(ended)clearCondition(s,a,c.id);
 }}
function outcome(s){if(s.result)return;if(s.training){if(s.actors.camille.hp<=0){s.actors.camille.hp=s.actors.camille.maxHp;s.actors.camille.conditions=[];}for(const a of enemies(s))if(a.hp<=0){a.hp=a.maxHp;a.conditions=[];a.altitude=0;event(s,'training','Le mannequin est reconstitu?.');}return;}if(s.actors.camille.hp<=0||enemies(s).every(a=>a.hp<=0)){s.result=s.actors.camille.hp<=0?'defeat':'victory';s.pending=null;s.queue=[];event(s,'result',s.result==='victory'?'Victoire de Camille !':'Camille est vaincue.',{rounds:s.round});}}
function hit(s,source,target,roll,{parry=0,scale=1}={}){
 const {raw,parry:reduction,armor,damage}=resolveImpact(roll.total*scale,target.armor,parry,roll.type);
 target.hp=Math.max(0,target.hp-damage);target.received+=damage;source.dealt+=damage;
 event(s,'damage',`${source.name} inflige ${damage} dégâts ${roll.type||''} à ${target.name}.`,{source:source.id,target:target.id,from:clone(source.pos),to:clone(target.pos),abilityId:roll.abilityId,weaponId:roll.weaponId,roll,raw,parry:reduction,armor,damage,hp:target.hp});
 s.lastVisual={id:s.serial,kind:'attack',source:clone(source.pos),target:clone(target.pos),damage,type:roll.type};
 if(damage&&target.concentration){const r=check(s,target,'resilience',Math.floor(damage/2));if(!r.success){const effect=target.concentration==='blackout'?'blind':'marked';if(target.concentration==='blackout')target.blackout=false;for(const foe of Object.values(s.actors))if(foe.conditions.some(v=>v.id===effect&&v.source===target.id))clearCondition(s,foe,effect);target.concentration=null;event(s,'concentration',`${target.name} perd sa concentration.`);}}
 if(target.hp<=0){target.concentration=null;const mark=target.conditions.find(c=>c.id==='marked');if(mark){s.actors[mark.source].resources.action++;event(s,'resource','Death Omen accorde une Action gratuite à Camille.');}}
 outcome(s);return damage;
}
function payResource(a,type,payment){if(a.training)return payment||type;const ranks={action:3,bonus:2,reaction:1},key=payment||type;need(ranks[key]>=ranks[type]&&a.resources[key]>0,`Ressource ${type} indisponible.`);a.resources[key]--;a.spentResources??={};a.spentResources[key]=(a.spentResources[key]||0)+1;return key;}
export function finalCost(s,a,def){if(a.id==='camille'&&s.godMode)return 0;return Math.max(0,(def.cost||0)-(a.channel?.until>=s.round&&a.channel.color===def.color?a.channel.value:0));}
export function quotePayment(s,a,def,ids=[]){if(s.godMode&&a.id==='camille')return{cost:0,total:0,remaining:0,overpay:0,dc:a.stats[def.stat||'esprit']};const cards=[...a.hand,...a.crystallized].filter(c=>ids.includes(c.id)),cost=finalCost(s,a,def),total=cards.reduce((n,c)=>n+(cost===0||c.suit===SUITS[def.color]?c.numericValue+1:1),0);return{cost,total,remaining:Math.max(0,cost-total),overpay:Math.max(0,total-cost),dc:a.stats[def.stat||'esprit']+Math.max(0,total-cost)};}
export function cardPayment(s,a,def,ids){
 if(s.godMode&&a.id==='camille')return{cards:[],total:0,cost:0,dc:a.stats[def.stat||'esprit']};
 const unique=[...new Set(ids||[])],cards=[...a.hand,...a.crystallized].filter(c=>unique.includes(c.id));
 need(cards.length===unique.length&&cards.length>0,'Sélectionnez au moins une carte disponible.');
 need(!cards.some(c=>c.id===a.crowCard),'La carte du totem est bloquée.');
 const {cost,total}=quotePayment(s,a,def,unique);
 need(total>=cost,`Cartes insuffisantes : ${total}/${cost}.`);need(a.hand.length-cards.filter(c=>a.hand.includes(c)).length>=a.spiritBounds,'Cristallisez un emplacement d’Esprit avant de libérer cette carte.');
 return{cards,total,cost,dc:a.stats[def.stat||'esprit']+Math.max(0,total-cost)};
}
function consumeCards(s,a,payment){if(!payment.cards.length)return;const ids=payment.cards.map(c=>c.id);a.hand=a.hand.filter(c=>!ids.includes(c.id));a.crystallized=a.crystallized.filter(c=>!ids.includes(c.id));s.discard.push(...payment.cards);event(s,'cards',`${a.name} paie ${payment.total} en cartes (coût ${payment.cost}).`,payment);}
function availableCards(s,a,def){const cost=finalCost(s,a,def),pool=[...a.hand,...a.crystallized].filter(c=>c.id!==a.crowCard).sort((x,y)=>(y.suit===SUITS[def.color]?y.numericValue+1:1)-(x.suit===SUITS[def.color]?x.numericValue+1:1)),selected=[];let normal=0;for(const card of pool){if(a.hand.some(v=>v.id===card.id)){if(normal>=a.hand.length-a.spiritBounds)continue;normal++;}selected.push(card.id);try{cardPayment(s,a,def,selected);return selected;}catch{}}return [];}
function autoChannel(s,a){if(a.id!=='camille')return;a.channel={color:a.channelColor,value:a.stats.esprit,until:s.round};event(s,'passive','Canalisation libre : couleur choisie, valeur égale au score d’Esprit.',a.channel);}
function drawCard(s,a,suit){need(a.hand.length<handCap(a),'Main pleine.');const values=['2','3','4','5','6','7','8','9','10','J','Q','K','A'],symbol=suit||Object.values(SUITS)[Math.floor(random(s)*4)],i=Math.floor(random(s)*13);const c={id:`card-${++s.serial}`,suit:symbol,value:values[i],numericValue:i+1,isRed:['♥','♦'].includes(symbol)};a.hand.push(c);event(s,'draw',`${a.name} pioche ${c.value}${c.suit}.`);}
function useToken(s,a,key){need(a.tokens[key]>0,'Token indisponible.');a.tokens[key]--;event(s,'token',`${a.name} consomme un token ${key}.`);}
function turnStart(s,a){a.turnStart++;if(a.id==='camille')a.drawAvailable=true;
 for(const r of [...a.reverberations]){if(r.round<=s.round){hit(s,a,s.actors[r.target],{total:r.raw*2,type:r.type});a.reverberations=a.reverberations.filter(v=>v!==r);}}
 expire(s);
}
function breakLegendary(s,a,immediate=false){const controls=a.conditions.filter(c=>['blind','fear','prone','levitate','grapple'].includes(c.id));if(!a.breaks||!controls.length)return false;if(immediate){if(!a.resources.reaction)return false;a.resources.reaction--;}a.breaks--;for(const c of controls)clearCondition(s,a,c.id);event(s,'legendary',`${a.name} utilise une rupture légendaire.`,{remaining:a.breaks,immediate});return true;}
function beginRound(s){s.round++;s.phase='MJ';s.aiSteps=0;s.intervened=false;const c=s.actors.camille,p=s.actors.paragraphe;
 s.npcOrder=enemies(s).filter(a=>a.hp>0).map(a=>a.id);s.activeNPC=s.npcOrder[0];
 for(const a of Object.values(s.actors)){const debt=a.debt||{};a.resources={action:Math.max(0,1-(debt.action||0)),bonus:Math.max(0,1-(debt.bonus||0)),reaction:a.id==='paragraphe'?2:1};a.debt={};a.movement=maxMove(a);a.movementSpent=0;a.dashBonus=0;a.segments=0;a.segmentLimit=2;a.tokenUsed={};a.dashUsed=false;}
 if(c.crowDodgeDebt){c.resources.action=0;c.crowDodgeDebt=false;}
 if(c.concentration!=='blackout'&&c.blackoutUntil<s.round)c.blackout=false;
 if(c.concentration!=='omen'&&c.omenUntil<s.round)for(const target of enemies(s))clearCondition(s,target,'marked');
 c.echoes=c.echoes.filter(e=>e.expires>=s.round);
 event(s,'round',`Round ${s.round} — Phase MJ.`);expire(s);for(const target of enemies(s))breakLegendary(s,target);if(s.training){s.phase='Joueurs';for(const a of enemies(s)){a.resources={action:0,bonus:0,reaction:0};a.turnEnd++;a.turnStart++;}turnStart(s,c);}else if(npcActor(s).hp>0)turnStart(s,npcActor(s));
 if(c.waltz&&s.round>=c.waltz.round){s.pending={kind:'waltz',actor:'camille',target:c.waltz.target};event(s,'window','Murderous Waltz : effectuer le retour avant toute autre action.');}
}
export function createCombat(seed='cardenveil',options={}){
 let hash=2166136261;for(const ch of String(seed))hash=Math.imul(hash^ch.charCodeAt(0),16777619)>>>0;
 const stats=clone(camille.stats),base={conditions:[],turnStart:0,turnEnd:0,dealt:0,received:0,reverberations:[],used:[],resources:{},debt:{}};
 const c={...clone(base),id:'camille',name:'Camille',stats,skills:Object.fromEntries(Object.entries(camille.skills).map(([k,v])=>[k,v.bonus])),hp:camille.derived.pvMax,maxHp:camille.derived.pvMax,armor:Number(camille.defense.armure)||0,speed:camille.derived.mouvement,pos:{x:-5,y:0},weapons:[options.primary||'sword',options.secondary||'dagger'],activeWeapon:0,hand:[],crystallized:[],spiritBounds:0,maxHandSize:3,race:'demi-elfe',fatigue:0,tokens:Object.fromEntries(Object.entries(stats).map(([k,v])=>[k,Math.max(0,1+mod(v))])),maxTokens:Object.fromEntries(Object.entries(stats).map(([k,v])=>[k,Math.max(0,1+mod(v))])),channelColor:'spade',channel:null,crow:false,crowCard:null,concentration:null,blackout:false,blackoutSavedRound:0,talonsUntil:0,echoes:[],potion:1,waltz:null,knowledge:0,drawAvailable:false};
 const p={...clone(base),id:'paragraphe',name:'Paragraphe',stats:{force:22,agilite:8,esprit:8,social:18},skills:{athletisme:10,intimidation:8,acrobaties:-1,resilience:6,arcanes:-1,perspicacite:4,perception:-1},hp:350,maxHp:350,armor:4,speed:8,pos:{x:5,y:0},miss:1,crit:4,breaks:2};
 ensureInventory(c);c.knowledgeByTarget={};
 const sentinel={...clone(base),id:'sentinelle',name:'Sentinelle',stats:{force:14,agilite:12,esprit:10,social:8},skills:{athletisme:4,acrobaties:2,resilience:3,perspicacite:1,perception:2,intimidation:0},hp:90,maxHp:90,armor:2,speed:6,pos:{x:7,y:5},miss:1,crit:6,breaks:0};
 const s={training:!!options.training,initiativePending:!!options.deferInitiative&&!options.training,godMode:!!options.godMode,version:CONFIG.version,scenario:'camille-paragraphe',seed:String(seed),rng:hash,options:clone(options),preparing:options.openingDraw===true,serial:0,round:0,phase:'MJ',actors:{camille:c,paragraphe:p},events:[],discard:[],queue:[],pending:null,result:null,lastAttack:null,lastVisual:null,intervened:false,aiSteps:0};
 if(options.training){c.training=true;c.pos={x:0,y:0};c.knowledge=3;c.knowledgeByTarget.paragraphe=3;Object.assign(p,{name:'Mannequin',dummy:true,hp:1000,maxHp:1000,armor:0,speed:0,pos:{x:1.5,y:0},breaks:0,stats:{force:10,agilite:10,esprit:10,social:10},skills:Object.fromEntries(Object.keys(p.skills).map(k=>[k,0]))});}
 if(options.secondEnemy&&!options.training){s.actors.sentinelle=sentinel;sentinel.initiative=options.deferInitiative?0:d20(s,1).total;}
 c.initiative=options.deferInitiative||s.training?0:d20(s,camille.derived.initiative).total;p.initiative=options.deferInitiative||s.training?0:d20(s,-2).total;event(s,'start','Camille contre Paragraphe : début du combat.',{seed:s.seed,initiative:{camille:c.initiative,paragraphe:p.initiative}});beginRound(s);return s;
}
export function rangeOf(a,def){if(def.id==='passage')return a.crow?15:10;if(def.id==='echoes')return a.crow?5:0;if(['attack','secondary'].includes(def.id))return weapon(a).range*(a.crow&&weapon(a).range<=3?1.5:1);if(def.id==='waltz')return control(a);return def.range||0;}
export function reason(s,actorId,def,args={}){
 try{validate(s,s.actors[actorId],def,args);return '';}catch(e){return e.message;}
}
function validate(s,a,def,args){
 need(!s.result,'Combat terminé.');need(def,'Capacité inconnue.');need(a.hp>0,'Créature hors combat.');need(!def.unavailable,def.unavailable);
 if(a.id==='camille'){
  need(!s.pending||args.inWindow,'Une intervention est en attente.');need(!a.waltz||s.round<a.waltz.round||args.inWindow,'Murderous Waltz : le retour doit être résolu avant toute action.');
  need(s.phase==='Joueurs'||args.inWindow,'Attendez la Phase Joueurs ou intervenez.');
 }else need(s.phase==='MJ'||args.inWindow,'Phase adverse inactive.');
 const type=args.reaction?'reaction':def.action;
 need(a.resources[args.payment||type]>0,'Ressource indisponible.');
 const ranks={action:3,bonus:2,reaction:1};need(ranks[args.payment||type]>=ranks[type],'Conversion de ressource interdite.');
 const target=s.actors[args.target||enemy(s,a).id];
 for(const fear of a.conditions.filter(v=>v.id==='fear')){
  const source=s.actors[fear.source];if(!source)continue;
  const aimedAtSource=!args.emptyTarget&&!['self','point'].includes(def.target)&&target?.id===source.id;
  const attacksSource=def.id==='passage'&&args.point&&areaContains('line',a.pos,args.point,source.pos,distance(a.pos,args.point));
  need(def.id==='analysis'||!aimedAtSource&&!attacksSource,'Apeuré : impossible d’attaquer ou de viser la source de peur avec cette capacité. Analyse reste autorisée.');
 }
 if(def.id==='fate')need(args.reaction,'Twisted Fate nécessite une attaque à dévier.');
 if(def.tier)need(def.tier<=s.round,'Palier non débloqué.');
 if(def.id==='stand')need(has(a,'prone')&&a.movement>=maxMove(a)/2,'Être à terre et disposer de la moitié du mouvement.');
 if(def.id==='escape')need(has(a,'grapple'),'Aucune saisie à briser.');
 if(def.id==='potion')need(a.potion>0,'Consommable déjà utilisé.');
 if(def.id==='hide')need(a.crow&&enemies(s).filter(v=>v.hp>0).every(v=>has(v,'blind')),'Aucun obstacle ni obscurité : impossible de se cacher à vue.');
 if(def.id==='channel')need(weapon(a).catalyst,'Un catalyseur doit être équipé.');
 if(def.id==='dash')need(!a.dashUsed,'Ruée déjà utilisée ce round.');
 if(def.id==='secondary')need(!weapon(a).catalyst,'La seconde attaque universelle requiert une arme de mêlée.');
 if(def.cost!=null)cardPayment(s,a,def,args.cards);
 if(def.id==='grasp'&&a.crow&&!args.emptyTarget)need(distance(a.pos,target.pos)<=5,'Forme corbeaux : cible hors du rayon de 5 m.');
 if(args.emptyTarget&&!['self','point'].includes(def.target)){
  need(inBounds(args.point),'Choisissez un point vide sur la carte.');need(distance(a.pos,args.point)<=rangeOf(a,def)+.001,'Point hors de portée.');
 }else if(def.target==='point'){
  if(args.point){need(inBounds(args.point),'Destination hors de la carte.');need(distance(a.pos,args.point)<=rangeOf(a,def)+.001,'Destination hors de portée.');}
 }else if(def.target!=='self'&&def.range){
  const target=s.actors[args.target||enemy(s,a).id],echo=args.targetEcho?s.actors.camille.echoes.find(e=>e.id===args.targetEcho):null;need(target&&target.hp>0,'Cible invalide.');need(!args.targetEcho||echo,'Double introuvable.');need(!(a.id!=='camille'&&has(target,'hidden')&&!echo&&!def.shape),'La cible est cachée : choisissez une zone ou un autre participant visible.');need((echo?distance(a.pos,echo.pos):reachDistance(a,target))<=rangeOf(a,def)+.001,'Cible hors de portée.');
 }
}
function blindAura(s){const c=s.actors.camille;for(const p of enemies(s)){
 if(!c.blackout||p.hp<=0||distance(c.pos,p.pos)>control(c)){if(p.conditions.some(v=>v.id==='blind'&&v.effect==='blackout'))clearCondition(s,p,'blind');continue;}
 if(p.blackoutCheckedRound!==s.round){p.blackoutCheckedRound=s.round;p.blackoutSaveSuccess=check(s,p,'resilience',c.blackoutDC).success;if(p.id==='paragraphe'){c.blackoutSavedRound=s.round;c.blackoutSaveSuccess=p.blackoutSaveSuccess;}}
 if(!p.blackoutSaveSuccess&&!has(p,'blind')&&p.blackoutBrokenRound!==s.round){condition(s,p,'blind',c.id,1,{effect:'blackout'});if(breakLegendary(s,p,true))p.blackoutBrokenRound=s.round;}
}}
function shift(s,a,destination,{forced=false,teleport=false}={}){
 const before=clone(a.pos);a.pos={x:Math.max(CONFIG.bounds.left,Math.min(CONFIG.bounds.right,destination.x)),y:Math.max(CONFIG.bounds.top,Math.min(CONFIG.bounds.bottom,destination.y))};
 event(s,forced?'forced':'move',`${a.name} ${teleport?'se téléporte':'se déplace'} de ${distance(before,a.pos).toFixed(1)} m.`,{actor:a.id,source:a.id,target:a.id,from:before,to:clone(a.pos),forced,teleport});s.lastVisual={id:s.serial,kind:'move',source:before,target:clone(a.pos),actor:a.id,teleport};blindAura(s);
}
function push(s,a,t,meters){const d=Math.max(.01,distance(a.pos,t.pos));shift(s,t,{x:t.pos.x+(t.pos.x-a.pos.x)/d*meters,y:t.pos.y+(t.pos.y-a.pos.y)/d*meters},{forced:true});}
function npcParry(s,a,def,roll,p){if(p.id!=='paragraphe')return 0;if(p.resources.reaction>0&&roll.total>8&&roll.type!=='psychique'){p.resources.reaction--;event(s,'reaction','Paragraphe utilise Parade 8.');return 8;}return 0;}
function attack(s,a,t,def,args={}){
 need(!a.conditions.some(v=>v.id==='fear'&&v.source===t.id),'Apeuré : impossible d’attaquer la source de peur.');
 blindAura(s);if(s.result)return;
 const roll=weaponRoll(s,a,t,{secondary:def.id==='secondary',multiplier:def.base||1,engage:args.engage,extraAdv:args.extraAdv||0});
 if(a.id==='camille')autoChannel(s,a);if(args.engage&&!weapon(a).agile)condition(s,a,'exposed',a.id,0);
 if(a.talonsUntil>=s.round&&!roll.miss){const talons=rawRoll(s,Math.floor(mod(a.stats.esprit)*.5));roll.talons=talons;roll.total+=talons.total;}
 roll.abilityId=def.id;roll.weaponId=weapon(a).id;
 if(roll.miss)event(s,'miss',`${a.name} manque son attaque.`,{...roll,source:a.id,target:t.id,from:clone(a.pos),to:clone(t.pos),abilityId:def.id,weaponId:weapon(a).id});else hit(s,a,t,roll,{parry:npcParry(s,a,def,roll,t),scale:args.scale??1});
 s.lastAttack={actor:a.id,target:t.id,raw:roll.total,type:roll.type,definition:def.id,multiplier:def.base||1,round:s.round,base:true,magical:weapon(a).catalyst};
 clearCondition(s,a,'targeted');clearCondition(s,a,'hidden');return roll;
}
function setConcentration(s,c,id){if(c.concentration&&c.concentration!==id)event(s,'concentration',`${id} sera la concentration prolongée ; les autres effets expirent au prochain round.`);c.concentration=id;}
function cast(s,a,def,args={}){
 validate(s,a,def,args);const payment=commitCast(s,a,def,args);launchCast(s,a,def,args,payment);
}
function commitCast(s,a,def,args){const t=s.actors[args.target||enemy(s,a).id],payment=def.cost!=null?cardPayment(s,a,def,args.cards):null;
 payResource(a,args.reaction?'reaction':def.action,args.payment);if(payment)consumeCards(s,a,payment);a.used.push(def.id);event(s,'ability',`${a.name} utilise ${def.name}.`,{id:def.id,abilityId:def.id,source:a.id,payment:args.payment||def.action,target:def.target==='self'?a.id:t?.id,from:clone(a.pos),to:clone(def.target==='self'?a.pos:t?.pos||a.pos),point:args.point?clone(args.point):null,empty:!!args.emptyTarget,weaponId:weapon(a).id});
 return payment;
}
function launchCast(s,a,def,args,payment){const t=s.actors[args.target||enemy(s,a).id];
 if(args.emptyTarget&&!['self','point'].includes(def.target)){event(s,'empty',`${a.name} utilise ${def.name} vers un point vide : aucune créature ciblée.`,{source:a.id,abilityId:def.id,point:clone(args.point)});return;}
 const ranged=def.id==='attack'&&weapon(a).range>3||['grasp','omen'].includes(def.id)&&distance(a.pos,t.pos)>1.5;
 const defender=a.id==='camille'&&ranged&&!has(a,'dodge')?enemies(s).find(v=>v.hp>0&&v.resources.reaction>0&&distance(a.pos,v.pos)<=control(v)&&!(args.threatenedBy||[]).includes(v.id)):null;
 if(defender){const parent=s.pending;announce(s,ability(defender.id==='sentinelle'?'sentinelStrike':'jab'),{reaction:true,actor:defender});s.pending.continuationCast={actor:a.id,id:def.id,args:{...clone(args),threatenedBy:[...(args.threatenedBy||[]),defender.id]},payment};if(parent)s.pending.parent=parent;return;}
 resolveCast(s,a,def,args,payment);
}
function resolveCast(s,a,def,args,payment){const t=s.actors[args.target||enemy(s,a).id];
 switch(def.id){
 case 'attack':case 'secondary':attack(s,a,t,def,args);break;
 case 'passage':{
  need(args.point,'Choisissez une destination.');const old=clone(a.pos),dist=distance(old,args.point);
  for(const target of enemies(s).filter(v=>v.hp>0&&areaContains('line',old,args.point,v.pos,dist))){const r=check(s,target,'acrobaties',payment.dc);if(r.natural!==20)attack(s,a,target,def,{scale:r.success?.5:1});}
  if(!s.result)shift(s,a,args.point,{forced:true});break;
 }
 case 'waltz':{attack(s,a,t,def);if(!s.result){push(s,t,a,a.crow?10.5:7);a.waltz={target:t.id,round:s.round+1};}break;}
 case 'talons':a.talonsUntil=s.round+2;break;
 case 'blackout':a.blackout=true;a.blackoutDC=payment.dc;a.blackoutUntil=s.round;a.blackoutSavedRound=0;for(const foe of enemies(s))foe.blackoutCheckedRound=0;setConcentration(s,a,'blackout');blindAura(s);break;
 case 'grasp':{
  const targets=a.crow?enemies(s).filter(v=>v.hp>0&&distance(a.pos,v.pos)<=5):[t];
  for(const target of targets)if(!check(s,target,'athletisme',payment.dc).success){condition(s,target,'levitate',a.id,1,{turnDuration:true});target.altitude=3;breakLegendary(s,target,true);}break;
 }
 case 'omen':condition(s,t,'marked',a.id,999);a.omenUntil=s.round;a.knowledgeByTarget??={};a.knowledgeByTarget[t.id]=3;if(t.id==='paragraphe')a.knowledge=3;setConcentration(s,a,'omen');event(s,'analysis','Death Omen révèle la cible et son seuil de PV.');break;
 case 'echoes':{const point=args.point||a.pos;need(distance(a.pos,point)<=(a.crow?5:0)+.001,'Double hors de portée.');a.echoes=Array.from({length:a.crow?2:1},(_,i)=>({id:`echo-${s.serial}-${i}`,pos:{x:Math.min(CONFIG.bounds.right,point.x+i*1.5),y:point.y},expires:s.round+2}));break;}
 case 'feather':need(args.point,'Choisissez une destination.');shift(s,a,args.point,{teleport:true});break;
 case 'dodge':case 'disengage':condition(s,a,'dodge',a.id,0);break;
 case 'dash':a.dashBonus=Math.floor(maxMove(a)/2);a.movement+=a.dashBonus;a.segmentLimit=3;a.dashUsed=true;break;
 case 'push':case 'grapple':{const r=d20(s,a.skills.athletisme,0,{actor:a.id,label:'Athlétisme'}),other=d20(s,t.skills.athletisme,0,{actor:t.id,label:'Athlétisme opposé'});event(s,'contest','Athlétisme opposé.',{actor:r,target:other});if(r.natural===20||(r.natural!==1&&r.total>other.total)){if(def.id==='push')push(s,a,t,5);else condition(s,t,'grapple',a.id,999);}break;}
 case 'escape':if(check(s,a,'athletisme',s.actors[a.conditions.find(c=>c.id==='grapple').source].stats.force).success)clearCondition(s,a,'grapple');break;
 case 'stand':a.movement-=maxMove(a)/2;a.movementSpent+=maxMove(a)/2;clearCondition(s,a,'prone');break;
 case 'analysis':{const r=check(s,a,'investigation',10+mod(t.stats.agilite));if(r.success){a.knowledgeByTarget??={};a.knowledgeByTarget[t.id]=Math.max(knowledgeFor(s,t.id),Math.min(3,1+CONFIG.analysisThresholds.slice(1).filter(v=>r.total>=v).length));if(t.id==='paragraphe')a.knowledge=a.knowledgeByTarget[t.id];event(s,'analysis',`Analyse : niveau d’information ${a.knowledgeByTarget[t.id]}.`);}break;}
 case 'taunt':{const r=d20(s,a.skills.representation,0,{actor:a.id,label:'Provocation'}),other=d20(s,t.skills.perspicacite,0,{actor:t.id,label:'Perspicacité opposée'});event(s,'contest','Provocation : Représentation contre Perspicacité.',{actor:r,target:other});if(r.total>other.total)condition(s,t,'taunted',a.id,0);break;}
 case 'hide':{if(check(s,a,'discretion',10+t.skills.perception).success)condition(s,a,'hidden',a.id,0);break;}
 case 'channel':a.channel={color:a.channelColor,value:mod(a.stats.esprit)+1,until:s.round+1};break;
 case 'swap':a.activeWeapon=1-a.activeWeapon;break;
 case 'potion':{const healed=Math.min(a.maxHp-a.hp,CONFIG.potionHealing);a.potion--;a.hp=Math.min(a.maxHp,a.hp+CONFIG.potionHealing);event(s,'heal',`Potion : ${healed} PV restaurés.`,{source:a.id,target:a.id,amount:healed,from:clone(a.pos),to:clone(a.pos)});break;}
 default:throw new Error('Résolveur absent.');
 }
 outcome(s);
}
function resolveNPC(s,pending){
 const a=s.actors[pending.actor]||npcActor(s),t=s.actors.camille,def=ability(pending.ability);if((s.result||a.hp<=0)&&!pending.simultaneous)return;
 // The resource was committed on announcement, before any interruption.
 const origin=pending.redirectOrigin||pending.origin||a.pos,aim=pending.redirectAim||pending.aim||t.pos;
 const echo=pending.echo?t.echoes.find(e=>e.id===pending.echo):null;
 if(!def||(!def.shape&&!pending.redirect&&distance(a.pos,echo?.pos||t.pos)>def.range+.001)) {event(s,'cancel','La cible est désormais hors de portée : action annulée, coût conservé.');return;}
 const targets=pending.redirect?[s.actors[pending.redirectTarget]||a]:def.shape?(pending.redirectOrigin?Object.values(s.actors).filter(v=>v.hp>0):[t]).filter(v=>areaContains(def.shape,origin,aim,v.pos,def.range)):[t];
 if(!targets.length){event(s,'cancel','La cible a quitté la zone annoncée : aucun effet.');return;}
 if(pending.evaded){event(s,'evade','Camille esquive l’attaque ciblée.');return;}
 if(echo){t.echoes=t.echoes.filter(e=>e.id!==echo.id);event(s,'echo','Le double disparaît sous l’attaque.');return;}
 const roll=monsterRoll(s,a,t,def,-(pending.disadvantage||0));roll.abilityId=def.id;event(s,'dice',`${def.name} : jet de ${def.dice}d6.`,roll);
 for(const target of targets){let scale=pending.scale??1,saved=false;
  if(def.shape||def.save){const dc=def.id==='roar'?CONFIG.roarSave:CONFIG.monsterSave,r=check(s,target,def.save||'acrobaties',dc,has(target,'dodge')?1:0);saved=r.success;scale*=r.natural===20?0:r.success?.5:1;}
  hit(s,a,target,roll,{parry:target.id==='camille'?pending.parry||0:0,scale});
  if(target.hp>0&&scale&&!saved){if(def.condition)condition(s,target,def.condition,a.id,1,{turnDuration:true});if(def.force&&target!==a)push(s,a,target,def.force);}
 }
 if(def.shape)t.echoes=t.echoes.filter(e=>!areaContains(def.shape,origin,aim,e.pos,def.range));
}
function announce(s,def,{reaction=false,echo=null,actor=null}={}){
 const a=actor||npcActor(s),t=s.actors.camille;
 payResource(a,reaction?'reaction':def.action);a.used.push(def.id);event(s,'announce',`${a.name} prépare ${def.name}.`,{ability:def.id,source:a.id,target:t.id,from:clone(a.pos),to:clone(t.pos),shape:def.shape||'single',range:def.range});
 const pending={kind:'attack',actor:a.id,target:t.id,ability:def.id,echo,parry:0,scale:1,reaction,origin:clone(a.pos),aim:clone(t.pos)};
 s.pending=pending;
}
function allowedMove(s,a,point){need(inBounds(point),'Destination hors de la carte.');need(!has(a,'levitate')&&!has(a,'grapple'),'Déplacement empêché par une condition.');need(!has(a,'prone'),'Relevez-vous avant de vous déplacer.');const d=distance(a.pos,point);need(d>.001,'Choisissez une autre destination.');need(d<=a.movement+.001,'Mouvement insuffisant.');need(a.segments<a.segmentLimit,'Limite de segments atteinte.');for(const fear of a.conditions.filter(v=>v.id==='fear')){const source=s.actors[fear.source];if(source)need(distance(point,source.pos)+.001>=distance(a.pos,source.pos),'Apeuré : impossible de se rapprocher de la source.');}return d;}
function move(s,a,point,{reserved=false,ignored=[]}={}){const d=reserved?distance(a.pos,point):allowedMove(s,a,point);
 if(!reserved){a.movement=Math.max(0,a.movement-d);a.movementSpent+=d;a.segments++;}
 if(a.id==='camille'&&!has(a,'dodge'))for(const e of enemies(s).filter(v=>v.hp>0&&v.resources.reaction>0)){
  const before=distance(a.pos,e.pos),after=distance(point,e.pos),v={x:point.x-a.pos.x,y:point.y-a.pos.y},q={x:e.pos.x-a.pos.x,y:e.pos.y-a.pos.y},u=d?Math.max(0,Math.min(1,(q.x*v.x+q.y*v.y)/(d*d))):0,closest=distance(e.pos,{x:a.pos.x+u*v.x,y:a.pos.y+u*v.y});
  const entering=e.id==='paragraphe'&&before>3&&closest<=3&&!ignored.includes(`${e.id}:entry`)&&!ignored.includes('entry'),leaving=before<=control(e)&&after>control(e)&&!ignored.includes(`${e.id}:leave`)&&!ignored.includes('leave');
  if(entering||leaving){const def=ability(entering?'colossal':e.id==='sentinelle'?'sentinelStrike':'jab');
   if(entering){const b=-2*(q.x*v.x+q.y*v.y),cc=q.x*q.x+q.y*q.y-9,t=Math.max(0,Math.min(1,(-b-Math.sqrt(Math.max(0,b*b-4*d*d*cc)))/(2*d*d)+.000001));shift(s,a,{x:a.pos.x+t*v.x,y:a.pos.y+t*v.y});}
   const parent=s.pending;announce(s,def,{reaction:true,actor:e});s.pending.continuation={actor:a.id,point,ignored:[...ignored,`${e.id}:${entering?'entry':'leave'}`]};if(parent)s.pending.parent=parent;return;
  }
 }
 shift(s,a,point);for(const victim of Object.values(s.actors).filter(v=>v.id!==a.id&&v.hp>0&&v.conditions.some(c=>c.id==='grapple'&&c.source===a.id)))shift(s,victim,{x:point.x+1,y:point.y},{forced:true});
}
export function reactionOptions(s){
 if(!s.pending)return[];const c=s.actors.camille,p=pendingEnemy(s),k=s.pending;
 if(k.kind==='intervention')return[{id:'act',name:'Exécuter l’action après initiative',reason:''},{id:'pass',name:'Renoncer à agir',reason:''}];
 if(c.resources.reaction<1)return[{id:'pass',name:'Aucune Réaction : poursuivre',reason:''}];
 const fearsTarget=c.conditions.some(v=>v.id==='fear'&&v.source===p.id);
 if(k.kind==='waltz')return[{id:'waltzReturn',name:'Retour dévastateur',reason:fearsTarget?'Apeuré : source de peur.':!Object.values(c.resources).some(v=>v>0)?'Ressource indisponible.':distance(c.pos,p.pos)>20?'Cible au-delà de 20 m.':''},{id:'pass',name:'Renoncer au retour',reason:''}];
 const def=ability(k.ability),inControl=distance(c.pos,p.pos)<=control(c),resource=c.resources.reaction>0,options=[];
 const add=(id,name,blocked)=>options.push({id,name,reason:blocked||''});
 if(k.kind==='attack')add('parry','Parade',resource?'':'Aucune ressource défensive.');
 if(k.kind==='attack')add('dissuade','Dissuasion',resource&&inControl?'':'Réaction et mêlée requises.');
 add('target','Ciblage',resource?'':'Réaction indisponible.');
 if(def?.ranged||(k.kind==='move'&&k.leaving)||k.echo)add('opportunity','Attaque d’opportunité',fearsTarget?'Apeuré : source de peur.':resource&&inControl?'':'Réaction et cible en zone de contrôle requises.');
 if(k.kind==='attack')add('crowDodge','Esquive du totem',c.crow&&resource&&(s.godMode||c.hand.some(v=>v.id!==c.crowCard))&&!c.crowDodgeDebt&&!c.debt.action?'':'Forme corbeaux, carte libre, Réaction et prochaine Action requises.');
 if(k.kind==='attack')for(const id of ['fate','feather']){const a=ability(id);let error='';try{need(id!=='feather'||c.crow,'Forme corbeaux requise.');need(id!=='fate'||distance(c.pos,p.pos)<=(c.crow?5:control(c)),'Attaque hors de la zone de déviation.');need(resource,'Réaction indisponible.');cardPayment(s,c,a,availableCards(s,c,a));}catch(e){error=e.message;}add(id,a.name,error);}
 if(s.phase==='MJ'){add('intervene','Intervention (initiative)',!s.intervened?'':'Une tentative par tour de PNJ.');
 add('precipitate','Précipitation',resource&&!s.intervened?'':'Réaction ou tentative indisponible.');}
 add('pass','Ne pas intervenir','');return options;
}
function launchSequence(s,list){for(let i=0;i<list.length&&!s.result;i++){const v=list[i],before=s.pending;launchCast(s,s.actors[v.actor],ability(v.id),v.args,v.payment);if(s.pending!==before){s.pending.followupCasts=list.slice(i+1);return;}}}
function resume(s){const k=s.pending;s.pending=null;if(k.kind==='move'){if(!s.result&&s.actors[k.actor].hp>0)move(s,s.actors[k.actor],k.point);}else if(k.kind==='attack')resolveNPC(s,k);
 if(!s.result&&k.continuation){const v=k.continuation;move(s,s.actors[v.actor],v.point,{reserved:true,ignored:v.ignored});}
 if(!s.result&&k.continuationLaunchCast){if(s.pending)s.pending.continuationLaunchCast=k.continuationLaunchCast;else{const v=k.continuationLaunchCast;launchCast(s,s.actors[v.actor],ability(v.id),v.args,v.payment);}}
 if(!s.result&&k.continuationCast){const v=k.continuationCast,a=s.actors[v.actor],def=ability(v.id),t=enemy(s,a);if(def.range&&def.target!=='self'&&!v.args.emptyTarget&&reachDistance(a,s.actors[v.args.target]||t)>rangeOf(a,def))event(s,'cancel','La cible a quitté la portée : capacité annulée, coût conservé.');else launchCast(s,a,def,v.args,v.payment);}
 if(!s.result&&k.followupCasts?.length){if(s.pending)s.pending.followupCasts=[...(s.pending.followupCasts||[]),...k.followupCasts];else launchSequence(s,k.followupCasts);}
 if(!s.result&&k.parent){if(s.pending)s.pending.parent=k.parent;else{s.pending=k.parent;resume(s);}}
}
function performIntervention(s,cmd,k,authorization=null){const c=s.actors.camille,p=s.actors[k.actor]||npcActor(s);
  need(authorization||!s.intervened,'Une seule tentative par tour adverse.');const action=cmd.command;need(action&&['CAST','MOVE'].includes(action.type),'Choisissez une action ou un mouvement d’intervention.');
  const actionDef=action.type==='CAST'?ability(action.id):null;need(!actionDef||actionDef.action!=='reaction','Choisissez une Action ou une Bonus Action.');
  const additional=cmd.additional;need(!additional||cmd.id==='precipitate'&&additional.type==='CAST'&&ability(additional.id)?.action!=='reaction','La seconde action nécessite Précipitation.');
  const actions=action.type==='CAST'?[action,...(additional?[additional]:[])]:[];need(!additional||actions.length===2,'Une Action principale est requise pour cette combinaison.');
  need(new Set(actions.map(v=>v.payment||ability(v.id)?.action)).size===actions.length,'Précipitation permet une Action et une Bonus Action distinctes.');
  const borrowed=[];if(!authorization&&cmd.id==='precipitate')payResource(c,'reaction');
  if(action.type==='MOVE')allowedMove(s,c,action.point);else{const preview=clone(s),actor=preview.actors.camille;if(action.movePoint){allowedMove(preview,actor,action.movePoint);actor.pos=action.movePoint;}
   for(const announced of actions){const def=ability(announced.id),resource=announced.payment||def?.action;need(def&&def.action!=='reaction','Choisissez une Action ou Bonus Action.');if(cmd.id==='precipitate'&&actor.resources[resource]<1){need(!actor.debt[resource]&&!borrowed.includes(resource),'Ressource du prochain round déjà empruntée.');borrowed.push(resource);actor.resources[resource]++;}validate(preview,actor,def,{...announced,inWindow:true});commitCast(preview,actor,def,announced);}
  }
  const borrow=borrowed.length>0;
  if(authorization&&borrow)need(authorization.initiative>p.initiative+10,'Initiative insuffisante pour emprunter une ressource : choisissez une action disponible.');
  s.intervened=true;const r=authorization?{natural:20,total:authorization.initiative}:d20(s,camille.derived.initiative,cmd.id==='precipitate'?1:0),dc=p.initiative+(borrow?10:0);if(!authorization)event(s,'initiative',`${cmd.id==='precipitate'?'Précipitation':'Intervention'} : ${r.total} contre ${dc} (strictement supérieur requis).`,{...r,dc,borrow});
  if(r.natural!==1&&r.total>dc){for(const resource of borrowed){c.resources[resource]++;c.debt[resource]=1;}if(action.type==='MOVE')move(s,c,action.point);else{const payloads=actions.map(announced=>{const def=ability(announced.id),args={...announced,inWindow:true};return{actor:c.id,id:def.id,args,payment:commitCast(s,c,def,args)};});if(action.movePoint)move(s,c,action.movePoint);if(!s.result){if(s.pending!==k){s.pending.continuationLaunchCast=payloads[0];s.pending.followupCasts=payloads.slice(1);}else launchSequence(s,payloads);}}}
  if(cmd.id==='precipitate'&&r.total>dc&&k.kind==='attack'&&p.hp<=0){s.result=null;k.simultaneous=true;s.pending=null;event(s,'simultaneous','Précipitation : les deux actions annoncées se résolvent simultanément.');resolveNPC(s,k);outcome(s);}
  else if(!s.result&&s.pending===k)resume(s);return;
}
function react(s,cmd){
 const c=s.actors.camille,p=pendingEnemy(s),k=s.pending;need(k,'Aucune intervention en attente.');const option=reactionOptions(s).find(o=>o.id===cmd.id);need(option&&!option.reason,option?.reason||'Réaction inconnue.');
 if(cmd.id==='waltzReturn'){event(s,'reaction','Murderous Waltz : retour devastateur.');c.used.push('waltzReturn');payResource(c,'reaction',cmd.payment);shift(s,c,{x:p.pos.x-1,y:p.pos.y},{teleport:true});attack(s,c,p,{id:'waltzReturn',base:3});c.waltz=null;s.pending=null;return;}
 if(cmd.id==='pass'){if(k.kind==='waltz'){c.waltz=null;s.pending=null;}else resume(s);return;}
 if(cmd.id==='act'){
  need(k.kind==='intervention','Aucun jet d’initiative réussi en attente.');
  s.pending=k.parent;performIntervention(s,{...cmd,id:k.mode},k.parent,k);return;
 }
 if(['intervene','precipitate'].includes(cmd.id)&&!cmd.command){
  need(!s.intervened,'Une seule tentative par tour adverse.');if(cmd.id==='precipitate')payResource(c,'reaction');s.intervened=true;
  const roll=d20(s,camille.derived.initiative,cmd.id==='precipitate'?1:0),dc=p.initiative;
  event(s,'initiative',`Initiative : ${roll.total} contre ${dc}, sans coût en cartes.`,{...roll,dc});
  if(roll.natural!==1&&roll.total>dc)s.pending={kind:'intervention',mode:cmd.id,parent:k,initiative:roll.total};else resume(s);return;
 }
 if(['intervene','precipitate'].includes(cmd.id)){performIntervention(s,cmd,k);return;}
 if(cmd.id==='parry'){const paid=payResource(c,'reaction',cmd.payment);k.parry=weapon(c).catalyst?(c.channel?.value||0):c.weapons.map(id=>WEAPONS.find(w=>w.id===id)).filter(w=>!w.catalyst).reduce((v,w)=>v+w.sides/2,0)+mod(c.stats.agilite);if(!weapon(c).catalyst)autoChannel(s,c);event(s,'reaction',`Camille pare ${k.parry} dégâts.`,{payment:paid});}
 if(cmd.id==='dissuade'){payResource(c,'reaction',cmd.payment);const r=d20(s,c.skills.intimidation,0,{actor:c.id,label:'Dissuasion'}),other=d20(s,p.skills.perspicacite,0,{actor:p.id,label:'Perspicacité opposée'});event(s,'contest','Dissuasion : Intimidation contre Perspicacité.',{actor:r,target:other});if(r.total>other.total)k.disadvantage=1;}
 if(cmd.id==='target'){payResource(c,'reaction',cmd.payment);condition(s,c,'targeted',p.id,1);}
 if(cmd.id==='opportunity'){payResource(c,'reaction',cmd.payment);event(s,'reaction','Camille utilise une attaque d’opportunité.');const active=c.activeWeapon;if(weapon(c).catalyst)c.activeWeapon=1-active;need(!weapon(c).catalyst,'Une arme de mêlée est requise.');attack(s,c,p,{id:'opportunity',base:1},{extraAdv:k.echo?1:0});if(!s.result&&c.weapons.every(id=>id!=='focus'))attack(s,c,p,{id:'secondary',base:1});c.activeWeapon=active;}
 if(cmd.id==='crowDodge'){
  const card=c.hand.find(v=>v.id===(cmd.cards?.[0])&&v.id!==c.crowCard);need(card||s.godMode,'Choisissez une carte normale libre à défausser.');need(s.godMode||c.hand.length-1>=c.spiritBounds,'Cristallisez un emplacement d’Esprit.');payResource(c,'reaction',cmd.payment);if(!s.godMode){c.hand=c.hand.filter(v=>v.id!==card.id);s.discard.push(card);}c.crowDodgeDebt=true;
  if(ability(k.ability)?.shape)k.scale*=.5;else k.evaded=true;event(s,'reaction','Esquive du totem : prochaine Action engagée.');
 }
 if(cmd.id==='fate'||cmd.id==='feather'){
  const def=ability(cmd.id),payment=cardPayment(s,c,def,cmd.cards);payResource(c,'reaction',cmd.payment);consumeCards(s,c,payment);
  if(cmd.id==='feather'){const angle=random(s)*Math.PI*2,radius=Math.sqrt(random(s))*18;shift(s,c,{x:c.pos.x+Math.cos(angle)*radius,y:c.pos.y+Math.sin(angle)*radius},{teleport:true});if(!ability(k.ability)?.shape)k.evaded=true;}
  else{const point=cmd.point,def=ability(k.ability);need(inBounds(point)&&distance(c.pos,point)<=(def?.shape?3:def?.ranged?20:control(c)),'Choisissez un point de déviation valide.');k.scale*=.5;if(def?.shape){k.redirectOrigin=point;k.redirectAim={x:point.x+(k.aim.x-k.origin.x),y:point.y+(k.aim.y-k.origin.y)};}else{const redirect=enemies(s).filter(v=>v.hp>0&&distance(point,v.pos)<=1.5).sort((a,b)=>distance(point,a.pos)-distance(point,b.pos))[0];need(redirect,'Aucune autre créature à cet emplacement.');k.redirect=true;k.redirectTarget=redirect.id;}event(s,'reaction','Twisted Fate dévie l’attaque à demi-puissance.',{point});}
 }
 if(!s.result)resume(s);
}
export function aiCommand(s){if(s.training)return null;
 if(s.preparing||s.result||s.pending||s.phase!=='MJ')return null;const p=npcActor(s),c=s.actors.camille;
 if(p.hp<=0||s.aiSteps>=CONFIG.maxDecisions)return{type:'END_NPC'};
 if(has(p,'prone')&&p.resources.bonus&&p.movement>=p.speed/2)return{type:'NPC_STAND'};
 const d=distance(p.pos,c.pos),legal=[];for(const def of npcAbilities(p).filter(a=>a.dice&&a.action!=='reaction'))for(const targetEcho of [null,...(!def.shape?c.echoes.map(e=>e.id):[])])if(!reason(s,p.id,def,{targetEcho}))legal.push({...def,targetEcho});
 if(legal.length){legal.sort((a,b)=>{const score=x=>(x.action==='action'?20:0)+x.tier*2-(p.used.slice(-5).includes(x.id)?8:0)+(x.shape?1:0)-(x.targetEcho?distance(p.pos,c.echoes.find(e=>e.id===x.targetEcho).pos):d)*.01;return score(b)-score(a)||a.id.localeCompare(b.id);});return{type:'NPC_ATTACK',id:legal[0].id,...(legal[0].targetEcho?{targetEcho:legal[0].targetEcho}:{})};}
 if(p.movement>.1&&p.segments<p.segmentLimit&&!has(p,'levitate')&&!has(p,'grapple')&&!has(p,'prone')&&!has(p,'fear')&&d>2.5){const step=Math.min(p.movement,d-2.5);return{type:'NPC_MOVE',point:{x:p.pos.x+(c.pos.x-p.pos.x)/d*step,y:p.pos.y+(c.pos.y-p.pos.y)/d*step}};}
 return{type:'END_NPC'};
}
function execute(s,cmd){
 if(s.training){const a=s.actors.camille;a.resources={action:1,bonus:1,reaction:1};a.movement=maxMove(a);a.segments=0;a.segmentLimit=2;a.dashUsed=false;a.tokenUsed={};a.potion=1;for(const k of Object.keys(a.tokens))a.tokens[k]=a.maxTokens[k];}
 const c=s.actors.camille,p=npcActor(s);need(cmd&&typeof cmd.type==='string','Commande invalide.');need(!s.result||['RESET','FINISH','GOD_MODE','ITEM_ASSIGN','INVENTORY_MOVE'].includes(cmd.type),'Combat terminé.');
 if(cmd.type==='FINISH'){
  Object.assign(c,{hp:c.maxHp,conditions:[],concentration:null,blackout:false,blackoutUntil:0,talonsUntil:0,channel:null,waltz:null,echoes:[],reverberations:[],crow:false,crowCard:null,crowDodgeDebt:false,debt:{},fatigue:0,dashUsed:false,dashBonus:0,segmentLimit:2,tokenUsed:{},drawAvailable:false,altitude:0,movement:c.speed,movementSpent:0,segments:0,resources:{action:1,bonus:1,reaction:1}});
  for(const foe of enemies(s))foe.conditions=foe.conditions.filter(v=>v.source!==c.id);s.pending=null;s.queue=[];s.preparing=false;s.result='finished';event(s,'finish','Combat termine : Camille est soignee et ses effets sont retires.');return s;
 }
 if(cmd.type==='GOD_MODE'){need(typeof cmd.enabled==='boolean','Mode invalide.');s.godMode=cmd.enabled;s.options.godMode=cmd.enabled;if(!s.godMode&&c.crow&&!c.crowCard){c.crow=false;clearCondition(s,c,'hidden');c.movement=Math.max(0,maxMove(c)+(c.dashBonus||0)-(c.movementSpent||0));}event(s,'mode',s.godMode?'God Mode : cartes gratuites.':'Couts en cartes reactives.');return s;}
 if(cmd.type==='ITEM_ASSIGN'||cmd.type==='INVENTORY_MOVE'){assignItem(c,cmd.itemId,cmd.slot,cmd.type==='ITEM_ASSIGN');return s;}
 if(cmd.type==='RESET')return createCombat(cmd.seed??s.seed,s.options);
 if(cmd.type==='TRAINING_RESET_TARGET'){need(s.training&&!s.pending,'Cible en attente.');p.hp=p.maxHp;p.conditions=[];p.altitude=0;p.received=0;c.waltz=null;event(s,'training','Mannequin restaure.');return s;}
 if(cmd.type==='TRAINING_THREAT'){need(s.training&&!s.pending,'Menace disponible uniquement en entraînement libre.');s.phase='MJ';p.resources.bonus=1;announce(s,ability('jab'),{actor:p});return s;}
 if(s.preparing){if(cmd.type==='DRAW'){need(!cmd.force,'Pioche initiale gratuite.');if(cmd.suit){need(Object.values(SUITS).includes(cmd.suit),'Couleur invalide.');if(!s.training)useToken(s,c,'agilite');}drawCard(s,c,cmd.suit);return s;}if(cmd.type==='BEGIN'){if(s.initiativePending){for(const a of Object.values(s.actors)){const roll=d20(s,a.id==='camille'?camille.derived.initiative:a.id==='sentinelle'?1:-2,0,{actor:a.id,label:'Initiative'});a.initiative=roll.total;event(s,'initiative',`${a.name} : initiative ${roll.total}.`,{...roll,source:a.id});}s.initiativePending=false;}s.preparing=false;return s;}throw new Error('Terminez la preparation avant de jouer.');}
 if(cmd.type==='REACT'){react(s,cmd);return s;}
 if(cmd.type==='CHANNEL_COLOR'){need(Object.keys(SUITS).includes(cmd.color),'Couleur invalide.');c.channelColor=cmd.color;return s;}
 need(!s.pending,'Une intervention est en attente.');
 if(cmd.type.startsWith('NPC_')||cmd.type==='END_NPC'){
  need(s.phase==='MJ','Phase MJ requise.');s.aiSteps++;
  if(cmd.type==='NPC_ATTACK'){const def=npcAbilities(p).find(a=>a.id===cmd.id);need(def?.dice&&def.action!=='reaction','Attaque adverse invalide.');validate(s,p,def,cmd);let echo=cmd.targetEcho||null;if(!echo&&!def.shape&&c.echoes.length&&distance(p.pos,c.echoes[0].pos)<=def.range&&random(s)<.5)echo=c.echoes[0].id;announce(s,def,{echo});}
  else if(cmd.type==='NPC_MOVE'){allowedMove(s,p,cmd.point);const leaving=distance(p.pos,c.pos)<=control(c)&&distance(cmd.point,c.pos)>control(c)&&!has(p,'dodge');s.pending={kind:'move',point:cmd.point,actor:p.id,ability:p.id==='sentinelle'?'sentinelStrike':'jab',leaving};event(s,'announce',`${p.name} prépare son déplacement.`,{point:cmd.point,source:p.id});}
  else if(cmd.type==='NPC_STAND'){need(has(p,'prone')&&p.resources.bonus>0&&p.movement>=p.speed/2,'Relevage impossible.');p.resources.bonus--;p.movement-=p.speed/2;p.movementSpent+=p.speed/2;clearCondition(s,p,'prone');}
  else if(cmd.type==='END_NPC'){p.turnEnd++;const next=(s.npcOrder||['paragraphe']).slice((s.npcOrder||['paragraphe']).indexOf(p.id)+1).find(id=>s.actors[id]?.hp>0);if(next){s.activeNPC=next;s.aiSteps=0;s.intervened=false;turnStart(s,s.actors[next]);breakLegendary(s,s.actors[next]);return s;}s.phase='Joueurs';event(s,'phase','Phase Joueurs — Camille peut agir.');turnStart(s,c);expire(s);}
  return s;
 }
 need(s.phase==='Joueurs','Phase Joueurs requise.');need(!c.waltz||s.round<c.waltz.round,'Résolvez d’abord le retour de Murderous Waltz.');
 switch(cmd.type){
 case 'EQUIP':{const item=ensureInventory(c).find(v=>v.id===cmd.itemId);need(item?.kind==='weapon','Arme inconnue.');const index=c.weapons.indexOf(item.weaponId);need(index>=0,'Arme indisponible.');if(index!==c.activeWeapon){payResource(c,'bonus');c.activeWeapon=index;event(s,'equipment',`Camille equipe ${item.name}.`);}break;}
 case 'MOVE':move(s,c,cmd.point);break;
 case 'CAST':cast(s,c,ability(cmd.id),cmd);break;
 case 'END':c.turnEnd++;breakLegendary(s,p);beginRound(s);break;
 case 'DRAW':{
  need(s.training||c.drawAvailable||cmd.force,'La pioche de ce tour a déjà été utilisée.');if(cmd.force&&!s.training)useToken(s,c,'force');
  if(cmd.suit){need(Object.values(SUITS).includes(cmd.suit),'Couleur invalide.');if(!s.training)useToken(s,c,'agilite');}drawCard(s,c,cmd.suit);if(!cmd.force)c.drawAvailable=false;break;
 }
 case 'DISCARD':{const card=[...c.hand,...c.crystallized].find(v=>v.id===cmd.cardId);need(card&&card.id!==c.crowCard,'Carte indisponible ou bloquée.');need(!c.hand.includes(card)||c.hand.length-1>=c.spiritBounds,'Un emplacement d’Esprit ne peut pas être libéré.');c.hand=c.hand.filter(v=>v.id!==card.id);c.crystallized=c.crystallized.filter(v=>v.id!==card.id);s.discard.push(card);event(s,'cards',`Carte ${card.value}${card.suit} défaussée.`);break;}
 case 'SPIRIT':need(c.hand.length>=c.spiritBounds+1,'Une carte normale est requise pour ce nouvel emplacement.');useToken(s,c,'esprit');c.spiritBounds++;break;
 case 'CRYSTALLIZE':{need(c.spiritBounds>0,'Aucun emplacement d’Esprit.');const card=c.hand.find(v=>v.id===cmd.cardId);need(card&&card.id!==c.crowCard,'Carte indisponible ou bloquée.');c.spiritBounds--;c.hand=c.hand.filter(v=>v.id!==card.id);c.crystallized.push(card);event(s,'cards',`Carte ${card.value}${card.suit} cristallisée.`);break;}
 case 'TOTEM':{
  if(c.crow){c.crow=false;c.crowCard=null;event(s,'totem','Camille reprend forme humaine.');}
  else{const card=c.hand.find(v=>v.id===cmd.cardId);need(card||s.godMode,'Choisissez une carte normale a bloquer.');c.crow=true;c.crowCard=card?.id||null;if(enemies(s).filter(v=>v.hp>0).every(v=>has(v,'blind')))condition(s,c,'hidden',c.id,999,{effect:'crow'});event(s,'totem','A Murder of Crows : mouvement et portée de mêlée ×1,5.');}if(!c.crow)clearCondition(s,c,'hidden');c.movement=Math.max(0,maxMove(c)+(c.dashBonus||0)-(c.movementSpent||0));break;
 }
 case 'CHANNEL_COLOR':need(Object.keys(SUITS).includes(cmd.color),'Couleur invalide.');c.channelColor=cmd.color;break;
 case 'CONCENTRATION':need(['blackout','omen',null].includes(cmd.id),'Concentration inconnue.');need(!cmd.id||(cmd.id==='blackout'?c.blackout:enemies(s).some(v=>has(v,'marked'))),'Cet effet n’est pas actif.');c.concentration=cmd.id;if(!cmd.id){c.blackout=false;for(const foe of enemies(s)){if(foe.conditions.some(v=>v.id==='blind'&&v.source===c.id))clearCondition(s,foe,'blind');if(foe.conditions.some(v=>v.id==='marked'&&v.source===c.id))clearCondition(s,foe,'marked');}}event(s,'concentration',`Concentration prolongée : ${cmd.id||'aucune'}.`);break;
 case 'REORDER':{const from=c.hand.findIndex(v=>v.id===cmd.cardId),to=c.hand.findIndex(v=>v.id===cmd.beforeId);need(from>=0&&to>=0,'Carte à réordonner introuvable.');const [card]=c.hand.splice(from,1);c.hand.splice(to,0,card);break;}
 case 'TOKEN_COMBAT':{
  const last=s.lastAttack,key=cmd.key;need(['force','agilite','esprit'].includes(key),'Aucun allié pour le token Social.');need(last?.actor==='camille'&&last.round===s.round&&last.base,'Aucune attaque de base admissible ce round.');need(!c.tokenUsed[key],'Un seul token de chaque caractéristique par round.');
  if(key==='esprit')need(last.magical,'Réverbération : attaque magique ou élémentaire requise.');
  if(key==='agilite')need(false,'Une seule cible ennemie : aucune cible supplémentaire.');useToken(s,c,key);c.tokenUsed[key]=true;
  if(key==='force'){const r=attack(s,c,s.actors[last.target],{id:last.definition,base:last.multiplier||ability(last.definition)?.base||1});if(c.tokenUsed.esprit)c.reverberations.push({round:s.round+1,target:last.target,raw:r.total,type:r.type});}
  if(key==='esprit'){const attacks=s.events.filter(e=>e.type==='damage'&&e.round===s.round&&e.detail.source==='camille'&&e.detail.target===last.target);const selected=c.tokenUsed.force?attacks.slice(-2):attacks.slice(-1);for(const e of selected)c.reverberations.push({round:s.round+1,target:last.target,raw:e.detail.roll.total,type:e.detail.roll.type});event(s,'token','Réverbération prévue au début du prochain tour.');}break;
 }
 default:throw new Error('Commande inconnue.');
 }
 return s;
}
export function dispatch(state,command,rollControl=null){const next=clone(state);if(rollControl)next._rollControl=rollControl;try{const result=execute(next,command);outcome(result);if(result.training){if(!result.pending)result.phase='Joueurs';result.actors.camille.potion=1;result.actors.camille.movement=maxMove(result.actors.camille);result.actors.camille.segments=0;}ensureInventory(result.actors.camille);for(let n=0;n<32&&result.pending&&!result.result&&result.pending.kind!=='intervention'&&result.actors.camille.resources.reaction<1;n++)react(result,{type:'REACT',id:'pass'});delete result._rollControl;if(result.training){result.actors.camille.resources={action:1,bonus:1,reaction:1};result.actors.camille.drawAvailable=true;}return{state:result,error:null};}catch(e){if(e instanceof RollRequired)throw e;return{state,error:e.message};}}
// Read-only intent inspection: the UI uses the same validators as execution.
export function inspectIntent(s,command){
 try{const c=s.actors.camille;if(command.type==='MOVE'){need(!s.pending&&s.phase==='Joueurs'&&!s.result,'Le moteur attend une intervention ou une autre phase.');const cost=allowedMove(s,c,command.point);return{valid:true,cost,remaining:c.movement-cost,segment:c.segments+1};}
  if(command.type==='CAST'){const def=ability(command.id);validate(s,c,def,command);if(def.target==='point'&&def.id!=='echoes')need(command.point,'Choisissez une destination sur la carte.');const paid=def.cost!=null?cardPayment(s,c,def,command.cards):null;return{valid:true,...(paid?{total:paid.total,cost:paid.cost,overpay:paid.total-paid.cost,dc:paid.dc}:{}),resource:command.payment||def.action};}
  const result=dispatch(s,command);const movement=!result.error&&command.type==='REACT'&&command.id==='act'&&command.command?.type==='MOVE'?{cost:distance(c.pos,command.command.point),remaining:c.movement-distance(c.pos,command.command.point),segment:c.segments+1}:{};return{valid:!result.error,reason:result.error||'',...movement};
 }catch(e){return{valid:false,reason:e.message};}
}
export function suggestPayment(s,id){return availableCards(s,s.actors.camille,ability(id));}
export function tableFor(s){const table=freshTable(),scale=CONFIG.pixelsPerMeter;table.grid={...table.grid,size:scale*1.5,scale:1.5,snapMode:'off',visible:false};table.camera.zoom=.7;
 table.items=[{id:'combat-map',type:'MAP',name:'ToUse',src:'/atelier/combat/ToUse.jpg',x:0,y:0,w:MAP.width*scale,h:MAP.height*scale,locked:true,opacity:1},...Object.values(s.actors).map(a=>({id:a.id,type:'CHARACTER',name:a.name,x:a.pos.x*scale,y:a.pos.y*scale,w:(a.id==='camille'||a.id==='sentinelle'||a.dummy?1.5:3)*scale,h:(a.id==='camille'||a.id==='sentinelle'||a.dummy?1.5:3)*scale,src:a.id==='camille'?camille.portrait:a.dummy?'/atelier/combat/mannequin.svg':null,round:true,showName:true,rings:[a.id==='camille'?'#a8dfb4':a.id==='sentinelle'?'#d8ae6d':'#ed826e'],opacity:a.hp>0?1:.4,locked:false})),...s.actors.camille.echoes.filter(e=>e.expires>=s.round).map(e=>({id:e.id,type:'CHARACTER',name:'Double',src:camille.portrait,x:e.pos.x*scale,y:e.pos.y*scale,w:48,h:48,round:true,opacity:.45,locked:true}))];return table;}
export function exportSave(s){return JSON.stringify({format:'cardenveil-combat',version:1,state:s},null,2);}
export function importSave(text){
 const save=JSON.parse(text),s=save?.state;need(save.format==='cardenveil-combat'&&save.version===1,'Format de sauvegarde incompatible.');
 need(s?.version===1&&s.scenario==='camille-paragraphe'&&Number.isInteger(s.round)&&s.round>=1&&s.round<100000&&['MJ','Joueurs'].includes(s.phase),'État de combat invalide.');
 need(Number.isInteger(s.rng)&&s.rng>=0&&s.rng<=4294967295&&typeof s.seed==='string','Seed invalide.');need(Array.isArray(s.events)&&Array.isArray(s.discard)&&Number.isInteger(s.serial),'Historique invalide.');
 need(s.events.length<=100000&&s.events.every(e=>Number.isInteger(e.id)&&typeof e.text==='string'&&typeof e.type==='string'&&e.detail&&typeof e.detail==='object'&&!Array.isArray(e.detail)),'Événement invalide.');
 need(s.actors?.camille&&s.actors?.paragraphe&&Object.keys(s.actors).every(id=>['camille','paragraphe','sentinelle'].includes(id)),'Combattants inconnus.');for(const id of Object.keys(s.actors)){const a=s.actors?.[id];need(a?.id===id&&inBounds(a.pos)&&Number.isFinite(a.hp)&&a.hp>=0&&a.hp<=a.maxHp&&a.maxHp>0,'Combattant invalide.');need(a.conditions?.every(c=>typeof c.id==='string'&&s.actors[c.source]&&Number.isFinite(c.expires))&&Array.isArray(a.used)&&Array.isArray(a.reverberations),'Conditions invalides.');need(['action','bonus','reaction'].every(k=>Number.isInteger(a.resources?.[k])&&a.resources[k]>=0&&a.resources[k]<=20),'Ressources invalides.');need(Number.isFinite(a.movement)&&a.movement>=0&&Number.isInteger(a.segments),'Mouvement invalide.');need(['force','agilite','esprit','social'].every(k=>Number.isFinite(a.stats?.[k]))&&a.skills&&Object.values(a.skills).every(Number.isFinite),'Caractéristiques invalides.');need(['turnStart','turnEnd','dealt','received','speed'].every(k=>Number.isFinite(a[k])&&a[k]>=0),'Compteurs invalides.');}
 const tx=s.rollTransaction;if(tx)need(tx.command&&typeof tx.command.type==='string'&&Number.isInteger(tx.approved)&&tx.approved>=0&&tx.approved<=1024&&Array.isArray(tx.history)&&tx.history.length<=1024&&Number.isInteger(tx.request?.count)&&tx.request.count>0&&tx.request.count<=4096&&Number.isInteger(tx.request.sides)&&tx.request.sides>=2&&tx.request.sides<=1000,'Lancer préparé invalide.');
 const c=s.actors.camille;need(Array.isArray(c.hand)&&Array.isArray(c.crystallized)&&Number.isInteger(c.spiritBounds)&&c.spiritBounds>=0&&c.spiritBounds<=c.hand.length&&c.hand.length<=handCap(c),'Main invalide.');const cards=[...c.hand,...c.crystallized];need(new Set(cards.map(c=>c.id)).size===cards.length&&cards.every(c=>typeof c.id==='string'&&Object.values(SUITS).includes(c.suit)&&Number.isInteger(c.numericValue)&&c.numericValue>=1&&c.numericValue<=13),'Cartes invalides.');need(Object.values(c.tokens).every(v=>Number.isInteger(v)&&v>=0),'Tokens invalides.');need(!c.crow||s.godMode&&!c.crowCard||c.hand.some(v=>v.id===c.crowCard),'Carte du totem absente.');need(c.weapons?.length===2&&c.weapons.every(id=>WEAPONS.some(w=>w.id===id))&&[0,1].includes(c.activeWeapon),'Équipement invalide.');need(Array.isArray(c.echoes)&&c.echoes.every(e=>inBounds(e.pos)&&Number.isInteger(e.expires)),'Double invalide.');
 function pendingValid(k,depth=0){if(!k)return;need(depth<16&&['attack','move','waltz','intervention'].includes(k.kind),'Interruption invalide.');if(k.kind==='intervention')need(['intervene','precipitate'].includes(k.mode)&&Number.isFinite(k.initiative)&&k.parent,'Initiative en attente invalide.');if(k.kind==='attack')need([...MONSTER_ABILITIES,...SENTINEL_ABILITIES].some(a=>a.id===k.ability),'Action en attente invalide.');if(k.kind==='move')need(inBounds(k.point),'Déplacement en attente invalide.');if(k.continuation)need(s.actors[k.continuation.actor]&&inBounds(k.continuation.point)&&Array.isArray(k.continuation.ignored),'Suite de déplacement invalide.');if(k.parent)pendingValid(k.parent,depth+1);}
 pendingValid(s.pending);need(!s.result||['victory','defeat','finished'].includes(s.result),'Résultat invalide.');need(!(s.result&&s.pending),'Un combat terminé ne peut avoir d’interruption.');ensureInventory(c);need(typeof s.godMode==='boolean'||s.godMode==null,'God Mode invalide.');need(!s.activeNPC||enemies(s).some(a=>a.id===s.activeNPC),'Tour adverse invalide.');need(c.inventory.length<=12&&new Set(c.inventory.map(v=>v.id)).size===c.inventory.length&&new Set(c.inventory.map(v=>v.slot)).size===c.inventory.length&&c.inventory.every(v=>typeof v.id==='string'&&typeof v.name==='string'&&Number.isInteger(v.slot)&&v.slot>=0&&v.slot<12&&['weapon','potion'].includes(v.kind)&&(v.kind!=='weapon'||c.weapons.includes(v.weaponId))&&Number.isInteger(v.quantity)&&v.quantity>=0&&v.quantity<=1),'Inventaire invalide.');need(c.quickSlots.length===6&&c.quickSlots.every(id=>id===null||c.inventory.some(v=>v.id===id)),'Raccourcis objets invalides.');return clone(s);
}
export {camille,CAMILLE_ABILITIES,UNIVERSAL,MONSTER_ABILITIES,CONFIG,SUITS,WEAPONS,CONDITIONS};
