/* Read-only two-page A4 renderer. Layout measures the actual DOM at print dimensions. */
'use strict';
const sheets=document.querySelector('#sheets');
let activeCharacter=null,blankMode=false;
const escapeText=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const has=v=>v!==null&&v!==undefined&&v!==''&&(typeof v==='string'?v.replace(/<[^>]*>|&nbsp;/g,'').trim().length>0:Array.isArray(v)?v.some(has):typeof v==='object'?Object.values(v).some(has):true);
const names={nom:'Name',joueur:'Player',niveau:'Level',race:'Race',alignement:'Alignment',age:'Age',taille:'Height',poids:'Weight',yeux:'Eyes',peau:'Skin',cheveux:'Hair',force:'Strength',agilite:'Agility',esprit:'Spirit',social:'Social',pvMax:'Max HP',pvActuels:'Current HP',pvTemporaires:'Temporary HP',bonusPv:'HP bonus',initiative:'Initiative',mouvement:'Movement',perceptionPassive:'Passive Perception',seuilSauvegarde:'Save DC',seuilMiss:'Miss Threshold',volonte:'Willpower',deflexion:'Deflection',parade:'Parry',armure:'Armor',gardeBonus:'Guard bonus',bonus:'Bonus',bonusAttaque:"Attack bonus",initiativeBonus:'Initiative bonus',mouvementBonus:'Movement bonus',canalisation:'Channeling',inspiration:'Inspiration',fatigue:'Fatigue',mort:'Death',background:'Background',objectif:'Goal',liens:'Bonds',traitsSpeciaux:'Special traits',personnalite:'Personality',reputation:'Reputation',education:'Education',croyances:'Beliefs',cicatrices:'Scars',pulsion:'Drive',maniesEtTics:'Habits and tics',instinct:'Instinct',cardMin:'Min cards',cardMax:'Max cards',knownAbilities:'Known abilities',maxPreparedAbilities:'Max prepared',colorReductions:'Reductions',spade:'Spades',heart:'Hearts',club:'Clubs',diamond:'Diamonds',xpDepenses:'XP spent',xpDisponibles:'Available XP',de:'Die',forceAgi:'Strength / Agility',critique:'Critical',avantage:'Advantage',perfection:'Perfection',notes:'Notes',family:'Family',element:'Element',level:'Level',title:'Name',description:'Description',raretePrix:'Rarity / Price',enchantement:'Enchantment',vitesse:'Speed',weaponName:'Weapon',name:'Name',degats:'Damage',attributs:'Attributes',familySummary:'Family properties',catalystColor:'Focus suit',equipmentData:'Equipment properties',equipement:'Equipment',inventaire:'Inventory',or:'Gold',rations:'Rations',athletisme:'Athletics',resilience:'Resilience',discretion:'Stealth',representation:'Performance',perspicacite:'Insight'};
Object.assign(names,{acrobaties:'Acrobatics',escamotage:'Sleight of Hand',arcanes:'Arcana',culture:'Knowledge',survie:'Survival',nature:'Nature',tromperie:'Deception',dressage:'Animal Handling'});
const label=k=>k==='colorReductions'?'Reductions':names[k]||k.replace(/([a-z])([A-Z])/g,'$1 $2').replace(/^./,s=>s.toUpperCase());
const groups={force:['athletisme','resilience'],agilite:['acrobaties','discretion','escamotage'],esprit:['arcanes','investigation','perception','culture','survie','nature'],social:['persuasion','tromperie','intimidation','representation','perspicacite','dressage']};
const suits={spade:'♠',heart:'♥',diamond:'♦',club:'♣'};

