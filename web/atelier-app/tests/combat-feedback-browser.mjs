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
  const until=async(fn,label)=>{for(let i=0;i<120;i++){if(await evaluate(fn))return;await delay(50);}throw Error('Timeout '+label+' '+await evaluate(`document.querySelector('.confirmation')?.textContent||document.querySelector('.combat-error')?.textContent||''`)+' '+errors.join(' | '));};
  const programmaticClick=async selector=>{await evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e||e.disabled)throw Error('Missing control '+${JSON.stringify(selector)});e.click()})()`);await delay(60);};
  const output=path.join(publicRoot,'../../.tmp/combat-dec01');mkdirSync(output,{recursive:true});
  const pointer=async(point,button='left')=>{await send('Input.dispatchMouseEvent',{type:'mouseMoved',...point});await send('Input.dispatchMouseEvent',{type:'mousePressed',...point,button,buttons:button==='right'?2:1,clickCount:1});await send('Input.dispatchMouseEvent',{type:'mouseReleased',...point,button,buttons:0,clickCount:1});await delay(80);};
  const click=async selector=>{const q=await evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e||e.disabled)throw Error('Missing control '+${JSON.stringify(selector)});e.scrollIntoView({block:'nearest'});const r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,hit=document.elementFromPoint(x,y);if(!e.contains(hit))throw Error('Control occluded '+${JSON.stringify(selector)}+' by '+hit?.className);return{x,y}})()`);await pointer(q);};
  const shot=async name=>{const r=await send('Page.captureScreenshot',{format:'png'});writeFileSync(path.join(output,name+'.png'),Buffer.from(r.data,'base64'));};
  const state=async()=>{await delay(200);return evaluate(`JSON.parse(localStorage.getItem('cardenveil-combat-v1')).state`);};
  const imported=async value=>{await evaluate(`(()=>{const e=document.querySelector('.combat-import-input'),dt=new DataTransfer();dt.items.add(new File([${JSON.stringify(exportSave(value))}],'fixture.json',{type:'application/json'}));e.files=dt.files;e.dispatchEvent(new Event('change',{bubbles:true}));})()`);await delay(250);await click('.combat-map-tools button[title^="Cadrer"]');};
  const fixture=()=>{const s=createCombat('ui-layout-12');s.phase='Joueurs';s.actors.paragraphe.resources.reaction=0;return s;};
  const world=point=>evaluate(`(()=>{const e=document.querySelector('canvas'),r=e.getBoundingClientRect(),c=JSON.parse(e.dataset.camera);return{x:r.left+r.width/2+(${point.x}*32+c.x)*c.zoom,y:r.top+r.height/2+(${point.y}*32+c.y)*c.zoom}})()`);
  const drag=async(a,b)=>{await send('Input.dispatchMouseEvent',{type:'mouseMoved',...a});await send('Input.dispatchMouseEvent',{type:'mousePressed',...a,button:'left',buttons:1,clickCount:1});await send('Input.dispatchMouseEvent',{type:'mouseMoved',...b,button:'left',buttons:1});await delay(70);await send('Input.dispatchMouseEvent',{type:'mouseReleased',...b,button:'left',buttons:0,clickCount:1});await delay(100);};
  await until(`!!document.querySelector('.start-combat')`,'lobby');await click('.start-combat');
  await until(`!!document.querySelector('.opening-panel')`,'opening draw');
  if(!(await state()).preparing)throw Error('Missing preparation');
  for(let n=0;n<3;n++)await click('.opening-draw');
  let saved=await state();if(saved.actors.camille.hand.length!==3||saved.aiSteps!==0||saved.actors.camille.tokens.force!==2)throw Error('Opening draw incorrect');
  if(!await evaluate(`document.querySelector('.opening-draw').disabled`))throw Error('Opening exceeds hand cap');await shot('opening');await click('.begin-round');
  await click('.settings-toggle');await evaluate(`(()=>{const e=document.querySelector('[data-control="speed"]');e.value='64';e.dispatchEvent(new Event('change',{bubbles:true}))})()`);await click('.settings-panel .floating-title button:last-child');
  // Roll initiative with no cards, then choose a cost-free Analyse.
  let s=fixture();s.phase='MJ';s.actors.paragraphe.initiative=-50;s=dispatch(s,{type:'NPC_MOVE',point:{x:3,y:0}}).state;
  await imported(s);await until(`!!document.querySelector('[data-reaction="intervene"]')`,'initiative option');await click('[data-reaction="intervene"]');await until(`document.querySelector('.reaction-panel h2')?.textContent.includes('Choisissez')`,'initiative success');
  if((await state()).actors.camille.hand.length!==0)throw Error('Initiative needs cards');await click('[data-tool="move"]');await pointer(await world({x:-7,y:2}));await click('.reaction-panel details summary');await click('.remember-intervention-move');
  await click('[data-tab="actions"]');await click('[data-group="utility"]');await click('[data-ability="analysis"]');await click('[data-actor="paragraphe"]');await click('.confirmation .primary');
  saved=await state();if(saved.actors.camille.resources.bonus!==0||saved.actors.camille.pos.x!==-7)throw Error('Authorized move and action not executed');
  // Exhaustion of Reaction cannot leave a blocking reaction panel.
  s=fixture();s.phase='MJ';s.actors.camille.resources.reaction=0;s.pending={kind:'attack',actor:'paragraphe',ability:'jab',target:'camille',origin:{...s.actors.paragraphe.pos},aim:{...s.actors.camille.pos},scale:1,parry:0};await imported(s);
  if(await evaluate(`!!document.querySelector('.reaction-panel')`))throw Error('Reaction panel with zero Reaction');await until(`document.querySelector('.combat-stage').dataset.phase==='Joueurs'`,'automatic NPC resolution');
  await imported(fixture());
  if(!await evaluate(`document.querySelector('[data-tool="select"]').getAttribute('aria-pressed')==='true'`))throw Error('Selection not default');
  await pointer(await world({x:0,y:-2}));if(await evaluate(`!!document.querySelector('.confirmation')`))throw Error('Background click became movement');
  await click('[data-tool="measure"]');await drag(await world({x:0,y:-2}),await world({x:2,y:-2}));if(!await evaluate(`JSON.parse(document.querySelector('canvas').dataset.measure)?.end`))throw Error('Measurement not retained');if(await evaluate(`!!document.querySelector('.confirmation')`))throw Error('Measurement created movement');
  const camera=await evaluate(`document.querySelector('canvas').dataset.camera`);await click('[data-tool="pan"]');await drag(await world({x:0,y:-2}),await world({x:1,y:-1}));if(camera===await evaluate(`document.querySelector('canvas').dataset.camera`))throw Error('Pan locked');
  await click('[data-tool="select"]');await click('.combat-map-tools button[title^="Cadrer"]');await click('[data-tool="move"]');await pointer(await world({x:-7,y:2}));await until(`!!document.querySelector('.confirmation')`,'movement preview');
  if((await state()).actors.camille.pos.x!==-5)throw Error('Movement spent before confirmation');await click('.confirmation .primary');saved=await state();if(saved.actors.camille.pos.x!==-7||saved.actors.camille.pos.y!==2)throw Error('Movement did not commit');
  await click('[data-tool="select"]');await drag(await world(saved.actors.camille.pos),await world({x:-8,y:3}));await click('.confirmation .primary');if((await state()).actors.camille.segments!==2)throw Error('Direct token drag failed');
  await pointer(await world({x:-8,y:3}),'right');await until(`!!document.querySelector('.combat-token-menu')`,'context menu');
  if(!await evaluate(`(()=>{const menu=document.querySelector('.combat-token-menu').getBoundingClientRect();return [...document.querySelectorAll('[data-context-action]')].every(e=>{const r=e.getBoundingClientRect();return r.width>150&&r.height>=32&&r.left>=menu.left&&r.right<=menu.right})})()`))throw Error('Context rows are visually broken');await shot('context-menu');await click('[data-context-action="sheet"]');await click('.sheet-panel .floating-title button:last-child');
  // Real pointer card selection, re-click to deselect, preserved payment, fear source vs empty target.
  s=fixture();s.actors.paragraphe.pos={x:-2.5,y:0};s.actors.camille.conditions=[{id:'fear',source:'paragraphe',expires:2}];s.actors.camille.hand=[{id:'pay',value:'A',numericValue:13,suit:'♠',isRed:false}];await imported(s);
  await click('[data-tab="capacities"]');await click('[data-ability="omen"]');await click('[data-card-id="pay"]');if(!await evaluate(`document.querySelector('[data-card-id="pay"]').getAttribute('aria-pressed')==='true'`))throw Error('Card pointer selection failed');
  await click('[data-card-id="pay"]');if(!await evaluate(`document.querySelector('[data-card-id="pay"]').getAttribute('aria-pressed')==='false'`))throw Error('Card pointer deselection blocked');await click('[data-card-id="pay"]');if(await evaluate(`document.querySelector('.invalid-reason')?.textContent.includes('Apeur')`))throw Error('Missing target incorrectly defaults to fear source');await shot('payment');await click('.target-from-hand');
  await click('[data-actor="paragraphe"]');if(!await evaluate(`document.querySelector('.confirmation .primary').disabled`))throw Error('Fear source can be targeted');await pointer(await world({x:-7,y:1}));await until(`!document.querySelector('.confirmation .primary').disabled`,'empty-space casting');await shot('empty-target');await click('.confirmation .primary');
  saved=await state();if(saved.actors.camille.hand.length!==0||saved.actors.paragraphe.conditions.some(v=>v.id==='marked'))throw Error('Empty cast affected fear source or did not pay');
  await imported(s);await click('[data-tab="actions"]');await click('[data-group="utility"]');await click('[data-ability="analysis"]');await click('[data-actor="paragraphe"]');await until(`!document.querySelector('.confirmation .primary').disabled`,'Analyse while afraid');await click('.confirmation .primary');
  if(errors.length)throw Error(errors.join('\n'));writeFileSync(path.join(output,'browser.json'),JSON.stringify({openingDraw:true,initiativeWithoutCards:true,noReactionNoInterruption:true,selectionDefault:true,measurement:true,pan:true,clickMovement:true,dragMovement:true,contextGeometry:true,realCardPointer:true,fearEmptyTarget:true,fearAnalysis:true,browserErrors:errors},null,2));console.log('PASS real pointer: opening draw, initiative, Reaction gate, selection, tools, movement, context menu, cards and fear');
}finally{ws?.close();child.kill();server.close();}
