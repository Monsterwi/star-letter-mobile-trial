'use strict';
importScripts('./catalog.js','./public-assets.js','./onnx.js');
ort.env.wasm.numThreads=1;
ort.env.logLevel='error';
let dictionary, session;
function number(raw) {
  const digits='零一二三四五六七八九';
  if (raw.length>=5 || raw[0]==='0') return Array.from(raw,c=>digits[+c]).join('');
  let out='',zero=false;
  for (let i=0;i<raw.length;i++) {
    const d=+raw[i],power=raw.length-1-i;
    if (!d) { zero=!!out; continue }
    if (zero) out+='零';
    zero=false;
    if (!(d===1 && power===1 && !out)) out+=digits[d];
    out+=['','十','百','千'][power];
  }
  return out;
}
function tokens(text) {
  const phrase=text.normalize('NFKC').replace(/\d+(?=年)/gu,
    v=>v.length===4?Array.from(v,c=>'零一二三四五六七八九'[+c]).join(''):number(v))
    .replace(/\d+/gu,number).replace(/[“”「」『』"']/gu,'').replace(/[\s;:、，…~—·-]+/gu,',');
  const ids=[1];
  for(let i=0;i<phrase.length;) {
    let n=Math.min(8,phrase.length-i);
    for(;n>0;n--) {
      const word=phrase.slice(i,i+n);
      if(Object.hasOwn(dictionary,word)){ ids.push(...dictionary[word]);i+=n;break }
    }
    if(!n){
      const ch=String.fromCodePoint(phrase.codePointAt(i));
      if(/[\p{L}\p{N}]/u.test(ch)) throw Error('rare:'+ch);
      i+=ch.length;
    }
  }
  if(ids.length<2 || ids.length>510)throw Error('length');
  ids.push(2);return ids;
}
async function openVoice() {
  const groups=self.STAR_PARTS;
  const names=Object.values(groups).flat().map(([name])=>name);
  const loaded=new Map();
  let next=0;
  async function lane(){
    while(next<names.length){
      const name=names[next++];
      loaded.set(name,await readPublicAsset(name,null,event=>postMessage(event)));
    }
  }
  await Promise.all([lane(),lane(),lane(),lane()]);
  postMessage({kind:'init'});
  const unpack=key=>unpackPublic(groups[key].map(([name])=>loaded.get(name)));
  const [weight,words,runtime]=await Promise.all(['voice','words','runtime'].map(unpack));
  loaded.clear();dictionary=JSON.parse(new TextDecoder().decode(words));
  const wasm=URL.createObjectURL(new Blob([runtime],{type:'application/wasm'}));
  ort.env.wasm.wasmPaths={wasm,mjs:new URL('./ort-wasm-simd-threaded.mjs',location.href).href};
  try {session=await ort.InferenceSession.create(new Uint8Array(weight),{executionProviders:['wasm'],graphOptimizationLevel:'disabled'})}
  finally { URL.revokeObjectURL(wasm) }
  postMessage({kind:'ready'});
}
async function synth(line){
  const ids=tokens(line);
  const result=await session.run({
    input:new ort.Tensor('int64',BigInt64Array.from(ids,BigInt),[1,ids.length]),
    input_lengths:new ort.Tensor('int64',BigInt64Array.of(BigInt(ids.length)),[1]),
    scales:new ort.Tensor('float32',Float32Array.of(.30,1.05,.22),[3])
  });
  try {
    const raw=result.output.data;
    let first=0,last=raw.length;
    while(first<last && Math.abs(raw[first])<.009)first++;
    while(last>first && Math.abs(raw[last-1])<.009)last--;
    if(last-first<450)throw Error('voice');
    const left=Math.max(0,first-500),right=Math.min(raw.length,last+1600);
    const pcm=new Float32Array(Math.ceil((right-left)*24000/22050));
    let energy=0,peak=.001;
    for(let i=0;i<pcm.length;i++){
      const u=left+i*22050/24000,k=Math.floor(u),f=u-k;
      const x=(raw[k]||0)*(1-f)+(raw[k+1]||0)*f;
      pcm[i]=x;energy+=x*x;peak=Math.max(peak,Math.abs(x));
    }
    const g=Math.min(.81/peak,.139/Math.sqrt(energy/pcm.length));
    for(let i=0;i<pcm.length;i++)pcm[i]*=g*Math.min(1,i/120,(pcm.length-1-i)/300);
    return {pcm,onset:(first-left)/22050,offset:(last-left)/22050};
  } finally { for(const value of Object.values(result))value.dispose?.() }
}
onmessage=async ({data})=>{
  try{
    await openVoice();
    const lines=data.lines;
    for(let i=0;i<lines.length;i++){
      postMessage({kind:'reading',index:i,count:lines.length});
      const result=await synth(lines[i]);
      postMessage({kind:'speech',index:i,...result},[result.pcm.buffer]);
    }
    postMessage({kind:'done'});
  }catch(e){
    const reason=String(e.message);
    postMessage({kind:'error',reason:reason.startsWith('rare:')||['length','asset','stall','voice'].includes(reason)?reason:'model'});
  }
};