/** Keep rich sheet text without allowing attributes or active HTML into the page. */
function rich(value){
  if(Array.isArray(value))return value.map(rich).join('<br>');
  const template=document.createElement('template');template.innerHTML=String(value??'').replace(/>\s+</g,'><');
  const walk=node=>{
    if(node.nodeType===3)return escapeText(node.nodeValue);
    if(['SCRIPT','STYLE','IFRAME','OBJECT','SVG','MATH'].includes(node.nodeName))return '';
    const body=[...node.childNodes].map(walk).join('');
    const tag={B:'strong',STRONG:'strong',I:'em',EM:'em',P:'p',DIV:'p',UL:'ul',OL:'ol',LI:'li'}[node.nodeName];
    return node.nodeName==='BR'?'<br>':tag?`<${tag}>${body}</${tag}>`:body;
  };
  return [...template.content.childNodes].map(walk).join('');
}
/** Extract a plain title without exposing HTML in headings or attributes. */
function plain(v){const t=document.createElement('template');t.innerHTML=rich(v);return t.content.textContent.trim();}
/** Only generated local assets are allowed as image sources. */
function picture(ref,cls=''){return typeof ref==='string'&&(ref.startsWith('/assets/')||ref.startsWith('/pictos/gi/')||ref.startsWith('data:image/png;base64,'))?`<img class="${cls}" src="${escapeText(ref)}" alt="Illustration">`:'';}
/** Construct a measured sheet block from generated safe markup. */
function element(html){const t=document.createElement('template');t.innerHTML=html;return t.content.firstElementChild;}
/** Render all supplied nested game values, including zero, with explicit labels. */
function values(obj){return Object.entries(obj||{}).filter(([,v])=>has(v)).map(([k,v])=>`<div class="field"><small>${escapeText(label(k))}</small><div class="value">${typeof v==='object'&&!Array.isArray(v)?values(v):rich(v)}</div></div>`).join('');}
/** Compact labeled properties for inventory and mechanics. */
function compact(obj){return Object.entries(obj||{}).filter(([,v])=>has(v)).map(([k,v])=>`<span class="pair"><b>${escapeText(label(k))} :</b> ${typeof v==='object'&&!Array.isArray(v)?compact(v):rich(v)}</span>`).join(' ');}
/** Keep resource labels and writing spaces while omitting all stored values. */
function blankProperties(obj){
  return Object.entries(obj).map(([k,v])=>v&&typeof v==='object'&&!Array.isArray(v)
    ?`<span class="blank-property-group"><b>${escapeText(label(k))} :</b> ${blankProperties(v)}</span>`
    :`<span class="blank-property"><b>${escapeText(label(k))} :</b><span class="writing-value">&nbsp;</span></span>`).join(' ');
}
/** Keep the essential blank resource fields in compact, independent columns. */
function blankMechanics(c){
  const fields=[
    ['Progression',{xpDepenses:'',xpDisponibles:'',...c.progression}],
    ['Cards and abilities',{cardMin:'',cardMax:'',colorReductions:{spade:'',heart:'',diamond:'',club:'',...c.abilityControls.colorReductions}}],
    ['Tokens',{force:'',agilite:'',esprit:'',social:'',...c.resources.tokens}],
    ['Weapon Masteries',{family:'',perfection:''}],
    ['Provisions',{or:'',rations:''}]
  ];
  return [[0,2,4],[1,3]].map(indices=>`<div class="stack">${indices.map(i=>{const [title,properties]=fields[i];return `<div class="narrative-card blank-mechanic"><b>${title}</b><div>${blankProperties(properties)}</div></div>`;}).join('')}</div>`).join('');
}
/** Standard framed section with a detachable body for overflow pagination. */
function box(title,body,cls=''){return element(`<section class="box ${cls}"><h3>${escapeText(plain(title))}</h3><div class="box-body rich">${body}</div></section>`);}

/** Add a physical A4 page with a fixed usable area and reserved footer. */
function page(title=''){
  const sheet=element('<article class="a4"><div class="page-content"></div><footer class="page-footer"></footer></article>');
  sheets.append(sheet);const content=sheet.firstElementChild;
  if(title)content.append(element(`<h2 class="page-label">${escapeText(title)}</h2>`));
  return content;
}
/** Check measured layout, never hide or crop overflowing text. */
function fits(content){return content.scrollHeight<=content.clientHeight+1;}

/** Fit each side independently, preserving all text and images on its assigned page. */
function fitPage(content){
  const body=element('<div class="page-body"></div>');
  body.append(...content.childNodes);content.append(body);
  for(let percent=100;percent>=10;percent--){
    body.style.zoom=percent/100;
    if(fits(content)){content.dataset.scale=String(percent/100);return;}
  }
  throw Error('Too much content for two A4 pages.');
}

