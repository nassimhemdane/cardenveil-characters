import {createCombat,dispatch,aiCommand} from '../src/combat/engine.js';
import {simulate} from '../src/combat/simulation.js';
import {createServer} from 'node:http';
import {readFileSync,existsSync,mkdtempSync,createReadStream,mkdirSync,writeFileSync,readdirSync} from 'node:fs';
import {strFromU8,unzipSync} from 'fflate';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const publicRoot=fileURLToPath(new URL('../../public/',import.meta.url));
const browser=process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const server=createServer((req,res)=>{
  const name=path.resolve(publicRoot,'.'+decodeURIComponent(req.url.split('?')[0]));
  const relative=path.relative(publicRoot,name);if(relative.startsWith('..')||path.isAbsolute(relative)){res.writeHead(403).end();return;}
  const target=path.extname(name)?name:path.join(name,'index.html');
  if(!existsSync(target)){res.writeHead(404).end();return;}
  const types={'.js':'application/javascript','.css':'text/css','.html':'text/html; charset=utf-8','.json':'application/json','.png':'image/png','.zip':'application/zip'};
  res.writeHead(200,{'Content-Type':types[path.extname(target)]||'application/octet-stream'});createReadStream(target).pipe(res);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin=`http://127.0.0.1:${server.address().port}`;
const profile=mkdtempSync(path.join(tmpdir(),'cardenveil-test-'));
const child=spawn(browser,['--headless','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-first-run','--remote-debugging-port=0',`--user-data-dir=${profile}`,'about:blank'],{stdio:'ignore',windowsHide:true});
const delay=ms=>new Promise(r=>setTimeout(r,ms));
let ws;
try{
  const active=path.join(profile,'DevToolsActivePort');
  for(let i=0;i<100&&!existsSync(active);i++)await delay(100);
  const port=readFileSync(active,'utf8').split('\n')[0];
  const targets=await fetch(`http://127.0.0.1:${port}/json/list`).then(r=>r.json());
  ws=new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl);
  await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});
  let id=0;const waiting=new Map(),errors=[];
  ws.onmessage=({data})=>{const m=JSON.parse(data);if(m.id){const p=waiting.get(m.id);waiting.delete(m.id);m.error?p.reject(Error(m.error.message)):p.resolve(m.result);}else if(m.method==='Runtime.consoleAPICalled'&&m.params.type==='error')errors.push(m.params.args.map(a=>a.description||a.value).join(' '));else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);else if(m.method==='Page.javascriptDialogOpening')send('Page.handleJavaScriptDialog',{accept:true});};
  function send(method,params={}){return new Promise((resolve,reject)=>{const current=++id;waiting.set(current,{resolve,reject});ws.send(JSON.stringify({id:current,method,params}));});}
  await send('Runtime.enable');await send('Page.enable');await send('DOM.enable');
  await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1100,deviceScaleFactor:1,mobile:false});
  await send('Page.navigate',{url:origin+'/combat/'});
  await delay(500);
  async function evaluate(expression){const result=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(result.exceptionDetails)throw Error((result.exceptionDetails.exception?.description||result.exceptionDetails.text)+'\nBrowser errors: '+errors.join('\n'));return result.result.value;}
  const until=async(expression,label)=>{for(let i=0;i<150;i++){if(await evaluate(expression))return;await delay(30);}throw Error('Timeout '+label+' '+await evaluate(`JSON.stringify({error:document.querySelector('.combat-error')?.textContent,confirmation:document.querySelector('.confirmation')?.textContent,reaction:document.querySelector('.reaction-content')?.textContent,camera:document.querySelector('canvas')?.dataset.camera})`));};
  const click=async selector=>{await evaluate(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});if(!el||el.disabled)throw Error('Bouton absent ou inactif : '+${JSON.stringify(selector)});el.click();})()`);await delay(25);};
  const set=async(selector,value)=>evaluate(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});el.value=${JSON.stringify(String(value))};el.dispatchEvent(new Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}));})()`);
  async function mapPoint(point){
   if(await evaluate(`!!document.querySelector('.cards-panel')`))await click('.cards-panel .floating-title button:last-child');
   await click('.combat-map-tools button[title^="Voir toute"]');await evaluate(`window.trace=[];for(const type of ['pointerdown','pointermove','pointerup'])document.addEventListener(type,e=>window.trace.push([type,e.target.tagName,e.target.className,e.clientX,e.clientY]),{capture:true,once:true})`);
   const locate=()=>evaluate(`(()=>{const el=document.querySelector('.combat-vtt canvas'),r=el.getBoundingClientRect(),c=JSON.parse(el.dataset.camera);return{x:r.left+r.width/2+(${point.x}*32+c.x)*c.zoom,y:r.top+r.height/2+(${point.y}*32+c.y)*c.zoom,center:{x:r.left+r.width*.56,y:r.top+r.height*.5}}})()`);
   let q=await locate(),center=q.center;
   await click('.combat-map-tools button[title^="D\u00e9placer la cam"]');
   await send('Input.dispatchMouseEvent',{type:'mousePressed',...center,button:'left',buttons:1,clickCount:1});
   await send('Input.dispatchMouseEvent',{type:'mouseMoved',button:'left',x:center.x+(center.x-q.x),y:center.y+(center.y-q.y),buttons:1});await delay(35);
   await send('Input.dispatchMouseEvent',{type:'mouseReleased',x:center.x+(center.x-q.x),y:center.y+(center.y-q.y),button:'left',buttons:1,clickCount:1});
   await click(await evaluate(`!!document.querySelector('.ability-slot.chosen')`)?'[data-tool="select"]':'[data-tool="move"]');q=await locate();
   const hit=await evaluate(`document.elementFromPoint(${q.x},${q.y})?.tagName`);if(!['CANVAS','BUTTON'].includes(hit))throw Error('Destination hidden by overlay: '+JSON.stringify({hit,q,center,point,camera:await evaluate(`document.querySelector('canvas').dataset.camera`),trace:await evaluate(`window.trace`)}));
   await send('Input.dispatchMouseEvent',{type:'mousePressed',x:q.x,y:q.y,button:'left',buttons:1,clickCount:1});await send('Input.dispatchMouseEvent',{type:'mouseReleased',x:q.x,y:q.y,button:'left',buttons:1,clickCount:1});await delay(25);
  }
  async function cards(ids=[]){if(!ids.length&&!await evaluate(`!!document.querySelector('.plugin-hand')`))return;if(!await evaluate(`!!document.querySelector('.plugin-hand')`))await click('.hand-toggle');await evaluate(`(()=>{const ids=${JSON.stringify(ids)};for(const el of document.querySelectorAll('[data-card-id]'))if((el.getAttribute('aria-pressed')==='true')!==ids.includes(el.dataset.cardId))el.click();})()`);await delay(25);}
  async function selectAbility(id){
   const capacities=['passage','waltz','talons','fate','blackout','grasp','omen','echoes','feather'];
   if(capacities.includes(id))await click('[data-tab="capacities"]');
   else{await click('[data-tab="actions"]');const groups={attack:['attack','secondary'],defend:['dodge','disengage'],move:['dash','stand'],control:['push','grapple','escape','taunt'],utility:['analysis','hide','channel','swap','potion'],allies:['stabilize','support','bastion','flattery','coordination','social','imbue','alter','harmonize']};for(const [key,values] of Object.entries(groups))if(values.includes(id))await click(`[data-group="${key}"]`);}
   await click(`[data-ability="${id}"]`);
  }
  async function applyUI(cmd){
   if(cmd.type==='REACT'){
    if(['intervene','precipitate'].includes(cmd.id)&&cmd.command){
     await click(`[data-reaction="${cmd.id}"]`);
     if(await evaluate(`document.querySelector('.combat-stage').dataset.pendingKind==='intervention'`)){
      if(cmd.command.type==='CAST'){await selectAbility(cmd.command.id);await cards(cmd.command.cards);if(!cmd.command.point)await click('[data-actor="paragraphe"]');}
      if(cmd.command.point)await mapPoint(cmd.command.point);await click('.confirmation .primary');
     }
    }else{await cards(cmd.cards);if(cmd.point)await mapPoint(cmd.point);if(await evaluate(`!!document.querySelector('[data-control="reaction-payment"]')`))await set('[data-control="reaction-payment"]',cmd.payment||'reaction');await click(`[data-reaction="${cmd.id}"]`);}
   }else if(cmd.type==='CAST'){
    await selectAbility(cmd.id);await cards(cmd.cards);if(!cmd.point)await click('[data-actor="paragraphe"]');if(cmd.point)await mapPoint(cmd.point);await click('.confirmation .primary');
   }else if(cmd.type==='MOVE'){await mapPoint(cmd.point);await click('.confirmation .primary');}
   else if(cmd.type==='DRAW'){if(!await evaluate(`!!document.querySelector('.plugin-hand')`))await click('.hand-toggle');await cards([]);await click('.plugin-draw');}
   else if(cmd.type==='TOTEM'){if(!await evaluate(`!!document.querySelector('.plugin-hand')`))await click('.hand-toggle');await cards([cmd.cardId]);await click('[data-command="TOTEM"]');}
   else if(cmd.type==='TOKEN_COMBAT'){if(!await evaluate(`!!document.querySelector('.plugin-hand')`))await click('.hand-toggle');await cards([]);await click('.token-grid');await evaluate(`(()=>{const row=document.querySelectorAll('.plugin-token-line')[${['force','agilite','esprit','social'].indexOf(cmd.key)}];row.querySelectorAll('button')[1].click();})()`);}
   else if(cmd.type==='END')await click('.end-turn');
  }
  await until(`!!document.querySelector('.start-combat')`,'scenario');
  await set('.scenario-copy input','tactical-2');await set('[data-control="primary"]','focus');
  await click('.start-combat');await until(`!!document.querySelector('.begin-round')`,'preparation');await click('.begin-round');await until(`!!document.querySelector('.combat-vtt canvas')`,'battlemap');await click('.settings-toggle');await set('[data-control="speed"]',64);await click('.settings-panel .floating-title button:last-child');
  const winning=simulate('tactical-2');if(winning.result!=='victory')throw Error('Winning controller no longer wins');
  let expected=createCombat('tactical-2',{primary:'focus',secondary:'dagger'}),step=0;
  for(const cmd of winning.commands){
   const result=dispatch(expected,cmd);if(result.error)throw Error(result.error);expected=result.state;
   if(!cmd.type.startsWith('NPC_')&&cmd.type!=='END_NPC')await applyUI(cmd);
   await until(`Number(document.querySelector('.combat-stage')?.dataset.eventCount)>=${expected.events.length}`,`${step} ${JSON.stringify(cmd)}`);
   const error=await evaluate(`document.querySelector('.combat-error')?.textContent||''`);if(error)throw Error(`Step ${step}: ${error}`);
   if(++step%100===0)console.log(`UI: ${step}/${winning.commands.length} commands, round ${expected.round}`);
  }
  await until(`!!document.querySelector('.result-panel')`,'victory');await delay(200);
  let saved=await evaluate(`JSON.parse(localStorage.getItem('cardenveil-combat-v1')).state`);
  if(saved.result!=='victory'||saved.rng!==expected.rng||saved.actors.paragraphe.hp!==0)throw Error('Victory state or RNG diverged');
  const output=path.join(publicRoot,'../../.tmp/combat-validation');mkdirSync(output,{recursive:true});
  let shot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});writeFileSync(path.join(output,'victory.png'),Buffer.from(shot.data,'base64'));
  const downloads=mkdtempSync(path.join(tmpdir(),'cardenveil-combat-export-'));await send('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:downloads});await click('.result-panel button:last-child');
  let downloaded;for(let i=0;i<100;i++){downloaded=readdirSync(downloads).find(f=>f.endsWith('.json'));if(downloaded)break;await delay(30);}if(!downloaded)throw Error('Export absent');
  const exported=JSON.parse(readFileSync(path.join(downloads,downloaded),'utf8'));if(exported.state.rng!==saved.rng)throw Error('Export did not preserve RNG');
  await click('.result-panel .primary');await until(`!document.querySelector('.result-panel')&&document.querySelector('.round-panel h1')?.textContent.includes('Round 1')`,'reset');
  await delay(200);saved=await evaluate(`JSON.parse(localStorage.getItem('cardenveil-combat-v1')).state`);if(saved.actors.camille.hp!==120||saved.actors.camille.hand.length!==0||saved.actors.paragraphe.hp!==350)throw Error('Reset incomplete');
  await click('.begin-round');await until(`!!JSON.parse(localStorage.getItem('cardenveil-combat-v1')).state.pending`,'pending saved before reload');await send('Page.reload');await until(`!!document.querySelector('.reaction-panel')`,'resume pending');
  const resumeText=await evaluate(`document.querySelector('.reaction-content h2').textContent`);if(!resumeText)throw Error('Pending action lost on reload');
  // Deliberately passive player: a second complete browser run must end in defeat.
  for(let i=0;i<100;i++){
   if(await evaluate(`!!document.querySelector('.result-panel')`))break;
   if(await evaluate(`!!document.querySelector('[data-reaction="pass"]')`))await click('[data-reaction="pass"]');
   else if(await evaluate(`document.querySelector('.end-turn')?.disabled===false`))await click('.end-turn');
   else await delay(80);
  }
  await until(`document.querySelector('.result-panel h2')?.textContent.includes('Défaite')`,'defeat');
  const doc=await send('DOM.getDocument',{depth:0}),input=await send('DOM.querySelector',{nodeId:doc.root.nodeId,selector:'.combat-import-input'});
  await evaluate(`(()=>{const el=document.querySelector('.combat-import-input'),dt=new DataTransfer();dt.items.add(new File([${JSON.stringify(readFileSync(path.join(downloads,downloaded),'utf8'))}],'combat.json',{type:'application/json'}));el.files=dt.files;el.dispatchEvent(new Event('change',{bubbles:true}));})()`);
  await until(`document.querySelector('.result-panel h2')?.textContent.includes('Victoire')`,'import victory');
  const report={victory:true,defeat:true,rounds:winning.rounds,commands:step,export:true,import:true,reloadPending:true,reset:true,browserErrors:errors};
  writeFileSync(path.join(output,'browser.json'),JSON.stringify(report,null,2));
  if(errors.length)throw Error(errors.join('\n'));console.log('PASS '+JSON.stringify(report));
}finally{ws?.close();child.kill();server.close();}

