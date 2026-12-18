import {ability,CONDITIONS} from './rules.js';

export const DEFAULT_JUICE=Object.freeze({profile:'normal',shake:true,hitstop:true,blood:'strong',mute:false,master:.55,effects:.75,ui:.4,ambience:.16});
export function normalizeJuice(value={}){
 const s={...DEFAULT_JUICE,...value};
 for(const key of ['master','effects','ui','ambience'])s[key]=Number.isFinite(s[key])?Math.max(0,Math.min(1,s[key])):DEFAULT_JUICE[key];
 if(!['off','subtle','normal','intense'].includes(s.profile))s.profile='normal';
 if(!['off','normal','strong'].includes(s.blood))s.blood='strong';
 for(const key of ['shake','hitstop','mute'])s[key]=typeof s[key]==='boolean'?s[key]:DEFAULT_JUICE[key];
 return s;
}
const familyGroups={
 slash:['attack','secondary','sentinelStrike','opportunity'], projectile:['sentinelShot','rubble'],
 heavy:['smash','jab','throw','crush','tackle','shatter','shoulder','sweep','colossal'],
 passage:['passage'],waltz:['waltz','waltzReturn'],talons:['talons'],fate:['fate'],blackout:['blackout'],
 grasp:['grasp'],omen:['omen'],echoes:['echoes'],feather:['feather'],crow:['totem','crowDodge'],
 guard:['parry','dissuade','dodge','disengage','bastion'],mark:['target','analysis','taunt'],
 wind:['dash','push','grapple','escape','stand','hide','roar','break'],magic:['channel','imbue','alter','harmonize'],
 heal:['potion','stabilize'],item:['swap','equip'],initiative:['intervene','precipitate'],
};
export function signature(id,weaponId){
 if(['attack','secondary'].includes(id)&&weaponId==='focus')return 'magic';
 return Object.entries(familyGroups).find(([,ids])=>ids.includes(id))?.[0]||'mark';
}
export const INK='#263343',CRIMSON='#a82e46';
export function palette(family){return ['talons','waltz','omen'].includes(family)?CRIMSON:['heavy','projectile'].includes(family)?'#9a774e':['guard','heal'].includes(family)?'#7d9d89':INK;}
const pos=a=>a?{...a.pos}:null;

