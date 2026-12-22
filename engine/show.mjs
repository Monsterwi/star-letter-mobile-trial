import {make,warm,abort,clean} from './film.mjs';
const $=id=>document.getElementById(id);
const [editor,child,story,examples,reset,clear,button,screen,pending,movie,play,save,stage,issue,portrait]=['editor','nickname','story','prompts','resetbar','clear','see','screen','develop','movie','start','save','status','issue','portrait'].map($);
const envelope=document.querySelector('article');
const buttons=Array.from(examples.querySelectorAll('button'));
const asset=f=>window.northAssets?window.northAssets(f):new URL('./engine/'+f,document.baseURI).href;
let shareFile=null;
let file=null,busy=false,at=0,timer=null,phrase='',step=0;
const tidy=s=>s.replace(/[\u0000-\u0009\u000B-\u001F\u007F\u200B\u200E\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/gu,'').trim().replace(/\s+/gu,' ');
function valid(input,visible=false){
 const isName=input===child;
 const ok=/[\p{L}\p{N}]/u.test(tidy(input.value));
 const hint=$(isName?'nameHint':'storyHint');
 if(visible||ok){input.setAttribute('aria-invalid',String(!ok));hint.hidden=ok;
 hint.textContent=ok?'':isName?'请写一个能念出来的名字，小名就好。':'请写一件想夸他的事，也可以点一个例子。'}
 return ok;
}
function changes(){
 clear.hidden=!child.value&&!story.value;
 $('left').textContent=story.value.length+' / 120';
 let custom=!!story.value.trim()&&!buttons.some(b=>b.dataset.example===story.value);
 examples.hidden=custom;
 for(const b of buttons){b.disabled=custom;b.setAttribute('aria-pressed',String(b.dataset.example===story.value))}
 reset.hidden=true;issue.hidden=true;issue.textContent='';
}
function prepare(){if(valid(child)&&!busy&&window.Worker&&window.VideoEncoder){try{warm()}catch{}}}
for(const el of [child,story]){
 el.addEventListener('input',()=>{valid(el);changes()});
 el.addEventListener('paste',e=>{
 const text=e.clipboardData?.getData('text')||'';
 if(text.length+el.value.length-(el.selectionEnd-el.selectionStart)>el.maxLength){
 e.preventDefault();
 const tip=el===child?$('nameHint'):$('storyHint');tip.hidden=false;
 tip.textContent=el===child?'这段称呼比 24 个字长，请缩短后再贴。':'这段话超过 120 个字，请缩短后再贴，以免漏掉结尾。';
 }
 });
}
child.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();story.focus()}});
for(const b of buttons)b.addEventListener('click',()=>{
 if(b.disabled||examples.hidden)return;story.value=story.value===b.dataset.example?'':b.dataset.example;
 valid(story);changes();
});
clear.onclick=()=>{reset.hidden=false;$('keep').focus()};
$('keep').onclick=()=>{reset.hidden=true;clear.focus()};
function revoke(){
 shareFile=null;
 movie.pause();movie.removeAttribute('src');movie.load();save.removeAttribute('href');
 if(file){URL.revokeObjectURL(file);file=null}
}
function blank(){
 revoke();editor.reset();child.value='';story.value='';$('storyHint').hidden=$('nameHint').hidden=true;
 for(const item of [child,story])item.removeAttribute('aria-invalid');changes()
}
$('empty').onclick=()=>{blank();child.focus()};
function mode(which){
 document.body.className=which;
 envelope.hidden=which!=='';
 pending.hidden=which!=='pending';
 screen.hidden=which!=='playing';
 if(which!=='pending')clearInterval(timer);
 window.scrollTo(0,0);
}
function refresh(){
 const secs=Math.max(0,Math.floor((performance.now()-at)/1000));
 if(step===1||step===2)stage.textContent=phrase+(secs>2?'　已用 '+secs+' 秒':'');
}
function update(k,v={}){
 const meter=$('meter'),title=$('devtitle');
 function headline(t){if(title.textContent!==t)title.textContent=t}
 if(k==='fetch'){
 step=0;headline('正在准备圣诞邮袋');meter.value=3+25*v.progress;
 stage.textContent=v.progress===1?'正在准备圣诞老人的声音。':'正在加载本地配音素材 '+Math.floor(100*v.progress)+'%，请保持页面打开。';
 }else if(k==='voice'){
 step=1;headline('圣诞老人正在读信');meter.value=31+24*v.k/v.count;
 phrase=v.count>1?'正在朗读第 '+(v.k+1)+' / '+v.count+' 页。':'正在朗读名字和你写的那件小事。';refresh();
 }else if(k==='film'){
 step=2;headline(v.value<.6?'正在把信放进短片':'正在点亮圣诞星');
 meter.value=Math.max(meter.value,50+47*v.value);
 phrase='正在合成画面和声音 '+Math.round(v.value*100)+'%。';refresh();
 }else{step=3;headline('短片准备好了');meter.value=99;stage.textContent='正在检查能否播放。'}
}
async function go(){
 try{await movie.play();play.hidden=true}catch{if(movie.paused)play.hidden=false}
}
movie.onplaying=()=>{play.hidden=true};
movie.onended=()=>{play.hidden=false;play.querySelector('b').textContent='再看一次'};
play.onclick=()=>{if(movie.ended)movie.currentTime=0;go()};
$('again').onclick=()=>{movie.currentTime=0;go()};
$('edit').onclick=()=>{revoke();mode('');changes();story.focus({preventScroll:true})};
$('cancel').onclick=()=>{$('cancel').disabled=true;abort()};
function checkMedia(result){
 return new Promise((done,no)=>{
 const end=()=>{clearTimeout(delay);movie.removeEventListener('loadeddata',loaded);movie.removeEventListener('error',failed)};
 const delay=setTimeout(()=>{end();no(Error('decode'))},28000);
 function loaded(){end();if(!movie.videoWidth||!movie.videoHeight||Math.abs(movie.duration-result.duration)>.16)no(Error('decode'));else done()}
 function failed(){end();no(Error('decode'))}
 movie.addEventListener('loadeddata',loaded);movie.addEventListener('error',failed);
 file=URL.createObjectURL(result.blob);movie.poster=asset('poster.jpg');movie.src=file;movie.load()
 })
}
editor.onsubmit=async e=>{
 e.preventDefault();if(busy)return;
 reset.hidden=true;
 const n=valid(child,true),s=valid(story,true);
 if(!n||!s){(n?story:child).focus();return}
 const nick=tidy(child.value),words=tidy(story.value);
 busy=true;button.disabled=true;issue.hidden=true;
 $('meter').value=1;step=0;at=performance.now();timer=setInterval(refresh,1000);
 $('cancel').disabled=false;portrait.src=asset('stamp.jpg');
 update('fetch',{progress:0});mode('pending');$('devtitle').focus({preventScroll:true});
 try{
 const result=await make(nick,words,update);
 if($('cancel').disabled)throw Error('cancel');
 await checkMedia(result);
 if($('cancel').disabled)throw Error('cancel');
 save.href=file;
 shareFile=new File([result.blob],'给你的星星.mp4',{type:'video/mp4'});
 $('meter').value=100;
 const len=Math.round(movie.duration);
 $('saveHelp').textContent=(len>=60?Math.floor(len/60)+' 分 ':'')+(len%60)+' 秒 · '+(result.blob.size/1048576).toFixed(1)+' MB · 请在离开前保存';
 play.hidden=true;play.querySelector('b').textContent='播放短片';mode('playing');
 movie.focus({preventScroll:true});go();
 }catch(err){
 revoke();mode('');const code=String(err.message||err);
 if(code!=='cancel'){
 const reason=code.startsWith('rare:')?'“'+code.slice(5)+'” 暂时读不准，试试用同音的常用字。':code==='length'?'这一句有点长，请分成几句短话。':code==='decode'?'当前浏览器没能播放这段影片，请在新版 Chrome 或 Edge 中重试。':code==='browser'?'这台设备的浏览器不支持本地视频合成。请从微信右上角用系统浏览器打开，或换用近期版本的 Chrome。':code==='model'||code==='asset'||code.includes('fetch')?'素材没有加载完整，请连上 Wi-Fi，点生成按钮重试。':'影片没有合成成功，内容仍在。请关闭占用内存较多的页面，再试一次。';
 issue.hidden=false;issue.textContent=reason;
 if(!code.startsWith('rare:'))console.error('film',code.slice(0,100));
 issue.scrollIntoView({block:'nearest'});
 }
 button.focus({preventScroll:true})
 }finally{busy=false;button.disabled=false;$('cancel').disabled=false;clearInterval(timer);step=0}
};
window.addEventListener('pagehide',()=>{clean();blank();mode('')});
button.disabled=false;changes();
$('share').onclick=async()=>{
 if(!shareFile)return;
 try{
 if(navigator.canShare?.({files:[shareFile]})){await navigator.share({files:[shareFile]});return}
 }catch(e){if(e.name==='AbortError')return}
 $('saveHelp').textContent='请点保存 MP4，再从相册或文件发送。微信里若无法保存，请用右上角菜单在系统浏览器打开，再生成一次。';
};
