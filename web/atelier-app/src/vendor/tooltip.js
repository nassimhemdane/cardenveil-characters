/** Shared Atelier tooltip action; also accepts rich, accessible content. */
export function tooltip(node,content){
 let tip=null,timer=null;
 function hide(){clearTimeout(timer);tip?.remove();tip=null;node.removeAttribute('aria-describedby');}
 function show(){hide();if(!content)return;timer=setTimeout(()=>{
  const data=typeof content==='string'?{text:content}:content;tip=document.createElement('div');tip.className='atelier-tooltip';tip.id='tip-'+crypto.randomUUID();tip.setAttribute('role','tooltip');
  tip.style.cssText='position:fixed;z-index:10000;pointer-events:none;background:var(--surface,#fff);color:var(--text,#222521);font:14px/1.5 Inter,system-ui,sans-serif;padding:14px;border:1px solid var(--line,#ddd);border-radius:10px;max-width:min(350px,calc(100vw - 16px));max-height:calc(100dvh - 16px);overflow:hidden;box-shadow:0 8px 30px #0003;white-space:pre-line';
  if(data.image){const image=document.createElement('img');image.src=data.image;image.alt='';image.style.cssText='float:left;width:48px;height:48px;object-fit:cover;border-radius:6px;margin:0 12px 6px 0';tip.append(image);}
  if(data.title){const title=document.createElement('strong');title.textContent=data.title;tip.append(title,document.createElement('br'));}
  const text=document.createElement('span');text.textContent=data.text||'';tip.append(text);document.body.append(tip);node.setAttribute('aria-describedby',tip.id);
  const r=node.getBoundingClientRect(),t=tip.getBoundingClientRect();tip.style.left=Math.max(8,Math.min(innerWidth-t.width-8,r.left+r.width/2-t.width/2))+'px';tip.style.top=Math.max(8,Math.min(innerHeight-t.height-8,r.top-t.height-10>=8?r.top-t.height-10:r.bottom+10))+'px';
 },300);}
 node.addEventListener('mouseenter',show);node.addEventListener('mouseleave',hide);node.addEventListener('focus',show);node.addEventListener('blur',hide);node.addEventListener('click',hide);
 return{update(value){content=value;},destroy(){hide();for(const [event,fn] of [['mouseenter',show],['mouseleave',hide],['focus',show],['blur',hide],['click',hide]])node.removeEventListener(event,fn);}};
}
