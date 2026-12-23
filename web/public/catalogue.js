/* Search and recommendations use only fields present in the published sheets. */
(() => {
  const norm = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/œ/g, 'oe');
  const plain = s => { const d = document.createElement('div'); d.innerHTML = String(s ?? ''); return d.textContent.trim(); };
  const escape = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const roles = {
    soin: ['soin', 'soigne', 'soigner', 'soignez', 'guerison', 'regagne'],
    protection: ['protege', 'proteger', 'protegez', 'bouclier', 'reduit les degats'],
    distance: ['distance', 'arc', 'arbalete'],
    invocation: ['invoque', 'invoquer', 'invoquez', 'invocation', 'invocateur'],
    controle: ['entrave', 'immobilis', 'ralenti', 'controle', 'repousse'],
    discretion: ['furtif', 'invisible', 'invisibilite', 'discretion']
  };
  const roleLabels = {soin:'Soigner', protection:'Protéger', distance:'À distance', invocation:'Invoquer', controle:'Contrôler', discretion:'Se dissimuler'};
  const includes = (value, word) => norm(value).includes(norm(word));
  function portrait(c) {
    const name=plain(c.identity.nom),href=`/personnages/${encodeURIComponent(c.id)}/`;
    const content=typeof c.portrait==='string' && c.portrait.startsWith('/assets/')
      ? `<img src="${escape(c.portrait)}" alt="Portrait de ${escape(name)}" loading="lazy" decoding="async" width="480" height="360">`
      : '<span class="guide-portrait-empty">Portrait non renseigné</span>';
    return `<a class="guide-portrait" href="${href}" aria-label="Ouvrir la fiche de ${escape(name)}">${content}</a>`;
  }
  function entries(c) {
    const m = c.catalog || {};
    return [
      ['Nom', c.identity.nom, 10], ['Classe', [].concat(m.class || []).join(' '), 6],
      ['Peuple', c.identity.race, 5], ['Créateur', m.creator, 3],
      ['Style de jeu', m.gameplaySummary, 4], ['Histoire', m.loreSummary, 2],
      ['Totem · ' + plain(c.totem?.nom), c.totem?.description, 2],
      ...(c.capacities || []).map(a => ['Capacité · ' + plain(a.name), `${plain(a.name)} — ${plain(a.description)}`, 2]),
      ...(c.weapons || []).map(w => ['Arme', w.nom, 2]),
      ...Object.entries(c.narrative || {}).map(([k,v]) => ['Narratif · '+k, Array.isArray(v)?v.join(' '):v, 1])
    ].filter(([,v]) => v).map(([label,value,weight]) => ({label, value:plain(value), weight}));
  }
  function evidence(row, role) {
    return row.fields.filter(f => /^(Style de jeu|Capacité|Totem)/.test(f.label)).find(f => roles[role]?.some(w => w==='arc'?/\barc\b/.test(norm(f.value)):includes(f.value,w)));
  }
  window.CardenveilCatalogue = {norm, entries, evidence, mount(root, characters, card) {
    const rows = characters.map(c => ({c, fields:entries(c)}));
    const classMap = new Map();
    for (const c of characters) [].concat(c.catalog?.class || []).forEach((label,i) => classMap.set(c.catalog?.classKeys?.[i] || label, label));
    const classes = [...classMap].sort((a,b)=>a[1].localeCompare(b[1],'fr'));
    const params = new URLSearchParams(location.search);
    root.innerHTML = `<button type="button" class="guide-launcher" aria-haspopup="dialog" aria-controls="catalog-guide-dialog" aria-expanded="false">✦ Besoin d’un conseil ?</button><dialog id="catalog-guide-dialog" class="guide-dialog" aria-labelledby="guide-title"><button type="button" class="guide-close" aria-label="Fermer le guide">×</button><section class="character-guide" aria-labelledby="guide-title">
      <div><h1 id="guide-title">Choisir un personnage</h1></div>
      <div class="guide-options" aria-label="Envies de jeu">${Object.entries(roleLabels).map(([k,v])=>`<button type="button" class="chip" data-role="${k}" aria-pressed="false">${v}</button>`).join('')}<button type="button" class="chip" id="guide-easy" aria-pressed="false">Facile à prendre en main</button></div>
      <form id="guide-form"><label for="guide-message">Parlez au guide</label><div class="guide-compose"><input id="guide-message" maxlength="1000" placeholder="Je débute, je voudrais soigner mes alliés…" required><button class="button primary">Me conseiller</button></div></form>
      <p id="guide-mode" class="guide-note">Guide du catalogue · critères et extraits des fiches</p><div id="guide-answer" aria-live="polite"><p>Choisissez une envie ou décrivez votre style pour découvrir jusqu’à trois pistes.</p></div>
    </section></dialog><section aria-labelledby="catalog-title"><div class="catalog-heading"><h2 id="catalog-title">Explorez les personnages</h2><p>Nom, peuple, classe, capacité, totem ou histoire.</p></div>
      <div class="toolbar catalog-filters"><label>Rechercher<input id="search" type="search" placeholder="Ex. feu, épée, guérison…"></label><label>Classe<select id="class-filter"><option value="">Toutes les classes</option>${classes.map(([key,label])=>`<option value="${escape(key)}">${escape(label)}</option>`).join('')}</select></label><label>Complexité<select id="difficulty-filter"><option value="">Toutes</option><option value="2">Jusqu’à 2 / 5</option><option value="3">Jusqu’à 3 / 5</option><option value="4">Jusqu’à 4 / 5</option><option value="unknown">Non renseignée</option></select></label><label>Trier<select id="sort"><option value="relevance">Pertinence</option><option value="name">Nom A → Z</option><option value="easy">Complexité croissante</option><option value="difficulty">Complexité décroissante</option></select></label><button id="reset-search" type="button">Réinitialiser</button></div><div class="catalog-meta"><p class="count" id="count" role="status"></p><div class="view-switch" role="group" aria-label="Affichage"><button type="button" data-view="grid" aria-pressed="true">Grille</button><button type="button" data-view="panorama" aria-pressed="false">Panorama</button></div></div><div class="grid" id="grid"></div><section class="panorama" id="panorama" hidden aria-roledescription="carousel" aria-label="Panorama"></section></section>`;
    const $ = id => root.querySelector('#'+id);
    window.CardenveilGuideOverlay.mount(root);
    for (const [id,key] of [['search','q'],['class-filter','class'],['difficulty-filter','difficulty'],['sort','sort']]) if(params.has(key)) $(id).value=params.get(key);
    let view=params.get('vue')==='panorama'?'panorama':'grid', shown=[], panoId=params.get('perso')||'';
    const T={"view": "Affichage", "grid": "Grille", "pano": "Panorama", "prev": "Personnage précédent", "next": "Personnage suivant", "open": "Ouvrir la fiche", "edit": "Modifier dans la Forge", "totem": "Totem", "abilities": "Capacités", "by": "créé par", "strip": "Tous les personnages affichés", "keys": "← → pour parcourir", "empty": "Portrait non renseigné", "portrait": "Portrait de ", "stats": [["FOR", "force"], ["AGI", "agilite"], ["ESP", "esprit"], ["SOC", "social"]], "cx": "Complexité"};
    const statBox=c=>`<div class="pano-stats">${T.stats.map(([k,key])=>{const v=+c.stats?.[key]||0,mod=Math.floor((v-10)/2);return `<div data-stat="${key}"><small>${k}</small><strong>${v||'—'}</strong>${v?`<span>${mod>=0?'+':''}${mod}</span>`:''}</div>`;}).join('')}</div>`;
    const starLine=n=>n==null?'':`<span class="stars" aria-label="${T.cx} ${n}/5">${[1,2,3,4,5].map(i=>n>=i?'★':n>=i-.5?'½':'☆').join('')}</span>`;
    function panorama(){
      const box=$('panorama');
      if(!shown.length){box.innerHTML='';return;}
      let i=shown.findIndex(c=>c.id===panoId); if(i<0)i=0; const c=shown[i], m=c.catalog||{}; panoId=c.id;
      const name=plain(c.identity.nom), href=`/personnages/${encodeURIComponent(c.id)}/`, img=typeof c.portrait==='string'&&c.portrait;
      box.innerHTML=`<div class="pano-stage">
        <figure class="pano-figure">${img?`<img src="${escape(img)}" alt="${escape(T.portrait+name)}" decoding="async">`:`<span class="pano-empty">${T.empty}</span>`}
          <button type="button" class="pano-arrow pano-prev" aria-label="${T.prev}">‹</button><button type="button" class="pano-arrow pano-next" aria-label="${T.next}">›</button>
          <span class="pano-counter">${i+1} / ${shown.length}</span></figure>
        <div class="pano-info"><h2>${escape(name)}</h2>
          <p class="pano-race">${escape(plain(c.identity.race))}${m.creator?` · ${T.by} ${escape(plain(m.creator))}`:''} ${starLine(m.difficulty)}</p>
          ${[].concat(m.class||[]).length?`<div class="tag-row">${[].concat(m.class).map(x=>`<span class="chip">${escape(x)}</span>`).join('')}</div>`:''}
          ${statBox(c)}
          ${m.loreSummary?`<p>${escape(plain(m.loreSummary))}</p>`:''}${m.gameplaySummary?`<p>${escape(plain(m.gameplaySummary))}</p>`:''}
          ${c.totem?.nom?`<h3>${T.totem}</h3><div class="pano-item">${c.totem.image?`<img src="${escape(c.totem.image)}" alt="" loading="lazy">`:''}<span>${escape(plain(c.totem.nom))}</span></div>`:''}
          ${(c.capacities||[]).length?`<h3>${T.abilities}</h3><div class="pano-abilities">${c.capacities.map(a=>`<div class="pano-item">${a.image?`<img src="${escape(a.image)}" alt="" loading="lazy">`:''}<span>${escape(plain(a.name))}</span></div>`).join('')}</div>`:''}
          <div class="pano-actions"><a class="button primary" href="${href}">${T.open}</a><a class="button" href="/forge/#modifier=${encodeURIComponent(c.id)}">${T.edit}</a></div>
        </div></div>
        <div class="pano-strip" aria-label="${T.strip}">${shown.map((x,k)=>`<button type="button" data-index="${k}" aria-label="${escape(plain(x.identity.nom))}" aria-current="${k===i}">${typeof x.portrait==='string'&&x.portrait?`<img src="${escape(x.portrait)}" alt="" loading="lazy">`:''}</button>`).join('')}</div>
        <p class="pano-hint">${T.keys}</p>`;
      box.querySelector('.pano-prev').onclick=()=>go(-1); box.querySelector('.pano-next').onclick=()=>go(1);
      box.querySelectorAll('.pano-strip button').forEach(b=>b.onclick=()=>{panoId=shown[+b.dataset.index].id;panorama();remember();});
      const active=box.querySelector('.pano-strip [aria-current="true"]'), strip=box.querySelector('.pano-strip');
      if(active&&strip)strip.scrollLeft=active.offsetLeft-strip.clientWidth/2+active.clientWidth/2;
      for(const k of [i-1,i+1]){const n=shown[(k+shown.length)%shown.length];if(typeof n?.portrait==='string'&&n.portrait)new Image().src=n.portrait;}
    }
    function go(step){if(!shown.length)return;const i=Math.max(0,shown.findIndex(c=>c.id===panoId));panoId=shown[(i+step+shown.length)%shown.length].id;panorama();remember();}
    function remember(){const q=new URLSearchParams(location.search);if(view==='panorama'){q.set('vue','panorama');if(panoId)q.set('perso',panoId);}else{q.delete('vue');q.delete('perso');}history.replaceState({},'',location.pathname+(q.size?'?'+q:''));}
    function setView(next){view=next;root.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===view)));$('grid').hidden=view==='panorama';$('panorama').hidden=view!=='panorama';draw();}
    root.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>setView(b.dataset.view));
    document.addEventListener('keydown',e=>{if(view!=='panorama'||e.altKey||e.ctrlKey||e.metaKey||/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)||e.target.isContentEditable||document.querySelector('dialog[open]'))return;if(e.key==='ArrowLeft'){e.preventDefault();go(-1);}else if(e.key==='ArrowRight'){e.preventDefault();go(1);}});
    let touchX=null;$('panorama').addEventListener('touchstart',e=>{touchX=e.touches[0].clientX;},{passive:true});$('panorama').addEventListener('touchend',e=>{if(touchX==null)return;const d=e.changedTouches[0].clientX-touchX;touchX=null;if(Math.abs(d)>50&&e.target.closest('.pano-figure'))go(d<0?1:-1);});
    function draw() {
      const words=norm($('search').value).split(/\s+/).filter(Boolean), cl=$('class-filter').value, difficulty=$('difficulty-filter').value, sort=$('sort').value;
      const matches=rows.map(row=>({...row, score:words.reduce((n,w)=>n+row.fields.reduce((v,f)=>v+(includes(f.value,w)?f.weight:0),0),0)})).filter(row=> words.every(w=>row.fields.some(f=>includes(f.value,w))) && (!cl || [].concat(row.c.catalog?.classKeys||row.c.catalog?.class||[]).includes(cl)) && (!difficulty || (difficulty==='unknown'?row.c.catalog?.difficulty==null:row.c.catalog?.difficulty!=null && row.c.catalog.difficulty<=+difficulty)));
      matches.sort((a,b)=> (sort==='relevance'? b.score-a.score : sort==='easy'?(a.c.catalog?.difficulty??99)-(b.c.catalog?.difficulty??99):sort==='difficulty'?(b.c.catalog?.difficulty??-1)-(a.c.catalog?.difficulty??-1):0) || plain(a.c.identity.nom).localeCompare(plain(b.c.identity.nom),'fr'));
      $('count').textContent=`${matches.length} personnage${matches.length>1?'s':''} sur ${characters.length}`;
      $('grid').innerHTML=matches.map(row=>`<a class="character-link" href="/personnages/${encodeURIComponent(row.c.id)}/">${card(row.c)}${words.length?`<p class="match-reason">Trouvé dans : ${escape([...new Set(row.fields.filter(f=>words.some(w=>includes(f.value,w))).map(f=>f.label))].slice(0,3).join(', '))}</p>`:''}</a>`).join('') || '<div class="empty-state">Aucun personnage ne réunit ces critères. Retirez un filtre ou essayez un mot plus général.</div>';
      const q=new URLSearchParams(); for(const [id,key] of [['search','q'],['class-filter','class'],['difficulty-filter','difficulty'],['sort','sort']]) if($(id).value && $(id).value!=='relevance')q.set(key,$(id).value);
      shown=matches.map(row=>row.c);$('grid').hidden=view==='panorama';$('panorama').hidden=view!=='panorama';if(view==='panorama'){panorama();q.set('vue','panorama');if(panoId)q.set('perso',panoId);}
      history.replaceState({},'',location.pathname+(q.size?'?'+q:''));
    }
    for(const id of ['search','class-filter','difficulty-filter','sort']) $(id).addEventListener(id==='search'?'input':'change',draw);
    $('reset-search').onclick=()=>{for(const id of ['search','class-filter','difficulty-filter'])$(id).value='';$('sort').value='relevance';draw();$('search').focus();};
    let selected=[], excluded=[], easy=false, localAI=false, publicAI=false, humanToken='', widget=null;
    const aiReady = (async()=>{
      try {
        const response=await fetch('/api/recommendation-config',{signal:AbortSignal.timeout(8000)});
        const config=response.ok && response.headers.get('content-type')?.includes('application/json') ? await response.json() : null;
        if(config?.enabled && config.siteKey){
          publicAI=true;
          $('guide-mode').textContent='Gemini · jusqu’à 6 recommandations commentées. Votre phrase est envoyée à Google ; évitez les données personnelles.';
          $('guide-answer').textContent='Décrivez votre style, votre thème ou vos envies de jeu.';
          const container=document.createElement('div');container.id='guide-verification';$('guide-form').append(container);
          const script=document.createElement('script');script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';script.async=true;
          script.onload=()=>{widget=window.turnstile.render(container,{sitekey:config.siteKey,action:'recommend',
            callback:token=>{humanToken=token;},'expired-callback':()=>{humanToken='';},'error-callback':()=>{humanToken='';}});};
          script.onerror=()=>{$('guide-answer').textContent='La vérification anti-abus est bloquée. Autorisez Cloudflare Turnstile ou utilisez les filtres.';};
          document.head.append(script);
          return;
        }
      } catch {}
      try {
        const r=await fetch('/api/gm/config',{signal:AbortSignal.timeout(8000)}),c=r.ok?await r.json():null;
        localAI=c?.providers?.[0]?.id==='ollama';
        if(localAI){$('guide-mode').textContent='Qwen via Ollama local · jusqu’à 6 recommandations commentées';$('guide-answer').textContent='Décrivez votre envie : le modèle comparera les fiches et expliquera chaque proposition.';}
      } catch {}
    })();
    function recommend(note='') {
      excluded=excluded.filter(role=>!selected.includes(role));
      root.querySelectorAll('[data-role]').forEach(b=>{const on=selected.includes(b.dataset.role);b.classList.toggle('active',on);b.setAttribute('aria-pressed',on);});
      $('guide-easy').classList.toggle('active',easy);$('guide-easy').setAttribute('aria-pressed',easy);
      if(!selected.length&&!easy){$('guide-answer').innerHTML=`<p>${escape(note || 'Quel rôle vous attire : soigner, protéger, contrôler, invoquer, vous dissimuler ou jouer à distance ?')}</p>`;return;}
      const candidates=rows.map(row=>({...row, proofs:selected.map(role=>({role,source:evidence(row,role)}))})).filter(row=>(!easy || row.c.catalog?.difficulty!=null&&row.c.catalog.difficulty<=2) && row.proofs.every(p=>p.source) && excluded.every(role=>!evidence(row,role)));
      candidates.sort((a,b)=>(a.c.catalog?.difficulty??99)-(b.c.catalog?.difficulty??99));
      $('guide-answer').innerHTML=`<p>${escape(note)} ${excluded.length?'Exclusions : '+escape(excluded.map(r=>roleLabels[r]).join(', '))+'. ':''}${candidates.length?`${candidates.length} fiches contiennent des indices pour ces critères. Voici ${Math.min(3,candidates.length)} pistes à comparer ; cela ne garantit pas leur efficacité en partie.`:'Je ne sais pas vous proposer de personnage réunissant ces critères à partir des fiches disponibles. Essayez de retirer une envie.'}</p><div class="guide-results">${candidates.slice(0,3).map(row=>`<article>${portrait(row.c)}<h3><a href="/personnages/${encodeURIComponent(row.c.id)}/">${escape(plain(row.c.identity.nom))} ↗</a></h3><p>Complexité : ${row.c.catalog?.difficulty??'non renseignée'}${row.c.catalog?.difficulty!=null?' / 5':''}</p>${row.proofs.map(p=>`<p><strong>${roleLabels[p.role]}</strong> · ${escape(p.source.label)}</p><blockquote>${escape(p.source.value)}</blockquote>`).join('') || `<blockquote>${escape(plain(row.c.catalog?.gameplaySummary||'Style de jeu non renseigné.'))}</blockquote>`}<a class="button" href="/personnages/${encodeURIComponent(row.c.id)}/">Lire la fiche source</a></article>`).join('')}</div>`;
    }
    root.querySelectorAll('[data-role]').forEach(b=>b.onclick=()=>{selected=selected.includes(b.dataset.role)?selected.filter(x=>x!==b.dataset.role):[...selected,b.dataset.role];recommend();});
    $('guide-easy').onclick=()=>{easy=!easy;recommend();};
    $('guide-form').onsubmit=async e=>{
      e.preventDefault(); const message=$('guide-message').value.trim(); if(!message)return;
      const button=e.submitter || $('guide-form').querySelector('button');button.disabled=true;$('guide-answer').textContent='Je cherche dans les fiches…';
      try {
        await aiReady;
        if(localAI || publicAI){
          if(publicAI && !humanToken)throw Error('Attendez la validation anti-abus ci-dessus puis réessayez.');
          const response = await fetch(publicAI?'/api/recommendations':'/api/gm/character-recommendations', {
            method:'POST', headers:{'Content-Type':'application/json','Accept-Language':document.documentElement.lang,'X-Cardenveil-Client':publicAI?'catalogue':'gm'},
            body:JSON.stringify(publicAI?{message,token:humanToken,language:document.documentElement.lang}:{message,language:document.documentElement.lang}),signal:AbortSignal.timeout(70000)
          });
          if(!response.ok){const error=await response.json().catch(()=>null);throw Error(error?.detail || 'Le modèle ne peut pas répondre pour le moment. Réessayez ou utilisez les filtres.');}
          const result = await response.json();
          if(result.retrieval)$('guide-mode').textContent=result.retrieval.mode==='structured-identity'?'Recherche exacte dans l’identité des fiches · aucun appel Gemini':`Recherche sur tous les champs, statistiques prioritaires · ${result.retrieval.mode.includes('embeddings')?'recherche par embeddings':'recherche par mots-clés (embeddings indisponibles)'} · phrase transmise à Google`;
          const matches = (result.matches || []).slice(0,6).map(match => ({
            ...match, row: rows.find(row => row.c.id === match.character_id)
          })).filter(match => match.row);
          $('guide-answer').innerHTML = `<p>${escape(result.explanation)}</p><div class="guide-results">${matches.map(match=>`<article>${portrait(match.row.c)}<h3><a href="/personnages/${encodeURIComponent(match.character_id)}/">${escape(plain(match.row.c.identity.nom))}</a></h3><p>Complexité : ${escape(match.row.c.catalog?.difficulty ?? 'non renseignée')} / 5</p>${match.stats?`<p>FOR ${escape(match.stats.force)} · AGI ${escape(match.stats.agilite)} · ESP ${escape(match.stats.esprit)} · SOC ${escape(match.stats.social)}</p><p>Profil statistique : ${escape(match.profile)} (indicatif)</p>`:''}<p>${escape(match.comment)}</p><blockquote>${escape(match.evidence)}</blockquote><a class="button" href="/personnages/${encodeURIComponent(match.character_id)}/">Lire la fiche source</a></article>`).join('')}</div>${matches.length?'':'<p>Aucune fiche suffisamment proche de cette demande.</p>'}`;
          return;
        }
        {
          const value=norm(message);
          if(/\b(sans|pas|sauf|eviter|ni)\b/.test(value)){ $('guide-answer').textContent='Pour respecter vos exclusions, choisissez directement les critères ci-dessus. Le guide du catalogue ne sait pas interpréter cette phrase avec assez de certitude.';return; }
          selected=Object.keys(roles).filter(k=>roles[k].some(w=>value.includes(w))||value.includes(k));easy=/debut|facile|simple/.test(value);
          recommend('Recherche guidée par mots-clés. Ajustez les critères ci-dessus pour préciser votre demande.');
        }
      } catch(err){$('guide-answer').textContent=err.name==='TimeoutError'?'Le modèle met trop de temps à répondre. Réessayez plus tard.':err.message;} finally {button.disabled=false;if(publicAI && widget!==null){humanToken='';window.turnstile.reset(widget);}}
    };
    root.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===view)));
    draw();
  }};
})();
