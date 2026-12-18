<script>
  let {embedded=false}=$props();
  import {onMount} from 'svelte';
  import {diceEvents} from './diceService.js';
  let active=$state(null),frame=$state(null),settled=$state(false),problem=$state(''),viewportHeight=$state(window.visualViewport?.height??innerHeight);
  let queue=[],timer=null,autoClose=null,portraitUrl=null;
  function releasePortrait(){if(portraitUrl){URL.revokeObjectURL(portraitUrl);portraitUrl=null;}}
  function show(request){clearTimeout(timer);clearTimeout(autoClose);releasePortrait();active=request;const portrait=request.data.portrait;if(typeof portrait==='string'&&portrait.startsWith('data:')){try{const [header,encoded]=portrait.split(',');const raw=atob(encoded);portraitUrl=URL.createObjectURL(new Blob([Uint8Array.from(raw,c=>c.charCodeAt(0))],{type:header.slice(5).split(';')[0]}));active={...request,data:{...request.data,portrait:portraitUrl}};}catch{active={...request,data:{...request.data,portrait:''}};}}settled=false;problem='';timer=setTimeout(()=>{problem='Le lancer n’a pas pu aboutir. Fermez puis relancez.';settled=true;active.reject(new Error(problem));},45000);}
  function close(){if(active&&!settled)active.reject(new Error("Animation fermée"));clearTimeout(timer);clearTimeout(autoClose);releasePortrait();active=null;settled=false;if(queue.length)show(queue.shift());}
  function url(data){const params=new URLSearchParams({label:data.label||'Lancer de dés',plainLabel:data.label||'Jet',formula:data.formula||'',playerId:data.playerId||'local-mj',rollId:data.rollId,playerName:data.playerName||'',portrait:data.portrait||'',portraitImage:data.portraitIsImage?'1':'0',self:'1',diceSpec:JSON.stringify(data.diceSpec),seed:String(data.seed),modifier:String(data.modifier||0),color:'#181818',keep:data.keep||'',zoomCrit:data.zoomCrit?'1':'0',noCrit:data.noCrit?'1':'0',critFrom:data.critFrom==null?'':String(data.critFrom),staged:data.staged?'1':'0'});if(data.rolls){params.set('rolls',data.rolls.join(','));params.set('types',data.diceTypes.join(','));params.set('total',String(data.total));}if(data.sound!==undefined)params.set('sound',String(data.sound));if(data.volume!==undefined)params.set('volume',String(data.volume));if(data.breakdown)params.set('breakdown',JSON.stringify(data.breakdown));if(data.tags)params.set('tags',data.tags);return '/atelier/dice.html?'+params;}
  onMount(()=>{
    const resize=()=>viewportHeight=window.visualViewport?.height??innerHeight;
    window.addEventListener('resize',resize);window.visualViewport?.addEventListener('resize',resize);
    const request=e=>{if(active&&!settled)queue.push(e.detail);else show(e.detail);};
    const message=e=>{
      if(e.origin!==location.origin||e.source!==frame?.contentWindow||e.data?.type!=='cardenveil-dice-result'||e.data.result?.rollId!==active?.data.rollId||settled)return;
      clearTimeout(timer);settled=true;const result=e.data.result;
      active.resolve(result);autoClose=setTimeout(close,6500);
    };
    const key=e=>{if(e.key==='Escape'&&settled)close();};
    diceEvents.addEventListener('roll',request);window.addEventListener('message',message);window.addEventListener('keydown',key);
    return()=>{releasePortrait();window.removeEventListener('resize',resize);window.visualViewport?.removeEventListener('resize',resize);diceEvents.removeEventListener('roll',request);window.removeEventListener('message',message);window.removeEventListener('keydown',key);clearTimeout(timer);clearTimeout(autoClose);};
  });
</script>
{#if active}<section class="dice-overlay" class:embedded style={`--dice-frame-height:${Math.max(140,Math.min(400,viewportHeight-88))}px;max-height:${viewportHeight-24}px`} role="dialog" aria-label="Lancer de dés 3D" aria-modal="false"><div class="dice-overlay-header"><span>{settled?'Résultat du lancer':'Les dés roulent…'}</span><button disabled={!settled&&!embedded} title="Fermer les dés" aria-label="Fermer les dés" onclick={close}>✕</button></div>{#key active.data.rollId}<iframe bind:this={frame} title="Dés 3D Cardenveil" src={url(active.data)} allow="autoplay"></iframe>{/key}{#if problem}<p role="alert">{problem}</p>{/if}</section>{/if}

<style>
.dice-overlay{position:fixed;z-index:1100;top:50%;left:50%;transform:translate(-50%,-50%);width:min(400px,calc(100vw - 24px));max-height:calc(100dvh - 24px);overflow:auto;background:var(--surface,#fff);border:1px solid #d6dfcd;border-radius:14px;box-shadow:0 18px 100px #26312955;color:var(--text,#263129)}
.dice-overlay-header{display:flex;flex-direction:row;justify-content:space-between;align-items:center;padding:10px 14px;border-bottom:1px solid #e1e6dc;font-size:12px;color:var(--muted,#58674e)}
.dice-overlay-header button{width:28px;height:28px;border:1px solid #d6dfcd;border-radius:50%;background:#f6f8f1;color:#344c31}
.dice-overlay iframe{display:block;width:100%;height:var(--dice-frame-height,390px);border:0;background:var(--surface,#fff)}
.dice-overlay>p{font-size:12px;padding:12px;color:#a83f38}


/* Keep the Atelier viewport placement in every host. */
.dice-overlay{top:auto;left:12px;right:auto;bottom:max(12px,env(safe-area-inset-bottom));transform:none;width:min(360px,calc(100vw - 24px));overflow:hidden;display:flex;flex-direction:column;border-color:#bbb;box-shadow:0 8px 36px #0003}
.dice-overlay-header{flex:none;min-height:42px;padding:6px 10px;color:#333}
.dice-overlay iframe{height:var(--dice-frame-height,380px);min-height:0;flex:0 1 auto}
.dice-overlay>p{flex:none;margin:0;padding:8px;font-size:11px}
.dice-overlay{width:min(360px,calc(100% - 24px))}
.dice-overlay.embedded{position:relative;inset:auto;transform:none;width:100%;max-height:210px!important;box-shadow:none;border:0;border-radius:0}.embedded iframe{height:170px}.embedded .dice-overlay-header{min-height:24px;padding:2px 6px}
</style>
