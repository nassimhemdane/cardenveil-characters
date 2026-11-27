/* Exercise the two A4 sides, source preservation, costs and printable writing slots. */
document.querySelector('iframe').onload=async function(){
  const win=this.contentWindow;
  const prefix=win.location.pathname.startsWith('/en/')?'/en':'';
  const chars=await fetch(`${prefix}/data/characters.json`).then(r=>r.json());
  const results=[];
  const words=s=>s.toLowerCase().match(/[\p{L}\p{N}]+/gu)||[];
  const counts=s=>words(s).reduce((map,w)=>(map[w]=(map[w]||0)+1,map),{});
  const giant=JSON.parse(JSON.stringify(chars.find(c=>c.id==='luna')));
  giant.id='continuation-test';giant.identity.nom='Continuation test';
  giant.totem.description=Array.from({length:18},(_,i)=>`<p><strong>Repère${i}</strong> : ${'Texte de continuation intégral. '.repeat(12)}</p>`).join('');
  giant.capacities[0].description=Array.from({length:14},(_,i)=>`<p><strong>Suite${i}</strong> : ${'Description complète de capacité. '.repeat(10)}</p>`).join('');
  giant.derived.instinct='Instinct historique';giant.narrative.instinct='';
  giant.inventory.inventaire='Inventaire témoin';giant.notes='Notes témoins';
  Object.assign(giant.capacities[0].cost,{base:20,incantationReduction:5,awakeningReduction:2,colorReduction:3,weaponMasteryReduction:1,total:9});
  for(const c of [...chars,giant]){
    try{
      const pages=await win.renderSheet(c);const doc=win.document;
      const sourceText=v=>{const t=doc.createElement('template');t.innerHTML=win.rich(v);const w=doc.createTreeWalker(t.content,win.NodeFilter.SHOW_TEXT);const parts=[];let n;while((n=w.nextNode()))parts.push(n.nodeValue);return parts.join(' ');};
      const expected=[c.totem.description,...Object.values(c.narrative),...c.capacities.map(a=>a.description)].map(sourceText).join(' ');
      const walker=doc.createTreeWalker(doc.querySelector('#sheets'),win.NodeFilter.SHOW_TEXT);const texts=[];let node;
      while((node=walker.nextNode()))texts.push(node.nodeValue);
      const wanted=counts(expected),actual=counts(texts.join(' '));
      const missing=Object.keys(wanted).filter(w=>(actual[w]||0)<wanted[w]);
      const horizontal=[...doc.querySelectorAll('.box,.field,.ability-header,[role=cell]')].filter(e=>e.scrollWidth>e.clientWidth+3).length;
      const editable=doc.querySelectorAll('#sheets input,#sheets textarea,#sheets [contenteditable]').length;
      const invalidTables=[...doc.querySelectorAll('.ability-table')].filter(t=>t.querySelectorAll('[role=columnheader]').length!==7||!t.querySelector('.ability-row')).length;
      const nonA4=[...doc.querySelectorAll('.a4')].filter(p=>Math.abs(p.offsetWidth-210*96/25.4)>1||Math.abs(p.offsetHeight-297*96/25.4)>1).length;
      const images=[c.portrait,c.totem.image,...c.capacities.map(a=>a.image)].filter(Boolean);
      const missingImages=images.filter(src=>![...doc.images].some(img=>img.getAttribute('src')===src));
      const sides=doc.querySelectorAll('.page-content');
      const wrongSide=sides[0].querySelectorAll('.ability-row').length+sides[1].querySelectorAll('.overview,.inventory,.totem,.weapons').length;
      const costs=[...doc.querySelectorAll('.ability-cost')];
      const invalidCosts=costs.filter((cell,i)=>{
        const cost=c.capacities[i].cost;
        return cell.querySelector('.cost').textContent.trim()!==`${({spade:'♠',heart:'♥',diamond:'♦',club:'♣'})[cost.color]||cost.color||''} ${Math.max(0,Number(cost.base||0)-Number(cost.incantationReduction||0))}`.trim()
          ||cell.querySelector('.formula')||[...cell.querySelectorAll('.cost-modifier>span:first-child')].map(e=>e.textContent).join('')!=='ECA';
      }).length;
      const emptyNarrative=[...doc.querySelectorAll('.overview>.stack:last-child .narrative-card')].filter(e=>!e.lastElementChild.textContent.trim()).length;
      const weaponSlots=doc.querySelectorAll('.weapon-slot').length;
      const overflow=[...sides].filter(p=>p.scrollHeight>p.clientHeight+1).length;
      const scales=[...sides].map(p=>Number(p.dataset.scale));
      const legacyInstinct=c.id!=='continuation-test'||sides[0].querySelector('.overview>.stack:last-child').textContent.includes('Instinct historique');
      results.push({id:c.id,pages,horizontal,missing,missingImages,editable,invalidTables,nonA4,wrongSide,invalidCosts,emptyNarrative,weaponSlots,overflow,scales,legacyInstinct});
    }catch(e){results.push({id:c.id,error:e.message});}
  }
  document.querySelector('#result').textContent=JSON.stringify(results);document.title='DONE';
};
