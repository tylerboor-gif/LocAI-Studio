# Real-browser visual check harness (Playwright Chromium + SwiftShader WebGL).
# usage: python3 shots.py <page> <space> <tag> [WxH ...]
import sys, json, asyncio, os
from playwright.async_api import async_playwright
page_id, space, tag = sys.argv[1], sys.argv[2], sys.argv[3]
sizes = [tuple(map(int, s.split('x'))) for s in (sys.argv[4:] or ['1440x900', '1920x1080', '1280x800'])]
SEL = {
  'leftRail': '.taui-rail-context', 'rightRail': '.taui-rail-session', 'center': '.taui-center', 'stage': '.taui-stage',
  'frame': '.tai-stage-frame', 'canvas': '.tai-stage-frame canvas', 'hud': '.taui-hud-slot', 'greeting': '.taui-greeting', 'composer': '.taui-composer',
  'streamer': '.tai-streamer', 'ownerEval': '[data-owner-eval]', 'testLab': '.test-lab',
  'hubRail': '.hub-settings, .hub-side, .mc-rail, [data-hub-settings]', 'batch': '.hub-batch-work, [data-hub-batch]',
}
async def main():
  async with async_playwright() as p:
    b = await p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    out = {}
    for (w, h) in sizes:
      ctx = await b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1)
      if os.environ.get('SLOWGPU'):
        # Test-environment instrumentation (software GPU): extend ONLY the 4000 ms first-frame watchdog. Product code unchanged.
        await ctx.add_init_script("(()=>{const st=window.setTimeout.bind(window);window.setTimeout=(f,d,...a)=>st(f,d===4000?180000:d,...a)})()")
      await ctx.add_init_script(f"try{{sessionStorage.setItem('locai-navigation-v1', JSON.stringify({{page:'{page_id}',space:'{space}',welcome:false}}));localStorage.setItem('locai:welcome-dismissed','1')}}catch(e){{}}")
      pg = await ctx.new_page()
      errs = []
      pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
      await pg.goto('http://127.0.0.1:5173/', wait_until='networkidle', timeout=60000)

      ws = os.environ.get('WAIT', '.tai-panel')
      try: await pg.wait_for_selector(ws, timeout=120000)
      except Exception as e: errs.append('wait-timeout ' + ws)
      await pg.wait_for_timeout(int(os.environ.get('SETTLE', '3500')))
      if os.environ.get('QUALITY'):
        try:
          await pg.click('.taui-rail-session summary:text-is("Visualization")', timeout=5000)
          await pg.click(f'.taui-rail-session button[role=radio]:text-is("{os.environ["QUALITY"]}")', timeout=5000)
          await pg.wait_for_timeout(1500)
          await pg.click('.taui-rail-session summary:text-is("Visualization")', timeout=5000)
        except Exception as e: errs.append('quality ' + str(e)[:80])
      if os.environ.get('SLOWGPU'):
        try: await pg.wait_for_selector('[data-tai-liveness=ready]', timeout=150000); await pg.wait_for_timeout(3000)
        except Exception: errs.append('no first frame within 150 s')
      for _ in range(2):
        btn = await pg.query_selector('text=Retry visualization')
        if btn and await btn.is_visible():
          await btn.click(); await pg.wait_for_timeout(9000)
      m = await pg.evaluate("""(SEL)=>{const o={};for(const[k,s]of Object.entries(SEL)){const e=document.querySelector(s);if(!e)continue;const r=e.getBoundingClientRect();
        o[k]={x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height),sw:e.scrollWidth,sh:e.scrollHeight,cw:e.clientWidth,ch:e.clientHeight}};
        o.doc={sh:document.documentElement.scrollHeight,ch:document.documentElement.clientHeight,sw:document.documentElement.scrollWidth,cw:document.documentElement.clientWidth};
        const words=[];document.querySelectorAll('.taui-rail-context *').forEach(el=>{if(el.children.length)return;const t=el.textContent.trim();if(!t)return;const cs=getComputedStyle(el);const r=el.getBoundingClientRect();
          for(const word of t.split(/\\s+/)){if(word.length>6){const span=document.createElement('span');span.textContent=word;span.style.cssText='position:absolute;visibility:hidden;white-space:nowrap;font:'+cs.font;document.body.appendChild(span);const ww=span.getBoundingClientRect().width;span.remove();if(ww>r.width+1)words.push(word)}}});
        o.brokenWords=[...new Set(words)].slice(0,12);
        const hud=document.querySelector('.tai-hud');if(hud){o.hudClipped=[...hud.querySelectorAll('dd,dt,span')].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.textContent.trim()).slice(0,8);o.hudText=hud.innerText.replace(/\\s+/g,' ').slice(0,200)}
        const ov=(a,b)=>a&&b&&a.x<b.x+b.w&&b.x<a.x+a.w&&a.y<b.y+b.h&&b.y<a.y+a.h;
        o.overlaps={hud_rightRail:ov(o.hud,o.rightRail),hud_greeting:ov(o.hud,o.greeting),composer_leftRail:ov(o.composer,o.leftRail)};
        o.live=document.querySelector('[data-tai-liveness]')?.getAttribute('data-tai-liveness');
        return o}""", SEL)
      m['errors'] = errs[:5]
      out[f'{w}x{h}'] = m
      await pg.screenshot(path=f'/home/claude/work2/shots/{tag}-{w}x{h}.png', timeout=150000)
      await ctx.close()
    await b.close()
    print(json.dumps(out, indent=1))
asyncio.run(main())
