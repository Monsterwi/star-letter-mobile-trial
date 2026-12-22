import * as M from './bunny.mjs';
import {pagesFor,letterFrame,signature} from './paper.mjs';
const dir=new URL('./engine/',document.baseURI);
const src=f=>window.northAssets?window.northAssets(f):new URL(f,dir).href;
const Hz=44100,FPS=25,pixels=[720,1280],per=Hz/FPS;
let staticMedia=null,worker=null,ready=false,job=null,progress=0,mainActive=false;
const post=(id,meta={})=>{if(job)job.show(id,meta)};
const fail=(err)=>{const current=job;job=null;if(current)current.reject(err)};
function releaseVoice(){
 if(worker)worker.terminate();
 worker=null;ready=false;progress=0;
}
function prepareVoice(){
 if(worker)return;
 worker=new Worker(src('narrate.js'));
 if(window.northVoices)worker.postMessage(window.northVoices);
 worker.onerror=e=>{releaseVoice();fail(Error('model'))};
 worker.onmessage=e=>{
 const evt=e.data;
 if(evt.kind==='loading'){
 progress=evt.p/evt.total;post('fetch',{progress});
 }else if(evt.kind==='ready'){
 ready=true;post('voice',{count:job?.lines?.length||1,k:0});
 }else if(evt.kind==='speech'&&job){
 job.pcm[evt.k]=evt.pcm;if(evt.k+1<job.lines.length)post('voice',{k:evt.k+1,count:job.lines.length});
 }else if(evt.kind==='done'&&job){
 const t=job;job=null;t.resolve(t.pcm);
 }else if(evt.kind==='error'){
 if(evt.message==='model')releaseVoice();
 fail(Error(evt.message));
 }
 };
 worker.postMessage({kind:'warm'});
}
function read(lines,show){
 prepareVoice();
 if(!ready)show('fetch',{progress});else show('voice',{k:0,count:lines.length});
 return new Promise((resolve,reject)=>{
 job={lines,pcm:[],resolve,reject,show};
 worker.postMessage({kind:'read',lines});
 })
}
async function fetchBlob(path){
 const r=await fetch(src(path),{credentials:'omit',referrerPolicy:'no-referrer'});
 if(!r.ok)throw Error('asset');
 return r.blob()
}
async function loadAll(){
 const c=new OfflineAudioContext(2,1,Hz);
 const snd=async f=>c.decodeAudioData(await(await fetchBlob(f)).arrayBuffer());
 const art=new Image();art.src=src('paper.jpg');
 const font=new FontFace('Letter','url("'+src('kai.ttf')+'")');
 const [one,two,open,close,bed]=await Promise.all([fetchBlob('from.mp4'),fetchBlob('to.mp4'),snd('from.mp3'),snd('to.mp3'),snd('bells.mp3'),font.load(),art.decode()]);
 document.fonts.add(font);
 return {one,two,open,close,bed,art}
}
export function warm(){
 if(!worker)prepareVoice();
 if(!staticMedia){staticMedia=loadAll();staticMedia.catch(()=>{staticMedia=null})}
}
let running=null;
export function abort(){
 if(running)running.abort();
 if(job){releaseVoice();fail(Error('cancel'))}
}
export function clean(){abort();releaseVoice();staticMedia=null}
function mix(sounds,pages,values){
 let start=313;
 for(let k=0;k<pages.length;k++){
 const pcm=values[k],page=pages[k];
 page.count=Math.ceil(Math.max(k?2.65:4.6,(pcm.length/24000)+(k?.90:1.16),page.body.length*.17+.9)*FPS);
 page.offset=start;page.delay=(k?.28:.46);
 start+=page.count;
 }
 let total=start+512;
 const audio=new AudioBuffer({numberOfChannels:2,sampleRate:Hz,length:total*per});
 for(let ch=0;ch<2;ch++){
 const y=audio.getChannelData(ch);
 const head=313*per,last=start*per,tail=512*per;
 y.set(sounds.open.getChannelData(ch).subarray(0,head),0);
 y.set(sounds.close.getChannelData(ch).subarray(0,tail),last);
 const pad=sounds.bed.getChannelData(ch);
 for(let ix=head;ix<last;ix++)y[ix]=pad[(ix-head)%pad.length]*Math.min(1,(ix-head)/5300,(last-ix)/9700);
 for(let k=0;k<pages.length;k++){
 const pcm=values[k],page=pages[k];
 const off=page.offset*per+Math.round(page.delay*Hz);
 const size=Math.ceil(pcm.length*Hz/24000);
 for(let n=0;n<size;n++){
 const u=n*24000/Hz,j=Math.floor(u),p=u-j;
 const x=(pcm[j]||0)*(1-p)+(pcm[j+1]||0)*p;
 y[off+n]+=x*1.6;
 y[off+n+1235]+=x*.055*(ch?1.25:.68);
 y[off+n+2029]+=x*.049*(ch?.69:1.22);
 y[off+n+3660]+=x*.026;
 y[off+n+5690]+=x*.013;
 }
 }
 for(let i=head;i<last;i++)y[i]=Math.tanh(y[i]*1.09)*.898;
 }
 return {audio,total}
}
function checked(signal){if(signal.aborted)throw Error('cancel')}
async function videoContext(){
 if(!window.isSecureContext||!window.VideoEncoder||!window.VideoDecoder)throw Error('browser');
 const supports=await M.canEncodeVideo('avc',{width:720,height:1280,bitrate:4600000});
 if(!supports)throw Error('browser');
 if(!(await M.canEncodeAudio('aac'))){
 const {registerAacEncoder}=await import('./aac.mjs');registerAacEncoder();
 }
}
export async function make(name,text,show){
 if(mainActive)throw Error('busy');
 mainActive=true;
 const controller=new AbortController();running=controller;
 const {signal}=controller;
 let mux;
 try{
 const pages=pagesFor(name,text);
 warm();
 const speak=read(pages.map(p=>p.line),show);
 const all=Promise.all([staticMedia,videoContext()]);
 // Keep the voice on its own worker. Start the snowy opening while it reads.
 const [media]=await Promise.race([all,speak.then(()=>all)]);
 checked(signal);
 const c=document.createElement('canvas');[c.width,c.height]=pixels;
 const ctx=c.getContext('2d',{alpha:false,desynchronized:false});ctx.imageSmoothingQuality='high';
 const target=new M.BufferTarget();
 mux=new M.Output({format:new M.Mp4OutputFormat({fastStart:'in-memory'}),target});
 const video=new M.CanvasSource(c,{codec:'avc',bitrate:2550000,keyFrameInterval:1,latencyMode:'quality'});
 const sound=new M.AudioBufferSource({codec:'aac',bitrate:160000});
 mux.addVideoTrack(video,{frameRate:FPS});mux.addAudioTrack(sound);await mux.start();
 let i=0,goal=0,alertFrame=0;
 async function addFrame(){
 checked(signal);
 await video.add(i++/FPS,1/FPS);
 if(goal&&i-alertFrame>=5){alertFrame=i;show('film',{value:i/goal,frame:i})}
 }
 const run=async(blob,side,expected)=>{
 const input=new M.Input({source:new M.BlobSource(blob),formats:M.ALL_FORMATS});
 try{
 const track=await input.getPrimaryVideoTrack();
 const sink=new M.VideoSampleSink(track);let j=0;
 for await(const sample of sink.samples()){
 try{
 const t=j/FPS;
 // Ease toward the letter as it opens and toward the star when the count ends.
 const beat=side==='from'?Math.max(0,Math.min(1,(t-5.6)/6)):Math.max(0,Math.min(1,(t-12)/4));
 const zoom=1+.032*beat*beat*(3-2*beat);
 const [w,h]=pixels;
 sample.draw(ctx,w*(1-zoom)*.5,h*(1-zoom)*.42,w*zoom,h*zoom);
 }finally{sample.close()}
 signature(ctx,j++/FPS,name,side);await addFrame();
 }
 if(j!==expected)throw Error('frames');
 }finally{input.dispose()}
 };
 const head=run(media.one,'from',313);
 const assembled=speak.then(values=>{
 checked(signal);
 const {audio,total}=mix(media,pages,values);
 goal=total;
 show('film',{value:i/goal,frame:i});
 return sound.add(audio).then(()=>sound.close())
 });
 const picture=Promise.all([head,speak]).then(async()=>{
 checked(signal);
 for(let k=0;k<pages.length;k++){
 let pg=pages[k];
 for(let m=0;m<pg.count;m++){
 letterFrame(ctx,media.art,name,pg,k,pages.length,m/FPS,pg.count/FPS);
 await addFrame();
 }
 }
 await run(media.two,'to',512);
 video.close()
 });
 await Promise.all([assembled,picture]);checked(signal);show('wrap');
 if(goal!==i)throw Error('frames');
 await mux.finalize();checked(signal);
 const blob=new Blob([target.buffer],{type:'video/mp4'});
 if(blob.size<100000)throw Error('encode');
 return {blob,duration:goal/FPS,count:pages.length};
 }catch(err){
 const interrupted=signal.aborted;
 if(job){releaseVoice();fail(Error('cancel'))}
 controller.abort();
 try{if(mux&&mux.state==='started')await mux.cancel()}catch{}
 if(interrupted)throw Error('cancel');
 throw err
 }finally{
 if(running===controller)running=null;
 mainActive=false;
 }
}