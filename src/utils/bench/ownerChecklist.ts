import {PLAN_CLAIM_SCHEMA,PlanClaimParseError,type PlanClaimManifest} from './planClaims';
/** Every frozen acceptance checkbox becomes a required claim. A changelog is
 * never a substitute. IDs follow owner section/row order, not builder scope. */
export function ownerAcceptanceRows(markdown:string):Array<{group:string;index:number;line:number;text:string;id:string}> {
 const lines=markdown.split(/\r?\n/),start=lines.findIndex(l=>/^# \d+\. (?:RELEASE ACCEPTANCE CHECKLIST|ACCEPTANCE CHECKLIST — CLOUD-SOL MUST REPORT EACH ITEM|RELEASE CLAIMS THAT MUST BE MACHINE-ACCOUNTED)\s*$/.test(l));
 if(start<0)return [];
 const rows:Array<{group:string;index:number;line:number;text:string;id:string}>=[];
 const numbered=lines[start].includes('MACHINE-ACCOUNTED');
 let group=numbered?'Release claims':'',groupIndex=numbered?24:0,item=0;
 for(let i=start+1;i<lines.length;i++){
  const l=lines[i];if(/^# /.test(l))break;
  if(/^## /.test(l)){group=l.slice(3).trim();groupIndex++;item=0;continue;}
  if(numbered&&/^\d+\. /.test(l)){item++;const n=Number(l.split('.')[0]);if(n!==item)throw new PlanClaimParseError('Owner numbered claims must be consecutive',i+1);rows.push({group,index:item,line:i+1,text:l.replace(/^\d+\. /,''),id:`owner.24.${String(item).padStart(2,'0')}`});continue;}
  if(/^- \[[ xX]\] /.test(l)){if(!group)throw new PlanClaimParseError('Acceptance item has no owner heading',i+1);item++;rows.push({group,index:item,line:i+1,text:l.slice(6).trim(),id:`owner.${String(groupIndex).padStart(2,'0')}.${String(item).padStart(2,'0')}`});}
  else if(l.trim().startsWith('- ['))throw new PlanClaimParseError('Malformed owner acceptance checkbox',i+1);
 }
 if(!rows.length)throw new PlanClaimParseError('Owner acceptance checklist is empty',start+1);
 return rows;
}
export function parseOwnerAcceptanceChecklist(markdown:string):PlanClaimManifest|undefined {
 if(!/^# \d+\. (?:RELEASE ACCEPTANCE CHECKLIST|ACCEPTANCE CHECKLIST — CLOUD-SOL MUST REPORT EACH ITEM|RELEASE CLAIMS THAT MUST BE MACHINE-ACCOUNTED)\s*$/m.test(markdown))return undefined;
 const release=/^\*\*Target (?:release|version):\*\*\s*`([^`]+)`/m.exec(markdown)?.[1]??(/^# .*v(6\.7\.8)/m.exec(markdown)?.[1]);
 if(!release)throw new PlanClaimParseError('Owner checklist requires the frozen Target release',0);
 return {release,schema:PLAN_CLAIM_SCHEMA,parserVersion:'locai-owner-acceptance-parser-1',claims:ownerAcceptanceRows(markdown).map(r=>({id:r.id,required:true,evidence:[/^Qualification\s*(?:\/|and)/i.test(r.group)||r.id==='owner.24.57'||r.id==='owner.24.58'?'artifact':'production-behavior'],line:r.line,ownerText:r.text,ownerSection:r.group}))};
}
