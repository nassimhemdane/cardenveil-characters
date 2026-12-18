import {createCombat,dispatch,aiCommand,exportSave} from '../src/combat/engine.js';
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
  const types={'.svg':'image/svg+xml','.js':'application/javascript','.css':'text/css','.html':'text/html; charset=utf-8','.json':'application/json','.png':'image/png','.zip':'application/zip'};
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
  const until=async(fn,label)=>{for(let i=0;i<120;i++){if(await evaluate(fn))return;if(await evaluate(`document.querySelector('.combat-stage')?.dataset.rollPending==='true'`))await evaluate(`document.querySelector('.throw-dice')?.click()`);await delay(50);}throw Error('Timeout '+label+' '+await evaluate(`document.querySelector('.confirmation')?.textContent||document.querySelector('.combat-error')?.textContent||''`)+' '+errors.join(' | '));};
  const programmaticClick=async selector=>{await evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e||e.disabled)throw Error('Missing control '+${JSON.stringify(selector)});e.click()})()`);await delay(60);};
  const output=path.join(publicRoot,'../../.tmp/combat-dec05');mkdirSync(output,{recursive:true});
  const pointer=async(point,button='left')=>{await send('Input.dispatchMouseEvent',{type:'mouseMoved',...point});await send('Input.dispatchMouseEvent',{type:'mousePressed',...point,button,buttons:button==='right'?2:1,clickCount:1});await send('Input.dispatchMouseEvent',{type:'mouseReleased',...point,button,buttons:0,clickCount:1});await delay(80);};
  const click=async selector=>{if(selector==='.confirmation .primary'&&!await evaluate(`!!document.querySelector('.confirmation .primary')`))selector='.throw-dice';const q=await evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e||e.disabled)throw Error('Missing control '+${JSON.stringify(selector)});e.scrollIntoView({block:'nearest'});const r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,hit=document.elementFromPoint(x,y);if(!e.contains(hit))throw Error('Control occluded '+${JSON.stringify(selector)}+' by '+hit?.className);return{x,y}})()`);await pointer(q);for(let n=0;n<150;n++){if(!await evaluate(`document.querySelector('.combat-stage')?.dataset.rollPending==='true'`))break;const die=await evaluate(`(()=>{const e=document.querySelector('.throw-dice');if(!e||e.disabled)return null;const r=e.getBoundingClientRect();return{x:r.left+r.width/2,y:r.top+r.height/2}})()`);if(!die)break;await pointer(die);}};
  const shot=async name=>{const r=await send('Page.captureScreenshot',{format:'png'});writeFileSync(path.join(output,name+'.png'),Buffer.from(r.data,'base64'));};
  const state=async()=>{await until(`!!localStorage.getItem('cardenveil-combat-v1')`,'autosave');await delay(200);return evaluate(`JSON.parse(localStorage.getItem('cardenveil-combat-v1')).state`);};
  const imported=async value=>{await evaluate(`(()=>{const e=document.querySelector('.combat-import-input'),dt=new DataTransfer();dt.items.add(new File([${JSON.stringify(exportSave(value))}],'fixture.json',{type:'application/json'}));e.files=dt.files;e.dispatchEvent(new Event('change',{bubbles:true}));})()`);await delay(250);await click('.combat-map-tools button[title^="Cadrer"]');};
  const fixture=()=>{const s=createCombat('ui-layout-12');s.phase='Joueurs';s.actors.paragraphe.resources.reaction=0;return s;};
  const world=point=>evaluate(`(()=>{const e=document.querySelector('canvas'),r=e.getBoundingClientRect(),c=JSON.parse(e.dataset.camera);return{x:r.left+r.width/2+(${point.x}*32+c.x)*c.zoom,y:r.top+r.height/2+(${point.y}*32+c.y)*c.zoom}})()`);
  const drag=async(a,b)=>{await send('Input.dispatchMouseEvent',{type:'mouseMoved',...a});await send('Input.dispatchMouseEvent',{type:'mousePressed',...a,button:'left',buttons:1,clickCount:1});await send('Input.dispatchMouseEvent',{type:'mouseMoved',...b,button:'left',buttons:1});await delay(70);await send('Input.dispatchMouseEvent',{type:'mouseReleased',...b,button:'left',buttons:0,clickCount:1});await delay(100);};
  const ready=()=>{const s=createCombat('compact-ui',{secondEnemy:true,primary:'focus',secondary:'dagger'});s.phase='Joueurs';s.actors.camille.pos={x:0,y:0};s.actors.paragraphe.pos={x:2,y:0};s.actors.sentinelle.pos={x:3,y:2};s.actors.paragraphe.resources.reaction=0;s.actors.sentinelle.resources.reaction=0;return s;};
  await until(`!!document.querySelector('.start-combat')`,'lobby');await click('.start-combat');
  await until(`!!document.querySelector('.battle-dock')`,'dock');
  if(!(await state()).actors.sentinelle)throw Error('Second opponent missing');
  if(await evaluate(`!!document.querySelector('.journal-panel')||!!document.querySelector('.target-panel')||!!document.querySelector('.hand-context')`))throw Error('Clutter visible by default');
  for(let n=0;n<3;n++)await click('.plugin-draw');if((await state()).actors.camille.hand.length!==3)throw Error('Opening draw failed');await click('.begin-round');
  await imported(ready());
  const layouts=[];
  for(const [width,height] of [[1366,768],[1536,864],[1920,1080],[2560,1440]]){
   await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});await delay(200);await click('.combat-map-tools button[title^="Cadrer"]');await shot(`compact-${width}x${height}`);
   const m=await evaluate(`(()=>{const dock=document.querySelector('.battle-dock').getBoundingClientRect(),cam=document.querySelector('.player-hud').getBoundingClientRect(),stats=[...document.querySelectorAll('.player-hud .resources,.player-hud .attributes,.player-hud .defenses')].map(e=>e.getBoundingClientRect().toJSON());return{width:innerWidth,height:innerHeight,scroll:document.documentElement.scrollHeight,dock:dock.toJSON(),cam:cam.toJSON(),stats}})()`);
   if(m.scroll>height+1||m.dock.left!==0||Math.abs(m.dock.right-width)>1||Math.abs(m.dock.bottom-height)>1||m.dock.height>135)throw Error('Dock is not compact and edge to edge '+JSON.stringify(m));
   if(m.stats.some(r=>r.left<m.cam.left||r.right>m.cam.right||r.bottom>m.cam.bottom))throw Error('Stats outside Camille panel');layouts.push(m);
  }
  await send('Emulation.setDeviceMetricsOverride',{width:1536,height:900,deviceScaleFactor:1,mobile:false});await click('.combat-map-tools button[title^="Cadrer"]');
  await click('[data-command="MOVE"]');await pointer(await world({x:-1,y:0}));await click('.confirmation .primary');if(Math.abs((await state()).actors.camille.pos.x+1)>.05)throw Error('Movement from compact HUD failed');
  await imported(ready());await pointer(await world({x:3,y:2}),'right');await until(`!!document.querySelector('.combat-token-menu [data-context-action="analysis"]')`,'context menu');await click('[data-context-action="analysis"]');if(!await evaluate(`!!document.querySelector('.confirmation,.roll-tray')`))throw Error('Context menu failed to select action');await imported(ready());
  const tabs=await evaluate(`[...document.querySelectorAll('[data-tab]')].map(e=>e.dataset.tab)`);if(JSON.stringify(tabs)!==JSON.stringify(['actions','bonus','reactions','objects']))throw Error('Incorrect action categories');
  await click('[data-actor="paragraphe"]');if(await evaluate(`document.querySelector('.target-panel').textContent.includes('350')`))throw Error('Unknown enemy stats leaked');
  await click('[data-actor="sentinelle"]');if(!await evaluate(`document.querySelector('.target-panel').textContent.includes('Sentinelle')`))throw Error('Enemy selection stuck on Paragraphe');
  let s=ready();s.testDice=[20];await imported(s);await click('[data-tab="bonus"]');await click('[data-ability="analysis"]');await click('[data-actor="sentinelle"]');await click('.confirmation .primary');
  await until(`document.querySelector('.target-panel').textContent.includes('90/90')`,'Sentinel knowledge');await click('[data-actor="paragraphe"]');if(await evaluate(`document.querySelector('.target-panel').textContent.includes('350/350')`))throw Error('Knowledge shared between targets');
  await imported(ready());await click('[data-command="GOD_MODE"]');await click('[data-tab="bonus"]');await click('[data-ability="talons"]');
  if(await evaluate(`!!document.querySelector('.hand-tray')`))throw Error('God Mode requested cards');await click('.confirmation .primary');let saved=await state();if(saved.actors.camille.talonsUntil<=saved.round||saved.actors.camille.hand.length)throw Error('God Mode did not cast');
  await imported(ready());await click('[data-command="GOD_MODE"]');await click('[data-command="TOTEM"]');if(!(await state()).actors.camille.crow)throw Error('God totem failed');await click('[data-command="TOTEM"]');if((await state()).actors.camille.crow)throw Error('Totem toggle failed');
  s=ready();s.actors.camille.hand=[{id:'heart',value:'A',numericValue:13,suit:'♥',isRed:true},{id:'anchor',value:'2',numericValue:1,suit:'♣',isRed:false}];await imported(s);await click('[data-tab="bonus"]');await click('[data-ability="talons"]');
  await until(`!!document.querySelector('.hand-tray.payment-tray')`,'automatic payment');if(!await evaluate(`document.querySelector('.hand-tray-title').textContent.includes('10♥')`))throw Error('Payment requirement unclear');await click('[data-card-id="heart"]');await shot('compact-payment');await click('.pay-cards');saved=await state();if(saved.actors.camille.hand.some(c=>c.id==='heart')||saved.actors.camille.talonsUntil<=saved.round)throw Error('Card payment did not activate ability');
  await click('[data-command="TOTEM"]');await click('[data-card-id="anchor"]');await click('[data-command="BIND_TOTEM"]');if((await state()).actors.camille.crowCard!=='anchor')throw Error('Central totem did not bind selected card');
  await imported(ready());await click('[data-tab="objects"]');const drop=async(selector,itemId)=>{const q=await evaluate(`(()=>{const r=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();return{x:r.left+r.width/2,y:r.top+r.height/2}})()`);const data={items:[{mimeType:'application/cardenveil-item',data:itemId}],dragOperationsMask:1};for(const type of ['dragEnter','dragOver','drop'])await send('Input.dispatchDragEvent',{type,...q,data});await delay(160);};
  await drop('[data-quick-slot="5"]','weapon-dagger');await drop('[data-inventory-slot="7"]','healing-potion');saved=await state();if(saved.actors.camille.quickSlots[5]!=='weapon-dagger'||saved.actors.camille.inventory.find(v=>v.id==='healing-potion').slot!==7)throw Error('Object drag did not update inventory and hotbar');
  await shot('compact-inventory');await click('[data-quick-slot="5"]');if((await state()).actors.camille.activeWeapon!==1)throw Error('Quick weapon equip failed');
  s=ready();s.actors.camille.hp=17;s.actors.camille.conditions=[{id:'fear',source:'sentinelle',expires:3}];s.actors.camille.blackout=true;s.actors.camille.concentration='blackout';s.phase='MJ';s.pending={kind:'move',actor:'sentinelle',ability:'sentinelStrike',point:{x:4,y:2}};await imported(s);await click('[data-command="FINISH"]');saved=await state();if(saved.result!=='finished'||saved.pending||saved.actors.camille.hp!==120||saved.actors.camille.conditions.length||saved.actors.camille.concentration)throw Error('Finir failed to heal or stop combat');
  await click('[data-command="RESET"]');saved=await state();if(saved.result||!saved.preparing||Object.keys(saved.actors).length!==3||saved.actors.sentinelle.hp!==90)throw Error('Reset failed');
  s=ready();s.actors.paragraphe.hp=1;s.actors.sentinelle.hp=1;s.actors.camille.resources.action=2;s.testDice=Array(40).fill(2);await imported(s);await click('[data-tab="actions"]');await click('[data-ability="attack"]');await click('[data-actor="paragraphe"]');await click('.confirmation .primary');if((await state()).result)throw Error('Victory before both opponents fell');await click('[data-ability="attack"]');await click('[data-actor="sentinelle"]');await click('.confirmation .primary');if((await state()).result!=='victory')throw Error('Second enemy not targeted by attack');
  await imported(ready());await click('[data-command="JOURNAL"]');const background=await evaluate(`getComputedStyle(document.querySelector('.journal-panel')).backgroundColor`);if(!background.startsWith('rgba'))throw Error('Journal is not translucent');await shot('compact-journal');await click('[data-command="JOURNAL"]');if(await evaluate(`!!document.querySelector('.journal-panel')`))throw Error('Journal did not close');
  // Both opponents finish their own turns without reaction popups when Camille has none.
  await click('.settings-toggle');await evaluate(`(()=>{const e=document.querySelector('[data-control="speed"]');e.value='64';e.dispatchEvent(new Event('change',{bubbles:true}));})()`);await click('.settings-toggle');
  s=ready();s.phase='MJ';s.testDice=Array(200).fill(2);s.actors.camille.resources.reaction=0;await imported(s);await until(`(()=>{const s=JSON.parse(localStorage.getItem('cardenveil-combat-v1')).state;return s.phase==='Joueurs'&&s.actors.paragraphe.turnEnd>0&&s.actors.sentinelle.turnEnd>0})()`,'both NPC turns');saved=await state();if(!saved.actors.sentinelle.used.length||!saved.actors.paragraphe.turnEnd||!saved.actors.sentinelle.turnEnd||await evaluate(`!!document.querySelector('.reaction-panel')`))throw Error('NPC phases or zero-reaction popup failed '+JSON.stringify({phase:saved.phase,p:saved.actors.paragraphe.turnEnd,s:saved.actors.sentinelle.turnEnd,used:saved.actors.sentinelle.used,pending:saved.pending,events:saved.events.slice(-8)}));
  // Reload preserves item placements, mode, opponents and per-target knowledge.
  await send('Page.reload');await until(`!!document.querySelector('.battle-dock')`,'reload');
  if(errors.length)throw Error(errors.join('\n'));writeFileSync(path.join(output,'compact-browser.json'),JSON.stringify({layouts,secondEnemy:true,targetKnowledge:true,godMode:true,payment:true,totem:true,inventoryDrag:true,quickEquip:true,finish:true,reset:true,multiVictory:true,journal:true,browserErrors:errors},null,2));console.log('PASS compact HUD: four sizes, two enemies, payment, totem, inventory drag, God Mode, Finir and Reset');
}finally{ws?.close();child.kill();server.close();}
