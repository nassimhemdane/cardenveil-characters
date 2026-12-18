'use strict';
const printEnglish = document.documentElement.lang === 'en';
async function loadCreature(id){
  const toolbar=document.querySelector('.print-toolbar');
  const back=toolbar.querySelector('a');
  back.href='/bestiaire/';
  back.textContent=printEnglish?'← Bestiary':'← Bestiaire';
  if(!/^[a-z0-9_-]+$/i.test(id))throw Error(printEnglish?'Creature not found':'Créature introuvable');
  const [index,creature]=await Promise.all(['/data/bestiaire/index.json','/data/bestiaire/'+id+'.json'].map(async url=>{
    const response=await fetch(url,{cache:'no-cache'});
    if(!response.ok)throw Error(printEnglish?'Creature not found':'Créature introuvable');
    return response.json();
  }));
  const entry=index.find(item=>item.id===id);
  if(!entry)throw Error(printEnglish?'Creature not found':'Créature introuvable');
  back.href=entry.pageUrl;
  back.textContent='← '+entry.nom;
  const download=element('<a class="npc-download" hidden download>Télécharger le PDF</a>');
  if(printEnglish)download.textContent='Download PDF';
  download.href='/pdfs/bestiaire/'+id+'.pdf';
  document.querySelector('#print-button').after(download);
  const capacities=creature.capacities.map((a,i)=>{
    const info=entry.capacites[i]||{}, save=a.save;
    return {...a, image:info.icon, usage:[a.usage,info.category].filter(Boolean).join(' · '),
      save:save?[save.skill,save.dc].filter(Boolean).join(' · '):'',
      value:{main:a.portee||a.zone||''},cost:{color:a.cost?.color,base:a.cost?.total||0}};
  });
  return renderSheet({...creature,isCreature:true,totem:creature.totem||{},capacities});
}

async function creaturePreview(creature,blank){
  const page=element('<article class="a4 creature-print"></article>');
  if(blank){
    page.classList.add('unfilled');
    page.innerHTML='<header>CARDENVEIL · BESTIAIRE</header><h1>Nom</h1>'+
      ['Niveau','Rang','Type','PV','Force','Agilité','Esprit','Social','Armure','Parade','Initiative','Vitesse','Contrôle','Perception','Pioche','Ruptures'].map(label=>'<div>'+label+'</div>').join('')+
      ['Défenses et aptitudes','Armes et dégâts de base','Traits et doctrine','Totem','Actions','Actions bonus','Réactions','Actions légendaires'].map(label=>'<section>'+label+'</section>').join('');
  }else{
    const preview=new Image();
    preview.alt='Fiche A4 de '+creature.identity.nom;
    preview.src='/pdfs/bestiaire/'+creature.id+'.svg';
    try{await preview.decode();}catch{throw Error(printEnglish?'Preview unavailable. Use the download link to get the PDF.':'Aperçu indisponible. Le PDF reste accessible via le lien de téléchargement.');}
    page.append(preview);
  }
  sheets.replaceChildren(page);
  return 1;
}

