/* Development-only, explicit DevTools injection. Does not start sessions, persist data or export content.
 * Run only during a separately authorized owner trace. __locaiTaiTiming.stop() restores all wrappers.
 * Frame callbacks/update intervals are NOT proof of compositor presentation or acoustic acceptance. */
(() => {
  if (window.__locaiTaiTiming) throw Error('A TAI timing trace is already installed');
  const events = [], longTasks = [], frames = {}, restore = [], start = performance.now();
  let stopped = false, dropped = 0, timer;
  const record = (name, duration) => {
    if (stopped) return;
    if (events.length < 512) events.push({ name, at: performance.now() - start, ...(Number.isFinite(duration) ? {duration} : {}) }); else dropped++;
  };
  const frame = (name, stamp = performance.now()) => {
    if (stopped) return;
    const now = stamp, f = frames[name] ??= {count:0,last:null,maxInterval:0,sumIntervals:0,gaps:[]};
    if (f.last === now) return;
    if (f.last != null) { const dt=now-f.last;f.maxInterval=Math.max(f.maxInterval,dt);f.sumIntervals+=dt;if(dt>40&&f.gaps.length<64)f.gaps.push({at:now-start,interval:dt}); }
    f.last=now;f.count++;
  };
  const wrap = (object, key, make) => {
    if (!object || typeof object[key] !== 'function') return;
    const original=object[key];try{object[key]=make(original);restore.push(()=>{object[key]=original;});}catch{record('instrumentation-unavailable');}
  };
  wrap(window,'requestAnimationFrame',original=>function(callback){return original.call(this,now=>{frame('window-raf-callback',now);callback(now);});});
  wrap(navigator.mediaDevices,'getUserMedia',original=>function(...args){const t=performance.now();record('capture-permission-request');return original.apply(this,args).then(stream=>{record('capture-permission-granted',performance.now()-t);return stream;},error=>{record('capture-permission-rejected',performance.now()-t);throw error;});});
  const audio=window.AudioContext;
  if(audio){
    try{window.AudioContext=new Proxy(audio,{construct(target,args){record('audio-context-create');return Reflect.construct(target,args);}});restore.push(()=>{window.AudioContext=audio;});}catch{record('audio-constructor-instrumentation-unavailable');}
    for(const method of ['close','resume'])wrap(audio.prototype,method,original=>function(...args){const t=performance.now();record(`audio-${method}-begin`);return original.apply(this,args).finally(()=>record(`audio-${method}-end`,performance.now()-t));});
  }
  wrap(window.Worklet?.prototype,'addModule',original=>function(...args){const t=performance.now();record('worklet-module-begin');return original.apply(this,args).finally(()=>record('worklet-module-end',performance.now()-t));});
  wrap(window.Storage?.prototype,'setItem',original=>function(key,...args){if(/gemini.*profile|tai.*voice/i.test(String(key)))record(/profile/i.test(String(key))?'profile-write':'voice-preference-write');return original.call(this,key,...args);});
  const socket=window.WebSocket;
  if(socket){try{window.WebSocket=new Proxy(socket,{construct(target,args){const google=typeof args[0]==='string'&&new URL(args[0],location.href).hostname.endsWith('googleapis.com');const ws=Reflect.construct(target,args);if(google){record('google-socket-create');const opened=()=>record('google-socket-open'),closed=()=>record('google-socket-close');ws.addEventListener('open',opened);ws.addEventListener('close',closed);restore.push(()=>{ws.removeEventListener('open',opened);ws.removeEventListener('close',closed);});}return ws;}});restore.push(()=>{window.WebSocket=socket;});}catch{record('socket-instrumentation-unavailable');}}
  let po;
  if(window.PerformanceObserver){try{po=new PerformanceObserver(list=>{for(const entry of list.getEntries())if(longTasks.length<64)longTasks.push({at:entry.startTime-start,duration:entry.duration});});po.observe({type:'longtask',buffered:false});}catch{record('longtask-api-unavailable');}}
  const ids=new WeakMap();let nextId=0,last='';
  const sample=()=>{
    const nodes=[...document.querySelectorAll('.tai-host canvas, .tai-horizon-canvas, .tai-hz-canvas')];
    const state={canvas:nodes.map(n=>{if(!ids.has(n))ids.set(n,++nextId);return {id:ids.get(n),hidden:n.hidden||getComputedStyle(n).visibility==='hidden'};}),session:document.querySelector('[data-tai-session-state]')?.getAttribute('data-tai-session-state'),mic:document.querySelector('[data-tai-mic]')?.getAttribute('data-tai-mic'),readiness:document.querySelector('[data-tai-readiness]')?.getAttribute('data-tai-readiness'),voiceOptions:document.querySelectorAll('[data-tai-voice-popup] [role=option]').length};
    const key=JSON.stringify(state);if(key!==last){last=key;if(events.length<512)events.push({name:'presentation-state',at:performance.now()-start,...state});}
  };
  const sampler=setInterval(sample,100);sample();
  const stop=()=>{
    if(!stopped){sample();stopped=true;clearInterval(sampler);clearTimeout(timer);po?.disconnect();for(const undo of restore.reverse())undo();}
    return {durationMs:performance.now()-start,events,longTasks,frames,dropped,scope:'Timing/count/identity facts only. No credentials, audio, transcript or provider payload. Callback intervals are not paint timing.'};
  };
  window.__locaiTaiTiming={record,frame,stop,get active(){return !stopped;}};timer=setTimeout(stop,20_000);
})();
