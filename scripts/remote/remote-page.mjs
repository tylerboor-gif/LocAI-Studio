/* LocAI v6.8.6.3 Gate D — the Remote TAI page for the owner's phone (served by remote-tai.mjs on the remote listener only).
   One self-contained page: no external scripts, fonts or images (CSP: same-origin connect only). It talks to
   /remote/api/* with the paired device credential kept in this phone browser's storage. Text first: iOS dictation is
   the keyboard's microphone. "Speak replies" uses this phone's own speech voices, off by default. */
export const REMOTE_PAGE = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="color-scheme" content="light dark"><title>TIA · Remote</title>
<style>
:root{--bg:#f6f6f4;--panel:#fff;--text:#1d1d1f;--dim:#6e6e73;--line:#d8d8dc;--accent:#2f6fd0;--warn:#a15c00;--bad:#b3261e;--ok:#1f7a3a}
@media (prefers-color-scheme:dark){:root{--bg:#111214;--panel:#1c1d20;--text:#f2f2f4;--dim:#a1a1a8;--line:#34353a;--accent:#7fb0ff;--warn:#f0b35a;--bad:#ff8a80;--ok:#7ad08f}}
*{box-sizing:border-box}html,body{margin:0;background:var(--bg);color:var(--text);font:16px/1.4 -apple-system,system-ui,sans-serif}
main{max-width:640px;margin:0 auto;padding:12px 16px calc(24px + env(safe-area-inset-bottom))}
header{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:4px 0 12px}h1{font-size:20px;margin:0}
.chip{font-size:12px;padding:3px 8px;border:1px solid var(--line);border-radius:999px;color:var(--dim)}.chip.ok{color:var(--ok)}.chip.bad{color:var(--bad)}
section{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:12px;margin:0 0 12px}h2{font-size:15px;margin:0 0 8px}
.msg{padding:8px 10px;border-radius:12px;margin:6px 0;white-space:pre-wrap;word-wrap:break-word}.me{background:color-mix(in srgb,var(--accent) 14%,transparent);margin-left:15%}.tai{border:1px solid var(--line);margin-right:10%}
.meta{font-size:12px;color:var(--dim)}textarea,input{width:100%;font:inherit;color:inherit;background:transparent;border:1px solid var(--line);border-radius:10px;padding:10px}
.row{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:8px}button{font:inherit;border:1px solid var(--line);background:var(--panel);color:var(--text);border-radius:999px;padding:8px 14px;min-height:40px}
button.primary{background:var(--accent);border-color:var(--accent);color:#fff}button.stop{border-color:var(--bad);color:var(--bad)}button:disabled{opacity:.5}
ul{list-style:none;margin:0;padding:0}li{padding:6px 0;border-top:1px solid var(--line)}li:first-child{border-top:0}.note{font-size:13px;color:var(--dim)}.err{color:var(--bad)}
details summary{cursor:pointer;font-weight:600}dl.fields{display:grid;grid-template-columns:auto 1fr;gap:2px 10px;margin:8px 0 0}dl.fields dt{color:var(--dim);font-size:13px}dl.fields dd{margin:0;font-weight:600}@media (prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}}
</style></head><body><main>
<header><h1>TIA</h1><span id="mac" class="chip">checking…</span></header>
<section id="pair" hidden><h2>Pair this phone</h2>
<p class="note">On the Mac: Test Lab → Native capabilities → Remote access → Pair a device. Enter the code it shows.</p>
<input id="code" autocomplete="one-time-code" inputmode="text" maxlength="12" placeholder="8-character code"><input id="name" class="row" maxlength="40" placeholder="This device’s name (e.g. Ty’s iPhone)">
<label class="note row"><input type="checkbox" id="forShortcut" style="width:auto"> This pairing is for the Ask TAI shortcut: show its credential once to paste into the shortcut (this browser will not keep it)</label>
<div class="row"><button class="primary" id="pairBtn">Pair</button></div><p id="pairErr" class="err" role="alert"></p>
<div id="shortcutCred" hidden><p class="note">Paste this into the shortcut’s Text action named “TAI credential”. It is shown once. Anyone with it AND your Tailscale identity can talk to TIA as this shortcut: never share the shortcut. Remove it on the Mac to revoke.</p>
<input id="credText" readonly><div class="row"><button id="copyCred">Copy</button><button id="doneCred">Done</button></div></div></section>
<div id="app" hidden>
<section><h2>Talk to TIA</h2><div id="log" aria-live="polite"></div>
<textarea id="text" rows="2" maxlength="4000" placeholder="Type, or tap the keyboard’s microphone to dictate"></textarea>
<div class="row"><button class="primary" id="send">Send</button><button class="stop" id="stop">Stop</button>
<label class="note"><input type="checkbox" id="speak" style="width:auto"> Speak replies on this phone</label></div>
<p id="sayErr" class="err" role="alert"></p><p id="look" class="note"></p></section>
<section id="noticesBox" hidden><h2>From TIA</h2><ul id="notices"></ul></section>
<section id="approvalsBox"><h2>Waiting for your approval</h2><ul id="approvals"><li class="note">Nothing is waiting.</li></ul></section>
<section><details><summary>TIA Activity</summary><ul id="activity"></ul></details></section>
<section><details><summary>What TIA can do</summary><ul id="caps"></ul></details></section>
<section><details><summary>Devices and remote access</summary><ul id="devices"></ul>
<div class="row"><button id="pairHere">Pair the Ask TAI shortcut</button><button class="stop" id="kill">Turn off remote access</button></div><p class="note">Turns Remote TIA off at once for every device. Turn it back on at the Mac.</p></details></section>
</div></main>
<script>
"use strict";
const KEY='locai.remote.token.v1';let token=null;try{token=localStorage.getItem(KEY)}catch(e){}
const $=id=>document.getElementById(id);
const api=async(path,o={})=>{const r=await fetch('/remote/api/'+path,{method:o.body?'POST':'GET',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:o.body?JSON.stringify(o.body):undefined,cache:'no-store'});let b={};try{b=await r.json()}catch(e){}if(!r.ok){const err=new Error(b.error||('HTTP '+r.status));err.status=r.status;err.reason=b.reason;throw err}return b};
const add=(cls,text,meta)=>{const d=document.createElement('div');d.className='msg '+cls;d.textContent=text;if(meta){const m=document.createElement('div');m.className='meta';m.textContent=meta;d.appendChild(m)}$('log').appendChild(d);d.scrollIntoView({block:'nearest'});return d};
const li=(text,meta)=>{const l=document.createElement('li');l.textContent=text;if(meta){const m=document.createElement('div');m.className='meta';m.textContent=meta;l.appendChild(m)}return l};
function showPair(){$('pair').hidden=false;$('app').hidden=true;$('mac').textContent='not paired';$('mac').className='chip'}
async function refresh(){if(!token)return showPair();try{const s=await api('state');if(!$('forShortcut').checked&&$('shortcutCred').hidden)$('pair').hidden=true;$('app').hidden=false;$('mac').textContent=s.macReady?'Mac ready':'Mac not answering';$('mac').className='chip '+(s.macReady?'ok':'bad');$('look').textContent=s.lookSenses?'Screen and camera senses are ON for remote requests: anything TIA sees is on your Mac.':'Senses that look at your Mac (screen, camera) are off for remote requests.';await approvals()}catch(e){if(e.status===401){token=null;try{localStorage.removeItem(KEY)}catch(x){}showPair();$('pairErr').textContent=e.message}else{$('mac').textContent=e.reason==='off'?'Remote access is off':'Not reachable';$('mac').className='chip bad'}}}
$('pairBtn').onclick=async()=>{$('pairErr').textContent='';const forShortcut=$('forShortcut').checked;const keep=token;try{token=null;const b=await api('pair',{body:{code:$('code').value,name:$('name').value||(forShortcut?'Ask TAI shortcut':'')}});$('code').value='';
if(forShortcut){token=keep;$('credText').value=b.token;$('shortcutCred').hidden=false;return}
token=b.token;try{localStorage.setItem(KEY,token)}catch(e){$('pairErr').textContent='This browser will forget the pairing when it closes.'}await refresh();await loadAll()}catch(e){token=keep;$('pairErr').textContent=e.message}};
$('copyCred').onclick=async()=>{try{await navigator.clipboard.writeText($('credText').value);$('copyCred').textContent='Copied'}catch(e){$('credText').select()}};
$('doneCred').onclick=()=>{$('credText').value='';$('shortcutCred').hidden=true;$('forShortcut').checked=false;refresh()};
$('pairHere').onclick=()=>{$('forShortcut').checked=true;$('pair').hidden=false;$('pair').scrollIntoView({block:'nearest'})};
async function send(){const text=$('text').value.trim();if(!text)return;$('sayErr').textContent='';$('send').disabled=true;add('me',text);$('text').value='';const pending=add('tai','…','TIA is thinking');
try{const {id}=await api('say',{body:{text}});let t;for(let i=0;i<30;i++){t=await api('turn?id='+encodeURIComponent(id)+'&wait=20000');if(t.status!=='queued'&&t.status!=='running')break}
pending.firstChild.textContent=t.reply||(t.reason||'No reply.');pending.lastChild.textContent=(t.status==='answered'?'TIA':t.status)+' · from this phone';
if(t.reply&&$('speak').checked&&'speechSynthesis' in window){speechSynthesis.cancel();speechSynthesis.speak(new SpeechSynthesisUtterance(t.reply))}}
catch(e){pending.firstChild.textContent='Not sent.';pending.lastChild.textContent=e.message;$('sayErr').textContent=e.message}finally{$('send').disabled=false;loadActivity()}}
$('send').onclick=send;$('text').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();send()}});
$('stop').onclick=async()=>{try{if('speechSynthesis' in window)speechSynthesis.cancel();await api('stop',{body:{}});$('sayErr').textContent='Stopped.'}catch(e){$('sayErr').textContent=e.message}};
async function approvals(){const ul=$('approvals');try{const {approvals:list}=await api('approvals');ul.replaceChildren();if(!list.length)return ul.appendChild(li('Nothing is waiting.'));
for(const a of list){const l=li(a.title+(a.effect?' ('+a.effect+')':'')+(a.fromThisDevice===false?' · from Ask TAI':''),a.summary);if(a.fields&&a.fields.length){const dl=document.createElement('dl');dl.className='fields';for(const f of a.fields){const dt=document.createElement('dt');dt.textContent=f.label;const dd=document.createElement('dd');dd.textContent=f.value;dl.append(dt,dd)}l.appendChild(dl)}const row=document.createElement('div');row.className='row';const yes=document.createElement('button');yes.className='primary';yes.textContent='Approve';const no=document.createElement('button');no.textContent='Decline';
const answer=async ok=>{yes.disabled=no.disabled=true;try{await api('approve',{body:{id:a.id,approved:ok}})}catch(e){}approvals()};yes.onclick=()=>answer(true);no.onclick=()=>answer(false);row.append(yes,no);l.appendChild(row);ul.appendChild(l)}}catch(e){}}
async function loadActivity(){try{const {entries}=await api('activity');const ul=$('activity');ul.replaceChildren();if(!entries.length)ul.appendChild(li('Nothing yet.'));for(const e of entries)ul.appendChild(li(e.title+' · '+e.status,new Date(e.at).toLocaleString()+' · '+(String(e.origin).startsWith('remote:')?'from '+String(e.origin).slice(7):'at the Mac')+(e.approvedBy?' · approved by '+e.approvedBy:'')))}catch(e){}}
async function loadNotices(){try{const {notices}=await api('notices');const ul=$('notices');ul.replaceChildren();$('noticesBox').hidden=!notices.length;for(const n of notices){const l=li(n.headline||n.name,new Date(n.at).toLocaleString()+' · '+n.name);const d=document.createElement('details');const s=document.createElement('summary');s.textContent='Read all';const p=document.createElement('p');p.style.whiteSpace='pre-wrap';p.textContent=n.text;d.append(s,p);l.appendChild(d);ul.appendChild(l)}}catch(e){}}
async function loadAll(){loadActivity();loadNotices();try{const {items,at}=await api('capabilities');const ul=$('caps');ul.replaceChildren();if(!items.length)ul.appendChild(li('Not reported by the Mac yet.'));for(const c of items)ul.appendChild(li(c.title,(c.enabled?'on':'off')+' · '+c.effect+' · '+c.readiness));}catch(e){}
try{const {devices,you}=await api('devices');const ul=$('devices');ul.replaceChildren();for(const d of devices){const l=li(d.name+(d.id===you?' (this phone)':''),d.revokedAt?'removed':'last seen '+(d.lastSeenAt?new Date(d.lastSeenAt).toLocaleString():'never'));if(!d.revokedAt){const b=document.createElement('button');b.textContent='Remove';b.onclick=async()=>{if(!confirm('Remove '+d.name+' from Remote TIA?'))return;try{await api('devices/revoke',{body:{id:d.id}})}catch(e){}loadAll();refresh()};l.appendChild(b)}ul.appendChild(l)}}catch(e){}}
$('kill').onclick=async()=>{if(!confirm('Turn off remote access for every device?'))return;try{await api('kill',{body:{}})}catch(e){}refresh()};
async function openLinkedTurn(){const m=/^#turn=(rt-[a-f0-9]{12})$/.exec(location.hash);if(!m||!token)return;try{const t=await api('turn?id='+m[1]);if(t.text)add('me',t.text,'asked with Ask TAI');add('tai',t.reply||t.reason||(t.status==='running'||t.status==='queued'?'TIA is still working on it…':'No reply.'),'TIA · '+t.status)}catch(e){}}
refresh().then(()=>{if(token){loadAll();openLinkedTurn()}});setInterval(()=>{if(token&&!document.hidden)refresh()},5000);
</script></body></html>`;
