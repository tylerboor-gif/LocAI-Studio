import {postureFor,egressWords,hybridPaid,PAID_EGRESS,type TaiSessionV1} from '../../utils/tai/sessionProtocol';
import {taiRuntimeVisual,escalationLabel} from './taiModel';
const COPY={rest:'Resting',listening:'Listening',thinking:'Thinking',speaking:'Speaking',interrupted:'Interrupted',error:'Needs attention'} as const;
/** v6.8.8.10 s3 (0.3): the words between turns that "Loading <model>" takes the place of. */
export const LOADING_REPLACES:ReadonlySet<string>=new Set([COPY.rest,'Waiting',COPY.listening]);
/** Passive projection of the existing session. Readiness/selection never means microphone capture. */
// v6.8.8.9 s7 (G4): `modelWord` (warmWalk.ts modelPostureWord) takes the place of "Resting" while the local model loads or
// when it did not, in the same style; its reason is the line's title. Any other word stands.
/** Where deep turns go: the paid brain chosen here now, else what this conversation was last answered by. */
const paidLine=(s:TaiSessionV1):string=>{const mine=hybridPaid();return mine?egressWords(PAID_EGRESS[mine.provider]):paidOnlyFromPhone(s)?egressWords(s.privacy.egress).replace('deep turns go','a phone’s messages go'):egressWords(s.privacy.egress);};
/** v6.8.8.13 s5 (Gate 0): only a paired phone's messages were answered by a paid brain in this conversation (it chose one for itself): the Mac's own
 *  deep turns went nowhere, so the line does not say they did. With a paid brain chosen here now, his next words go to it, and the line says so. Pure. */
export function paidOnlyFromPhone(s:Pick<TaiSessionV1,'turns'>):boolean{
 const paid=s.turns.flatMap((t,i)=>t.role==='assistant'&&t.route?.paidSpend?[s.turns.slice(0,i).reverse().find(u=>u.role==='user')]:[]);
 return paid.length>0&&paid.every(u=>u?.role==='user'&&!!u.from&&!u.from.startsWith('from trigger '));
}
export function taiSessionPresentation(s:TaiSessionV1,ambientMic?:'hot'|'armed'|null,modelWord?:{word:string;title?:string}|null){
 const runtime=taiRuntimeVisual(s),posture=postureFor(s.state),live=!['idle','stopped','error'].includes(s.state)&&s.mode!=='text';
 const pending=live&&s.privacy.microphone==='requested'&&!runtime.micOn;
 // v6.8.6.3 Stage 3 U.3: "Listening" only with real capture evidence. A live session whose microphone is off and that
 // is between turns is waiting (owner report: "Mic off · Listening" while typing).
 const word=pending?'Permission pending':runtime.escalation?escalationLabel(runtime.escalation):posture==='listening'&&!runtime.micOn&&!s.captureActive?'Waiting':COPY[posture];
 /* v6.8.8.10 s3 (0.3) [Ty, 12-20: no "Loading <model>" when he moved his Deep brain between Qwen and Gemma]: the word took
    the place of "Resting" only, so a swap made with a conversation open (between turns its word is "Waiting" or
    "Listening") showed nothing while the new model loaded. It takes the place of any word between turns; while she thinks,
    speaks, or needs his attention, that word stands. The microphone's state is still said beside it. */
 const loading=modelWord&&LOADING_REPLACES.has(word)?modelWord:null,label=loading?loading.word:word;
 // v6.8.8.7 s5 (U2): the paid deep brain sends text, not audio: the audio stays on this Mac.
 const audioTo=s.privacy.egress==='google-live'?'Google':s.privacy.egress==='xai-realtime'?'xAI':s.privacy.egress==='openai-live'?'OpenAI':null;
 const destination=runtime.micOn?(audioTo??'Local'):'';
 const privacy=runtime.micOn?`${ambientMic==='hot'&&['listening','rest','transcribing'].includes(runtime.state)?'Ambient microphone on · waiting for your wake phrase':'Microphone on'} · ${audioTo?`audio is sent to ${audioTo}`:`audio stays on this Mac${s.privacy.egress.startsWith('paid-')?` · ${paidLine(s)}`:''}`}`:s.mode==='fixture'?'Rehearsal · simulated events · no audio':live?s.connectedAt!=null?'Transport connected · microphone off':'Connecting · microphone off':s.mode==='text'?'Typing only · microphone off':'No live session · microphone off';
 return {micOn:runtime.micOn,posture,label,destination,privacy,...(loading?{loading:true,labelTitle:loading.title??loading.word}:{}),description:`${label} · ${runtime.micOn?'Mic on':'Mic off'}${destination?` · ${destination}`:''}. ${privacy}${pending?'. Awaiting microphone permission.':''}${runtime.fixture?'. Simulated session.':''}`};
}
export type TaiComposerStatus=ReturnType<typeof taiSessionPresentation>;
/** v6.8.6.3 Stage 3 U.3: TIA is producing a reply right now (the composer's control is Stop reply, not End session). */
export const replyInProgress=(s:TaiSessionV1)=>!['idle','stopped','error'].includes(s.state)&&(s.activeResponseId!=null||['deciding','responding','speaking','recovering'].includes(s.state));
/** v6.8.7.4 D1.8: what TIA is doing while she thinks, in the composer's line. Read from the turn's floor
 *  (floor/turnFloor.ts), which the turn pipeline already keeps; the line adds no work and starts nothing. */
// Keyed by floor/turnFloor.ts `TurnDoing`; this file stays a pure view of state (it imports no turn machinery).
export const DOING_COPY:Readonly<Record<string,string>>={thinking:'Thinking',looking:'Looking at the desk',calendar:'Checking your calendar','looking-up':'Looking that up','private-cloud':'Asking Apple’s private cloud',opening:'Opening the page',working:'Working on it'};
/** The composer's line: "Listening", "Speaking", or while she thinks, what she is doing for this turn. Anything more
 *  specific the session already says (permission pending, the private cloud's own elapsed time, "Waiting") wins. */
export function composerLine(status:Pick<TaiComposerStatus,'posture'|'label'>,floor:{doing:string;step?:string|null}|null):string{
 return status.posture==='thinking'&&status.label===COPY.thinking&&floor?floor.step?.replace(/…$/,'')??DOING_COPY[floor.doing]??status.label:status.label;
}
