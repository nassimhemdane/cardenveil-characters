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
  if(req.url.startsWith('/__test/')){const moduleName=req.url.slice(8);if(!['audio.js','juice.js','rules.js'].includes(moduleName)){res.writeHead(404).end();return;}res.writeHead(200,{'Content-Type':'application/javascript'});res.end(readFileSync(fileURLToPath(new URL('../src/combat/'+moduleName,import.meta.url))));return;}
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
  const output=path.join(publicRoot,'../../.tmp/combat-juice');mkdirSync(output,{recursive:true});
  const pointer=async(point,button='left')=>{await send('Input.dispatchMouseEvent',{type:'mouseMoved',...point});await send('Input.dispatchMouseEvent',{type:'mousePressed',...point,button,buttons:button==='right'?2:1,clickCount:1});await send('Input.dispatchMouseEvent',{type:'mouseReleased',...point,button,buttons:0,clickCount:1});await delay(80);};
  const click=async selector=>{if(selector==='.confirmation .primary'&&!await evaluate(`!!document.querySelector('.confirmation .primary')`))selector='.throw-dice';const q=await evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e||e.disabled)throw Error('Missing control '+${JSON.stringify(selector)});e.scrollIntoView({block:'nearest'});const r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,hit=document.elementFromPoint(x,y);if(!e.contains(hit))throw Error('Control occluded '+${JSON.stringify(selector)}+' by '+hit?.className);return{x,y}})()`);await pointer(q);for(let n=0;n<150;n++){if(!await evaluate(`document.querySelector('.combat-stage')?.dataset.rollPending==='true'`))break;const die=await evaluate(`(()=>{const e=document.querySelector('.throw-dice');if(!e||e.disabled)return null;const r=e.getBoundingClientRect();return{x:r.left+r.width/2,y:r.top+r.height/2}})()`);if(!die)break;await pointer(die);}};
  const shot=async name=>{const r=await send('Page.captureScreenshot',{format:'png'});writeFileSync(path.join(output,name+'.png'),Buffer.from(r.data,'base64'));};
  const state=async()=>{await until(`!!localStorage.getItem('cardenveil-combat-v1')`,'autosave');await delay(200);return evaluate(`JSON.parse(localStorage.getItem('cardenveil-combat-v1')).state`);};
  const imported=async value=>{await evaluate(`(()=>{const e=document.querySelector('.combat-import-input'),dt=new DataTransfer();dt.items.add(new File([${JSON.stringify(exportSave(value))}],'fixture.json',{type:'application/json'}));e.files=dt.files;e.dispatchEvent(new Event('change',{bubbles:true}));})()`);await delay(250);await click('.combat-map-tools button[title^="Cadrer"]');};
  const fixture=()=>{const s=createCombat('ui-layout-12');s.phase='Joueurs';s.actors.paragraphe.resources.reaction=0;return s;};
  const world=point=>evaluate(`(()=>{const e=document.querySelector('canvas'),r=e.getBoundingClientRect(),c=JSON.parse(e.dataset.camera);return{x:r.left+r.width/2+(${point.x}*32+c.x)*c.zoom,y:r.top+r.height/2+(${point.y}*32+c.y)*c.zoom}})()`);
  const drag=async(a,b)=>{await send('Input.dispatchMouseEvent',{type:'mouseMoved',...a});await send('Input.dispatchMouseEvent',{type:'mousePressed',...a,button:'left',buttons:1,clickCount:1});await send('Input.dispatchMouseEvent',{type:'mouseMoved',...b,button:'left',buttons:1});await delay(70);await send('Input.dispatchMouseEvent',{type:'mouseReleased',...b,button:'left',buttons:0,clickCount:1});await delay(100);};
  const ready=()=>{const s=createCombat('compact-ui',{secondEnemy:true,primary:'focus',secondary:'dagger'});s.phase='Joueurs';s.actors.camille.pos={x:0,y:0};s.actors.paragraphe.pos={x:2,y:0};s.actors.sentinelle.pos={x:3,y:2};s.actors.paragraphe.resources.reaction=0;s.actors.sentinelle.resources.reaction=0;return s;};
  await until(`!!document.querySelector('.start-combat')`,'lobby');await click('.start-combat');await until(`!!document.querySelector('.battle-dock')`,'dock');await imported(ready());
  const set=async(key,value)=>{await evaluate(`(()=>{const e=document.querySelector('[data-juice="'+${JSON.stringify(key)}+'"]');if(!e)throw Error('Missing juice setting');if(e.type==='checkbox')e.checked=${JSON.stringify(value)};else e.value=${JSON.stringify(String(value))};e.dispatchEvent(new Event(e.type==='range'?'input':'change',{bubbles:true}));})()`);await delay(60);};
  await click('.settings-toggle');await click('.juice-lab-toggle');const before=await state();
  const ids=await evaluate(`[...document.querySelector('[data-juice="demo"]').options].map(v=>v.value)`);
  for(const id of ['attack','passage','talons','fate','blackout','grasp','omen','echoes','feather','totem','smash','roar','sentinelStrike','sentinelShot']){
   await set('demo',id);await set('outcome',id==='attack'?'critical':'hit');await click('[data-juice="preview"]');await until(`Number(document.querySelector('.combat-stage').dataset.juiceCount)>0`,'cue '+id);
   if(['attack','grasp','feather','totem'].includes(id)){await delay(90);await shot('juice-'+id);}
  }
  const after=await state();if(JSON.stringify(before)!==JSON.stringify(after))throw Error('Demo changed the combat');
  await click('[data-juice="preview"]');await delay(60);await evaluate(`(()=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'));})()`);await delay(100);if(await evaluate(`Number(document.querySelector('.combat-stage').dataset.juiceCount)`))throw Error('Hidden tab retained cues');await evaluate(`(()=>{delete document.hidden;document.dispatchEvent(new Event('visibilitychange'));})()`);
  await set('profile','off');await click('[data-juice="preview"]');await delay(200);if(await evaluate(`Number(document.querySelector('.combat-stage').dataset.juiceCount)`))throw Error('Off mode still creates cues');
  await set('profile','normal');await set('mute',true);await set('blood','off');await click('[data-juice="preview"]');await delay(120);if(!await evaluate(`document.querySelector('.juice-lab').textContent.includes('running')`))throw Error('Audio did not unlock after real gestures');
  await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});await delay(100);if(!await evaluate(`document.querySelector('.combat-stage').classList.contains('reduce-motion')`))throw Error('Reduced motion ignored');
  await set('demo','attack');await set('outcome','critical');await click('[data-juice="preview"]');if(await evaluate(`document.querySelector('.combat-map').classList.contains('juice-kicking')`))throw Error('Reduced motion shakes camera');await shot('juice-reduced-motion');
  await send('Emulation.setEmulatedMedia',{features:[]});await set('mute',false);await set('blood','strong');await click('.settings-toggle');
  let s=ready();s.actors.sentinelle.hp=1;s.testDice=Array(40).fill(2);await imported(s);await click('[data-tab="actions"]');await click('[data-ability="attack"]');await click('[data-actor="sentinelle"]');await click('.confirmation .primary');await until(`Number(document.querySelector('.combat-stage').dataset.juiceCount)>0`,'actual impact');await delay(130);await shot('juice-death');
  await click('[data-command="FINISH"]');await delay(1200);if(await evaluate(`Number(document.querySelector('.combat-stage').dataset.juiceCount)`))throw Error('Finish retained old effects');
  await click('[data-command="RESET"]');if(await evaluate(`Number(document.querySelector('.combat-stage').dataset.juiceCount)`))throw Error('Reset retained effects');
  await imported(ready());await delay(100);if(await evaluate(`Number(document.querySelector('.combat-stage').dataset.juiceCount)`))throw Error('Import replayed historical effects');
  // Exercise actual synthesis with OfflineAudioContext; export a listening reference, not a borrowed asset.
  const audio=await evaluate(`(async()=>{const {synthesize}=await import('/__test/audio.js');const families=['slash','projectile','heavy','guard','talons','fate','crow','blackout','echoes','passage','feather','grasp','heal','initiative'];const ctx=new OfflineAudioContext(1,48000*8,48000),bus=ctx.createGain();bus.gain.value=.45;bus.connect(ctx.destination);families.forEach((f,i)=>synthesize(ctx,bus,f,i*.55,i+1,.7));const b=await ctx.startRendering(),d=b.getChannelData(0);let peak=0,energy=0;for(const x of d){if(!Number.isFinite(x))throw Error('Nonfinite sample');peak=Math.max(peak,Math.abs(x));energy+=x*x;}const bytes=new Uint8Array(44+d.length*2),view=new DataView(bytes.buffer);const str=(i,s)=>[...s].forEach((v,j)=>view.setUint8(i+j,v.charCodeAt(0)));str(0,'RIFF');view.setUint32(4,36+d.length*2,true);str(8,'WAVE');str(12,'fmt ');view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);view.setUint32(24,48000,true);view.setUint32(28,96000,true);view.setUint16(32,2,true);view.setUint16(34,16,true);str(36,'data');view.setUint32(40,d.length*2,true);d.forEach((x,i)=>view.setInt16(44+i*2,Math.max(-1,Math.min(1,x))*32767,true));let text='';for(let i=0;i<bytes.length;i+=8192)text+=String.fromCharCode(...bytes.subarray(i,i+8192));return{peak,energy,families,wav:btoa(text)}})()`);
  if(audio.peak<=0||audio.peak>=1||audio.energy<=0)throw Error('Invalid procedural audio '+audio.peak);writeFileSync(path.join(output,'sound-reference.wav'),Buffer.from(audio.wav,'base64'));delete audio.wav;
  await send('Page.reload');await until(`!!document.querySelector('.battle-dock')`,'reload');await delay(150);if(await evaluate(`Number(document.querySelector('.combat-stage').dataset.juiceCount)`))throw Error('Reload replayed effects');
  if(errors.length)throw Error(errors.join('\n'));writeFileSync(path.join(output,'juice-browser.json'),JSON.stringify({demoIds:ids,demoPreservesCombat:true,off:true,mute:true,reducedMotion:true,realDeath:true,finishResetImportClean:true,reloadClean:true,audio,errors},null,2));console.log('PASS juice: signatures, audio rendering, unchanged demo state, comfort settings and lifecycle cleanup');
}finally{ws?.close();child.kill();server.close();}
