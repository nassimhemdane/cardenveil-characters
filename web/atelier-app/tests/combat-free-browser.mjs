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
  const until=async(fn,label)=>{for(let i=0;i<120;i++){if(await evaluate(fn))return;await delay(50);}throw Error('Timeout '+label+' '+await evaluate(`document.querySelector('.confirmation')?.textContent||document.querySelector('.combat-error')?.textContent||''`)+' '+errors.join(' | '));};
  const programmaticClick=async selector=>{await evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e||e.disabled)throw Error('Missing control '+${JSON.stringify(selector)});e.click()})()`);await delay(60);};
  const output=path.join(publicRoot,'../../.tmp/combat-free');mkdirSync(output,{recursive:true});
  const pointer=async(point,button='left')=>{await send('Input.dispatchMouseEvent',{type:'mouseMoved',...point});await send('Input.dispatchMouseEvent',{type:'mousePressed',...point,button,buttons:button==='right'?2:1,clickCount:1});await send('Input.dispatchMouseEvent',{type:'mouseReleased',...point,button,buttons:0,clickCount:1});await delay(80);};
  const click=async selector=>{const q=await evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e||e.disabled)throw Error('Missing control '+${JSON.stringify(selector)});e.scrollIntoView({block:'nearest'});const r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,hit=document.elementFromPoint(x,y);if(!e.contains(hit))throw Error('Control occluded '+${JSON.stringify(selector)}+' by '+hit?.className);return{x,y}})()`);await pointer(q);};
  const shot=async name=>{const r=await send('Page.captureScreenshot',{format:'png'});writeFileSync(path.join(output,name+'.png'),Buffer.from(r.data,'base64'));};
  const state=async()=>{await until(`!!localStorage.getItem('cardenveil-combat-v1')`,'autosave');await delay(200);return evaluate(`JSON.parse(localStorage.getItem('cardenveil-combat-v1')).state`);};
  const imported=async value=>{await evaluate(`(()=>{const e=document.querySelector('.combat-import-input'),dt=new DataTransfer();dt.items.add(new File([${JSON.stringify(exportSave(value))}],'fixture.json',{type:'application/json'}));e.files=dt.files;e.dispatchEvent(new Event('change',{bubbles:true}));})()`);await delay(250);await click('.combat-map-tools button[title^="Cadrer"]');};
  const fixture=()=>{const s=createCombat('ui-layout-12');s.phase='Joueurs';s.actors.paragraphe.resources.reaction=0;return s;};
  const world=point=>evaluate(`(()=>{const e=document.querySelector('canvas'),r=e.getBoundingClientRect(),c=JSON.parse(e.dataset.camera);return{x:r.left+r.width/2+(${point.x}*32+c.x)*c.zoom,y:r.top+r.height/2+(${point.y}*32+c.y)*c.zoom}})()`);
  const drag=async(a,b)=>{await send('Input.dispatchMouseEvent',{type:'mouseMoved',...a});await send('Input.dispatchMouseEvent',{type:'mousePressed',...a,button:'left',buttons:1,clickCount:1});await send('Input.dispatchMouseEvent',{type:'mouseMoved',...b,button:'left',buttons:1});await delay(70);await send('Input.dispatchMouseEvent',{type:'mouseReleased',...b,button:'left',buttons:0,clickCount:1});await delay(100);};
  const ready=()=>{const s=createCombat('compact-ui',{secondEnemy:true,primary:'focus',secondary:'dagger'});s.phase='Joueurs';s.actors.camille.pos={x:0,y:0};s.actors.paragraphe.pos={x:2,y:0};s.actors.sentinelle.pos={x:3,y:2};s.actors.paragraphe.resources.reaction=0;s.actors.sentinelle.resources.reaction=0;return s;};
  const rollAll=async()=>{for(let n=0;n<150;n++){const s=await state();if(!s.rollTransaction)return s;await click('.throw-dice');}throw Error('Dice sequence did not end');};
  await until(`!!document.querySelector('.start-training')`,'free entry');await click('.start-training');let s=await state();if(!s.training||s.phase!=='Joueurs'||s.preparing||Object.keys(s.actors).length!==2)throw Error('Free mode did not start');
  if(!await evaluate(`new Promise(resolve=>{const i=new Image();i.onload=()=>resolve(i.naturalWidth>0);i.onerror=()=>resolve(false);i.src='/atelier/combat/mannequin.svg'})`))throw Error('Dummy artwork did not load');
  const round=s.round;await delay(1100);if((await state()).serial!==s.serial)throw Error('Passive dummy acted on its own');
  for(let n=0;n<3;n++)await click('.hand-tray .plugin-draw');s=await state();if(s.actors.camille.hand.length!==3)throw Error('Free draw failed');
  const cards=await evaluate(`(()=>{const r=document.querySelector('.hand-tray .plugin-card').getBoundingClientRect();return{w:r.width,h:r.height}})()`);if(Math.abs(cards.w-80)>1||Math.abs(cards.h-120)>1)throw Error('Cards differ from Atelier size '+JSON.stringify(cards));
  await click('.plugin-bar-left button');if(await evaluate(`!!document.querySelector('.plugin-fan-scroll')`))throw Error('Cards did not fold');await click('.plugin-bar-left button');if(!await evaluate(`!!document.querySelector('.plugin-fan-scroll')`))throw Error('Cards did not reopen');
  const orb=await evaluate(`document.querySelector('.attack-orb').getBoundingClientRect().width`);if(orb<50)throw Error('Attack is not prominent');
  await click('[data-command="ATTACK"]');await until(`!!document.querySelector('.roll-tray .prepared-dice')`,'attack preparation');const before=await state();await delay(500);if((await state()).rng!==before.rng||(await state()).actors.paragraphe.hp!==before.actors.paragraphe.hp)throw Error('Preparing attack rolled dice');await shot('training-attack-ready');
  await evaluate(`(()=>{const e=document.querySelector('[data-roll="attack-mode"]');e.value='secondary';e.dispatchEvent(new Event('change',{bubbles:true}));})()`);await delay(80);if(!await evaluate(`document.querySelector('.roll-parameters').textContent.includes('Dague')&&document.querySelector('.prepared-dice>strong').textContent==='1d4'`))throw Error('Secondary weapon parameters disagree with prepared dice');await evaluate(`(()=>{const e=document.querySelector('[data-roll="attack-mode"]');e.value='attack';e.dispatchEvent(new Event('change',{bubbles:true}));})()`);await delay(80);
  await click('.throw-dice');s=await rollAll();if(s.actors.paragraphe.hp===before.actors.paragraphe.hp&&s.events.at(-1)?.type!=='miss')throw Error('Manual attack had no result');
  await click('[data-command="ATTACK"]');await click('.throw-dice');s=await rollAll();if(s.round!==round||s.actors.camille.resources.action!==1)throw Error('Free action ended round or exhausted actions');
  await click('.end-turn');s=await rollAll();if(s.round!==round+1||s.phase!=='Joueurs')throw Error('Explicit end-round failed');
  // Every Camille signature can be selected in the trainer; each random pool needs a click.
  const cases=[['talons','bonus'],['blackout','bonus'],['grasp','actions'],['omen','bonus'],['echoes','bonus'],['feather','bonus'],['passage','actions'],['waltz','bonus']];
  for(const [id,tab] of cases){const v=createCombat('free-'+id,{training:true,godMode:true});v.testDice=Array(150).fill(2);await imported(v);await click(`[data-tab="${tab}"]`);await click(`[data-ability="${id}"]`);if(['passage','feather'].includes(id))await pointer(await world({x:4,y:0}));await click('.throw-dice');s=await rollAll();if(!s.actors.camille.used.includes(id))throw Error('Training ability failed '+id);}
  let v=createCombat('reactive-training',{training:true,godMode:true});v.testDice=Array(150).fill(2);await imported(v);await click('[data-command="TRAINING_THREAT"]');await until(`!!document.querySelector('.reaction-panel')`,'dummy threat');await click('[data-reaction="parry"]');if(!(await state()).rollTransaction)throw Error('Enemy dice did not wait for click');await shot('training-enemy-dice');s=await rollAll();if(s.phase!=='Joueurs'||s.pending)throw Error('Training threat did not resolve');
  v=createCombat('fate-training',{training:true,godMode:true});v.testDice=Array(150).fill(2);await imported(v);await click('[data-command="TRAINING_THREAT"]');await click('[data-reaction="fate"]');await pointer(await world({x:1.5,y:0}));await click('.throw-dice');s=await rollAll();if(!s.events.some(e=>e.type==='damage'&&e.detail.target==='paragraphe'))throw Error('Twisted Fate training failed');
  // Save/reload at the start of a critical continuation retains the exact prepared pool.
  v=createCombat('critical-training',{training:true});v.testDice=[6,2];await imported(v);await click('[data-command="ATTACK"]');await click('.throw-dice');s=await state();if(s.rollTransaction?.approved!==1)throw Error('Critical continuation not prepared');const hp=s.actors.paragraphe.hp;await send('Page.reload');await until(`!!document.querySelector('.throw-dice')`,'resume dice');if((await state()).actors.paragraphe.hp!==hp)throw Error('Reload resolved dice automatically');await click('.throw-dice');s=await rollAll();if(s.actors.paragraphe.hp>=hp)throw Error('Resumed critical did not resolve');
  const layouts=[];for(const [width,height] of [[1366,768],[1536,864],[1920,1080],[2560,1440]]){await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});await delay(160);await click('[data-command="ATTACK"]');await shot(`training-${width}x${height}`);const r=await evaluate(`(()=>{const d=document.querySelector('.battle-dock').getBoundingClientRect(),p=document.querySelector('.roll-tray').getBoundingClientRect();return{w:innerWidth,h:innerHeight,bottom:d.bottom,left:d.left,right:d.right,panel:p.toJSON(),scroll:document.documentElement.scrollHeight}})()`);if(r.bottom!==height||r.left!==0||r.right!==width||r.scroll>height||r.panel.top<54)throw Error('Layout overflow '+JSON.stringify(r));layouts.push(r);await click('.roll-heading>button');}
  // Combat also requires explicit initiative rolls; there is no automatic new-start d20.
  await send('Page.navigate',{url:origin+'/combat/'});await delay(200);await click('.settings-toggle');await click('[data-command="TRAINING"]');await click('.begin-round');s=await state();if(s.rollTransaction?.request.label!=='Initiative')throw Error('Combat initiative was automatic');await rollAll();
  if(errors.length)throw Error(errors.join('\n'));writeFileSync(path.join(output,'free-browser.json'),JSON.stringify({training:true,freeDraw:true,atelierCards:cards,manualAttacks:true,unlimitedActions:true,abilities:cases.map(v=>v[0]),reactiveDummy:true,criticalReload:true,manualInitiative:true,layouts,errors},null,2));console.log('PASS free mode, manual dice, critical reload, shared Atelier hand and prominent attack across four sizes');
}finally{ws?.close();child.kill();server.close();}
