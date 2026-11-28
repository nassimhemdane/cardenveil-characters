/* Physical card dimensions, complete content, legibility, and duplex alignment. */
document.querySelector('iframe').onload=async function(){
  const win=this.contentWindow,doc=win.document;
  const prefix=win.location.pathname.startsWith('/en/')?'/en':'';
  const chars=await fetch(`${prefix}/data/characters.json`).then(r=>r.json());
  const cases=chars.map(c=>({c,format:'auto',blank:false}));
  const sample=chars.find(c=>c.id==='yoru');
  for(const format of ['compact','large'])for(const blank of [false,true])cases.push({c:sample,format,blank});
  const empty=JSON.parse(JSON.stringify(sample));empty.id='empty-deck';empty.capacities=[];
  cases.push({c:empty,format:'auto',blank:false});
  const results=[];
  doc.querySelector('#print-view').value='cards';
  for(const {c,format,blank} of cases){
    try{
      const before=JSON.stringify(c);
      doc.querySelector('#card-format').value=format;
      const pages=await win.renderSheet(c,blank);
      const selected=doc.body.dataset.cardFormat,columns=selected==='large'?2:3,perPage=columns*columns;
      const fronts=[...doc.querySelectorAll('.card-front')],backs=[...doc.querySelectorAll('.card-back')];
      const errors=[];
      if(fronts.length!==c.capacities.length||backs.length!==fronts.length)errors.push('card count');
      if(pages!==2*Math.ceil(c.capacities.length/perPage))errors.push('page count');
      const plain=value=>{const t=doc.createElement('template');t.innerHTML=win.rich(value);return t.content.textContent.replace(/\s+/g,' ').trim();};
      const expectedWidth=selected==='large'?94:63,expectedHeight=selected==='large'?132:88;
      let smallest=9;
      for(const card of fronts){
        const index=Number(card.dataset.abilityIndex),a=c.capacities[index],copy=card.querySelector('.card-copy');
        const content=card.textContent.replace(/\s+/g,' ');
        for(const value of [a.name,a.description,a.value.main,a.value.bonus,a.incantation,a.save,a.usage])if(plain(value)&&!content.includes(plain(value)))errors.push(`missing content ${index}`);
        if(copy.scrollHeight>copy.clientHeight+1||card.scrollHeight>card.clientHeight+1||card.querySelector('.card-copy-body').scrollWidth>copy.clientWidth+1)errors.push(`overflow ${index}`);
        if(Math.abs(card.offsetWidth-expectedWidth*96/25.4)>1||Math.abs(card.offsetHeight-expectedHeight*96/25.4)>1)errors.push('card size');
        const cost=a.cost,base=Number(cost.base||0),inc=Number(cost.incantationReduction||0);
        if(!card.querySelector('.card-formula').textContent.includes(blank?String(base):`${base} − ${inc} = ${Math.max(0,base-inc)}`))errors.push('cost');
        if(a.image&&!card.querySelector('img'))errors.push('image');
        smallest=Math.min(smallest,Number(card.dataset.textSize));
      }
      for(const sheet of doc.querySelectorAll('.card-sheet[data-side=front]')){
        const reverse=sheet.nextElementSibling,frontSlots=[...sheet.querySelector('.card-grid').children],backSlots=[...reverse.querySelector('.card-grid').children];
        for(let slot=0;slot<perPage;slot++){
          const mirror=Math.floor(slot/columns)*columns+(columns-1-slot%columns),front=frontSlots[slot],back=backSlots[mirror];
          if(front.dataset.abilityIndex!==back.dataset.abilityIndex||front.dataset.suit!==back.dataset.suit)errors.push('duplex order');
          const f=front.getBoundingClientRect(),b=back.getBoundingClientRect(),fr=sheet.getBoundingClientRect(),br=reverse.getBoundingClientRect();
          if(Math.abs((f.left-fr.left)+(b.right-br.left)-fr.width)>1||Math.abs((f.top-fr.top)-(b.top-br.top))>1)errors.push('duplex position');
        }
      }
      if(format==='auto'&&smallest<7)errors.push('readability');
      if(JSON.stringify(c)!==before)errors.push('mutated source');
      if(doc.querySelectorAll('script').length&&doc.querySelector('#sheets script'))errors.push('unsafe HTML');
      if(!fronts.length&&!doc.querySelector('#print-button').disabled)errors.push('empty print enabled');
      results.push({id:c.id,format,blank,selected,pages,smallest,errors});
    }catch(e){results.push({id:c.id,format,blank,error:e.message});}
  }
  // Switching back restores the two-page sheet and keeps the current blank/filled mode.
  await win.renderSheet(sample);
  doc.querySelector('#print-view').value='sheet';
  doc.querySelector('#print-view').dispatchEvent(new win.Event('change'));
  for(let i=0;i<100&&doc.body.dataset.view!=='sheet';i++)await new Promise(r=>setTimeout(r,10));
  if(doc.querySelectorAll('.a4').length!==2||doc.querySelector('.card-sheet')||doc.querySelector('#print-button').disabled)results.push({error:'sheet restoration'});
  document.querySelector('#result').textContent=JSON.stringify(results);document.title='DONE';
};
