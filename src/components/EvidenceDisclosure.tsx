import {useId,useState,type ReactNode} from 'react';
/** One explicit caret direction and expanded state, independent of browser summary markers. */
export function EvidenceDisclosure({label,children,initialOpen=false,fit}:{label:string;children:ReactNode;initialOpen?:boolean;fit?:'partial'|'unsupported'}) {
 const [open,setOpen]=useState(initialOpen),id=useId();
 return <section className="dl-evidence-disclosure" data-candidate-fit={fit}><button type="button" className="dl-evidence-toggle" aria-expanded={open} aria-controls={id} onClick={()=>setOpen(v=>!v)}><span aria-hidden="true" data-evidence-caret>{open?'▾':'▸'}</span>{label}</button><div id={id} hidden={!open}>{children}</div></section>;
}
