'use strict';
let api;
onmessage=async ({data})=>{
  try{
    if(data.init){
      const {instance}=await WebAssembly.instantiate(data.init,{});
      api=instance.exports;api._initialize?.();
      if(api.start_encoder()!==0)throw Error('encode');
      postMessage({ready:true});return;
    }
    new Uint8Array(api.memory.buffer,api.input_pixels(),data.rgba.byteLength).set(new Uint8Array(data.rgba));
    const size=api.encode_frame(data.key?1:0);
    if(size<=0)throw Error('encode');
    const packet=new Uint8Array(api.memory.buffer,api.packet_bytes(),size).slice();
    postMessage({packet},[packet.buffer]);
  }catch{postMessage({error:'encode'})}
};
