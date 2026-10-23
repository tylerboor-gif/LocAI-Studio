import {behaviorSnapshot,DEFAULT_TAI_BEHAVIOR,type TaiBehaviorPrefs} from './behaviorContract';
import {TAI_PROFILE_STYLE,normalizeProfile,type TaiProfileId} from './communicationProfile';
export * from './behaviorContract';
/* v6.8.5.3 Gate C — TAI has ONE persona and four communication styles (communicationProfile.ts). The owner's own
   editable overlay is the Custom style; Casual / Professional / Family supply theirs. Whatever is selected is the style
   overlay the persona renders (no added authority, same boundaries); its hash is the receipt of what was applied. */
const KEY='locai:test-lab:tai:behavior:v1';           // the owner's Custom style text (unchanged storage since v6.8.3)
const PROFILE_KEY='locai:tai:communication-profile:v1';
const listeners=new Set<()=>void>();
let version=0;
const notify=()=>{version++;for(const f of listeners)f();};
export const subscribeTaiBehavior=(f:()=>void)=>{listeners.add(f);return()=>{listeners.delete(f);};};
export const taiBehaviorVersion=()=>version;
/** The owner's Custom style text. */
export function loadTaiCustomStyle():string {
 try{const v=JSON.parse(globalThis.localStorage?.getItem(KEY)??'null');if(v?.version===1&&typeof v.text==='string')return behaviorSnapshot(v.text).text;}catch{/* local default */}
 return DEFAULT_TAI_BEHAVIOR;
}
/** The selected communication style. With nothing chosen yet, an owner who already wrote a style keeps it (Custom). */
export function loadTaiProfile():TaiProfileId {
 try{const v=JSON.parse(globalThis.localStorage?.getItem(PROFILE_KEY)??'null');if(v?.version===1)return normalizeProfile(v.id);
  if(globalThis.localStorage?.getItem(KEY))return 'custom';}catch{/* local default */}
 return 'casual';
}
export function saveTaiProfile(id:TaiProfileId):TaiBehaviorPrefs {
 try{globalThis.localStorage?.setItem(PROFILE_KEY,JSON.stringify({version:1,id:normalizeProfile(id)}));}catch{/* session memory still usable */}
 notify();return loadTaiBehavior();
}
/** The EFFECTIVE style overlay: the selected profile's, or the owner's Custom text. */
export function loadTaiBehavior():TaiBehaviorPrefs {
 const id=loadTaiProfile();
 return behaviorSnapshot(id==='custom'?loadTaiCustomStyle():TAI_PROFILE_STYLE[id]);
}
/** Saving owner style text edits Custom and selects it (the owner's own words are what they want applied). */
export function saveTaiBehavior(text:string):TaiBehaviorPrefs {
 const p=behaviorSnapshot(text);
 try{globalThis.localStorage?.setItem(KEY,JSON.stringify(p));globalThis.localStorage?.setItem(PROFILE_KEY,JSON.stringify({version:1,id:'custom'}));}catch{/* session memory still usable */}
 notify();return p;
}
/** Restore Defaults: Casual, and the default Custom text. */
export function restoreTaiBehaviorDefaults():TaiBehaviorPrefs {
 try{globalThis.localStorage?.removeItem(KEY);globalThis.localStorage?.setItem(PROFILE_KEY,JSON.stringify({version:1,id:'casual'}));}catch{/* session memory still usable */}
 notify();return loadTaiBehavior();
}
