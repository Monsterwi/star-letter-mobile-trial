const limit=x=>Math.max(0,Math.min(1,x)), ease=x=>(x=limit(x),x*x*(3-2*x));
const font=(px,weight=400)=>weight+' '+px+'px Letter,"KaiTi","STKaiti","Noto Serif CJK SC","Microsoft YaHei",serif';
function star(ctx,x,y,rad,shade,angle=0) {
 ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.beginPath();
 for(let i=0;i<10;i++){const a=Math.PI*(.4*i*.5-.5),r=i%2?rad*.47:rad;ctx.lineTo(r*Math.cos(a),r*Math.sin(a))}
 ctx.closePath();ctx.fillStyle=shade;ctx.fill();ctx.restore();
}
function glint(ctx,x,y,r,a){
 ctx.save();ctx.translate(x,y);ctx.globalAlpha*=limit(a);
 const glow=ctx.createRadialGradient(0,0,0,0,0,r*2.4);
 glow.addColorStop(0,'#fffdda');glow.addColorStop(.24,'rgba(255,216,100,.79)');glow.addColorStop(1,'rgba(255,155,25,0)');
 ctx.fillStyle=glow;ctx.fillRect(-2.4*r,-2.4*r,4.8*r,4.8*r);
 ctx.fillStyle='#fffdf1';ctx.beginPath();
 ctx.moveTo(0,-r*1.5);ctx.quadraticCurveTo(r*.08,-r*.05,r,0);
 ctx.quadraticCurveTo(r*.08,r*.05,0,1.5*r);ctx.quadraticCurveTo(-r*.08,r*.05,-r,0);
 ctx.quadraticCurveTo(-r*.08,-r*.05,0,-1.5*r);ctx.fill();ctx.restore();
}
const punct=/[，。；！？：、”’）】》….!?:,]/u;
const terms=/[！。!？?]/;
export function pagesFor(n,s){
 let text=s.replace(/[\n\r]+/gu,'，').replace(/([，。、；.!？！?])，/gu,'$1');
 let list=[],letters=Array.from(text),begin=0;
 while(begin<letters.length){
 const rest=letters.length-begin;
 let end=letters.length;
 if(rest>40){
 const count=Math.ceil(rest/40),aim=Math.ceil(rest/count);
 let best=Infinity;
 for(let off=Math.max(10,aim-12);off<=40;off++){
 if(punct.test(letters[begin+off]))continue;
 const c=letters[begin+off-1];
 const score=Math.abs(aim-off)+(terms.test(c)?-18:punct.test(c)||c===' '?-13:0)+(rest-off<10?12:0);
 if(score<best){best=score;end=begin+off}
 }
 if(end===letters.length)end=begin+aim;
 }
 const msg=letters.slice(begin,end).join('').trim();
 if(msg)list.push(msg);
 begin=end;
 }
 const first=list[0];
 let speech=first;
 // Keep full sentences as the family wrote them. Address the child for a bare verb phrase.
 if(!first.startsWith(n)&&/^(学会|学着|学骑|终于|勇敢|坚持|摔|照顾|主动|帮助|帮|完成|尝试|开始|练习|看到|第一次|学了|自己|一个人|会|能够|懂得|每天|长大|站上|参加|独立|进步|克服|照看|认真|得了|拿到|成功|做了|送给|分享|不怕)/u.test(speech))speech='你'+speech;
 return list.map((body,k)=>{
 let line=k===0?'亲爱的'+n+'，'+speech:body;
 if(!/[。？！?!，、.；;…]$/u.test(line)) line+=k===list.length-1?'。':'，';
 return {body,line};
 });
}
function arrange(ctx,t,size,max,rows){
 const a=Array.from(t);
 for(let px=size;px>=22;px--){
 ctx.font=font(px);
 const widths=[0];for(const ch of a)widths.push(widths[widths.length-1]+ctx.measureText(ch).width);
 const all=widths[a.length];
 let best=null;
 for(let lines=1;lines<=rows;lines++){
 if(all>max*lines+.1)continue;
 const aim=all/lines;
 const map=new Map([[0,{v:0,lines:[]}]]);
 for(let r=0;r<lines;r++){
 const next=new Map();
 for(const [i,path]of map){
 for(let j=i+1;j<=a.length;j++){
 const w=widths[j]-widths[i];if(w>max+1)break;
 if(r===lines-1&&j!==a.length||j<a.length&&punct.test(a[j])||r<lines-1&&j===a.length)continue;
 const clause=punct.test(a[j-1])||a[j-1]===' ';
 const cost=path.v+((w-aim)/px)**2+(j===a.length||clause?0:8.7)+(j-i===1&&a.length>3?20:0);
 if(!next.has(j)||next.get(j).v>cost)next.set(j,{v:cost,lines:path.lines.concat(a.slice(i,j).join('').trim())});
 }
 }
 map.clear();for(const [i,q]of next)map.set(i,q);
 }
 if(map.has(a.length)){
 const res=map.get(a.length),v=res.v+lines*7;
 if(!best||v<best.v)best={v,lines:res.lines,px};
 if(lines<=1)break;
 }
 }
 if(best)return best;
 }
 const tokens=Array.from(t),step=Math.ceil(tokens.length/rows),parts=[];
 for(let i=0;i<tokens.length;i+=step)parts.push(tokens.slice(i,i+step).join(''));
 return {px:24,lines:parts};
}
function ink(ctx,s,x,y,max=506,stroke=.7){
 ctx.lineWidth=stroke;ctx.strokeStyle=ctx.fillStyle;
 if(stroke)ctx.strokeText(s,x,y,max);
 ctx.fillText(s,x,y,max)
}
export function signature(ctx,t,name,side){
 const first=side==='from',a=first?ease((t-1.44)/.5)*ease((5.61-t)/.47):ease((t-17.61)/.35)*ease((20.20-t)/.36);
 if(!a)return;
 ctx.save();
 ctx.globalAlpha=a;ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';
 const title=first?'给'+name+'的星星':name;
 let px=first?64:42;
 while(px>21){ctx.font=font(px);if(ctx.measureText(title).width<(first?556:505))break;px--}
 ctx.font=font(px);const wid=Math.min(first?556:505,ctx.measureText(title).width);
 let y=(first?1007:1047)+17*(1-a);
 ctx.shadowColor='rgba(22,12,26,.85)';ctx.shadowBlur=12;ctx.shadowOffsetY=4;ctx.fillStyle='#fff3ce';
 if(first){ctx.lineWidth=4.2;ctx.strokeStyle='#442338bb';ctx.strokeText(title,360,y,556)}
 ink(ctx,title,360,y,first?556:505,1.15);
 ctx.shadowBlur=7;ctx.shadowColor='rgba(88,18,7,.8)';ctx.shadowOffsetY=1;
 for(const side of [-1,1]){
 const x=360+side*(wid*.5+34);
 star(ctx,x,y-3,first?14:10,'#ffdc80',side*.25+.09*Math.sin(t*3));
 if(first)glint(ctx,x,y-3,12,.77+.21*Math.sin(t*3+side));
 }
 ctx.restore();
}
export function letterFrame(ctx,paper,name,page,k,total,time,duration){
 const t=time,d=duration,f=limit(t/d),fade=ease(t/.32),part=page.body;
 ctx.save();ctx.translate(360,640);
 const z=1.006+.018*ease(f)+.032*(1-fade);
 ctx.scale(z,z);ctx.rotate(-.005+.010*f);ctx.translate(-360,-640);
 ctx.drawImage(paper,0,0,720,1280);
 ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';
 const header=page.head??=arrange(ctx,'亲爱的'+name,63,500,2);
 const body=page.lines??=arrange(ctx,part,part.length<19?52:47,505,5);
 ctx.save();ctx.globalAlpha=ease((t-.10)/.38);ctx.fillStyle='#9a251b';
 ctx.font=font(header.px);
 header.lines.forEach((s,i)=>ink(ctx,s,360,367+(i-(header.lines.length-1)/2)*header.px*1.12+(1-fade)*14,505,1.32));
 ctx.strokeStyle='rgba(164,87,22,.57)';ctx.lineWidth=1.3;
 for(const a of [-1,1]){ctx.beginPath();ctx.moveTo(360+18*a,451);ctx.lineTo(360+192*a,451);ctx.stroke()}
 star(ctx,360,451,11,'#b07a29',0);ctx.restore();
 const lh=body.px*1.46;ctx.font=font(body.px);
 const points=body.lines.length;
 const start=658-lh*(points-1)*.5;
 let base=0;
 const intro=k===0?Math.min(1.9,.50+Array.from(name).length*.20+.30):.22;
 const read=(t-intro)/Math.max(1,d-intro-.59);
 for(let i=0;i<points;i++){
 const s=body.lines[i],y=start+lh*i;
 const pos=(read*part.length-base)/Math.max(1,s.length);
 base+=s.length;
 ctx.save();const progress=ease((t-.27-.088*i)/.44);
 ctx.globalAlpha=progress;ctx.fillStyle='#372218';
 ink(ctx,s,360,y+(1-progress)*9,510,.75);
 const width=Math.min(502,ctx.measureText(s).width);
 if(pos>0){
 const x=360-width*.5+width*limit(pos);
 ctx.strokeStyle='rgba(172,97,26,.41)';ctx.lineCap='round';ctx.lineWidth=2.25;
 ctx.beginPath();ctx.moveTo(360-width*.5,y+body.px*.63);ctx.lineTo(x,y+body.px*.63);ctx.stroke();
 if(pos<=1.03)glint(ctx,x,y+body.px*.63,7,ease(pos*7)*ease((1.06-pos)*6));
 }
 ctx.restore();
 }
 ctx.save();ctx.globalAlpha=ease((t-.7)/.55);if(k===total-1){
 ctx.font=font(38);ctx.fillStyle='#8a2a20';
 ink(ctx,'北极邮局',465,918,235,.6);
 ctx.strokeStyle='#a6392b';ctx.lineWidth=3.4;ctx.lineJoin='round';ctx.lineCap='round';
 ctx.translate(584,914);ctx.rotate(-.27);ctx.beginPath();ctx.moveTo(0,12);
 ctx.bezierCurveTo(-29,-4,-10,-19,0,-7);ctx.bezierCurveTo(9,-22,26,-5,0,12);ctx.stroke();
 }else{
 for(let j=0;j<total;j++)star(ctx,570-(total-1-j)*36,910,11,j<=k?'#b37420':'#cbb083');
 }
 ctx.restore();
 if(total>1){ctx.fillStyle='#976026';ctx.font=font(27);ink(ctx,String(k+1)+' / '+String(total),151,918,110,0)}
 for(const [x,y,rad,move] of [[360,224,15,0],[55,107,22,1.2],[150,1156,12,2.9],[671,322,10,1.9],[398,56,9,3.7]]){
 const pulse=(1+Math.cos(t*2.6+move))*.5;
 glint(ctx,x,y,rad*(.55+pulse*.83),.21+pulse*.61);
 }
 for(let i=0;i<16;i++){
 const a=t*.55+i*2.72;const x=i%2?55+i%6*7:676-i%5*10;
 const y=270+((i*97-t*(22+i*2.11)+8000)%721);
 glint(ctx,x+5*Math.sin(a),y,2.1+i%4,.39*(1+Math.cos(a)));
 }
 ctx.restore();
 ctx.save();ctx.fillStyle='rgba(255,251,225,.11)';ctx.globalAlpha=1-ease(t/.24);ctx.fillRect(0,0,720,1280);ctx.restore();
 ctx.save();ctx.font='16px sans-serif';ctx.fillStyle='#fff9e6a9';ctx.textAlign='right';
 ctx.shadowColor='#34211a';ctx.shadowBlur=3;ctx.fillText('AI 辅助制作',697,1248);ctx.restore()
}