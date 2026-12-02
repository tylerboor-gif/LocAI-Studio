import type { TaiTranscriptRecord } from './transcriptStore';
import { evidenceMarkdown } from './sessionEvidence';
import { PERSONA_RECORD } from './personaRecord';
import { sessionModeName } from './sessionProtocol';
import { brainOfTurn } from './conversationBrains';
export function taiTranscriptJson(r:TaiTranscriptRecord):string {
  return JSON.stringify({format:'locai-tai-transcript',version:1,exportedAt:Date.now(),record:r,
    interpretation:'Retained text/event snapshot, not proof of a still-live connection or invoice. Generated and reported heard text remain separate. Raw microphone audio and ephemeral credentials/handles are not included.',
    evidence:r.evidence?'record.evidence (locai-tai-session-evidence/1): each section carries its status — OBSERVED for this session, ATTRIBUTION UNKNOWN for launcher-wide facts limited to this session\'s window, NOT RUN / UNSUPPORTED / UNAVAILABLE / WITHHELD otherwise. A missing value is never a zero.':'Not recorded: retained before session evidence existed (v6.8.5.1).'},null,2);
}
export function taiTranscriptMarkdown(r:TaiTranscriptRecord):string {
  const s=r.session;
  const head=[`# TIA conversation · ${s.sessionId}`,`Mode: ${sessionModeName(s) ?? s.mode} · model: ${s.model?.resolved??s.model?.requested??'Unknown'}`,`Started: ${new Date(s.startedAt).toISOString()} · last retained: ${new Date(r.retainedAt).toISOString()}`,
    `Recorded state: ${s.state}. This export never opens or resumes a connection.`, `Egress: ${s.privacy.egress} · profile/tier: ${s.billing?`${s.billing.profileId} / ${s.billing.tier} (entitlement unverified)`:'local or recorded adapter'}`,
    `Cost basis: ${s.spend.source} · ${s.spend.confidence} · estimate: ${s.spend.estimateUsd==null?'Unknown':`$${s.spend.estimateUsd}`} · economic reference: ${s.economicRequestId??'None recorded'}`,`Raw audio retained: no.`, ''];
  for(const t of s.turns){head.push(`## ${t.role==='user'?(t.from?`You (${t.from})`:'You'):PERSONA_RECORD.writtenName} · ${new Date(t.startedAt).toISOString()}`);
    if(t.role==='user')head.push(`Source: ${t.source} · recognition: ${t.recognizedOn} · ${t.status}`,t.text||'(No transcript text)',...(t.transcriptionReceipt?[`Recognition diagnostics (character counts only): ${JSON.stringify(t.transcriptionReceipt)}`]:[]),'');
    else{head.push(`Source: ${t.source==='qwen-apple'?(brainOfTurn(t)??sessionModeName(s)):t.source} · model: ${t.model?.resolved??t.model?.requested??'Unknown'} · speech: ${t.speechSource??'Recorded adapter / unspecified'}`,`Delivery: ${t.delivery}${t.endedBy?` (${t.endedBy})`:''} · heard basis: ${t.heardBasis??'Unknown'} · reported played ${t.heardMs} ms`,
      '### Generated text (may not have been heard)',t.generatedText||'(No generated transcript recorded)', '### Reported heard/shown text',t.heardText||'(Nothing reported heard/shown)',...(t.route?.webLookup?.sources?.length?['### Sources',...t.route.webLookup.sources.map(w=>`- ${w.title} — ${w.url} (read ${new Date(w.fetchedAt).toISOString()})`)]:[]),...(t.evidenceReceipts??[]).map(x=>`Evidence: ${x}`),'');}
  }
  if(s.providerUsage?.length)head.push('## Provider usage observations','These are provider-reported observations; per-observation estimates are not a settled session invoice.',JSON.stringify(s.providerUsage,null,2));
  head.push(...evidenceMarkdown(r.evidence));
  return head.join('\n\n');
}
export function downloadTaiTranscript(r:TaiTranscriptRecord,format:'json'|'md') {
  const text=format==='json'?taiTranscriptJson(r):taiTranscriptMarkdown(r),url=URL.createObjectURL(new Blob([text],{type:format==='json'?'application/json':'text/markdown;charset=utf-8'}));
  const link=document.createElement('a');link.href=url;link.download=`tai-${r.session.sessionId}.${format}`;link.click();setTimeout(()=>URL.revokeObjectURL(url),0);
}
