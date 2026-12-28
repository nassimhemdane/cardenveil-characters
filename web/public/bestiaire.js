/* Bestiaire : catalogue filtrable, portraits de secours et panier de rencontre vers Initiative.
   Aucune requête réseau : les données sont embarquées dans la page au build. Les créatures de la
   Forge de ce navigateur (IndexedDB) s'y ajoutent, avec l'identifiant « forge:<enregistrement> ». */
(() => {
  const STORAGE = 'cardenveil.bestiaire.rencontre';
  const norm = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/œ/g, 'oe');
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const signed = n => (n >= 0 ? '+' : '') + n;
  const modifier = v => Math.floor((v - 10) / 2);
  const dataNode = document.querySelector('#bestiaire-data');
  const data = dataNode ? JSON.parse(dataNode.textContent) : [];
  const catalogue = Array.isArray(data) ? data : [data];
  const byId = new Map(catalogue.map(c => [c.id, c]));

  /* --- Vérification MJ : liste explicite (build) + cases cochées localement ------------- */
  const VERIFIED = 'cardenveil.bestiaire.verifiees';
  const checked = () => { try { return new Set(JSON.parse(localStorage.getItem(VERIFIED) || '[]')); } catch { return new Set(); } };
  const isVerified = id => !!byId.get(id)?.verified || checked().has(id);
  document.addEventListener('change', event => {
    const box = event.target.closest('[data-verify]');
    if (!box) return;
    const set = checked();
    box.checked ? set.add(box.dataset.verify) : set.delete(box.dataset.verify);
    localStorage.setItem(VERIFIED, JSON.stringify([...set]));
    document.dispatchEvent(new Event('bestiaire:verified'));
  });
  document.querySelectorAll('[data-verify]').forEach(box => { if (isVerified(box.dataset.verify)) box.checked = true; });

  /* --- Panier de rencontre ------------------------------------------------------------- */
  function load() { try { return JSON.parse(localStorage.getItem(STORAGE) || '{}'); } catch { return {}; } }
  function save(cart) { localStorage.setItem(STORAGE, JSON.stringify(cart)); render(cart); }
  function change(id, name, delta) {
    const cart = load();
    const entry = cart[id] || {count: 0, nom: name || byId.get(id)?.nom || id};
    entry.count = Math.max(0, entry.count + delta);
    if (entry.count) cart[id] = entry; else delete cart[id];
    save(cart);
    if (delta > 0) toast(`${entry.nom} ajouté à la rencontre (${entry.count}).`);
  }
  function initiativeUrl(cart) {
    const part = (id, e) => e.count > 1 ? `${id}:${e.count}` : id;
    const entries = Object.entries(cart);
    const pnj = entries.filter(([id]) => !id.startsWith(FORGE)).map(([id, e]) => part(id, e));
    const forge = entries.filter(([id]) => id.startsWith(FORGE)).map(([id, e]) => part(id.slice(FORGE.length), e));
    const q = [pnj.length && `pnj=${encodeURIComponent(pnj.join(','))}`, forge.length && `forge=${encodeURIComponent(forge.join(','))}`].filter(Boolean);
    return q.length ? `/initiative/?${q.join('&')}` : '/initiative/';
  }
  let bar;
  function render(cart) {
    const entries = Object.entries(cart);
    if (!bar) {
      bar = document.createElement('aside');
      bar.className = 'encounter-bar is-empty';
      bar.setAttribute('aria-label', 'Rencontre en préparation');
      document.body.append(bar);
    }
    document.querySelectorAll('[data-add]').forEach(b => b.dataset.count = cart[b.dataset.add]?.count || 0);
    const total = entries.reduce((n, [, e]) => n + e.count, 0);
    const pv = entries.reduce((n, [id, e]) => n + (byId.get(id)?.pvMax || 0) * e.count, 0);
    const pj = entries.reduce((n, [id, e]) => n + (byId.get(id)?.equivalentPj || 0) * e.count, 0);
    bar.classList.toggle('is-empty', !entries.length);
    bar.innerHTML = `<h2>Rencontre<strong>${total} créature${total > 1 ? 's' : ''}</strong>${pv ? `<span class="encounter-summary">${pv} PV cumulés${pj ? ` · ≈ ${Math.round(pj * 10) / 10} PJ équivalents` : ''}</span>` : ''}</h2>
      <ul class="encounter-list">${entries.map(([id, e]) => `<li><a href="${esc(byId.get(id)?.pageUrl || `/bestiaire/${id}/`)}">${esc(e.nom)}</a><button type="button" data-less="${esc(id)}" aria-label="Retirer un ${esc(e.nom)}">−</button><output>${e.count}</output><button type="button" data-more="${esc(id)}" aria-label="Ajouter un ${esc(e.nom)}">+</button></li>`).join('')}</ul>
      <div class="encounter-actions"><button type="button" class="button" data-clear>Vider</button><a class="button primary" href="${initiativeUrl(cart)}">Ouvrir dans Initiative</a></div>`;
    bar.querySelectorAll('[data-less]').forEach(b => b.onclick = () => change(b.dataset.less, null, -1));
    bar.querySelectorAll('[data-more]').forEach(b => b.onclick = () => change(b.dataset.more, null, 1));
    bar.querySelector('[data-clear]').onclick = () => save({});
  }
  let toastNode, toastTimer;
  function toast(message) {
    if (!toastNode) { toastNode = document.createElement('div'); toastNode.className = 'bestiaire-toast'; toastNode.setAttribute('role', 'status'); document.body.append(toastNode); }
    toastNode.textContent = message; toastNode.classList.add('is-visible');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => toastNode.classList.remove('is-visible'), 1800);
  }
  document.addEventListener('click', event => {
    const button = event.target.closest('[data-add]');
    if (button) { event.preventDefault(); change(button.dataset.add, button.dataset.name, 1); }
  });
  window.addEventListener('storage', event => { if (event.key === STORAGE) render(load()); });

  /* --- Portraits distants : bascule vers la silhouette locale en cas d'échec ------------- */
  function watchPortraits(root = document) {
    root.querySelectorAll('img[data-portrait]').forEach(img => {
      const fail = () => img.classList.add('is-broken');
      if (img.complete && img.naturalWidth === 0) fail();
      img.addEventListener('error', fail, {once: true});
    });
  }

  /* --- Catalogue ------------------------------------------------------------------------- */
  function card(c) {
    const stats = ['force', 'agilite', 'esprit', 'social'];
    const labels = {force: 'FOR', agilite: 'AGI', esprit: 'ESP', social: 'SOC'};
    const portrait = c.portrait
      ? `<img class="portrait" src="${esc(c.portrait)}" alt="Illustration de ${esc(c.nom)}" loading="lazy" decoding="async" referrerpolicy="no-referrer" data-portrait>`
      : '';
    const fallback = `<div class="portrait empty bestiaire-fallback"><span>${esc(c.nom[0].toUpperCase())}</span><small>${esc(c.typeCreature)}</small></div>`;

    const fixed = !!c.verified, on = isVerified(c.id);
    const verify = c.forge ? '<span class="chip chip-forge card-verify" title="Créature de votre Forge (ce navigateur)">Ma Forge</span>' : `<label class="verified-toggle card-verify${on ? ' is-on' : ''}" title="${fixed ? 'Vérifiée (liste MJ)' : 'Cocher quand la fiche est vérifiée'}"><input type="checkbox" data-verify="${esc(c.id)}"${on ? ' checked' : ''}${fixed ? ' disabled' : ''}> Vérifiée</label>`;
    return `<div class="bestiaire-item">${verify}<button type="button" class="bestiaire-add" data-add="${esc(c.id)}" data-name="${esc(c.nom)}" data-count="0" aria-label="Ajouter ${esc(c.nom)} à la rencontre" title="Ajouter à la rencontre">+</button>
      <a class="character-link" href="${esc(c.pageUrl)}"><article class="card">${portrait}${fallback}<div class="card-body">
      <div class="card-title"><div><h3>${esc(c.nom)}</h3><div class="identity">${esc(c.taille || '')} · ${esc(c.typeCreature)}</div></div></div>
      <div class="tag-row"><span class="chip rank-${c.tier}">${esc(c.rangLabel)}</span><span class="chip">Niveau ${c.niveau}</span>${c.aventure ? `<span class="chip chip-adventure">${esc(c.aventure)}</span>` : ''}</div>
      ${c.resume ? `<p class="card-resume">${esc(c.resume)}</p>` : ''}
      <div class="card-meta"><span><strong>${c.pvMax}</strong> PV</span><span>Armure <strong>${c.armure}</strong></span><span>Init. <strong>${signed(c.initiative)}</strong></span><span>A/BA/R <strong>${c.ressources.actions}/${c.ressources.bonusActions}/${c.ressources.reactions}</strong></span>${c.ruptures ? `<span>Ruptures <strong>${c.ruptures}</strong></span>` : ''}</div>
      <div class="capacity-codes">${c.capacites.map(a => {
        const label = [a.name, a.category, a.price ? 'Coût ' + a.price : 'Gratuit'].filter(Boolean).join(' · ');
        return `<span class="npc-mark ${a.code[0]==='R'?'code-r':a.code[0]==='N'?'code-n':'code-at'}" title="${esc(label)}"><img loading="lazy" src="${esc(a.icon)}" alt="${esc(label)}">${a.price ? `<b>${esc(a.price)}</b>` : ''}</span>`;
      }).join('')}</div>
      <div class="card-stats">${stats.map(k => `<div data-stat="${k}"><small>${labels[k]}</small><strong>${c.stats[k]}</strong><span>${signed(modifier(c.stats[k]))}</span></div>`).join('')}</div>
      </div></article></a></div>`;
  }
  function mountCatalogue() {
    const grid = document.querySelector('#grid');
    if (!grid || !catalogue.length || document.body.classList.contains('bestiaire-detail')) return;
    const $ = id => document.querySelector('#' + id);
    const params = new URLSearchParams(location.search);
    const activeRanks = new Set((params.get('rang') || '').split(',').filter(Boolean));
    if (params.has('q')) $('search').value = params.get('q');
    if (params.has('type')) $('type-filter').value = params.get('type');
    if (params.has('tri')) $('sort').value = params.get('tri');
    const rankButtons = [...document.querySelectorAll('[data-rank]')];
    const sourceFilter = document.createElement('select');
    sourceFilter.setAttribute('aria-label','Collection');
    sourceFilter.innerHTML='<option value="">Tout le catalogue</option><option value="forge">Ma Forge</option><option value="ng">Cardenveil NG</option><option value="solo">NG · Créatures autonomes</option><option value="parts">NG · Modules de rencontre</option>';
    sourceFilter.value=params.get('collection')||'';
    document.querySelector('.rank-filters').prepend(sourceFilter);
    sourceFilter.onchange=draw;
    function selectedSource(c){
      const ng=c.nomSource?.startsWith('Cardenveil NG');
      const part=ng&&c.nomSource.includes('Composant');
      return {ng:ng,solo:ng&&!part,parts:part,forge:!!c.forge}[sourceFilter.value]??!part;
    }
    let onlyVerified = params.get('verifiees') === '1';
    const verifiedChip = document.createElement('button');
    verifiedChip.type = 'button'; verifiedChip.className = 'chip chip-verified'; verifiedChip.textContent = '✓ Vérifiées uniquement';
    document.querySelector('.rank-filters')?.append(verifiedChip);
    verifiedChip.onclick = () => { onlyVerified = !onlyVerified; draw(); };
    document.addEventListener('bestiaire:verified', () => onlyVerified && draw());
    const haystack = c => norm([c.nom, c.ancienNom || '', c.nomSource, c.typeCreature, c.rangLabel, c.taille, c.aventure || '', ...c.capacites.map(a => `${a.code} ${a.name}`)].join(' '));
    function draw() {
      const words = norm($('search').value).split(/\s+/).filter(Boolean);
      const type = $('type-filter').value, sort = $('sort').value;
      rankButtons.forEach(b => { const on = activeRanks.has(b.dataset.rank); b.classList.toggle('active', on); b.setAttribute('aria-pressed', on); });
      const list = catalogue.filter(c => selectedSource(c) && words.every(w => haystack(c).includes(w)) && (!type || c.typeCreature === type) && (!activeRanks.size || activeRanks.has(String(c.tier))) && (!onlyVerified || isVerified(c.id)));
      verifiedChip.classList.toggle('active', onlyVerified); verifiedChip.setAttribute('aria-pressed', onlyVerified);
      list.sort((a, b) => sort === 'name' ? a.nom.localeCompare(b.nom, 'fr') : sort === 'level' ? b.niveau - a.niveau || a.nom.localeCompare(b.nom, 'fr') : sort === 'hp' ? b.pvMax - a.pvMax : a.tier - b.tier || a.niveau - b.niveau || a.nom.localeCompare(b.nom, 'fr'));
      $('count').textContent = `${list.length} créature${list.length > 1 ? 's' : ''} sur ${catalogue.filter(c => sourceFilter.value === 'parts' || !c.nomSource?.includes('Composant')).length}`;
      grid.innerHTML = list.map(card).join('') || '<div class="empty-state">Aucune créature ne réunit ces critères. Retirez un filtre ou essayez un autre mot.</div>';
      watchPortraits(grid);
      render(load());
      const q = new URLSearchParams();
      if ($('search').value) q.set('q', $('search').value);
      if (sourceFilter.value) q.set('collection',sourceFilter.value);
      if (type) q.set('type', type);
      if (sort !== 'rank') q.set('tri', sort);
      if (activeRanks.size) q.set('rang', [...activeRanks].join(','));
      if (onlyVerified) q.set('verifiees', '1');
      history.replaceState({}, '', location.pathname + (q.size ? '?' + q : ''));
    }
    $('search').addEventListener('input', draw);
    $('type-filter').addEventListener('change', draw);
    $('sort').addEventListener('change', draw);
    rankButtons.forEach(b => b.onclick = () => { activeRanks.has(b.dataset.rank) ? activeRanks.delete(b.dataset.rank) : activeRanks.add(b.dataset.rank); draw(); });
    $('reset-search').onclick = () => { sourceFilter.value=''; onlyVerified=false; $('search').value = ''; $('type-filter').value = ''; $('sort').value = 'rank'; activeRanks.clear(); draw(); $('search').focus(); };
    redraw = draw;
    draw();
  }

  /* --- Créatures de la Forge (même navigateur) ----------------------------------------- */
  const FORGE = 'forge:';
  let redraw = () => {};
  const TIERS = {1: 'Sbire', 2: 'Mineur', 3: 'Commun', 4: 'Majeur', 5: 'Boss', 6: 'Calamité'};
  const SIZES = {TP: 'Très petite', P: 'Petite', M: 'Moyenne', G: 'Grande', TG: 'Très grande', Gig: 'Gigantesque'};
  const CODE_ICON = code => code?.[0] === 'R' ? '/pictos/gi/lorc--charged-arrow.svg' : code?.[0] === 'N' ? '/pictos/gi/lorc--claw-slashes.svg' : '/pictos/gi/lorc--bloody-sword.svg';
  const num = v => Number.isFinite(Number(v)) && v !== '' && v !== null ? Number(v) : 0;
  function forgeRecords() {
    return new Promise(resolve => {
      if (!window.indexedDB) return resolve([]);
      const request = indexedDB.open('cardenveil-forge-v1', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('characters', {keyPath: 'id'});
      request.onerror = () => resolve([]);
      request.onsuccess = () => {
        const db = request.result;
        try {
          const all = db.transaction('characters', 'readonly').objectStore('characters').getAll();
          all.onsuccess = () => { db.close(); resolve(all.result || []); };
          all.onerror = () => { db.close(); resolve([]); };
        } catch { db.close(); resolve([]); }
      };
    });
  }
  // Les copies des PNJ du site n'apparaissent que si elles ont été modifiées dans la Forge.
  const own = r => r?.kind === 'creature' && r.sheet && (r.origin?.type !== 'site' || (r.updatedAt && r.createdAt && r.updatedAt > r.createdAt));
  function forgeEntry(r) {
    const n = r.sheet, id = n.identity || {}, tier = num(id.tier);
    return {
      id: FORGE + r.id, forge: true, nom: String(id.nom || '').trim() || 'Créature sans nom', tier, rangLabel: TIERS[tier] || 'Sans tier',
      niveau: num(id.niveau), typeCreature: id.typeCreature || 'Créature', taille: SIZES[id.taille] || id.taille || '', nomSource: 'Ma Forge',
      stats: {force: num(n.stats?.force), agilite: num(n.stats?.agilite), esprit: num(n.stats?.esprit), social: num(n.stats?.social)},
      pvMax: num(n.derived?.pvMax), armure: num(n.defense?.armure), initiative: num(n.derived?.initiative), equivalentPj: num(n.abstract?.equivalentPj),
      ressources: {actions: num(n.resources?.actions), bonusActions: num(n.resources?.bonusActions), reactions: num(n.resources?.reactions)},
      ruptures: num(n.legendaryBreaks?.nombre), portrait: typeof n.portrait === 'string' ? n.portrait : '',
      capacites: (n.capacities || []).map(a => ({code: a.code || '—', name: a.name || '', icon: a.image || CODE_ICON(a.code), category: a.categorie || '', price: num(a.cost?.total)})),
      pageUrl: `/forge/#/c/${encodeURIComponent(r.id)}`, aventure: r.status === 'validated' ? '' : 'Brouillon',
    };
  }
  async function mountForge() {
    const entries = (await forgeRecords()).filter(own).map(forgeEntry);
    if (!entries.length) return;
    for (const entry of entries) { catalogue.push(entry); byId.set(entry.id, entry); }
    redraw();
    render(load());
  }

  mountCatalogue();
  mountForge();
  watchPortraits();
  render(load());
  window.CardenveilBestiaire = {catalogue, load, change, initiativeUrl};
})();
