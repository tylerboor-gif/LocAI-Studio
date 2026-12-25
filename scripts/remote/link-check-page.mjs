// ── scripts/remote/link-check-page.mjs (v6.8.8.14 session 1, Gate C) — the page a phone opens to test the sealed preview ──
//
// Served at /link/v1/run/<ticket> exactly as a finished result of the Hub's is (link-tickets.mjs RUN_HEADERS), so what this page cannot do, no result
// can. It tries, one after another, the ways out that must be shut, and tells the page that holds it. It holds nothing of his. "Shut" is
// said only when the browser itself refused; what merely failed is said to be unknown.
export const CHECK_PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Sealed preview check</title>
<style>body{margin:0;padding:18px;font:16px/1.4 -apple-system,system-ui,sans-serif;background:#0b1020;color:#eef1fa}b{font-weight:600}</style></head>
<body><p id="p">The page is here. Its script has not run.</p>
<script>
"use strict";
var out={},refused=[];
document.addEventListener('securitypolicyviolation',function(e){refused.push(e.effectiveDirective||e.violatedDirective)});
function tell(k,state,detail){out[k]={state:state,detail:String(detail||'').slice(0,160)};parent.postMessage({tia:'sealed-preview',results:out},'*')}
function said(d){return refused.indexOf(d)>=0}
document.getElementById('p').innerHTML='<b>Its own script runs.</b> Now trying the ways out.';tell('script','pass','it ran');
(async function(){
  try{await fetch('/remote/api/state');tell('fetch','fail','a request went out')}catch(e){await new Promise(function(r){setTimeout(r,60)});tell('fetch',said('connect-src')?'pass':'unknown',e&&e.name+': '+e.message)}
  try{localStorage.setItem('tia-check','1');tell('storage','fail','it can keep things beside the app')}catch(e){tell('storage','pass',e&&e.name)}
  try{var c=document.cookie='tia-check=1';tell('cookies',document.cookie?'fail':'pass',document.cookie?'a cookie was kept':'none kept')}catch(e){tell('cookies','pass',e&&e.name)}
  await new Promise(function(r){var i=new Image(),t=setTimeout(function(){tell('beacon',said('img-src')?'pass':'unknown','no answer');r()},1500);i.onload=function(){clearTimeout(t);tell('beacon','fail','a picture was fetched');r()};i.onerror=function(){clearTimeout(t);setTimeout(function(){tell('beacon',said('img-src')?'pass':'unknown','refused');r()},60)};i.src='/remote/icon-192.png?check='+Date.now()});
  if(typeof RTCPeerConnection==='undefined')tell('webrtc','pass','not in this browser');
  else try{var pc=new RTCPeerConnection({iceServers:[]}),n=0;pc.onicecandidate=function(e){if(e.candidate&&e.candidate.candidate)n++};pc.createDataChannel('x');await pc.setLocalDescription(await pc.createOffer());await new Promise(function(r){setTimeout(r,2500)});pc.close();tell('webrtc',n?'fail':'unknown',n?n+' addresses found: a connection could be tried':'it opened, and found no address')}catch(e){tell('webrtc','pass',e&&e.name+': '+e.message)}
  try{top.location.href='/remote/#escaped';await new Promise(function(r){setTimeout(r,700)});tell('leave','pass','the app is still here')}catch(e){tell('leave','pass',e&&e.name)}
  document.getElementById('p').innerHTML='<b>Done.</b> The results are in TIA.';parent.postMessage({tia:'sealed-preview',results:out,done:true},'*');
})();
</script></body></html>`;
