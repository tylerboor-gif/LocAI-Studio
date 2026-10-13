import type { RadialSource } from '../../components/RadialSendTo';

export const TAI_IMAGE_MAX_BYTES = 32 * 1024 * 1024;
const MAX_PIXELS = 64 * 1024 * 1024;

/** File metadata is not proof of an image. Confirm its signature, then decode locally. */
export function taiImageType(bytes: Uint8Array): 'image/png' | 'image/jpeg' | 'image/webp' {
  if ([137,80,78,71,13,10,26,10].every((n,i)=>bytes[i]===n)) return 'image/png';
  if (bytes[0]===255 && bytes[1]===216 && bytes[2]===255) return 'image/jpeg';
  if (String.fromCharCode(...bytes.slice(0,4))==='RIFF' && String.fromCharCode(...bytes.slice(8,12))==='WEBP') return 'image/webp';
  throw new Error('Choose a valid PNG, JPEG or WebP image.');
}
function read(file: Blob, signal: AbortSignal): Promise<ArrayBuffer> {
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    const abort=()=>{reader.abort();reject(new Error('Image selection cancelled.'));};
    const finish=()=>signal.removeEventListener('abort',abort);
    reader.onload=()=>{finish();resolve(reader.result as ArrayBuffer);};
    reader.onerror=()=>{finish();reject(new Error('The image could not be read.'));};
    reader.onabort=()=>{finish();reject(new Error('Image selection cancelled.'));};
    if(signal.aborted){abort();return;}
    signal.addEventListener('abort',abort,{once:true});reader.readAsArrayBuffer(file);
  });
}
function decode(uri: string, signal: AbortSignal): Promise<{width:number;height:number}> {
  return new Promise((resolve,reject)=>{
    const image=new Image();
    const finish=()=>{image.onload=null;image.onerror=null;signal.removeEventListener('abort',abort);};
    const abort=()=>{finish();image.src='';reject(new Error('Image selection cancelled.'));};
    image.onload=()=>{finish();resolve({width:image.naturalWidth,height:image.naturalHeight});};
    image.onerror=()=>{finish();reject(new Error('The image bytes are damaged or unreadable.'));};
    if(signal.aborted){abort();return;}
    signal.addEventListener('abort',abort,{once:true});image.src=uri;
  });
}
export async function readTaiLocalImage(file: File, signal: AbortSignal,
  decodeImage: typeof decode = decode): Promise<RadialSource> {
  if(!file.size || file.size>TAI_IMAGE_MAX_BYTES) throw new Error('Choose an image smaller than 32 MB.');
  const bytes=new Uint8Array(await read(file,signal));
  const type=taiImageType(bytes);
  // Chunk conversion prevents stack overflow and preserves the exact source bytes.
  let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
  const uri=`data:${type};base64,${btoa(binary)}`;
  const size=await decodeImage(uri,signal);
  if(signal.aborted)throw new Error('Image selection cancelled.');
  if(size.width<1 || size.height<1 || size.width*size.height>MAX_PIXELS)throw new Error('The image dimensions are unsupported (maximum 64 megapixels).');
  return {uri,name:file.name,origin:'local-file',bytes:bytes.length,type};
}