/** Keep the reference's empty writing boxes visible without inserting invented values. */
function referenceFields(c,keys){return keys.map(k=>`<div class="field"><small>${escapeText(label(k))}</small><div class="value">${has(c[k])?rich(c[k]):'&nbsp;'}</div></div>`).join('');}
/** Compare duplicate legacy totem text without typography or HTML differences. */
function sameProse(a,b){return plain(a).toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')===plain(b).toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');}
/** Build the reference-style three-column overview with stored game values. */
function overview(c,blank){
  const layout=element('<div class="overview"><div class="stack"></div><div class="stack"></div><div class="stack"></div></div>');
  const [left,center,right]=layout.children;
  if(c.portrait)left.append(element(`<div class="box">${picture(c.portrait,'portrait')}</div>`));
  left.append(box('Attributes',Object.entries(groups).map(([stat,keys])=>`<div class="stat"><div class="stat-score"><b>${blank?'&nbsp;':escapeText(c.stats[stat])}</b><small>${label(stat)}</small>${!blank&&has(c.statBonuses?.[stat])?`<small>Bonus ${escapeText(c.statBonuses[stat])}</small>`:''}</div><div class="skills">${keys.filter(k=>c.skills[k]).map(k=>`<div class="skill"><span>${!blank&&c.skills[k].trained?'●':'○'} ${label(k)}</span></div>`).join('')}</div></div>`).join('')));
  center.append(box('Identity',`<div class="fields">${referenceFields(c.identity,['niveau','race','alignement','joueur'])}</div>`));
  const combat=Object.fromEntries(Object.entries(c.derived).filter(([k])=>k!=='instinct').map(([k,v])=>k==='pvActuels'?['parade','']:[k,v]));
  if(!Object.hasOwn(combat,'parade'))combat.parade='';
  Object.assign(combat,Object.fromEntries(Object.entries(c.defense).filter(([k])=>k!=='parade')));
  combat.parade='';
  const combatKeys=Object.keys(combat).filter(k=>has(combat[k])||k==='parade');
  if(blank)for(const k of ['pvMax','initiative','mouvement','seuilMiss','canalisation','volonte','deflexion'])if(!combatKeys.includes(k))combatKeys.push(k);
  center.append(box('Combat',`<div class="combat-fields">${referenceFields(blank?{}:combat,combatKeys)}</div>`));
  const weapons=blank?[]:c.weapons.filter(has);
  center.append(box('Weapons',Array.from({length:Math.max(3,weapons.length)},(_,i)=>{
    const w=weapons[i];
    return `<div class="weapon-slot"><b>${w?escapeText(plain(w.nom||w.name)):'Weapon '+(i+1)}</b><div>${w?compact(Object.fromEntries(Object.entries(w).filter(([k])=>!['nom','name'].includes(k)))):'&nbsp;'}</div></div>`;
  }).join(''),'weapons'));
  right.append(box('Appearance',`<div class="fields">${referenceFields(c.identity,['age','taille','poids','yeux','peau','cheveux'])}</div>`,'physical'));
  const narrative=box('Narrative','');
  const narrativeValues={...c.narrative,instinct:has(c.narrative.instinct)?c.narrative.instinct:c.derived.instinct};
  for(const [k,v] of Object.entries(narrativeValues).filter(([,v])=>has(v)))narrative.lastElementChild.append(element(`<div class="narrative-card"><b>${label(k)}</b><div>${rich(v)}</div></div>`));
  if(narrative.lastElementChild.children.length)right.append(narrative);
  return layout;
}
/** Render a non-editable, seven-column ability row based on htmls/verso.html. */
function ability(a,blank){
  const cost=a.cost||{},color=cost.color||'';
  const base=Number(cost.base||0),incantation=Number(cost.incantationReduction||0);
  const total=Math.max(0,base-incantation);
  const displayCost=blank?`${base}`:`${base} − ${incantation} = ${total}`;
  return element(`<section class="box ability ability-row" role="row">
    <div class="ability-visual" role="cell">${picture(a.image)}</div>
    <div class="ability-description" role="cell"><h3>${escapeText(plain(a.name))}</h3><div class="box-body rich">${rich(a.description)}</div>${blank?'':`<small class="prepared">Prepared: ${a.prepared?'Yes':'No'}</small>`}</div>
    <div class="ability-value rich" role="cell">${rich(a.value.main)}${has(a.value.bonus)?`<small>Bonus : ${rich(a.value.bonus)}</small>`:''}</div>
    <div class="ability-cost ${blank?'blank-cost':''}" role="cell"><span class="cost ${['heart','diamond'].includes(color)?'red':''}">${escapeText(suits[color]||color)} ${escapeText(displayCost)}</span><div class="cost-modifiers">${[['E','awakeningReduction'],['C','colorReduction'],['A','weaponMasteryReduction']].map(([letter,key])=>`<div class="cost-modifier"><span>${letter}</span><span class="modifier-square">${!blank&&Number(cost[key])?escapeText(cost[key]):'&nbsp;'}</span></div>`).join('')}</div></div>
    <div class="rich" role="cell">${rich(a.incantation)}</div>
    <div class="rich" role="cell">${rich(a.save)}</div>
    <div class="rich" role="cell">${rich(a.usage)}</div>
  </section>`);
}
/** Create a repeated table heading so every printed continuation remains understandable. */
function abilityTable(content){
  const table=element('<div class="ability-table" role="table" aria-label="Abilities"></div>');
  table.append(element('<div class="ability-columns" role="row">'+['Image','Description','Value','Cost','Incantation','Saving throw','Usage'].map(t=>`<div role="columnheader">${t}</div>`).join('')+'</div>'));
  content.append(table);return table;
}
/** Recto: character and inventory. Verso: all abilities. */
function layout(c,size,blank=false){
  sheets.replaceChildren();sheets.style.setProperty('--body-size',`${size}pt`);
  let content=page();
  content.append(overview(c,blank));
  if(has(c.totem))content.append(box(`Totem — ${plain(c.totem.nom)}`,picture(c.totem.image)+rich(c.totem.description),'totem'));
  if(has(c.inventory.totem)&&!sameProse(c.inventory.totem,c.totem.description))content.append(box('Totem — notes',rich(c.inventory.totem)));
  const mechanics=[];
  for(const [title,obj] of [['Progression',c.progression],['Cards and abilities',c.abilityControls],['Tokens',c.resources.tokens]])if(has(obj))mechanics.push(`<div class="narrative-card"><b>${title}</b><div>${compact(obj)}</div></div>`);
  for(const [title,items] of [['Weapon Masteries',c.weaponMasteries],['Elemental Masteries',c.elementalMasteries],['Feats',c.feats]])if(items.length)mechanics.push(`<div class="narrative-card"><b>${title}</b>${items.map(compact).join('<br>')}</div>`);
  for(const [title,v] of [['Cards and tokens',c.resources.cartesEtTokens],['Actions',c.actions],['Reactions',c.reactions],['Free tokens',c.tokens]])if(has(v))mechanics.push(`<div class="narrative-card"><b>${title}</b>${rich(v)}</div>`);
  if(blank||mechanics.length)content.append(box('Resources and masteries',`<div class="cards">${blank?blankMechanics(c):mechanics.join('')}</div>`,'mechanics'));
  const inventory=[];
  for(const [slot,item] of Object.entries(c.equipment))if(has(item))inventory.push(box(label(slot),compact(item)));
  for(const item of c.inventoryItems)if(has(item))inventory.push(box(item.name||item.weaponName||'Item',compact(item)));
  for(const [title,v] of [['Equipment',c.inventory.equipement],['Inventory',c.inventory.inventaire]])if(has(v))inventory.push(box(title,rich(v)));
  if(!blank&&(has(c.resources.or)||has(c.resources.rations)))inventory.unshift(box('Provisions',values({or:c.resources.or,rations:c.resources.rations})));
  if(inventory.length){const grid=element('<div class="cards inventory"></div>');grid.append(...inventory);content.append(grid);}
  if(has(c.notes))content.append(box('Personal notes',rich(c.notes)));
  if(blank)content.append(box('Feats','','blank-feats'));
  fitPage(content);
  if(blank)content.firstElementChild.style.minHeight=`${content.clientHeight/Number(content.dataset.scale)}px`;
  content=page();
  const table=abilityTable(content);
  for(const a of c.capacities)table.append(ability(a,blank));
  fitPage(content);
  [...sheets.children].forEach((sheet,i)=>{sheet.lastElementChild.innerHTML=`<span>${escapeText(plain(c.identity.nom))}</span><span>${i+1} / ${sheets.children.length}</span>`;});
  return sheets.children.length;
}
/** Wait for every source image before measuring page breaks, including cached images. */
async function loadImages(c){
  const refs=[c.portrait,c.totem.image,...c.capacities.map(a=>a.image)].filter(Boolean);
  await Promise.all(refs.map(src=>new Promise(resolve=>{const image=new Image();image.onload=resolve;image.onerror=resolve;image.src=src;})));
  await document.fonts.ready;
}
/** Public entry point also used by the browser regression audit. */
async function renderSheet(c,blank=false){
  if(!c.isCreature||document.querySelector("#print-view").value==="cards")await loadImages(c);
  const cardMode=document.querySelector('#print-view').value==='cards';
  document.querySelector('#card-options').hidden=!cardMode;
  document.querySelector('#card-print-hint').hidden=!cardMode;
  const deck=cardMode?AbilityCards.render(c,{format:document.querySelector('#card-format').value,blank}):null;
  if(deck&&document.querySelector('#card-format').value!=='auto')document.querySelector('#card-format').value=deck.format;
  if(c.isCreature)document.querySelector('.npc-download').hidden=cardMode||blank;
  const count=deck?deck.pages:c.isCreature?await creaturePreview(c,blank):layout(c,9,blank);
  document.body.dataset.view=cardMode?'cards':'sheet';
  if(deck)document.body.dataset.cardFormat=deck.format;
  activeCharacter=c;blankMode=blank;

  const overflow=[...document.querySelectorAll('.page-content')].some(p=>!fits(p));
  if(overflow)throw Error('A sheet exceeds the A4 page size.');
  document.title=`${plain(c.identity.nom)} — A4 sheet`;
  document.querySelector('#print-status').textContent=`${count} A4 sheets`;
  if(c.isCreature&&!deck)document.querySelector('#print-status').textContent='1 A4 sheet';
  if(deck)document.querySelector('#print-status').textContent+=` · ${deck.format==='compact'?'9':'4'} cards / front`;
  document.querySelector('#print-button').disabled=count===0;
  const blankButton=document.querySelector('#blank-button');
  blankButton.disabled=false;blankButton.setAttribute('aria-pressed',String(blank));
  blankButton.textContent=blank?'Restore sheet':'Clear sheet';
  document.body.dataset.blank=String(blank);
  document.body.dataset.ready='true';return count;
}
document.querySelector('#print-view').value=new URLSearchParams(location.search).get('view')==='cards'?'cards':'sheet';
for(const id of ['print-view','card-format'])document.querySelector('#'+id).addEventListener('change',async()=>{
  if(!activeCharacter)return;
  document.querySelector('#print-button').disabled=true;
  try{await renderSheet(activeCharacter,blankMode);}
  catch(error){document.querySelector('#print-status').textContent=error.message;}
});
document.querySelector('#blank-button').addEventListener('click',async()=>{
  const button=document.querySelector('#blank-button');button.disabled=true;
  try{await renderSheet(activeCharacter,!blankMode);}
  catch(error){document.querySelector('#print-status').textContent=error.message;}
  finally{button.disabled=false;}
});
document.querySelector('#print-button').addEventListener('click',()=>window.print());
const creatureId=new URLSearchParams(location.search).get('creature');
if(creatureId!==null){
  loadCreature(creatureId).catch(error=>{
    document.querySelector('#print-status').textContent=error.message;
    document.body.dataset.error=error.message;
  });
}else if(!new URLSearchParams(location.search).has('audit'))fetch('/data/characters.json').then(r=>{if(!r.ok)throw Error('Catalogue unavailable');return r.json();}).then(async data=>{
  const id=new URLSearchParams(location.search).get('character');const c=data.find(c=>c.id===id);if(!c&&id)return loadCreature(id);if(!c)throw Error('Select a character or creature from the catalogue.');return renderSheet(window.CardenveilPictoExport?await CardenveilPictoExport.forPrint(c):c);
}).catch(error=>{document.querySelector('#print-status').textContent=error.message;document.body.dataset.error=error.message;});
