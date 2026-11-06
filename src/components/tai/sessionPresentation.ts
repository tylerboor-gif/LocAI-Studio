import {postureFor,type TaiSessionV1} from '../../utils/tai/sessionProtocol';
import {taiRuntimeVisual,escalationLabel} from './taiModel';
const COPY={rest:'Resting',listening:'Listening',thinking:'Thinking',speaking:'Speaking',interrupted:'Interrupted',error:'Needs attention'} as const;
/** Passive projection of the existing session. Readiness/selection never means microphone capture. */
export function taiSessionPresentation(s:TaiSessionV1,ambientMic?:'hot'|'armed'|null){
 const runtime=taiRuntimeVisual(s),posture=postureFor(s.state),live=!['idle','stopped','error'].includes(s.state)&&s.mode!=='text';
 const pending=live&&s.privacy.microphone==='requested'&&!runtime.micOn;
 // v6.8.6.3 Stage 3 U.3: "Listening" only with real capture evidence. A live session whose microphone is off and that
 // is between turns is waiting (owner report: "Mic off · Listening" while typing).
 const label=pending?'Permission pending':runtime.escalation?escalationLabel(runtime.escalation):posture==='listening'&&!runtime.micOn&&!s.captureActive?'Waiting':COPY[posture];
 const destination=runtime.micOn?(s.privacy.egress==='none'?'Local':s.privacy.egress==='google-live'?'Google':'xAI'):'';
 const privacy=runtime.micOn?`${ambientMic==='hot'&&['listening','rest','transcribing'].includes(runtime.state)?'Ambient microphone on · waiting for your wake phrase':'Microphone on'} · ${s.privacy.egress==='none'?'audio stays on this Mac':s.privacy.egress==='google-live'?'audio is sent to Google':'audio is sent to xAI'}`:s.mode==='fixture'?'Rehearsal · simulated events · no audio':live?s.connectedAt!=null?'Transport connected · microphone off':'Connecting · microphone off':s.mode==='text'?'Typing only · microphone off':'No live session · microphone off';
 return {micOn:runtime.micOn,label,destination,privacy,description:`${label} · ${runtime.micOn?'Mic on':'Mic off'}${destination?` · ${destination}`:''}. ${privacy}${pending?'. Awaiting microphone permission.':''}${runtime.fixture?'. Simulated session.':''}`};
}
export type TaiComposerStatus=ReturnType<typeof taiSessionPresentation>;
/** v6.8.6.3 Stage 3 U.3: TAI is producing a reply right now (the composer's control is Stop reply, not End session). */
export const replyInProgress=(s:TaiSessionV1)=>!['idle','stopped','error'].includes(s.state)&&(s.activeResponseId!=null||['deciding','responding','speaking','recovering'].includes(s.state));
