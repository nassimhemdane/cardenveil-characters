// Phone mode, on the built site: npm run build && npm run test:phone-browser
// PHONE_SHOTS=<folder> also saves one screenshot per screen.
import {createServer} from 'node:http';
import {readFileSync,existsSync,mkdtempSync,createReadStream,mkdirSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const publicRoot=fileURLToPath(new URL('../../public/',import.meta.url));
const browser=process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const shots=process.env.PHONE_SHOTS;if(shots)mkdirSync(shots,{recursive:true});
const server=createServer((req,res)=>{
  const name=path.resolve(publicRoot,'.'+decodeURIComponent(req.url.split('?')[0]));
  const relative=path.relative(publicRoot,name);if(relative.startsWith('..')||path.isAbsolute(relative)){res.writeHead(403).end();return;}
  const target=path.extname(name)?name:path.join(name,'index.html');
  if(!existsSync(target)){res.writeHead(404).end();return;}
  const types={'.svg':'image/svg+xml','.js':'application/javascript','.css':'text/css','.html':'text/html; charset=utf-8','.json':'application/json','.webp':'image/webp','.png':'image/png'};
  res.writeHead(200,{'Content-Type':types[path.extname(target)]||'application/octet-stream'});createReadStream(target).pipe(res);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin=`http://127.0.0.1:${server.address().port}`;
const profile=mkdtempSync(path.join(tmpdir(),'cardenveil-phone-'));
const child=spawn(browser,['--headless','--disable-background-timer-throttling','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-first-run','--remote-debugging-port=0',`--user-data-dir=${profile}`,'about:blank'],{stdio:'ignore',windowsHide:true});
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const check=(ok,label)=>{if(!ok)throw Error(label);};
const layoutIssues=[]; // reported together at the end
let ws;
try{
  const active=path.join(profile,'DevToolsActivePort');
  for(let i=0;i<100&&!existsSync(active);i++)await delay(100);
  const targets=await fetch(`http://127.0.0.1:${readFileSync(active,'utf8').split('\n')[0]}/json/list`).then(r=>r.json());
  ws=new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl);
  await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});
  let id=0;const waiting=new Map(),errors=[];
  ws.onmessage=({data})=>{const m=JSON.parse(data);if(m.id){const p=waiting.get(m.id);waiting.delete(m.id);m.error?p.reject(Error(m.error.message)):p.resolve(m.result);}else if(m.method==='Runtime.consoleAPICalled'&&m.params.type==='error')errors.push(m.params.args.map(a=>a.description||a.value).join(' '));else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);else if(m.method==='Page.javascriptDialogOpening'){errors.push('Unexpected native dialog: '+m.params.message);send('Page.handleJavaScriptDialog',{accept:true});}};
  function send(method,params={}){return new Promise((resolve,reject)=>{const current=++id;waiting.set(current,{resolve,reject});ws.send(JSON.stringify({id:current,method,params}));});}
  async function evaluate(expression){const r=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error((r.exceptionDetails.exception?.description||r.exceptionDetails.text)+'\n'+errors.join('\n'));return r.result.value;}
  async function until(expression,label,tries=150){for(let i=0;i<tries;i++){if(await evaluate(expression))return;await delay(100);}if(shots)await shot('timeout');throw Error('Timeout: '+label+'\n'+errors.join('\n')+'\n'+await evaluate(`document.body.innerText.slice(0,600)`));}
  async function size(width,height,mobile=true){await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:mobile?2:1,mobile});await send('Emulation.setTouchEmulationEnabled',{enabled:mobile,maxTouchPoints:mobile?5:1});await delay(250);}
  async function shot(name){if(!shots)return;const r=await send('Page.captureScreenshot',{format:'png'});writeFileSync(path.join(shots,name+'.png'),Buffer.from(r.data,'base64'));}
  // Real taps: the point must hit the element, so covered or off-screen buttons fail.
  const finder=text=>`[...document.querySelectorAll('button,summary')].find(b=>b.offsetParent!==null&&(b.getAttribute('aria-label')===${JSON.stringify(text)}||b.innerText.trim().replace(/\\s+/g,' ').startsWith(${JSON.stringify(text)})))`;
  async function tapNode(node,label){
    const p=await evaluate(`(()=>{const el=${node};if(!el)return null;el.scrollIntoView({block:'nearest'});const r=el.getBoundingClientRect(),x=r.left+Math.min(r.width/2,18),y=r.top+r.height/2,hit=document.elementFromPoint(x,y);return{x,y,ok:el.contains(hit),hit:hit?.className,disabled:el.disabled}})()`);
    check(p,'Missing '+label);check(p.ok,label+' is covered by '+p.hit);check(!p.disabled,label+' is disabled');
    await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:p.x,y:p.y}]});await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await delay(180);
  }
  const tap=text=>tapNode(finder(text),text);
  const tab=text=>tapNode(`[...document.querySelectorAll('.phone-nav button')].find(b=>b.innerText.trim()===${JSON.stringify(text)})`,'tab '+text);
  // No sideways scroll, no text under 11px, no target under 36px in the phone's own screens.
  async function layout(name){
    const bad=await evaluate(`(()=>{const out=[],root=document.querySelector('.phone-shell');for(const el of root.querySelectorAll('.phone-main,.phone-scroll:not([hidden])'))if(el.scrollWidth>el.clientWidth+1)out.push('overflow '+el.className+' '+el.scrollWidth+'>'+el.clientWidth);for(const el of root.querySelectorAll('button,small,span,p,strong')){if(el.closest('.sheet-frame')||el.offsetParent===null)continue;const r=el.getBoundingClientRect();if(!r.width)continue;if(el.innerText?.trim()&&parseFloat(getComputedStyle(el).fontSize)<11)out.push('small text '+el.innerText.slice(0,20));if(el.tagName==='BUTTON'&&(r.height<36||r.width<36))out.push('small target '+el.innerText.slice(0,20));if(el.tagName==='BUTTON'&&(r.left<-1||r.right>innerWidth+1))out.push('off screen '+el.innerText.slice(0,20));if(el.tagName==='BUTTON'&&!el.closest('.phone-dice')&&el.scrollWidth>el.clientWidth+2)out.push('clipped '+el.innerText.slice(0,20));}return out})()`);
    if(bad.length)layoutIssues.push(name+': '+bad.slice(0,8).join(' | '));await shot(name);
  }
  const goBack=async()=>{await evaluate('history.back()');await delay(300);};
  const cards=`document.querySelectorAll('.phone-hand-card').length`;
  const rolled=async label=>{await until(`document.querySelector('.dice-overlay-header')?.innerText.includes('Résultat')`,label,300);};
  const closeDice=async()=>{await tap('Fermer les dés');};

  await send('Runtime.enable');await send('Page.enable');
  // Headless Chrome never grants fullscreen: simulate it, but still require a real tap as browsers do.
  await send('Page.addScriptToEvaluateOnNewDocument',{source:`(()=>{let current=null;const set=v=>{current=v;document.dispatchEvent(new Event('fullscreenchange'));};Object.defineProperty(document,'fullscreenEnabled',{get:()=>true});Object.defineProperty(document,'fullscreenElement',{get:()=>current});Element.prototype.requestFullscreen=async function(){if(!navigator.userActivation.isActive)throw new TypeError('No user gesture');set(this);};document.exitFullscreen=async()=>set(null);})()`});
  // Desktop, even in a narrow window: no trace of the phone mode.
  await size(420,800,false);await send('Page.navigate',{url:origin+'/atelier/'});
  await until(`!!document.querySelector('.hand-toggle')`,'desktop mount');
  check(await evaluate(`!document.querySelector('.phone-launch,.phone-shell')`),'Phone mode leaked on desktop');
  // Tablet: regular Atelier too.
  await size(820,1180);check(await evaluate(`!document.querySelector('.phone-launch,.phone-shell')`),'Phone mode leaked on tablet');

  await size(390,844);await until(`!!document.querySelector('.phone-launch')`,'launch button');await shot('01-entree');
  await tap('Passer en mode téléphone');await until(`!!document.querySelector('.phone-shell')`,'phone shell');
  check(await evaluate(`!document.querySelector('.sandbox,.hand-dock,.edge-tools')`),'Desktop Atelier still displayed');
  await until(`!!document.fullscreenElement`,'fullscreen',30);
  await layout('02-menu-vide');await tap('Choisir dans le catalogue');await until(`document.querySelectorAll('.phone-catalogue img').length>10`,'catalogue');await delay(500);await layout('02-catalogue');
  check(await evaluate(`[...document.querySelectorAll('.phone-catalogue img')].every(i=>i.src.endsWith('.webp'))&&document.querySelector('.phone-catalogue img').naturalWidth===132`),'Catalogue should use thumbnails');
  // Back closes the panel, not the page.
  await goBack();check(await evaluate(`!!document.querySelector('.phone-shell')&&!document.querySelector('.phone-bottom-sheet')`),'Back did not close the panel');

  // File import (iOS/Android picker): refused file, then a real sheet.
  const file=(name,body)=>evaluate(`(()=>{const el=document.querySelector('.phone-file'),dt=new DataTransfer();dt.items.add(new File([${JSON.stringify(body)}],${JSON.stringify(name)}));el.files=dt.files;el.dispatchEvent(new Event('change',{bubbles:true}));})()`);
  await file('photo.json','pas du json');await until(`document.querySelector('[role=alert]')?.innerText.includes('pas une fiche')`,'invalid import message');await tap('Fermer le message');
  const catalogue=JSON.parse(readFileSync(path.join(publicRoot,'data/characters.json'),'utf8'));
  const sample=catalogue.find(c=>c.capacities?.length&&!/half/i.test(c.identity.race)),armed={...sample,weapons:[{nom:'Rapière',de:'1d8',equipped:true,hand:'main',proprietes:'Finesse',bonus:1},{nom:'Dague',de:'1d4',equipped:true,hand:'off',proprietes:'Légère'}]};
  await file('perso.rpsheet.json',JSON.stringify({...armed,identity:{...armed.identity,nom:'Import Téléphone'}}));
  await until(`document.querySelector('.phone-name strong').innerText==='Import Téléphone'`,'file import');
  await until(cards+`===0&&!!document.querySelector('.phone-draw')`,'back to the hand');
  const pv=await evaluate(`document.querySelector('.phone-pv strong').innerText`);check(Number(pv)>0,'Imported character starts at 0 HP');

  // Cards: draw, select, move, block, discard.
  await tap('Piocher');await tap('Piocher');check(await evaluate(cards)===2,'Two cards expected');
  const optional=text=>tap(text).catch(e=>{if(!/disabled/.test(e.message))throw e;}); // depends on the character's reserve
  await tapNode(`document.querySelector('.phone-tokens button:nth-child(3)')`,'spirit tokens');await layout('03-jeton-esprit');await optional('Réserve : augmenter');await optional('Ajouter un emplacement');
  if(await evaluate(`!!document.querySelector('.phone-bottom-sheet')`))await tap('Fermer');
  while(await evaluate(`!document.querySelector('.phone-draw').disabled`))await tapNode(`document.querySelector('.phone-draw')`,'draw');
  await tapNode(`document.querySelector('.phone-hand-card')`,'first card');await delay(200);await layout('04-main');
  const order=()=>evaluate(`[...document.querySelectorAll('.phone-hand-card')].map(c=>c.dataset.cardId)`);
  const before=await order();await tap('Déplacer à droite');const after=await order();check(before[0]===after[1],'Card was not moved');
  await tap('Bloquer');check(await evaluate(`!!document.querySelector('.phone-veil')`),'Card not blocked');await tap('Débloquer');
  const count=await evaluate(cards);await tap('Défausser');check(await evaluate(cards)===count-1,'Card not discarded');
  await shot('04-annuler');await tap('Annuler');check(await evaluate(cards)===count,'Discard not undone');await tapNode(`document.querySelector('.phone-hand-card')`,'card');if(await evaluate(`!document.querySelector('.phone-hand-card.is-active')`))await tapNode(`document.querySelector('.phone-hand-card')`,'card');await tap('Défausser');

  // Health: quick taps are all kept.
  await tapNode(`document.querySelector('.phone-pv')`,'HP');await layout('05-pv');
  await evaluate(`for(let i=0;i<3;i++)document.querySelector('.phone-hurt').click()`);await until(`document.querySelector('.phone-pv strong').innerText===String(${Number(pv)-15})`,'three quick hits');
  await tap('Remettre au maximum');await until(`document.querySelector('.phone-pv strong').innerText===${JSON.stringify(pv)}`,'full health');await tap('Fermer');
  await tap('Repos');await layout('06-repos');await tap('Confirmer le repos court');await until(`!document.querySelector('.phone-bottom-sheet')`,'rest');

  // Dice.
  await tab('Dés');await layout('07-des');await tap('Ajouter 1d20');await tap('Ajouter 1d6');await tap('Ajouter 1d6');await tap('Modificateur : augmenter');await tap('Lancer 2d6+1d20+1');
  await rolled('free roll');await layout('08-des-lances');
  check(await evaluate(`(()=>{const d=document.querySelector('.dice-overlay').getBoundingClientRect(),n=document.querySelector('.phone-nav').getBoundingClientRect();return d.left>=0&&d.right<=innerWidth&&d.top>=0&&d.bottom<=n.top})()`),'Dice window hides the tab bar');
  await closeDice();const total=await evaluate(`Number(document.querySelector('.phone-last strong').innerText)`);check(total>=4&&total<=33,'Roll total '+total);
  await tap('Avantage');await tap('Volonté');await rolled('check with advantage');await closeDice();check(await evaluate(`document.querySelector('.phone-last').innerText.includes('avantage')`),'Advantage not kept');

  await goBack();check(await evaluate(`document.querySelector('.phone-nav [aria-current]').innerText.trim()==='Main'`),'Back should return to the hand');
  // Combat.
  await tab('Combat');await layout('09-combat');await tap('Attaquer');await until(`!!document.querySelector('.phone-result')`,'attack',400);await rolled('attack summary');await shot('10-attaque');await closeDice();
  await tapNode(`document.querySelector('.phone-capacity summary')`,'capacity');await layout('11-capacites');
  // Full sheet, and an edit in progress survives a tab change.
  await tab('Fiche');await until(`document.querySelector('.phone-sheet-tab').innerText.includes('COMPÉTENCES')`,'sheet');await delay(300);await layout('12-fiche');
  await tap('CAPACITÉS');await layout('13-fiche-capacites');await tap('INVENTAIRE');await layout('14-fiche-inventaire');
  await tap('ÉDITION');await delay(300);await shot('15-edition');

  // Reload: the choice, the character and the hand are kept.
  const kept=await evaluate(`new Promise((resolve,reject)=>{const open=indexedDB.open('cardenveil-atelier-v1');open.onerror=reject;open.onsuccess=()=>{const get=open.result.transaction('session').objectStore('session').get('game');get.onsuccess=()=>{open.result.close();resolve(get.result.players['local-mj'].hand.length+get.result.players['local-mj'].crystallized.length)}}})`);
  await send('Page.reload');await until(`document.querySelector('.phone-nav [aria-current]')?.innerText.trim()==='Fiche'`,'same tab after reload');await tab('Main');
  check((await order()).length===kept,'Hand lost after reload');
  // Catalogue replacement asks inside the page, never with a native dialog.
  await tab('Menu');await tap('Choisir dans le catalogue');await until(`document.querySelectorAll('.phone-catalogue button').length>10`,'catalogue after reload');
  await tapNode(`document.querySelector('.phone-catalogue button')`,'character');await layout('16-remplacer');await tap('Charger');await until(`document.querySelector('.phone-name strong').innerText!=='Import Téléphone'`,'catalogue load');

  // Offline: reload, draw and roll without any server.
  await until(`!!navigator.serviceWorker.controller`,'offline copy');await delay(500);
  await tab('Main');server.closeAllConnections();await new Promise(r=>server.close(r));
  await send('Page.reload');await until(`!!document.querySelector('.phone-shell .phone-draw')`,'offline reload');
  await tab('Dés');await tap('Ajouter 1d20');await tap('Lancer 1d20');await rolled('offline roll');await shot('17-hors-connexion');await closeDice();
  check(await evaluate(`(()=>{const i=document.querySelector('.phone-portrait img');return !i||i.naturalWidth>0})()`),'Portrait missing offline');
  // Other phones, portrait and landscape.
  for(const [w,h] of [[320,568],[360,740],[430,932],[844,390],[667,375]]){await size(w,h);for(const name of ['Main','Dés','Combat','Fiche','Menu']){await tab(name);if(name==='Main'&&await evaluate(cards)){await evaluate(`document.querySelector('.phone-hand-card:not(.is-active)')?.click()`);await delay(150);}await layout(`${w}x${h}-${name}`);}}
  // Leaving restores the regular Atelier.
  await size(390,844);await tab('Menu');await tap('Quitter le mode téléphone');await until(`!!document.querySelector('.sandbox .phone-launch')&&!document.querySelector('.phone-shell')`,'exit');
  check(await evaluate(`!document.documentElement.classList.contains('atelier-phone')&&!document.fullscreenElement`),'Page still locked after exit');
  if(layoutIssues.length)throw Error('Layout issues\n'+layoutIssues.join('\n'));
  if(errors.length)throw Error(errors.join('\n'));
  console.log('PASS: phone mode entry, import, cards, undo, Back, health, dice, attack, sheet, reload, offline play, five phone sizes and exit.');
}catch(error){if(layoutIssues.length)console.error('Layout issues\n'+layoutIssues.join('\n'));throw error;
}finally{ws?.close();child.kill();if(server.listening)server.close();}
