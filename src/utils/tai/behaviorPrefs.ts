import {behaviorSnapshot,DEFAULT_TAI_BEHAVIOR,type TaiBehaviorPrefs} from './behaviorContract';
export * from './behaviorContract';
const KEY='locai:test-lab:tai:behavior:v1';
export function loadTaiBehavior():TaiBehaviorPrefs {
 try{const v=JSON.parse(globalThis.localStorage?.getItem(KEY)??'null');if(v?.version===1&&typeof v.text==='string')return behaviorSnapshot(v.text);}catch{/* local default */}
 return behaviorSnapshot(DEFAULT_TAI_BEHAVIOR);
}
export function saveTaiBehavior(text:string):TaiBehaviorPrefs {
 const p=behaviorSnapshot(text);try{globalThis.localStorage?.setItem(KEY,JSON.stringify(p));}catch{/* session memory still usable */}return p;
}
