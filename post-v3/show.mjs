import {hasPhoto,photoBusy,removePhoto,croppedPhoto,onPhotoChange} from './photo.mjs';
const $=id=>document.getElementById(id);
const editor=$('editor'),name=$('nickname'),story=$('story'),button=$('see'),movie=$('movie'),issue=$('issue');
let task=null,file=null,mediaState=null,mode='',run=0;
const tidy=s=>s.replace(/[\u0000-\u0009\u000B-\u001F\u007F\u200B\u200E\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/gu,'').trim();
function view(next){
  mode=next;document.body.className=next;document.querySelector('article').hidden=!!next;
  $('develop').hidden=next!=='pending';$('screen').hidden=next!=='playing';window.scrollTo(0,0);
}
function validate(el,display=false){
  const ok=/[\p{L}\p{N}]/u.test(tidy(el.value)),hint=el===name?$('nameHint'):$('storyHint');
  if(display||ok){el.setAttribute('aria-invalid',String(!ok));hint.hidden=ok;
    hint.textContent=ok?'':el===name?'请写一个能念出来的小名。':'写一件想夸的小事，也可以点选上面的例子。'}
  return ok;
}
function changed(){
  const n=tidy(name.value);
  $('storyLabel').textContent=n?'今年，'+n+'做的哪件事让你特别想夸一夸？':'今年特别想夸孩子哪件事？';
  $('clear').hidden=!name.value&&!story.value&&!hasPhoto()&&!photoBusy();$('resetbar').hidden=true;issue.hidden=true;
  $('left').textContent=story.value.length+' / 120';button.disabled=!!task||photoBusy();
  const suggestions=[...$('prompts').querySelectorAll('button')];
  $('prompts').hidden=!!tidy(story.value)&&!suggestions.some(b=>b.dataset.example===story.value);
  for(const b of suggestions)b.setAttribute('aria-pressed',String(b.dataset.example===story.value));
}
for(const el of [name,story]){
  el.oninput=()=>{validate(el);changed()};
  el.addEventListener('paste',e=>{
    const data=e.clipboardData?.getData('text')||'';
    if(el.value.length+data.length-(el.selectionEnd-el.selectionStart)>el.maxLength){
      e.preventDefault();const hint=el===name?$('nameHint'):$('storyHint');hint.hidden=false;
      hint.textContent='超过 '+el.maxLength+' 个字符，请缩短后再贴。';
    }
  });
}
name.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();story.focus()}};
for(const b of $('prompts').querySelectorAll('button'))b.onclick=()=>{story.value=b.dataset.example;validate(story);changed()};
onPhotoChange(changed);
function releaseMovie(){
  const prior=mediaState;mediaState=null;prior?.controller.abort();
  movie.pause();movie.removeAttribute('src');movie.removeAttribute('poster');movie.load();
  $('save').removeAttribute('href');if(file){URL.revokeObjectURL(file);file=null}
}
function blank(){
  releaseMovie();removePhoto();editor.reset();name.value=story.value='';
  for(const el of [name,story])el.removeAttribute('aria-invalid');
  $('nameHint').hidden=$('storyHint').hidden=true;changed();
}
$('clear').onclick=()=>{$('resetbar').hidden=false;$('keep').focus()};
$('keep').onclick=()=>{$('resetbar').hidden=true;$('clear').focus()};
$('empty').onclick=()=>{blank();name.focus()};
function tracker(controller){
  const meter=$('meter'),headline=$('devtitle'),status=$('status');
  const start=performance.now(),counts=new Map(),complete=new Set(),seen=new Set();
  let active=true,last=start,phase='fetch',reading=0,lines=0,totalBytes=0,processed=0,target=1,retrying=false;
  const mark=label=>{if(!seen.has(label)){seen.add(label);performance.mark('star:'+label)}};
  function draw(){
    const elapsed=Math.floor((performance.now()-start)/1000);
    $('clock').textContent='已用 '+elapsed+' 秒';
    const loaded=[...counts.values()].reduce((a,b)=>a+b,0);
    if(phase==='fetch'){
      headline.textContent='正在准备北极邮袋';
      if(totalBytes){
        meter.value=52*loaded/totalBytes;
        status.textContent=(retrying?'正在重试未读完的素材。':'正在读取公共素材。')+
          (loaded/1e6).toFixed(1)+' / '+(totalBytes/1e6).toFixed(1)+' MB · '+complete.size+' 个文件已就绪';
      }else{meter.removeAttribute('value');status.textContent='正在打开本机制作工具。'}
    }else if(phase==='init'){
      headline.textContent='正在启动中文配音';meter.removeAttribute('value');status.textContent='正在本机解包并启动声音模型。';
    }else if(phase==='reading'){
      headline.textContent='圣诞老人正在读信';meter.value=54+18*reading/Math.max(1,lines);
      status.textContent='正在朗读第 '+(reading+1)+' / '+lines+' 句。';
    }else if(phase==='art'){
      headline.textContent='正在备齐书页和画面';
      meter.value=52*loaded/Math.max(1,totalBytes)+21;
      status.textContent='中文配音已完成。公共素材 '+(loaded/1e6).toFixed(1)+' / '+(totalBytes/1e6).toFixed(1)+' MB。';
    }else if(phase==='mix'){
      headline.textContent='正在对齐声音和书页';meter.removeAttribute('value');status.textContent='按每句实际朗读时长安排镜头。';
    }else if(phase==='film'){
      headline.textContent='正在把信装进短片';meter.value=75+21*processed/target;
      status.textContent='已合成 '+processed+' / '+target+' 个书页画面。';
    }else{
      headline.textContent='正在检查成片';meter.removeAttribute('value');status.textContent='正在封装有声 MP4 并检查播放。';
    }
    const timeout=phase==='reading'||phase==='init'?90000:phase==='film'?60000:45000;
    if(performance.now()-last>timeout&&!controller.signal.aborted)controller.abort('stall');
  }
  const timer=setInterval(draw,500);draw();
  return {stop:()=>{active=false;clearInterval(timer)},report(e){
    if(!active)return;last=performance.now();
    if(e.kind==='budget'){totalBytes=e.total}
    else if(e.kind==='retry'){counts.set(e.name,0);complete.delete(e.name);retrying=true}
    else if(e.kind==='asset'){
      counts.set(e.name,e.count);retrying=false;
      if(e.count===e.total)complete.add(e.name);if(e.count>0)mark('first-byte');
      if(totalBytes&&[...counts.values()].reduce((a,b)=>a+b,0)>=totalBytes*.05)mark('five-percent');
    }else if(e.kind==='init'){phase='init';mark('init')}
    else if(e.kind==='ready'){mark('ready')}
    else if(e.kind==='reading'){phase='reading';reading=e.index;lines=e.count}
    else if(e.kind==='spoken'){phase='art';mark('spoken')}
    else if(e.kind==='mix'){phase='mix';mark('mix')}
    else if(e.kind==='film'){phase='film';processed=e.done;target=e.total;mark('first-book-frame')}
    else if(e.kind==='wrap'){phase='wrap';mark('wrap')}
    draw();
  }};
}
function testVideo(src,duration,signal){
  return new Promise((resolve,reject)=>{
    const finish=(ok,why)=>{clearTimeout(timer);movie.removeEventListener('loadeddata',loaded);movie.removeEventListener('error',error);signal.removeEventListener('abort',stop);ok?resolve():reject(Error(why))};
    const loaded=()=>finish(movie.videoWidth===720&&movie.videoHeight===1280&&Math.abs(movie.duration-duration)<.18,'decode');
    const error=()=>finish(false,'source'),stop=()=>finish(false,'cancel');
    const timer=setTimeout(()=>finish(false,'source'),15000);
    signal.addEventListener('abort',stop,{once:true});movie.addEventListener('loadeddata',loaded);movie.addEventListener('error',error);
    movie.src=src;movie.load();
  });
}
function inlineVideo(blob,signal){
  return new Promise((resolve,reject)=>{
    const reader=new FileReader(),stop=()=>reader.abort();
    signal.addEventListener('abort',stop,{once:true});
    reader.onload=()=>resolve(reader.result);
    reader.onerror=()=>reject(Error('decode'));reader.onabort=()=>reject(Error('cancel'));
    reader.onloadend=()=>signal.removeEventListener('abort',stop);
    reader.readAsDataURL(blob);
  });
}
async function playable(result,signal){
  movie.poster=new URL('./preview.webp',import.meta.url).href;
  file=URL.createObjectURL(result.blob);
  const state={blob:result.blob,duration:result.duration,controller:new AbortController(),inline:false};
  mediaState=state;
  try{await testVideo(file,result.duration,signal)}
  catch(e){
    if(e.message!=='source'||signal.aborted)throw e;
    // Some WebKit media backends can download this Blob but cannot play its object URL.
    // An ephemeral media-only data URL previews the exact same bytes without a request.
    await showInline(state,signal);
  }
}
async function showInline(state,signal){
  state.inline=true;performance.mark('star:inline-media-fallback');
  const src=await inlineVideo(state.blob,signal);
  if(signal.aborted||mediaState!==state)throw Error('cancel');
  try{await testVideo(src,state.duration,signal)}catch{throw Error('decode')}
}
async function repairPlayback(){
  const state=mediaState;
  if(mode!=='playing'||!state||state.inline)return;
  const position=Number.isFinite(movie.currentTime)?movie.currentTime:0;
  const hint=$('saveHelp'),original=hint.textContent;
  hint.textContent='正在恢复本机播放，MP4 已经可以保存。';
  try{
    await showInline(state,state.controller.signal);
    if(mediaState!==state||mode!=='playing')return;
    if(position>.2 && position<state.duration-.2)movie.currentTime=position;
    hint.textContent=original;await play();
  }catch{
    if(mediaState===state && mode==='playing'){
      hint.textContent='可先保存 MP4，用系统播放器打开。';$('start').hidden=false;
    }
  }
}
async function play(){
  if(movie.error&&mediaState&&!mediaState.inline)return repairPlayback();
  try{await movie.play();$('start').hidden=true}catch{
    if(movie.error&&mediaState&&!mediaState.inline)return repairPlayback();
    if(mode==='playing')$('start').hidden=false;
  }
}
movie.addEventListener('error',()=>{
  if(mode!=='playing')return;
  if(mediaState?.inline&&movie.currentSrc.startsWith('data:')){
    $('saveHelp').textContent='可先保存 MP4，用系统播放器打开。';$('start').hidden=false;
  }else repairPlayback();
});
movie.onplaying=()=>{$('start').hidden=true};
movie.onended=()=>{$('start').hidden=false;$('start').querySelector('b').textContent='再看一次'};
$('start').onclick=()=>{if(movie.ended)movie.currentTime=0;play()};
$('again').onclick=()=>{movie.currentTime=0;play()};
$('edit').onclick=()=>{releaseMovie();view('');changed();story.focus({preventScroll:true})};
$('cancel').onclick=()=>{task?.abort('cancel');$('cancel').disabled=true};
function problem(code){
  if(code.startsWith('rare:'))return '“'+code.slice(5)+'” 暂时读不准。可换成常用同音字，再点生成。';
  if(code==='length')return '这句话有点长，请在中间加一个逗号，再点生成。';
  if(code==='browser')return '当前浏览器缺少本机配音能力。可先看样片，或在新版系统浏览器中打开。';
  if(code==='decode')return '这台浏览器没有成功播放成片。可重试，或在系统浏览器中打开。';
  if(code==='stall')return '制作暂时没有进展。文字和照片都还在，网络恢复后请点生成重试。';
  if(code==='asset'||code==='model')return '公共素材没有准备好。文字和照片都还在，请检查网络，再点生成重试。';
  return '本次制作未完成。文字和照片都还在，请点生成重试。';
}
editor.onsubmit=async e=>{
  e.preventDefault();if(task||photoBusy())return;
  const n=validate(name,true),s=validate(story,true);if(!n||!s){(n?story:name).focus();return}
  const generation=++run,controller=new AbortController();task=controller;
  const snapshot=croppedPhoto(),nick=tidy(name.value),words=tidy(story.value);
  const tracking=tracker(controller);button.disabled=true;$('cancel').disabled=false;issue.hidden=true;
  $('portrait').src=new URL('./seal.webp',import.meta.url).href;view('pending');$('devtitle').focus({preventScroll:true});
  performance.clearMarks();performance.mark('star:click');
  let stopImport;
  try{
    const canceled=new Promise((_,reject)=>{stopImport=()=>reject(Error('cancel'));controller.signal.addEventListener('abort',stopImport,{once:true})});
    const {make}=await Promise.race([import('./film.mjs?edition=3.2'),canceled]);
    if(controller.signal.aborted)throw Error('cancel');
    tracking.report({kind:'budget',total:Object.values(self.STAR_ASSETS).reduce((a,b)=>a+b,0)});
    const result=await make(nick,words,snapshot,tracking.report,controller.signal);
    if(controller.signal.aborted)throw Error('cancel');
    await playable(result,controller.signal);if(controller.signal.aborted)throw Error('cancel');
    $('save').href=file;
    $('saveHelp').textContent=Math.round(movie.duration)+' 秒 · '+(result.blob.size/1e6).toFixed(1)+' MB · 离开前请保存';
    $('start').querySelector('b').textContent='播放短片';$('start').hidden=true;view('playing');
    performance.mark('star:playable');movie.focus({preventScroll:true});play();
  }catch(err){
    if(generation!==run)return;
    releaseMovie();view('');const code=controller.signal.aborted?String(controller.signal.reason):String(err.message);
    if(code!=='cancel'){issue.textContent=problem(code);issue.hidden=false;issue.scrollIntoView({block:'nearest'})}
    button.focus({preventScroll:true});
  }finally{
    controller.signal.removeEventListener('abort',stopImport);tracking.stop();
    if(snapshot)snapshot.width=snapshot.height=1;
    if(generation===run){task=null;button.disabled=false;$('cancel').disabled=false}
  }
};
window.addEventListener('pagehide',()=>{run++;task?.abort('cancel');task=null;blank();view('')});
if('serviceWorker' in navigator)navigator.serviceWorker.register(new URL('../sw.js',import.meta.url),{updateViaCache:'none'}).catch(()=>{});
changed();
