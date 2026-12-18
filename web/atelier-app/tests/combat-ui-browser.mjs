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
  const until=async(fn,label)=>{for(let i=0;i<120;i++){if(await evaluate(fn))return;await delay(50);}throw Error('Timeout '+label+' '+await evaluate(`document.querySelector('.confirmation')?.textContent||document.querySelector('.combat-error')?.textContent||''`)+' '+errors.join(' | '));};
  const click=async selector=>{await evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e||e.disabled)throw Error('Missing control '+${JSON.stringify(selector)});e.click()})()`);await delay(60);};
  await until(`!!document.querySelector('.start-combat')`,'scenario');await evaluate(`(()=>{const e=document.querySelector('.scenario-copy input');e.value='ui-layout-12';e.dispatchEvent(new Event('input',{bubbles:true}))})()`);await click('.start-combat');await until(`!!document.querySelector('.begin-round')`,'preparation');await click('.begin-round');
  await until(`!!document.querySelector('.reaction-panel')`,'reaction');
  const output=path.join(publicRoot,'../../.tmp/combat-ui');mkdirSync(output,{recursive:true});
  const checkpoints=[];
  for(const [width,height] of [[1920,1080],[1536,864],[1366,768],[2560,1440]]){
   await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});await delay(250);await click('.combat-map-tools button[title^="Cadrer"]');
   await send('Page.captureScreenshot',{format:'png'});await until(`document.querySelector('.combat-vtt canvas').width===innerWidth`,'canvas backing resize');
   const metrics=await evaluate(`(()=>{const stage=document.querySelector('.combat-stage'),canvas=document.querySelector('.combat-vtt canvas'),r=stage.getBoundingClientRect(),buttons=[...document.querySelectorAll('.hotbar,.end-turn,.player-hud,.initiative-panel,.round-panel')].map(e=>{const r=e.getBoundingClientRect();return{left:r.left,top:r.top,right:r.right,bottom:r.bottom}}),actors=[...document.querySelectorAll('[data-actor]')].map(e=>{const r=e.getBoundingClientRect();return{style:e.getAttribute('style'),parent:e.parentElement.getBoundingClientRect().toJSON(),computed:getComputedStyle(e).transform,id:e.dataset.actor,left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width}});return{width:innerWidth,height:innerHeight,scroll:document.documentElement.scrollHeight,canvas:{w:canvas.clientWidth,h:canvas.clientHeight,backing:canvas.width,parent:canvas.parentElement.getBoundingClientRect().toJSON(),camera:JSON.parse(canvas.dataset.camera)},stage:{w:r.width,h:r.height},buttons,actors,bg:getComputedStyle(document.querySelector('.hotbar')).backgroundColor}})()`);
   const diagnostic=await send('Page.captureScreenshot',{format:'png'});writeFileSync(path.join(output,`current.png`),Buffer.from(diagnostic.data,'base64'));
   if(metrics.scroll>height+1)throw Error('Global vertical scroll '+JSON.stringify(metrics));
   if(metrics.canvas.w<width-2||metrics.canvas.h<height-60)throw Error('Canvas does not fill viewport '+JSON.stringify(metrics));
   for(const r of [...metrics.buttons,...metrics.actors])if(r.left<0||r.top<0||r.right>width+1||r.bottom>height+1)throw Error('Control or actor outside viewport '+JSON.stringify(r));
   for(const actor of metrics.actors){const x=width/2+((actor.id==='camille'?-160:160)+metrics.canvas.camera.x)*metrics.canvas.camera.zoom,y=54+metrics.canvas.h/2+metrics.canvas.camera.y*metrics.canvas.camera.zoom;if(Math.abs((actor.left+actor.right)/2-x)>2||Math.abs((actor.top+actor.bottom)/2-y)>2)throw Error('Token hit target detached from drawing '+JSON.stringify({actor,x,y}));}
   if(Math.abs(metrics.canvas.backing-width)>2)throw Error('Canvas backing resolution stale '+JSON.stringify(metrics.canvas));
   if(metrics.actors[0].width<40)throw Error('Camille is too small');
   if(!await evaluate(`(()=>{const e=document.querySelector('.journal-controls'),r=e.getBoundingClientRect(),body=document.querySelector('.journal-panel .floating-body').getBoundingClientRect();return r.height>20&&r.top>=body.top-1&&r.bottom<=body.bottom+1})()`))throw Error('Journal controls hidden');
   checkpoints.push(metrics);const shot=await send('Page.captureScreenshot',{format:'png'});writeFileSync(path.join(output,`hud-${width}x${height}.png`),Buffer.from(shot.data,'base64'));
  }
  await send('Emulation.setDeviceMetricsOverride',{width:1366,height:768,deviceScaleFactor:2,mobile:false});await click('.combat-map-tools button[title^="Cadrer"]');await send('Page.captureScreenshot',{format:'png'});await until(`document.querySelector('.combat-vtt canvas').width===2732`,'DPR2 backing resolution');
  await send('Emulation.setDeviceMetricsOverride',{width:1366,height:768,deviceScaleFactor:1,mobile:false});await delay(200);
  const fullButton=await evaluate(`(()=>{const r=document.querySelector('.combat-map-tools button:last-child').getBoundingClientRect();return{x:r.left+r.width/2,y:r.top+r.height/2}})()`);
  await send('Input.dispatchMouseEvent',{type:'mousePressed',...fullButton,button:'left',buttons:1,clickCount:1});await send('Input.dispatchMouseEvent',{type:'mouseReleased',...fullButton,button:'left',buttons:0,clickCount:1});await until(`!!document.fullscreenElement||document.querySelector('.viewport-fullscreen')`,'fullscreen');const fullscreenMode=await evaluate(`document.fullscreenElement?'native':'viewport'`);
  if(fullscreenMode==='native')await evaluate(`document.exitFullscreen()`);else await click('.combat-map-tools button:last-child');await until(`!document.fullscreenElement&&!document.querySelector('.viewport-fullscreen')`,'exit fullscreen');await click('.combat-map-tools button[title^="Cadrer"]');await click('.settings-toggle');
  await until(`!!document.querySelector('[data-control="speed"]')`,'settings');
  await evaluate(`document.querySelector('[data-control="speed"]').dispatchEvent(new KeyboardEvent('keydown',{key:'1',bubbles:true}))`);if(await evaluate(`!!document.querySelector('.ability-slot.chosen')`))throw Error('Hotkey activated while editing a select');
  const before=await evaluate(`document.querySelector('canvas').dataset.camera`);await evaluate(`document.querySelector('[data-control="speed"]').dispatchEvent(new WheelEvent('wheel',{deltaY:80,bubbles:true}))`);if(before!==await evaluate(`document.querySelector('canvas').dataset.camera`))throw Error('Overlay scroll changed camera');
  await click('.settings-panel .floating-title button:last-child');
  await click('.hand-toggle');await until(`!!document.querySelector('.plugin-hand')`,'shared hand');await click('.cards-panel .floating-title button:last-child');
  await evaluate(`document.querySelector('.portrait-button').focus();document.querySelector('.portrait-button').dispatchEvent(new KeyboardEvent('keydown',{key:'i',bubbles:true}))`);await until(`!!document.querySelector('.sheet-panel')`,'sheet shortcut');await until(`document.querySelector('.combat-sheet-grid')?.getBoundingClientRect().height>100`,'sheet visible');await click('.sheet-panel .floating-title button:last-child');
  await click('.settings-toggle');await evaluate(`(()=>{const e=document.querySelector('[data-control="speed"]');e.value='64';e.dispatchEvent(new Event('change',{bubbles:true}))})()`);await click('.settings-panel .floating-title button:last-child');
  for(let n=0;n<24;n++){if(await evaluate(`document.querySelector('.combat-stage').dataset.phase==='Joueurs'`))break;if(await evaluate(`!!document.querySelector('[data-reaction="pass"]')`))await click('[data-reaction="pass"]');else await delay(100);}
  await until(`!document.querySelector('.reaction-panel')&&document.querySelector('.combat-stage').dataset.phase==='Joueurs'`,'player phase');
  await click('.combat-map-tools button[title^="Cadrer"]');
  await delay(1900);const playerShot=await send('Page.captureScreenshot',{format:'png'});writeFileSync(path.join(output,'player-phase.png'),Buffer.from(playerShot.data,'base64'));
  const serial=await evaluate(`document.querySelector('.combat-stage').dataset.eventCount`);
  await click('[data-tab="actions"]');await click('[data-group="utility"]');await click('[data-ability="analysis"]');
  if(!await evaluate(`document.querySelector('.confirmation .primary').disabled`))throw Error('Missing target is allowed');
  await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))`);await delay(80);
  if(serial!==await evaluate(`document.querySelector('.combat-stage').dataset.eventCount`))throw Error('Enter bypassed target selection');
  await click('[data-actor="camille"]');if(!await evaluate(`document.querySelector('.confirmation .primary').disabled`))throw Error('Self accepted as enemy target');
  await click('[data-actor="paragraphe"]');await until(`!document.querySelector('.confirmation .primary').disabled`,'valid enemy target');
  await click('.confirmation button:last-child');
  const drag=async(from,to)=>{await send('Input.dispatchMouseEvent',{type:'mousePressed',...from,button:'left',buttons:1,clickCount:1});await send('Input.dispatchMouseEvent',{type:'mouseMoved',...to,button:'left',buttons:1});await delay(40);await send('Input.dispatchMouseEvent',{type:'mouseReleased',...to,button:'left',buttons:0,clickCount:1});await delay(80);};
  const enemy=await evaluate(`(()=>{const r=document.querySelector('[data-actor="paragraphe"]').getBoundingClientRect();return{x:r.left+r.width/2,y:r.top+r.height/2}})()`);await send('Input.dispatchMouseEvent',{type:'mousePressed',...enemy,button:'right',buttons:2,clickCount:1});await send('Input.dispatchMouseEvent',{type:'mouseReleased',...enemy,button:'right',buttons:0,clickCount:1});await until(`!!document.querySelector('.combat-token-menu')`,'context menu');await click('[data-context-action="analysis"]');await until(`!document.querySelector('.confirmation .primary').disabled`,'context target');await click('.confirmation button:last-child');
  const actorCenter=()=>evaluate(`(()=>{const r=document.querySelector('[data-actor="camille"]').getBoundingClientRect();return{x:r.left+r.width/2,y:r.top+r.height/2}})()`);
  let center=await actorCenter();await drag(center,{x:center.x+40,y:center.y+45});await until(`!!document.querySelector('.confirmation')`,'drag preview');
  if(serial!==await evaluate(`document.querySelector('.combat-stage').dataset.eventCount`))throw Error('Drag spent resources before confirmation');
  await click('.confirmation .primary');await until(`document.querySelector('.combat-stage').dataset.eventCount!==${JSON.stringify(serial)}`,'movement committed');
  await delay(200);const moved=await evaluate(`JSON.parse(localStorage.getItem('cardenveil-combat-v1')).state.actors.camille`);if(moved.pos.x===-5&&moved.pos.y===0)throw Error('Token did not move');
  await click('.hand-toggle');await click('.plugin-draw');await until(`document.querySelectorAll('[data-card-id]').length>0`,'draw cards');
  await click('[data-tab="capacities"]');await click('[data-ability="omen"]');await until(`!!document.querySelector('.hand-context strong')`,'contextual payment');
  if(!await evaluate(`document.querySelector('[data-card-id]').getBoundingClientRect().width>=78`))throw Error('Shared card geometry missing');
  const paymentShot=await send('Page.captureScreenshot',{format:'png'});writeFileSync(path.join(output,'payment.png'),Buffer.from(paymentShot.data,'base64'));
  await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))`);await delay(80);if(await evaluate(`!!document.querySelector('.confirmation')`))throw Error('Escape did not cancel');
  if(await evaluate(`!!document.querySelector('.cards-panel')`))await click('.cards-panel .floating-title button:last-child');
  const journal=await evaluate(`(()=>{const r=document.querySelector('.journal-panel .floating-title').getBoundingClientRect();return{x:r.left+60,y:r.top+r.height/2}})()`);await drag(journal,{x:550,y:235});
  const j=await evaluate(`document.querySelector('.journal-panel').getBoundingClientRect().toJSON()`);if(j.left<8||j.right>1366-7)throw Error('Panel drag escaped viewport');
  await drag({x:j.right-3,y:j.bottom-3},{x:j.right+37,y:j.bottom+22});const resized=await evaluate(`document.querySelector('.journal-panel').getBoundingClientRect().width`);if(resized<j.width+20)throw Error('Journal resize failed');
  await send('Page.navigate',{url:origin+'/atelier/'});await until(`!!document.querySelector('.initiative-toggle')`,'Atelier');await click('.initiative-toggle');await until(`!!document.querySelector('.initiative-overlay iframe')`,'shared initiative');
  await click('.initiative-overlay .floating-title button:first-child');if(!await evaluate(`document.querySelector('.initiative-overlay').classList.contains('panel-folded')`))throw Error('Initiative fold failed');await click('.initiative-overlay .floating-title button:last-child');await until(`!document.querySelector('.initiative-overlay')`,'initiative close');
  if(errors.length)throw Error(errors.join('\n'));writeFileSync(path.join(output,'layout.json'),JSON.stringify(checkpoints,null,2));writeFileSync(path.join(output,'interactions.json'),JSON.stringify({fullscreen:fullscreenMode,dpr2:true,typingSafe:true,targetValidation:true,contextMenu:true,keyboardCancel:true,dragPreview:true,dragCommit:true,payment:true,journalDrag:true,journalResize:true,initiative:true,browserErrors:errors},null,2));console.log('PASS layouts '+checkpoints.map(c=>c.width+'x'+c.height).join(', ')+'; targeting, drag, payment, panels, Initiative');
}finally{ws?.close();child.kill();server.close();}

