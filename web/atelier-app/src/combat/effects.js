import {palette} from './juice.js';
const clamp=v=>Math.max(0,Math.min(1,v));
export function progress(cue,now){const elapsed=now-cue.start,hold=cue.hold||0;return clamp((elapsed>120?Math.max(120,elapsed-hold):elapsed)/cue.duration);}
export function tokenPose(cues,id,now,reduced=false){
 const pose={x:0,y:0,rotation:0,scaleX:1,scaleY:1,alpha:1};if(reduced)return pose;
 for(const q of cues||[]){const p=progress(q,now);if(p>=1)continue;const wave=Math.sin(p*Math.PI),dx=(q.to?.x||0)-(q.from?.x||0),dy=(q.to?.y||0)-(q.from?.y||0),len=Math.hypot(dx,dy)||1;
  if(q.kind==='cast'&&q.source===id){pose.x+=dx/len*5*Math.sin(p*2*Math.PI);pose.y+=dy/len*5*Math.sin(p*2*Math.PI);pose.rotation+=.045*Math.sin(p*2*Math.PI);pose.scaleX+=.035*wave;pose.scaleY-=.035*wave;}
  if(q.kind==='impact'&&q.target===id){pose.x+=dx/len*(q.heavy?9:5)*wave;pose.y+=dy/len*5*wave;pose.rotation+=.07*Math.sin(p*4*Math.PI)*(1-p);}
  if(['totem','move'].includes(q.kind)&&(q.family==='crow'||q.teleport)&&q.source===id){pose.alpha*=Math.max(.15,Math.abs(2*p-1));pose.scaleX-=wave*.15;pose.scaleY+=wave*.12;}
  if(q.kind==='death'&&q.target===id){pose.rotation-=.2*wave;pose.scaleY-=.3*wave;}
 }
 return pose;
}
function feather(ctx,x,y,r,angle,color){ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.fillStyle=color;ctx.beginPath();ctx.ellipse(0,0,r*.26,r,0,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#c9d3dc99';ctx.lineWidth=.6;ctx.beginPath();ctx.moveTo(0,-r);ctx.lineTo(0,r);ctx.stroke();ctx.restore();}
function ring(ctx,x,y,r,color,width=2){ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();ctx.arc(x,y,Math.max(1,r),0,Math.PI*2);ctx.stroke();}

export function drawJuice(ctx,cues,actors,now,settings,reduced=false){
 if(settings.profile==='off')return;
 const scale=settings.profile==='subtle'?.65:settings.profile==='intense'?1.3:1;
 // Calm, static state markers: no full-map overlays or perpetual particle emitters.
 for(const a of Object.values(actors||{})){
  if(a.hp<=0)continue;const x=a.pos.x*32,y=a.pos.y*32,r=a.id==='paragraphe'?48:24;
  ctx.save();ctx.globalAlpha=.6;
  if(a.crow){ring(ctx,x,y,r+7,'#253344',2);for(let i=0;i<3;i++)feather(ctx,x+Math.cos(i*2.1)*(r+9),y+Math.sin(i*2.1)*(r+9),4,i,'#253344');}
  for(const c of a.conditions||[]){
   if(c.id==='marked'){ctx.strokeStyle='#a82e46';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x,y-r-16);ctx.lineTo(x+6,y-r-9);ctx.lineTo(x,y-r-2);ctx.lineTo(x-6,y-r-9);ctx.closePath();ctx.stroke();}
   if(c.id==='blind'){ctx.strokeStyle='#263343bb';ctx.lineWidth=6;ctx.beginPath();ctx.moveTo(x-r*.65,y);ctx.lineTo(x+r*.65,y);ctx.stroke();}
   if(c.id==='levitate'){ctx.fillStyle='#18212733';ctx.beginPath();ctx.ellipse(x,y+r+10,r*.8,5,0,0,Math.PI*2);ctx.fill();ring(ctx,x,y,r+6,'#7896aa',1.5);}
   if(c.id==='fear'){ctx.fillStyle='#9167a0';ctx.font='bold 14px sans-serif';ctx.fillText('!',x+r,y-r);}
  }ctx.restore();
 }
 for(const q of cues||[]){const p=progress(q,now);if(p>=1)continue;const from={x:(q.from?.x||0)*32,y:(q.from?.y||0)*32},to={x:(q.to?.x||0)*32,y:(q.to?.y||0)*32},color=palette(q.family),alpha=Math.min(1,(1-p)*2),r=(18+70*p)*scale;
  ctx.save();ctx.globalAlpha=alpha;ctx.lineCap='round';ctx.lineJoin='round';
  if(reduced||q.reduced){ring(ctx,to.x,to.y,32,color,2);ctx.restore();continue;}
  if(['cast','announce'].includes(q.kind)){
   ring(ctx,from.x,from.y,23+Math.sin(p*Math.PI)*9,color,1.5);
   if(!q.empty&&['slash','waltz','heavy'].includes(q.family)){const angle=Math.atan2(to.y-from.y,to.x-from.x);ctx.strokeStyle=color;ctx.lineWidth=q.family==='heavy'?7:3;ctx.beginPath();ctx.arc(from.x,from.y,32+Math.sin(p*Math.PI)*12,angle-1+p*.8,angle+.6+p*.8);ctx.stroke();}
   if(q.kind==='announce'){ctx.save();ctx.globalAlpha=.25;ctx.strokeStyle=color;ctx.lineWidth=1.5;ctx.setLineDash([5,7]);ctx.beginPath();ctx.moveTo(from.x,from.y);ctx.lineTo(to.x,to.y);ctx.stroke();ctx.restore();}
   if(q.kind==='cast'&&['projectile','magic','passage','fate','grasp','feather'].includes(q.family)){
    const t=Math.min(1,p*1.5),x=from.x+(to.x-from.x)*t,y=from.y+(to.y-from.y)*t;ctx.strokeStyle=color;ctx.lineWidth=q.family==='passage'?7:3;ctx.beginPath();ctx.moveTo(from.x+(to.x-from.x)*Math.max(0,t-.25),from.y+(to.y-from.y)*Math.max(0,t-.25));ctx.lineTo(x,y);ctx.stroke();ring(ctx,x,y,q.family==='grasp'?10:4,color,2);
   }
  }
  if(['impact','death'].includes(q.kind)){
   ring(ctx,to.x,to.y,r*(q.heavy?1.15:.65),q.crit?'#b98b42':color,q.heavy?3:1.5);
   for(let i=0;i<(q.heavy?12:6);i++){const angle=i*2.399+Number(q.eventId||1),dist=(12+p*(q.heavy?65:32))*scale,x=to.x+Math.cos(angle)*dist,y=to.y+Math.sin(angle)*dist;ctx.strokeStyle=color;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+Math.cos(angle)*6*(1-p),y+Math.sin(angle)*6*(1-p));ctx.stroke();}
   if(q.blood&&settings.blood!=='off'){const count=settings.blood==='strong'?18:7;ctx.fillStyle='#912d3d';for(let i=0;i<count;i++){const angle=i*2.399+1,dist=(8+p*(q.kind==='death'?95:48))*(.5+(i%5)/6);ctx.beginPath();ctx.ellipse(to.x+Math.cos(angle)*dist,to.y+Math.sin(angle)*dist+22*p*p,(2+i%3)*(1-p*.5),2,angle,0,Math.PI*2);ctx.fill();}}
   if(q.crit){ctx.strokeStyle='#e2bd73';ctx.lineWidth=2;ctx.strokeRect(to.x-r*.55,to.y-r*.55,r*1.1,r*1.1);}
  }
  if(['heal','reaction','condition','expire','initiative','totem'].includes(q.kind)||q.kind==='cast'&&!['slash','heavy','projectile'].includes(q.family)){
   const x=q.kind==='cast'?from.x:to.x,y=q.kind==='cast'?from.y:to.y;ring(ctx,x,y,23+p*30,color,q.kind==='reaction'?4:2);
   if(['guard','mark','omen'].includes(q.family)){ctx.strokeStyle=color;ctx.lineWidth=2;for(let i=0;i<4;i++){const angle=i*Math.PI/2+p*.4,xx=x+Math.cos(angle)*(30+8*p),yy=y+Math.sin(angle)*(30+8*p);ctx.beginPath();ctx.moveTo(xx-4,yy);ctx.lineTo(xx+4,yy);ctx.moveTo(xx,yy-4);ctx.lineTo(xx,yy+4);ctx.stroke();}}
  }
  if(['crow','blackout','echoes','feather','passage','grasp','talons','omen','waltz','fate'].includes(q.family)&&!['save','expire'].includes(q.kind)){
   const x=q.kind==='cast'?from.x:to.x,y=q.kind==='cast'?from.y:to.y;
   ctx.strokeStyle=color;ctx.lineWidth=2;
   if(q.family==='talons'){for(let i=-1;i<=1;i++){ctx.beginPath();ctx.moveTo(x-15+i*10,y-25);ctx.quadraticCurveTo(x+10+i*8,y,x-5+i*10,y+25);ctx.stroke();}}
   if(q.family==='omen'){ctx.save();ctx.translate(x,y);ctx.rotate(p*.25);ctx.strokeRect(-18,-18,36,36);ctx.rotate(Math.PI/4);ctx.strokeRect(-13,-13,26,26);ctx.restore();}
   if(q.family==='grasp'){ctx.beginPath();for(let i=0;i<45;i++){const t=i/44,xx=x+Math.sin(t*16+p*5)*(22-t*12),yy=y+20-t*70;i?ctx.lineTo(xx,yy):ctx.moveTo(xx,yy);}ctx.stroke();}
   if(q.family==='echoes'){for(const sign of [-1,1]){ctx.globalAlpha=alpha*.3;ring(ctx,x+sign*25*p,y,22,color,3);}ctx.globalAlpha=alpha;}
   if(q.family==='fate'){ctx.beginPath();ctx.moveTo(from.x,from.y);ctx.quadraticCurveTo((from.x+to.x)/2+45,(from.y+to.y)/2-40,to.x,to.y);ctx.stroke();}
   if(q.family==='blackout'){ctx.globalAlpha=alpha*.13;ctx.fillStyle=color;ctx.beginPath();ctx.ellipse(x,y,38+20*p,25+10*p,0,0,Math.PI*2);ctx.fill();ctx.globalAlpha=alpha;}
   for(let i=0;i<Math.round(9*scale);i++){const angle=i*2.399+p*1.4,dist=(18+55*p)*(i%2?.8:1.1);feather(ctx,x+Math.cos(angle)*dist,y+Math.sin(angle)*dist-(q.family==='grasp'?p*60:0),4+(i%3),angle+p*2,color);}
  }
  if(q.kind==='move'){
   if(q.teleport){ring(ctx,from.x,from.y,12+30*p,color,2);ring(ctx,to.x,to.y,36-20*p,color,2);}
   else{ctx.strokeStyle=color;ctx.globalAlpha=alpha*.35;ctx.lineWidth=q.forced?6:2;ctx.setLineDash([6,9]);ctx.beginPath();ctx.moveTo(from.x,from.y);ctx.lineTo(to.x,to.y);ctx.stroke();}
  }
  if(q.kind==='miss'||q.kind==='empty'||q.kind==='evade'){ctx.strokeStyle='#8c9a9e';ctx.lineWidth=2;ctx.setLineDash([3,5]);ctx.beginPath();ctx.moveTo(from.x,from.y);ctx.lineTo(to.x,to.y);ctx.stroke();}
  ctx.restore();
 }
}
