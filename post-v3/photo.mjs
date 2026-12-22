const $=id=>document.getElementById(id);
const input=$('photo'),preview=$('crop'),panel=$('photoTools'),issue=$('photoIssue');
const zoom=$('zoom'),panX=$('panX'),panY=$('panY');
let image=null,turn=0,generation=0,loading=false,drag=null,onChange=()=>{};
const limit=(v,min,max)=>Math.max(min,Math.min(max,v));
export const hasPhoto=()=>!!image;
export const photoBusy=()=>loading;
export function onPhotoChange(fn){onChange=fn}
function geometry(){
  const swap=turn%2, w=swap?image.height:image.width,h=swap?image.width:image.height;
  const scale=Math.max(preview.width/w,preview.height/h)*Number(zoom.value);
  return {scale,overX:(w*scale-preview.width)/2,overY:(h*scale-preview.height)/2};
}
function paint(){
  if(!image)return;
  const ctx=preview.getContext('2d',{alpha:false}),{scale,overX,overY}=geometry();
  ctx.save();ctx.fillStyle='#f5e5cd';ctx.fillRect(0,0,preview.width,preview.height);
  ctx.translate(preview.width/2-overX*Number(panX.value)/100,preview.height/2-overY*Number(panY.value)/100);
  ctx.rotate(turn*Math.PI/2);ctx.scale(scale,scale);
  ctx.imageSmoothingQuality='high';
  ctx.drawImage(image,-image.width/2,-image.height/2);ctx.restore();
  panX.disabled=overX<.1;panY.disabled=overY<.1;
}
function resetCrop(){zoom.value='1';panX.value=panY.value='0';turn=0}
function release(canvas){if(canvas){canvas.width=1;canvas.height=1}}
export function removePhoto(){
  generation++;release(image);image=null;loading=false;drag=null;resetCrop();
  input.value='';panel.hidden=true;issue.hidden=true;
  preview.getContext('2d').clearRect(0,0,preview.width,preview.height);
  $('choosePhoto').textContent='选择本机照片';onChange();
}
export function croppedPhoto(){
  if(!image)return null;
  const c=document.createElement('canvas');c.width=preview.width;c.height=preview.height;
  c.getContext('2d',{alpha:false}).drawImage(preview,0,0);return c;
}
function exifRotation(data,start,end){
  // APP1 Exif, IFD0 Orientation. Bound every access to the JPEG segment.
  if(start+14>end || data.getUint32(start)!==0x45786966 || data.getUint16(start+4)!==0)return 1;
  const base=start+6,little=data.getUint16(base)===0x4949;
  if(data.getUint16(base+2,little)!==42)return 1;
  const dir=base+data.getUint32(base+4,little);
  if(dir+2>end)return 1;
  const count=data.getUint16(dir,little);
  for(let i=0;i<count;i++){
    const field=dir+2+i*12;
    if(field+12>end)break;
    if(data.getUint16(field,little)===274 && data.getUint16(field+2,little)===3 && data.getUint32(field+4,little)===1){
      return data.getUint16(field+8,little);
    }
  }
  return 1;
}
async function dimensions(file){
  if(file.size>48*1024*1024 || !file.size)throw Error('size');
  const bytes=new Uint8Array(await file.slice(0,524288).arrayBuffer());
  const data=new DataView(bytes.buffer),text=(i,n)=>String.fromCharCode(...bytes.subarray(i,i+n));
  if(bytes[0]===137 && text(1,3)==='PNG' && bytes.length>=24)return [data.getUint32(16),data.getUint32(20)];
  if(bytes[0]===255 && bytes[1]===216){
    let orientation=1;
    for(let i=2;i+9<bytes.length;){
      if(bytes[i]!==255)break;
      const tag=bytes[i+1],n=data.getUint16(i+2);
      if(tag===225 && i+2+n<=bytes.length)orientation=exifRotation(data,i+4,i+2+n);
      if([192,193,194,195].includes(tag)){
        const w=data.getUint16(i+7),h=data.getUint16(i+5);return orientation>=5&&orientation<=8?[h,w]:[w,h];
      }
      if(n<2)break;i+=2+n;
    }
    return null;
  }
  if(text(0,4)==='RIFF' && text(8,4)==='WEBP')return null;
  if(text(4,4)==='ftyp' && /heic|heix|hevc|hevx|mif1|msf1|avif|avis/.test(text(8,32)))return null;
  throw Error('type');
}
async function localPicture(file){
  const dims=await dimensions(file);
  if(dims && (!dims[0]||!dims[1]||dims[0]*dims[1]>64000000))throw Error('size');
  let src,url;
  try {
    if(dims && typeof createImageBitmap==='function'){
      const k=Math.min(1,1536/Math.max(...dims)),options={imageOrientation:'from-image'};
      if(k<1){options.resizeWidth=Math.max(1,Math.round(dims[0]*k));options.resizeHeight=Math.max(1,Math.round(dims[1]*k));options.resizeQuality='high'}
      try{src=await createImageBitmap(file,options)}catch{}
    }
    if(!src){
      url=URL.createObjectURL(file);const img=new Image();img.src=url;await img.decode();src=img;
    }
    const w=src.naturalWidth||src.width,h=src.naturalHeight||src.height;
    if(!w||!h||w*h>64000000)throw Error('size');
    const k=Math.min(1,1536/Math.max(w,h)),c=document.createElement('canvas');
    c.width=Math.max(1,Math.round(w*k));c.height=Math.max(1,Math.round(h*k));
    const ctx=c.getContext('2d',{alpha:false});ctx.fillStyle='#f4e9d6';ctx.fillRect(0,0,c.width,c.height);
    ctx.imageSmoothingQuality='high';ctx.drawImage(src,0,0,c.width,c.height);return c;
  }finally{src?.close?.();if(url)URL.revokeObjectURL(url)}
}
input.onchange=async ()=>{
  const file=input.files?.[0];input.value='';if(!file)return;
  const seq=++generation;loading=true;issue.hidden=true;$('choosePhoto').textContent='正在读取照片…';onChange();
  try{
    const decoded=await localPicture(file);
    if(seq!==generation){release(decoded);return}
    release(image);image=decoded;resetCrop();panel.hidden=false;paint();
  }catch(e){
    if(seq===generation){issue.hidden=false;issue.textContent=e.message==='size'?'照片较大，请选择缩小后的照片。':'这台浏览器读不了这张照片，请换用 JPG、PNG 或 WebP。'}
  }finally{
    if(seq===generation){loading=false;$('choosePhoto').textContent=image?'更换照片':'选择本机照片';onChange()}
  }
};
$('choosePhoto').onclick=()=>input.click();
$('rotate').onclick=()=>{turn=(turn+1)%4;panX.value=panY.value='0';paint()};
$('removePhoto').onclick=removePhoto;
for(const control of [zoom,panX,panY])control.oninput=paint;
preview.onpointerdown=e=>{
  if(!image)return;
  drag={x:e.clientX,y:e.clientY,px:Number(panX.value),py:Number(panY.value)};
  preview.setPointerCapture(e.pointerId);
};
preview.onpointermove=e=>{
  if(!drag||!image)return;
  const {overX,overY}=geometry(),k=preview.width/preview.getBoundingClientRect().width;
  if(overX>.1)panX.value=String(limit(drag.px-(e.clientX-drag.x)*k*100/overX,-100,100));
  if(overY>.1)panY.value=String(limit(drag.py-(e.clientY-drag.y)*k*100/overY,-100,100));
  paint();
};
preview.onpointerup=preview.onpointercancel=preview.onlostpointercapture=()=>{drag=null};
