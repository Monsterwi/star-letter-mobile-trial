const font=(n)=>n+'px StarBook,"KaiTi","STKaiti","Songti SC","Noto Serif CJK SC","PingFang SC","Microsoft YaHei",serif';
const endMark=/[，。！？；、：,.!?;:…]$/u;
export function letter(name,story){
  const words=story.replace(/\s*\n\s*/gu,'，').trim();
  const clauses=[];let part='';
  for(const char of words){
    part+=char;
    if(/[，。！？；,!?;]/u.test(char)||Array.from(part).length>=22){
      if(/[\p{L}\p{N}]/u.test(part))clauses.push(part.trim());
      else if(clauses.length)clauses[clauses.length-1]+=part;
      part='';
    }
  }
  if(part.trim()){
    if(/[\p{L}\p{N}]/u.test(part))clauses.push(part.trim());
    else if(clauses.length)clauses[clauses.length-1]+=part.trim();
  }
  const pages=[[]];
  for(const line of clauses){
    let page=pages.at(-1);
    if(page.length && Array.from(page.join('')+line).length>34){page=[];pages.push(page)}
    page.push(line);
  }
  let seal='闪光星',reply='这件事，我记住啦。';
  if(/帮|扶起|关心|安慰|分享|照顾/u.test(words)){seal='暖心星';reply='谢谢你带给别人的温暖。'}
  else if(/坚持|练习|每天|没有放弃|又试|终于|一遍/u.test(words)){seal='坚持星';reply='你的每一次努力，都算数。'}
  else if(/勇敢|第一次|紧张|害怕|鼓起/u.test(words)){seal='勇气星';reply='愿意试一试，就很了不起。'}
  let motif='star';
  if(/画笔|蜡笔/u.test(words)){
    motif='brush';
    if(/捡起|捡回|拾起/u.test(words)&&/帮|伙伴|别人/u.test(words))reply='你捡起画笔，也送出了温暖。';
    else if(/收好|收拾|整理/u.test(words))reply='你收好画笔的细心，我记住了。';
  }else if(/舞台|上台/u.test(words)&&/唱|歌/u.test(words)){
    motif='music';
    if(/唱完|整首|最后一句/u.test(words))reply='唱到最后一句，真勇敢！';
  }else if(/自行车|骑车|骑.{0,3}车/u.test(words)){motif='bicycle';reply='骑车的努力，我也记下了。'}
  else if(/小狗|狗狗/u.test(words)&&/照顾|陪|喂/u.test(words)){motif='paw';reply='你给小狗的温柔，我也看见了。'}
  else if(/饭桌|碗筷/u.test(words)&&/帮|收拾|送进/u.test(words)){motif='bowl';reply='你让饭桌边多了一份温暖。'}
  const clips=[{kind:'name',page:0,text:'亲爱的'+name+'。'}];
  pages.forEach((page,i)=>page.forEach((line,j)=>clips.push({kind:'body',page:i,clause:j,text:line+(endMark.test(line)?'':'。')})));
  clips.push({kind:'reply',page:pages.length-1,text:reply});
  return {name,pages,clips,seal,reply,motif};
}
const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)};
function star(ctx,x,y,r,fill){
  ctx.fillStyle=fill;ctx.beginPath();
  for(let i=0;i<10;i++){
    const a=Math.PI*i/5-Math.PI/2,n=i%2?r*.43:r;
    const X=x+n*Math.cos(a),Y=y+n*Math.sin(a);
    if(i)ctx.lineTo(X,Y);else ctx.moveTo(X,Y);
  }
  ctx.closePath();ctx.fill();
}
function text(ctx,s,size,x,y,color,max){
  ctx.font=font(size);ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=color;
  ctx.fillText(s,x,y,max);
}
function arrange(ctx,spans,width,initial,rows){
  for(let size=initial;size>=23;size-=1){
    ctx.font=font(size);let lines=[[]],w=0;
    spans.forEach((span,index)=>{
      for(const ch of span){
        const cw=ctx.measureText(ch).width;
        if(w+cw>width && w && !/[，。！？；、,.!?]/u.test(ch)){lines.push([]);w=0}
        lines.at(-1).push({ch,w:cw,index});w+=cw;
      }
    });
    if(lines.length<=rows || size===23)return {size,lines};
  }
}
function centeredLines(ctx,layout,cy,spacing,colors){
  const {lines,size}=layout;ctx.font=font(size);ctx.textAlign='left';ctx.textBaseline='middle';
  lines.forEach((line,i)=>{
    const width=line.reduce((v,c)=>v+c.w,0);
    let x=347-width/2,y=cy+(i-(lines.length-1)/2)*spacing;
    for(const char of line){
      ctx.fillStyle=colors(char.index);ctx.fillText(char.ch,x,y);x+=char.w;
    }
  });
}
function photoMount(ctx,photo){
  const w=226,h=w*1.25,x=347-w/2,y=360;
  ctx.save();ctx.translate(347,y+h/2);ctx.rotate(-.035);ctx.translate(-347,-(y+h/2));
  ctx.shadowColor='#57391d62';ctx.shadowBlur=11;ctx.shadowOffsetY=6;
  ctx.fillStyle='#fff4d8';ctx.fillRect(x-8,y-8,w+16,h+16);
  ctx.shadowColor='transparent';ctx.drawImage(photo,x,y,w,h);
  for(const [cx,cy,dx,dy] of [[x-7,y-7,1,1],[x+w+7,y-7,-1,1],[x-7,y+h+7,1,-1],[x+w+7,y+h+7,-1,-1]]){
    ctx.fillStyle='#9a763d';ctx.beginPath();ctx.moveTo(cx,cy);ctx.lineTo(cx+dx*23,cy);ctx.lineTo(cx,cy+dy*23);ctx.fill();
    ctx.strokeStyle='#d4b977';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(cx+dx*16,cy+dy*2);ctx.lineTo(cx+dx*2,cy+dy*16);ctx.stroke();
  }
  ctx.restore();
}
function compass(ctx,x,y,motif,scale=1){
  ctx.save();ctx.translate(x,y);ctx.scale(scale,scale);
  ctx.strokeStyle='#ad8954';ctx.lineWidth=1.8;
  for(const r of [44,49]){
    ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.stroke();
  }
  for(let i=0;i<12;i++){ctx.rotate(Math.PI/6);ctx.beginPath();ctx.moveTo(0,-40);ctx.lineTo(0,-35);ctx.stroke()}
  ctx.strokeStyle='#996d3e';ctx.fillStyle='#976a39';ctx.lineCap='round';ctx.lineJoin='round';ctx.lineWidth=3.3;
  const path=points=>{ctx.beginPath();points.forEach(([a,b],i)=>i?ctx.lineTo(a,b):ctx.moveTo(a,b));ctx.stroke()};
  const ring=(a,b,r)=>{ctx.beginPath();ctx.arc(a,b,r,0,2*Math.PI);ctx.stroke()};
  if(motif==='brush'){
    ctx.rotate(.48);path([[-5,-14],[-3,24],[3,24],[5,-14],[-5,-14]]);
    ctx.beginPath();ctx.moveTo(-5,-15);ctx.bezierCurveTo(-14,-23,1,-22,3,-30);
    ctx.bezierCurveTo(10,-24,12,-16,3,-14);ctx.closePath();ctx.fill();path([[-4,-7],[4,-7]]);
  }else if(motif==='music'){
    path([[-10,11],[-10,-17],[15,-23],[15,6]]);path([[-9,-10],[15,-16]]);
    for(const [a,b] of [[-16,14],[9,9]]){ctx.beginPath();ctx.ellipse(a,b,8,5,-.45,0,Math.PI*2);ctx.fill()}
  }else if(motif==='bicycle'){
    ring(-18,10,10);ring(18,10,10);path([[-18,10],[-7,-8],[3,10],[-18,10]]);
    path([[3,10],[13,-8],[18,10]]);path([[12,-8],[9,-15],[16,-15]]);path([[-12,-10],[-4,-10]]);
  }else if(motif==='paw'){
    for(const [a,b,rx,ry] of [[0,10,15,11],[-18,-3,5,8],[-6,-13,5,8],[7,-13,5,8],[18,-3,5,8]]){
      ctx.beginPath();ctx.ellipse(a,b,rx,ry,0,0,2*Math.PI);ctx.fill();
    }
  }else if(motif==='bowl'){
    ctx.beginPath();ctx.arc(0,0,21,0,Math.PI);ctx.stroke();path([[-21,0],[21,0]]);path([[-9,23],[9,23]]);
    path([[3,-3],[21,-22]]);path([[9,-3],[27,-20]]);
  }else star(ctx,0,0,29,'#a86b30');
  ctx.restore();
}
export function leaf(album,story,photo,clip){
  const c=document.createElement('canvas');c.width=720;c.height=1280;
  const ctx=c.getContext('2d',{alpha:false});ctx.drawImage(album,0,0,720,1280);
  text(ctx,'北 极 邮 局',24,192,245,'#876542',210);
  text(ctx,'星 光 册  ·  '+String(clip.page+1).padStart(2,'0'),23,510,245,'#876542',225);
  const names=arrange(ctx,['亲爱的'+story.name],504,59,2);
  centeredLines(ctx,names,photo?303:377,names.size*.96,()=>'#823523');
  if(photo){photoMount(ctx,photo);if(story.motif!=='star')compass(ctx,545,583,story.motif,.56)}
  else compass(ctx,347,503,story.motif);
  const page=story.pages[clip.page];
  const content=arrange(ctx,page,484,photo?43:49,photo?4:5);
  const color=idx=>{
    if(clip.kind==='name')return '#826e50';
    if(clip.kind==='body' && clip.clause===idx)return '#672c1d';
    return '#584532';
  };
  centeredLines(ctx,content,photo?774:728,content.size*1.31,color);
  const isLast=clip.kind==='reply';
  ctx.strokeStyle='#b59461';ctx.lineWidth=1;
  ctx.beginPath();ctx.moveTo(113,912);ctx.lineTo(584,912);ctx.stroke();
  if(isLast){
    text(ctx,story.reply,31,347,953,'#7a3726',468);
    text(ctx,'✦  '+story.seal+'  ✦',25,347,997,'#976423',295);
  }else{
    text(ctx,clip.page+1+' / '+story.pages.length,24,347,965,'#8a7151',115);
  }
  return c;
}
export function dissolve(ctx,from,to,position,turn=false){
  const p=smooth(position),w=720,h=1280;
  ctx.drawImage(from,0,0,w,h);
  if(turn){
    const edge=w*(1-p);ctx.save();ctx.beginPath();ctx.rect(edge,0,w-edge,h);ctx.clip();
    ctx.drawImage(to,0,0,w,h);ctx.restore();
    const size=38*Math.sin(Math.PI*p);
    if(size>1){
      const g=ctx.createLinearGradient(edge-size,0,edge+size,0);
      g.addColorStop(0,'#ffe8b800');g.addColorStop(.48,'#fff1caab');g.addColorStop(.52,'#5c3d2066');g.addColorStop(1,'#70461900');
      ctx.fillStyle=g;ctx.fillRect(edge-size,168,size*2,915);
    }
  }else{
    ctx.save();ctx.globalAlpha=p;
    const z=1+.016*(1-p);
    ctx.drawImage(to,(1-z)*w/2,(1-z)*h/2,w*z,h*z);ctx.restore();
  }
}
