import './catalog.js';
import './public-assets.js';
import {letter,leaf,dissolve} from './book.mjs';

const FPS=25, SAMPLE=24000, tick=SAMPLE/FPS;
// A non-reference P picture whose 3600 macroblocks all copy the preceding IDR.
// Emitted by the same minih264 configuration (tools/static_repeat.py). Repeating
// it preserves both the decoded page and a 25 fps clock without another pixel pass.
const repeatPage=Uint8Array.of(0,0,0,6,1,225,60,0,112,140);
function check(signal){if(signal.aborted)throw Error('cancel')}
function interruptible(promise,signal){
  if(signal.aborted)return Promise.reject(Error('cancel'));
  return new Promise((resolve,reject)=>{
    const stop=()=>reject(Error('cancel'));
    signal.addEventListener('abort',stop,{once:true});
    promise.then(v=>{signal.removeEventListener('abort',stop);resolve(v)},e=>{signal.removeEventListener('abort',stop);reject(e)});
  });
}
function voice(clips,report,signal){
  return new Promise((resolve,reject)=>{
    const worker=new Worker(new URL('./voice-worker.js',import.meta.url)),audio=[];
    const done=(fn,value)=>{worker.terminate();signal.removeEventListener('abort',cancel);fn(value)};
    const cancel=()=>done(reject,Error('cancel'));
    signal.addEventListener('abort',cancel,{once:true});
    worker.onerror=()=>done(reject,Error('model'));
    worker.onmessage=({data:d})=>{
      if(d.kind==='error')done(reject,Error(d.reason));
      else if(d.kind==='done'){report({kind:'spoken'});done(resolve,audio)}
      else if(d.kind==='speech'){audio[d.index]={pcm:d.pcm,onset:d.onset,offset:d.offset}}
      else report(d);
    };
    worker.postMessage({lines:clips.map(c=>c.text)});
  });
}
async function picture(bytes){
  const blob=new Blob([bytes],{type:'image/webp'});
  if(typeof createImageBitmap==='function'){
    try{return await createImageBitmap(blob)}catch{}
  }
  const url=URL.createObjectURL(blob);
  try{const img=new Image();img.src=url;await img.decode();return img}finally{URL.revokeObjectURL(url)}
}
async function getMedia(report,signal,voiceDownloaded){
  const result={};
  async function collect(names){
    let next=0;
    async function lane(){
      while(next<names.length){
        const name=names[next++];
        result[name]=await readPublicAsset(name,signal,report);
      }
    }
    await Promise.all([lane(),lane()]);
  }
  await collect(['shots.json','album.webp','opening-edge.webp','ending-edge.webp','cards.wasm']);
  // Give the voice download the connection first. Fetch the fixed footage while the
  // worker compiles the model and reads the letter, instead of serializing that CPU time.
  await interruptible(voiceDownloaded,signal);
  await collect(['opening.avc','ending.avc','book.woff2','cast.bin']);
  const [album,openEdge,endEdge,cast]=await Promise.all([
    picture(result['album.webp']),picture(result['opening-edge.webp']),picture(result['ending-edge.webp']),unpackPublic(result['cast.bin'])
  ]);
  if(!document.fonts.check('17px StarBook','星') || ![...document.fonts].some(f=>f.family==='StarBook')){
    const face=new FontFace('StarBook',result['book.woff2']);await face.load();document.fonts.add(face);
  }
  return {album,openEdge,endEdge,cast:new Int16Array(cast),shots:JSON.parse(new TextDecoder().decode(result['shots.json'])),
    codec:result['cards.wasm'],opening:result['opening.avc'],ending:result['ending.avc']};
}
function schedule(story,speech,shots){
  let now=shots.opening.frames;
  const states=story.clips.map((clip,i)=>{
    const trans=i===0?9:clip.page!==story.clips[i-1].page?8:0;
    const start=now,audioTick=start+trans;
    const end=audioTick+Math.ceil(speech[i].pcm.length/tick)+(clip.kind==='reply'?6:3);
    now=end;return {clip,start,trans,audioTick,end,...speech[i]};
  });
  const exit=now,ending=exit+8,total=ending+shots.ending.frames;
  return {states,exit,ending,total};
}
function soundtrack(plan,media){
  const buffer=new AudioBuffer({numberOfChannels:1,length:plan.total*tick,sampleRate:SAMPLE});
  const y=buffer.getChannelData(0);
  const intro=media.shots.opening.frames*tick;
  for(let i=0;i<intro;i++)y[i]=media.cast[i]/32768;
  for(let i=intro;i<media.cast.length;i++)y[plan.ending*tick+i-intro]=media.cast[i]/32768;
  for(const state of plan.states)y.set(state.pcm,state.audioTick*tick);
  function bell(seconds,note,gain,length){
    const offset=Math.round(seconds*SAMPLE),samples=Math.min(y.length-offset,Math.floor(length*SAMPLE));
    const freq=440*Math.pow(2,(note-69)/12),f=2*Math.PI*freq/SAMPLE;
    for(let i=0;i<samples;i++){
      const t=i/SAMPLE,envelope=Math.min(1,t/.024,(samples-i)/740)*Math.exp(-t/(length*.27));
      y[offset+i]+=gain*envelope*(Math.sin(f*i)+.22*Math.sin(2.01*f*i)+.07*Math.sin(3.01*f*i));
    }
  }
  // An original celesta motif. Speech and count onsets use integer PCM/video clocks.
  const notes=[62,69,73,66,64,71,69,66];
  for(let t=.02,i=0;t<plan.total/FPS-.6;t+=1.24,i++)bell(t,notes[i%notes.length],.018,1.55);
  const endStart=plan.ending/FPS,ending=media.shots.ending;
  ending.cues.slice(2,5).forEach((cue,i)=>bell(endStart+cue.start+.02,69+i*3,.036,.49));
  [74,78,81,86].forEach((n,i)=>bell(endStart+ending.flash+i*.073,n,.052,1.39));
  for(let i=0;i<Math.min(y.length,2400);i++)y[y.length-1-i]*=i/2400;
  return buffer;
}
function codecWorker(wasm,signal){
  const worker=new Worker(new URL('./card-worker.js',import.meta.url));
  let wait=null;
  const fail=err=>{if(wait){const w=wait;wait=null;w.reject(err)}};
  const close=()=>{worker.terminate();fail(Error('cancel'));signal.removeEventListener('abort',close)};
  signal.addEventListener('abort',close,{once:true});
  worker.onerror=()=>fail(Error('encode'));
  worker.onmessage=({data})=>{
    if(data.error){fail(Error('encode'));return}
    if(wait){const w=wait;wait=null;w.resolve(data.packet||null)}
  };
  function send(data,transfer){
    check(signal);return new Promise((resolve,reject)=>{wait={resolve,reject};worker.postMessage(data,transfer)});
  }
  return {ready:send({init:wasm},[]),frame:(rgba,key)=>send({rgba:rgba.buffer,key},[rgba.buffer]),close};
}
function unpackAvc(annex,expected){
  const starts=[];
  for(let i=0;i+3<=annex.length;i++){
    if(annex[i]||annex[i+1])continue;
    const four=annex[i+2]===0 && annex[i+3]===1;
    if(four || annex[i+2]===1){
      const n=four?4:3;starts.push([i,i+n]);i+=n-1;
    }
  }
  const units=[];let size=0,key=false;
  for(let k=0;k<starts.length;k++){
    const data=annex.subarray(starts[k][1],starts[k+1]?.[0]??annex.length),type=data[0]&31;
    if(type===7 || type===8){
      const target=expected[type];
      if(data.length!==target.length || data.some((x,i)=>x!==target[i]))throw Error('codec');
    }else{units.push(data);size+=4+data.length;key ||= type===5}
  }
  if(!size)throw Error('encode');
  const out=new Uint8Array(size),view=new DataView(out.buffer);let pos=0;
  for(const unit of units){view.setUint32(pos,unit.length);out.set(unit,pos+4);pos+=unit.length+4}
  return {bytes:out,key};
}
function configFor(scene){
  const bytes=Uint8Array.from(atob(scene.description),ch=>ch.charCodeAt(0));
  const v=new DataView(bytes.buffer),spsLen=v.getUint16(6),ppsAt=8+spsLen+1,ppsLen=v.getUint16(ppsAt);
  return {expected:{7:bytes.slice(8,8+spsLen),8:bytes.slice(ppsAt+2,ppsAt+2+ppsLen)},
    meta:{decoderConfig:{codec:scene.codec,codedWidth:720,codedHeight:1280,description:bytes}}};
}
async function videoTrack(M,source,plan,story,media,photo,report,signal){
  const coded=codecWorker(media.codec,signal),{expected,meta}=configFor(media.shots.opening);
  let cursor=0,encoded=0;
  const total=plan.states.reduce((n,s)=>n+s.trans+1,8);
  const add=async(bytes,key,duration)=>{
    check(signal);
    await source.add(new M.EncodedPacket(bytes,key?'key':'delta',cursor/FPS,duration/FPS),cursor===0?meta:undefined);
    cursor+=duration;
  };
  async function fixed(side){
    const sc=media.shots[side],keys=new Set(sc.keys),packed=media[side];let offset=0;
    for(let i=0;i<sc.sizes.length;i++){
      const size=sc.sizes[i];await add(packed.subarray(offset,offset+size),keys.has(i),1);offset+=size;
    }
    if(offset!==packed.length)throw Error('asset');
  }
  const c=document.createElement('canvas');c.width=720;c.height=1280;
  const ctx=c.getContext('2d',{alpha:false,willReadFrequently:true});
  async function frame(duration,key){
    const raw=ctx.getImageData(0,0,c.width,c.height).data;
    const result=unpackAvc(await coded.frame(raw,key),expected);
    if(duration>1&&!result.key)throw Error('timeline');
    await add(result.bytes,result.key,1);
    for(let held=1;held<duration;held++)await add(repeatPage,false,1);
    report({kind:'film',done:++encoded,total});
  }
  let previous=media.openEdge;
  try{
    await coded.ready;await fixed('opening');
    for(const state of plan.states){
      const next=leaf(media.album,story,photo,state.clip);
      for(let i=0;i<state.trans;i++){
        dissolve(ctx,previous,next,(i+1)/(state.trans+1),state.start!==media.shots.opening.frames);
        await frame(1,i===0);
      }
      ctx.drawImage(next,0,0);await frame(state.end-state.audioTick,true);
      if(previous instanceof HTMLCanvasElement){previous.width=1;previous.height=1}
      previous=next;
    }
    for(let i=0;i<8;i++){
      dissolve(ctx,previous,media.endEdge,(i+1)/9);
      await frame(1,i===0);
    }
    if(cursor!==plan.ending)throw Error('timeline');
    await fixed('ending');
    if(cursor!==plan.total)throw Error('timeline');
    source.close();
  }finally{
    coded.close();c.width=c.height=1;
    if(previous instanceof HTMLCanvasElement){previous.width=1;previous.height=1}
  }
}
let audioExtension;
async function openMuxer(){
  const M=await import('./bunny.mjs');
  // Use one AAC clock across engines, including WebKit implementations that timestamp each native batch from zero.
  await(audioExtension??=import('./aac.mjs').then(a=>a.registerAacEncoder()).catch(e=>{audioExtension=null;throw e}));
  return M;
}
export async function make(name,storyText,photo,report,signal){
  if(!self.isSecureContext||!window.Worker||!window.WebAssembly||!window.DecompressionStream||!window.AudioBuffer)throw Error('browser');
  const story=letter(name,storyText);
  const controller=new AbortController(),stop=()=>controller.abort();
  signal.addEventListener('abort',stop,{once:true});if(signal.aborted)stop();
  let mux,media;
  try{
    const own=controller.signal;check(own);
    let startPictures;
    const voiceDownloaded=new Promise(resolve=>{startPictures=resolve});
    const onVoice=e=>{if(e.kind==='init')startPictures();report(e)};
    const [speech,art,M]=await interruptible(Promise.all([
      voice(story.clips,onVoice,own),getMedia(report,own,voiceDownloaded),
      interruptible(voiceDownloaded,own).then(openMuxer)
    ]),own);
    media=art;check(own);
    const plan=schedule(story,speech,media.shots);
    report({kind:'mix'});
    const audio=soundtrack(plan,media),target=new M.BufferTarget();
    mux=new M.Output({format:new M.Mp4OutputFormat({fastStart:'in-memory'}),target});
    const video=new M.EncodedVideoPacketSource('avc'),sound=new M.AudioBufferSource({codec:'aac',bitrate:96000});
    mux.addVideoTrack(video);mux.addAudioTrack(sound);await mux.start();
    await interruptible(Promise.all([
      sound.add(audio).then(()=>sound.close()),
      videoTrack(M,video,plan,story,media,photo,report,own)
    ]),own);
    check(own);report({kind:'wrap'});await interruptible(mux.finalize(),own);
    return {blob:new Blob([target.buffer],{type:'video/mp4'}),duration:plan.total/FPS};
  }catch(e){
    controller.abort();
    if(mux?.state==='started'){try{await mux.cancel()}catch{}}
    throw e;
  }finally{
    signal.removeEventListener('abort',stop);
    media?.album?.close?.();media?.openEdge?.close?.();media?.endEdge?.close?.();
  }
}
