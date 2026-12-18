/* Printable ability decks: paired A4 fronts/backs, mirrored for long-edge duplex. */
'use strict';
window.AbilityCards=(()=>{
  const english=()=>document.documentElement.lang==='en';
  const text=(fr,en)=>english()?en:fr;
  const suitNames={red:['Assaut','Assault'],black:['Manœuvre','Maneuver'],spade:['Pique','Spades'],heart:['Cœur','Hearts'],club:['Trèfle','Clubs'],diamond:['Carreau','Diamonds']};
  const formats={compact:{columns:3,rows:3},large:{columns:2,rows:2}};
  const suitName=color=>suitNames[color]?.[english()?1:0]||text('Sans enseigne','No suit');
  const field=(title,value)=>`<div class="card-detail"><b>${title}</b><div>${has(value)?rich(value):'—'}</div></div>`;

  function front(a,c,index,blank){
    const cost=a.cost||{},color=cost.color||'',base=Number(cost.base||0),incantation=Number(cost.incantationReduction||0);
    const final=Math.max(0,base-incantation),symbol=suits[color]||'◇';
    const reductions=[['E',text('Éveil','Awakening'),cost.awakeningReduction],['C',text('Couleur','Suit'),cost.colorReduction],['A',text('Arme','Weapon'),cost.weaponMasteryReduction]];
    return element(`<section class="ability-card card-front ${['heart','diamond','red'].includes(color)?'suit-red':'suit-black'}" data-ability-index="${index}" data-suit="${escapeText(color)}" aria-label="${escapeText(plain(a.name))}">
      <header class="card-title"><h3>${escapeText(plain(a.name))}</h3><span class="card-price" title="${text('Coût','Cost')}">${symbol} ${blank?base:final}</span></header>
      <div class="card-art">${a.image?picture(a.image):`<span aria-hidden="true">${symbol}</span>`}</div>
      <div class="card-type"><span>${has(a.usage)?rich(a.usage):text('Capacité','Ability')}</span><span>${blank||c.isCreature?'':text('Préparée','Prepared')+' '+(a.prepared?'●':'○')}</span></div>
      <div class="card-copy"><div class="card-copy-body">
        <div class="card-rules rich">${rich(a.description).replace(/\r?\n(?:[ \t]*\r?\n)*/g,' <br>')}</div>
        <div class="card-value">${field(text('Valeur','Value'),a.value?.main)}${has(a.value?.bonus)?field(text('Bonus','Bonus'),a.value.bonus):''}</div>
        <div class="card-details">${field(text('Incantation','Incantation'),a.incantation)}${field(text('Sauvegarde','Saving throw'),a.save)}</div>
        <div class="card-cost-line"><b>${text('Coût','Cost')}</b><span class="card-formula">${symbol} ${blank?base:`${base} − ${incantation} = ${final}`}</span></div>
        <div class="card-reductions">${reductions.map(([letter,title,value])=>`<span><b>${letter}</b><span>${title}</span><i>${!blank&&Number(value)?escapeText(value):'&nbsp;'}</i></span>`).join('')}</div>
      </div></div>
      <footer class="card-reference"><span>${escapeText(plain(c.identity.nom))}</span><span>${index+1} / ${c.capacities.length}</span></footer>
    </section>`);
  }

  function back(a,index){
    const color=a.cost?.color||'',symbol=suits[color]||'◇';
    return element(`<section class="ability-card card-back ${['heart','diamond','red'].includes(color)?'suit-red':'suit-black'}" data-ability-index="${index}" data-suit="${escapeText(color)}" aria-label="${text('Verso','Back')} · ${suitName(color)}"><div class="back-frame"><span class="back-brand">CARDENVEIL</span><span class="back-ornament" aria-hidden="true">✦</span><span class="back-suit" aria-hidden="true">${symbol}</span><span class="back-suit-name">${suitName(color)}</span><span class="back-ornament" aria-hidden="true">✦</span><span class="back-caption">${text('CAPACITÉ','ABILITY')}</span></div></section>`);
  }

  function sheet(format,side,batch){
    const article=element(`<article class="a4 card-sheet format-${format}" data-side="${side}" data-batch="${batch}"><div class="card-grid"></div><footer class="page-footer"><span>${text('Cartes de capacités','Ability cards')} · ${side==='front'?text('Rectos','Fronts'):text('Versos','Backs')}</span><span></span></footer></article>`);
    sheets.append(article);return article.firstElementChild;
  }

  function fitsCard(card){
    const copy=card.querySelector('.card-copy');
    return copy.scrollHeight<=copy.clientHeight+1&&card.scrollHeight<=card.clientHeight+1
      &&[...card.querySelectorAll('.card-title,.card-type,.card-copy-body')].every(e=>e.scrollWidth<=e.clientWidth+1);
  }

  /** Reduce only the rules font; all attributes and images remain present. */
  function fitCard(card){
    const large=card.closest('.format-large')!==null;
    for(const height of large?[39,30,20]:[22,17,12]){
      card.style.setProperty('--card-art',`${height}mm`);
      for(let size=large?11:9;size>=7;size-=.25){
        card.style.setProperty('--card-text',`${size}pt`);
        if(fitsCard(card)){card.dataset.textSize=String(size);return size;}
      }
    }
    throw Error(`${card.querySelector('h3').textContent} : ${text('texte trop long pour ce format de carte.','text is too long for this card size.')}`);
  }

  function deck(c,format,blank){
    sheets.replaceChildren();
    const {columns,rows}=formats[format],perPage=columns*rows;
    let smallest=9;
    for(let start=0;start<c.capacities.length;start+=perPage){
      const fronts=sheet(format,'front',start/perPage),backs=sheet(format,'back',start/perPage);
      for(let slot=0;slot<perPage;slot++){
        const index=start+slot,a=c.capacities[index];
        const recto=a?front(a,c,index,blank):element('<div class="card-empty" aria-hidden="true"></div>');
        fronts.append(recto);
        if(a)smallest=Math.min(smallest,fitCard(recto));
        // The reverse of the leftmost front is on the right of the back sheet.
        const mirrored=Math.floor(slot/columns)*columns+(columns-1-slot%columns);
        const backIndex=start+mirrored,reverse=c.capacities[backIndex];
        backs.append(reverse?back(reverse,backIndex):element('<div class="card-empty" aria-hidden="true"></div>'));
      }
    }
    return smallest;
  }

  function render(c,{format='auto',blank=false}={}){
    let selected=format;
    if(!c.capacities.length){
      sheets.replaceChildren(element(`<p class="card-empty-message">${text('Ce personnage n’a pas de capacité à imprimer.','This character has no abilities to print.')}</p>`));
      return {pages:0,format:'compact',smallest:9};
    }
    let smallest;
    if(format==='auto'){
      selected='compact';
      try{smallest=deck(c,selected,blank);}catch{smallest=0;}
      if(smallest<7){selected='large';smallest=deck(c,selected,blank);}
    }else{
      try{smallest=deck(c,selected,blank);}
      catch(error){if(selected!=='compact')throw error;selected='large';smallest=deck(c,selected,blank);}
    }
    const pages=sheets.children.length;
    [...sheets.children].forEach((p,i)=>{p.lastElementChild.lastElementChild.textContent=`${i+1} / ${pages}`;});
    return {pages,format:selected,smallest};
  }
  return {render};
})();
