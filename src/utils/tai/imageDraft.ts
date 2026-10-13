import { CHAT_ATTACH, radialDestinationsWithVisionChat, type RadialContext, type RadialSource, type RehearsalReceipt } from '../../components/RadialSendTo';

/** The shared capability/roster authority, limited to routes that carry this image. */
export const taiImageDestinations = (context:RadialContext,now?:number)=>radialDestinationsWithVisionChat(context,now).map(p=>{
  const items=p.items.map(d=>d.prefill?d:{...d,eligible:false,state:'unavailable' as const,reason:d.eligible?'This workflow does not accept an image source.':d.reason});
  return {...p,items,available:items.some(d=>d.eligible)};
});
export interface TaiImageDraftHandlers {
  onAttachToChat:(uri:string,provider:'xai'|'gpt'|'gemini'|'kimi'|'anthropic',model:string)=>void;
  onSendToI2I:(uri:string)=>void; onSendToI2V:(uri:string)=>void;
  onSendToMulti:(uri:string,slot?:number)=>void; onSendToR2V:(uri:string,slot?:number)=>void;
  onSendToVideoComposer:(uri:string,slot:'start'|'end')=>void;
  onSendToVeo:(uri:string,slot:'first'|'last'|'subject')=>void;
  onSendToGptEdit:(uri:string)=>void; onSendToGeminiEdit:(uri:string)=>void;
  onSendToGenerate:(uri:string,route:'alibaba-image-edit'|'alibaba-video'|'zai-video')=>void;
}
/** Host adapter over the existing Gallery/App draft handlers. Receipt metadata never substitutes for image bytes. */
export function prepareTaiImageDraft(context:RadialContext,receipt:RehearsalReceipt,source:RadialSource,host:TaiImageDraftHandlers):void {
  const provider=taiImageDestinations(context).find(p=>p.name===receipt.provider);
  const route=provider?.items.find(d=>d.page===receipt.route);
  if(!provider || !route?.eligible || !route.prefill)throw new Error('This image destination is no longer eligible.');
  if(!/^data:image\/(png|jpeg|webp);base64,/.test(source.uri))throw new Error('The dropped image bytes are unavailable.');
  if(route.slots.length && !route.slots.some(s=>s.id===receipt.slotId))throw new Error('Choose a valid image source slot.');
  if(receipt.route.startsWith('chat:')){
    const target=CHAT_ATTACH[provider.id], model=receipt.attachmentDraft?.model;
    if(!target || !model || !route.models?.includes(model))throw new Error('The selected image-input model is no longer eligible.');
    host.onAttachToChat(source.uri,target,model);return;
  }
  const slot=receipt.slotId==='next'?undefined:Number(receipt.slotId);
  switch(receipt.route){
    case 'image-to-image':host.onSendToI2I(source.uri);break;
    case 'image-to-video':host.onSendToI2V(source.uri);break;
    case 'multi-image-edit':host.onSendToMulti(source.uri,slot);break;
    case 'reference-to-video':host.onSendToR2V(source.uri,slot);break;
    case 'video-composer':host.onSendToVideoComposer(source.uri,receipt.slotId==='end'?'end':'start');break;
    case 'gemini-video':host.onSendToVeo(source.uri,receipt.slotId as 'first'|'last'|'subject');break;
    case 'gpt-edit':host.onSendToGptEdit(source.uri);break;
    case 'gemini-edit':host.onSendToGeminiEdit(source.uri);break;
    case 'alibaba-image-edit':case 'alibaba-video':case 'zai-video':host.onSendToGenerate(source.uri,receipt.route);break;
    default:throw new Error('No image draft handler is registered for this destination.');
  }
}
