import {exactPriceRecord,estimateImageCost,estimateVideoCost} from './pricingRegistry';
export interface CreativeQuote {minUsd:number;maxUsd:number;rateLabel:string;basis:string;source:string;checkedAt?:string}
export function imageQuote(provider:string,model:string,size:string,inputImages:number,outputImages:number,region?:string):CreativeQuote|null {
 const price=exactPriceRecord(provider,model,'per-image');if(!price||provider==='alibaba'&&region!=='ap-northeast-1')return null;
 const tiers=[...new Set(price.points?.filter(p=>p.label.startsWith('output ')).map(p=>p.label.slice(7)))];
 if(!tiers.length)return null;
 const numeric=size.match(/^(\d+)[x*](\d+)$/i);const tier=tiers.includes(size)?size:numeric?(Number(numeric[1])===1024&&Number(numeric[2])===1024?'1K':Number(numeric[1])===2048&&Number(numeric[2])===2048?'2K':undefined):undefined;
 const rates=(size==='auto'||!tier?tiers:[tier]).map(size=>estimateImageCost(provider,model,{size,inputImages,outputImages})).filter((n):n is number=>n!==null);
 if(!rates.length)return null;
 return {minUsd:Math.min(...rates),maxUsd:Math.max(...rates),rateLabel:`${outputImages} output image${outputImages===1?'':'s'}`,basis:price.inputImageCharge==='separate'?`${inputImages} references + ${outputImages} outputs · ${tier??'Auto size range'}`:'Published output image charge; no separate input fee inferred',source:price.sourceTable,checkedAt:price.checkedAt};
}
export function videoQuote(provider:string,model:string,resolution:string,duration:number|'smart',maxDuration:number,inputSeconds:number|undefined,region?:string):CreativeQuote|null {
 const price=exactPriceRecord(provider,model,'per-second');if(!price||provider==='alibaba'&&region!=='ap-northeast-1')return null;
 const rate=price.points?.find(p=>p.label.toLowerCase()===resolution.toLowerCase())?.usd;if(rate===undefined)return null;
 if(price.durationBasis==='input+output'&&inputSeconds===undefined)return null;
 const seconds=inputSeconds??0;
 const a=estimateVideoCost(provider,model,{resolution:resolution.toLowerCase(),inputSeconds:seconds,outputSeconds:duration==='smart'?2:duration});
 const b=estimateVideoCost(provider,model,{resolution:resolution.toLowerCase(),inputSeconds:seconds,outputSeconds:duration==='smart'?maxDuration:duration});
 if(a==null||b==null)return null;
 return {minUsd:a,maxUsd:b,rateLabel:`$${rate.toFixed(6)}/s · ${resolution}`,basis:price.durationBasis==='input+output'?`${seconds}s input + ${duration==='smart'?`2–${maxDuration}s`:duration+'s'} output`:`${duration==='smart'?`2–${maxDuration}s`:duration+'s'} generated output`,source:price.sourceTable,checkedAt:price.checkedAt};
}
export function quoteLabel(q:CreativeQuote|null){return q?`Estimated $${q.minUsd.toFixed(4)}${q.maxUsd!==q.minUsd?`–$${q.maxUsd.toFixed(4)}`:''} · ${q.rateLabel}`:'Estimate unavailable — required billing dimension not recorded';}

/** Compact owner action line. Full exact regional/rate authority stays in Tips. */
export function primaryQuoteLabel(q:CreativeQuote|null,quantity:string):string {
 if(!q)return 'Estimate unavailable';
 const money=(n:number)=>'$'+n.toFixed(4).replace(/0+$/,'').replace(/\.$/,'.00');
 return `Est. ${money(q.minUsd)}${q.maxUsd!==q.minUsd?'–'+money(q.maxUsd):''} · ${quantity}`;
}
