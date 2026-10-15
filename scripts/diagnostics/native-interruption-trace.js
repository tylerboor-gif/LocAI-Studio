/* Development-only DevTools snippet. Install before an owner-authorized LOCAL session.
 * Does not launch/capture/speak. Clones the existing SSE response; NEVER adds another speech subscriber.
 * __locaiNativeInterruptionTrace.stop() returns bounded facts and restores fetch. No text/audio exported. */
(() => {
  if(window.__locaiNativeInterruptionTrace)throw Error('Native trace already installed');
  const original=window.fetch,events=[];let enabled=false,closed=false,watching=false,reader,timer;
  const command=enabled=>original.call(window,'/launcher/tai/speech/command',{method:'POST',headers:{'Content-Type':'application/json','X-LocAI-Client':'locai-app'},body:JSON.stringify({cmd:'interruptionDiagnostics',enabled})});
  const stop=()=>{
    if(!closed){closed=true;clearTimeout(timer);void reader?.cancel().catch(()=>{});if(window.fetch===wrapped)window.fetch=original;if(enabled)void command(false).catch(()=>{});}
    return {events,scope:'Native timing/rejection facts only; no audio, words, transcripts or credential payloads. Not acoustic acceptance.'};
  };
  const collect=async response=>{
    reader=response.clone().body?.getReader();if(!reader)return;
    const decoder=new TextDecoder();let pending='';
    try{
      const ack=await command(true);if(!ack.ok)throw Error('diagnostic-toggle-refused');enabled=true;
      while(!closed){const {value,done}=await reader.read();if(done)break;pending+=decoder.decode(value,{stream:true});if(pending.length>32768)throw Error('diagnostic-line-limit');
        const lines=pending.split('\n');pending=lines.pop()??'';
        for(const line of lines){let event;try{event=JSON.parse(line);}catch{continue;}
          if(event.type!=='interruptionDiagnostic')continue;
          if(events.length>=128){stop();break;}
          const row={at:Number(event.at)};for(const key of ['reason','playbackActive','recognitionReceived','wordCount','echoRejected','energyQualified','energyAgeMs','interruptionEmitted'])if(typeof event[key]==='boolean'||typeof event[key]==='number'||(key==='reason'&&typeof event[key]==='string'))row[key]=event[key];events.push(row);
        }
      }
    }catch{if(!closed&&events.length<128)events.push({reason:'diagnostic-capture-unavailable'});}finally{void reader?.cancel().catch(()=>{});if(enabled)void command(false).catch(()=>{});}
  };
  const wrapped=async function(...args){const response=await original.apply(this,args);const raw=typeof args[0]==='string'?args[0]:args[0]?.url;const url=new URL(raw,location.href);if(!closed&&!watching&&url.origin===location.origin&&url.pathname==='/launcher/tai/speech/events'){watching=true;void collect(response);}return response;};
  window.fetch=wrapped;window.__locaiNativeInterruptionTrace={stop};timer=setTimeout(stop,20_000);
})();
