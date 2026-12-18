<script>
  // Shared shell extracted from InitiativeOverlay; drag/clamp follows CompactBubble.
  import {onMount} from 'svelte';
  import {clampFloatingPosition} from './vttState.js';
  let {id,title,children,onclose=null,folded=$bindable(false),movable=true,resizable=false,
    persistKey=null,class:className='',onfold=null,header=true}= $props();
  let node,box=$state(null),raised=$state(false),drag=null;
  function bounds(){const parent=node?.offsetParent;return{width:parent?.clientWidth||innerWidth,height:parent?.clientHeight||innerHeight};}
  function clamp(){if(!box||!node)return;const b=bounds(),r=node.getBoundingClientRect();box={...box,...clampFloatingPosition(box.x,box.y,Math.min(r.width,b.width-16),Math.min(r.height,b.height-16),b.width,b.height)};}
  function save(){if(!persistKey)return;try{localStorage.setItem(persistKey,JSON.stringify({box,folded}));}catch{}}
  function start(e){raised=true;if(!movable||e.button!==0||!e.target.closest('[data-panel-grip]')||e.target.closest('button,input,select,a'))return;
    const r=node.getBoundingClientRect(),p=node.offsetParent?.getBoundingClientRect()||{left:0,top:0};box={x:r.left-p.left,y:r.top-p.top,width:r.width,height:folded?undefined:r.height};drag={x:box.x,y:box.y,px:e.clientX,py:e.clientY};node.setPointerCapture(e.pointerId);e.preventDefault();e.stopPropagation();}
  function move(e){if(!drag)return;box={...box,x:drag.x+e.clientX-drag.px,y:drag.y+e.clientY-drag.py};clamp();e.stopPropagation();}
  function end(){if(!drag)return;drag=null;save();}
  function fold(){folded=!folded;onfold?.(folded);save();}
  export function reset(){box=null;folded=false;raised=false;if(persistKey)try{localStorage.removeItem(persistKey);}catch{}}
  onMount(()=>{try{const stored=persistKey&&JSON.parse(localStorage.getItem(persistKey));if(stored){if(Number.isFinite(stored.box?.x)&&Number.isFinite(stored.box?.y))box=stored.box;folded=!!stored.folded;}}catch{}
    const observer=new ResizeObserver(()=>clamp());if(node.offsetParent)observer.observe(node.offsetParent);queueMicrotask(clamp);return()=>observer.disconnect();});
</script>
<aside bind:this={node} {id} class={`floating-panel ${className}`} class:panel-folded={folded} class:panel-raised={raised} class:panel-resizable={resizable}
  aria-label={title} style={box?`left:${box.x}px;top:${box.y}px;right:auto;bottom:auto;${box.width?`width:${box.width}px;`:''}${box.height?`height:${box.height}px;`:''}`:undefined}
  onpointerdown={start} onpointermove={move} onpointerup={end} onpointercancel={end}
  onwheel={e=>e.stopPropagation()}>
  {#if header}<header class="floating-title" data-panel-grip><strong>{title}</strong><div><button onclick={fold} aria-label={`${folded?'Déplier':'Réduire'} ${title}`} aria-expanded={!folded}>{folded?'+':'−'}</button>{#if onclose}<button onclick={onclose} aria-label={`Fermer ${title}`}>×</button>{/if}</div></header>{/if}
  <div class="floating-body" hidden={folded}>{@render children?.()}</div>
</aside>
<style>
 .floating-panel{display:flex;flex-direction:column;position:absolute;pointer-events:auto;background:var(--surface,#fff);color:var(--text,#222521);border:1px solid var(--line,#e3e5e1);border-radius:var(--radius,12px);box-shadow:0 6px 22px #15201520;max-width:calc(100% - 16px);max-height:calc(100% - 16px);min-width:0;z-index:var(--panel-z,40)}
 .floating-title{flex-shrink:0;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 12px;border-bottom:1px solid var(--line,#e3e5e1);border-radius:inherit;background:var(--surface2,#f6f6f4);cursor:grab;touch-action:none;user-select:none;min-height:36px}
 .floating-title strong{font-size:14px;font-weight:700}.floating-title>div{display:flex;gap:4px}.floating-title button{background:var(--surface,#fff);color:inherit;border:1px solid var(--line,#e3e5e1);border-radius:5px;font-size:18px;line-height:22px;min-width:26px;cursor:pointer;padding:0 5px}
 .floating-body{flex:1;min-height:0;max-height:none;overscroll-behavior:contain;overflow:auto;border-radius:inherit}.floating-body[hidden]{display:none}.panel-resizable{resize:both;overflow:hidden;min-width:210px;min-height:90px}
 .panel-folded{height:auto!important;min-height:0!important}.panel-folded .floating-title{border-bottom:0}.panel-raised{z-index:var(--panel-raised-z,75)}
</style>