// Metadata only: never calls the engine RNG, writes a combat state or infers actors from translated text.
export function cuesFor(before,after,command={}){
 const fresh=after.events.filter(e=>e.id>before.serial),c=after.actors.camille;
 const parent=before.pending?.kind==='intervention'?before.pending.parent:before.pending;
 const commanded=command.type==='REACT'&&command.id==='act'?command.command:command;
 const actionId=commanded?.type==='CAST'?commanded.id:parent?.ability;
 const cues=[],add=(kind,data={})=>cues.push({id:`${after.serial}:${cues.length}`,kind,source:'camille',from:pos(c),to:pos(c),family:'mark',duration:650,...data});
 const definition=fresh.find(e=>e.type==='ability');
 if(definition){const d=definition.detail,id=d.abilityId||d.id,a=after.actors[d.source||'camille'],t=after.actors[d.target];
  add('cast',{abilityId:id,source:a.id,target:t?.id,from:d.from||pos(a),to:d.point||d.to||pos(t)||pos(a),family:signature(id,d.weaponId),empty:!!d.empty,shape:ability(id)?.shape,duration:['attack','secondary'].includes(id)?350:650});}
 if(command.type==='REACT'&&!['pass','act'].includes(command.id))add('reaction',{abilityId:command.id,family:signature(command.id),from:pos(c),to:command.point||pos(after.actors[parent?.actor])||pos(c),text:({parry:'Parade',dissuade:'Dissuasion',target:'Ciblage',opportunity:'Opportunité',crowDodge:'Esquive',fate:'Déviation',feather:'Featherstep',intervene:'Initiative',precipitate:'Précipitation'})[command.id]||'Réaction'});
 for(const e of fresh){const d=e.detail||{},a=after.actors[d.source||d.actor||parent?.actor]||c,t=after.actors[d.target]||a;
  const base={eventId:e.id,source:a.id,target:t.id,from:d.from||pos(a),to:d.to||pos(t),abilityId:d.abilityId||actionId,family:signature(d.abilityId||actionId,d.weaponId)};
  if(e.type==='announce')add('announce',{...base,source:d.source||after.activeNPC,abilityId:d.ability||actionId,family:signature(d.ability||actionId),duration:450});
  if(e.type==='damage'){
   if(!cues.some(q=>q.kind==='cast'&&q.source===base.source&&q.abilityId===base.abilityId))add('cast',{...base,duration:350});
   const crit=(d.roll?.crits||0)>0||d.roll?.outcome==='crit',miss=!!d.roll?.miss&&!d.damage;
   add('impact',{...base,damage:d.damage,parry:d.parry,crit,heavy:crit||d.damage>=25,blood:d.damage>0&&['tranchant','perçant','contondant'].includes(d.roll?.type),text:miss?'Raté':`${crit?'Critique · ':''}${d.damage?`−${d.damage} PV`:d.parry?'Parade · 0 dégât':'0 dégât'}`,duration:crit?1000:800});
   if(d.parry>0)add('reaction',{...base,from:base.to,family:'guard',text:'Parade',duration:650});
   if(d.hp===0&&before.actors[d.target]?.hp>0&&!cues.some(q=>q.kind==='death'&&q.target===d.target))add('death',{...base,heavy:true,blood:true,duration:1100,text:'Éliminé'});
  }
  if(e.type==='miss')add('miss',{...base,text:'Raté',duration:650});
  if(e.type==='empty')add('empty',{...base,to:d.point||pos(c),family:signature(d.abilityId||actionId),text:'Point vide',duration:500});
  if(e.type==='evade'||e.type==='cancel')add('evade',{...base,target:'camille',to:pos(c),family:'wind',text:e.type==='evade'?'Esquive':'Sans effet',duration:700});
  if(e.type==='move'||e.type==='forced')add('move',{...base,source:d.actor||d.source||a.id,target:d.actor||d.source||a.id,family:d.teleport?'feather':actionId==='passage'?'passage':d.forced?'heavy':'wind',teleport:d.teleport,forced:d.forced,duration:d.teleport?500:450});
  if(e.type==='condition'||e.type==='expire')add(e.type,{...base,family:['marked','targeted'].includes(d.id)?'omen':d.id==='blind'?'blackout':d.id==='levitate'?'grasp':d.id==='fear'?'wind':'guard',condition:d.id,text:`${e.type==='expire'?'Fin · ':''}${CONDITIONS[d.id]||d.id}`,duration:850});
  if(e.type==='heal')add('heal',{...base,source:'camille',target:'camille',to:pos(c),family:'heal',text:`+${d.amount??Math.max(0,c.hp-before.actors.camille.hp)} PV`,duration:850});
  if(e.type==='save'&&d.source)add('save',{...base,to:d.from||pos(a),target:d.source,family:'guard',text:d.success?'Sauvegarde réussie':'Sauvegarde échouée',duration:800});
  if(e.type==='initiative'){const id=d.source||'camille';add('initiative',{source:id,target:id,to:pos(after.actors[id]),family:'initiative',natural:d.natural,text:d.dc==null?`Initiative ${d.total}`:`${d.total} contre ${d.dc} · ${d.natural!==1&&d.total>d.dc?'réussite':'échec'}`,duration:800});}
 }
 if(command.type==='TOTEM')add('totem',{family:'crow',text:c.crow?'Nuée de corbeaux':'Forme humaine',duration:700});
 if(command.type==='EQUIP')add('item',{family:'item',text:'Équipé',duration:350});
 if(after.phase!==before.phase||after.round!==before.round)add('phase',{family:'initiative',text:after.phase==='MJ'?'Phase adverse':'À vous',duration:550});
 if(after.result&&!before.result)add('result',{family:after.result==='victory'?'heal':'heavy',text:after.result==='victory'?'Victoire':after.result==='defeat'?'Défaite':'Repos complet',duration:900});
 if(after.pending?.kind==='intervention'&&before.pending?.kind!=='intervention')add('initiative',{family:'initiative',text:'Initiative réussie',duration:600});
 const removed=before.actors.camille.hand.filter(v=>!c.hand.some(w=>w.id===v.id));
 if(removed.length)add('payment',{cards:removed.map(v=>({id:v.id,value:v.value,suit:v.suit})),family:'item',duration:400});
 const newCards=c.hand.filter(v=>!before.actors.camille.hand.some(w=>w.id===v.id));
 if(newCards.length)add('draw',{family:'item',text:'Carte piochée',duration:350});
 if(Object.keys(c.tokens).some(k=>c.tokens[k]!==before.actors.camille.tokens[k]))add('token',{family:'magic',duration:350});
 if(!cues.length&&['CRYSTALLIZE','UNCRYSTALLIZE','DISCARD','CHANNEL_COLOR','GOD_MODE','SPIRIT','ITEM_ASSIGN','INVENTORY_MOVE'].includes(command.type))add('item',{family:'item',duration:300});
 let beat=0,lastImpact=null;
 for(const cue of cues){if(['cast','impact','miss'].includes(cue.kind)){const key=`${cue.source}:${cue.abilityId}`;if(lastImpact&&key!==lastImpact)beat++;lastImpact=key;}cue.beat=['payment','draw','token'].includes(cue.kind)?0:Math.min(3,beat);}
 return cues.slice(0,48);
}

// Bounded, cancellable timeline. Grouped area impacts share one contact beat.
export function createPresenter({emit=()=>{},busy=()=>{},sound=()=>{},now=()=>performance.now(),schedule=setTimeout,cancel=clearTimeout}={}){
 let timers=new Set(),tail=0,generation=0;
 const later=(fn,ms)=>{let id=schedule(()=>{timers.delete(id);fn();},ms);timers.add(id);};
 return {
  play(cues,settings,speed=1,reduced=false){
   if(!cues.length||settings.profile==='off')return;
   const instant=speed>=16,scale=instant?.16:1/Math.min(4,Math.max(.5,speed)),base=Math.max(now(),tail),gen=generation;
   const active=cues.filter(q=>!instant||!['save','expire','draw','token'].includes(q.kind));
   let max=0;
   for(const cue of active){const delay=((cue.beat||0)*120+(['impact','miss','empty','death','condition','heal'].includes(cue.kind)?(cue.kind==='death'?220:110):0))*scale,duration=Math.max(120,cue.duration*scale);max=Math.max(max,delay+duration);
    later(()=>{if(gen!==generation)return;const q={...cue,start:now(),duration,reduced,hold:settings.hitstop&&cue.heavy&&!reduced&&!instant?45:0};emit(q);sound(q);},Math.max(0,base-now())+delay);
   }
   tail=base+Math.min(max,instant?180:750*scale);busy(true);
   later(()=>{if(gen===generation&&now()>=tail-2)busy(false);},Math.max(0,tail-now())+2);
  },
  clear(){generation++;for(const id of timers)cancel(id);timers.clear();tail=0;busy(false);},
  get pending(){return timers.size;}
 };
}

export function demoCues(id,{actors},outcome='hit'){
 const source=id.startsWith('sentinel')?'sentinelle':['smash','throw','crush','rubble','tackle','shatter','jab','roar','shoulder','sweep','colossal','break'].includes(id)?'paragraphe':'camille';
 const a=actors[source]||actors.camille,t=source==='camille'?Object.values(actors).find(v=>v.id!=='camille'&&v.hp>0)||actors.paragraphe:actors.camille;
 const family=signature(id),def=ability(id),self=def?.target==='self'||['totem','talons','blackout','echoes'].includes(id);
 const base={source:a.id,target:self?a.id:t.id,from:pos(a),to:pos(self?a:t),abilityId:id,family,duration:650};
 const cues=[{...base,id:'demo-cast',kind:id==='totem'?'totem':'cast',text:ability(id)?.name||id}];
 const damaging=!!def?.dice||['attack','secondary','passage','waltz','waltzReturn','opportunity'].includes(id);
 if(!self&&damaging)cues.push({...base,id:'demo-result',kind:outcome==='miss'?'miss':outcome==='parry'?'reaction':'impact',damage:outcome==='parry'?0:outcome==='critical'?32:12,crit:outcome==='critical',heavy:outcome==='critical',blood:family==='slash'||family==='heavy',text:outcome==='miss'?'Raté':outcome==='parry'?'Parade':outcome==='critical'?'Critique · −32 PV':'−12 PV',duration:950});
 if(!damaging){cues[0].text=ability(id)?.name||id;if(!self)cues.push({...base,id:'demo-state',kind:outcome==='miss'?'miss':'condition',condition:id==='grasp'?'levitate':id==='omen'?'marked':undefined,text:outcome==='miss'?'Sans effet':ability(id)?.name||id,duration:850});}
 return cues;
}
