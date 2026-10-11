# Mission Control visual check: pinned (Batch open), unpinned at rest, unpinned revealed by real pointer hover.
import asyncio, json
from playwright.async_api import async_playwright
BOX = """()=>{const b=s=>{const e=document.querySelector(s);if(!e)return null;const r=e.getBoundingClientRect();return {x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height)}};
 const o={batch:b('[data-hub-batch-work]'),main:b('.hub-main'),rail:b('.srail-zone .srail, .srail-zone aside, .srail-zone > div:last-child'),doc:document.documentElement.scrollHeight};
 const ov=(a,c)=>a&&c&&a.x<c.x+c.w&&c.x<a.x+a.w&&a.y<c.y+c.h&&c.y<a.y+a.h;o.batchOverMain=ov(o.batch,o.main);
 o.batchText=document.querySelector('[data-hub-batch-work]')?.innerText.replace(/\\s+/g,' ').slice(0,260);return o}"""
async def shot(p, pinned, tag, hover=False, open_batch=False, w=1440, h=900):
  b = await p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
  ctx = await b.new_context(viewport={'width': w, 'height': h})
  await ctx.add_init_script(f"sessionStorage.setItem('locai-navigation-v1',JSON.stringify({{page:'hub',space:'hub',welcome:false}}));localStorage.setItem('locai-rail-pinned','{pinned}')")
  pg = await ctx.new_page()
  await pg.goto('http://127.0.0.1:5173/', wait_until='networkidle', timeout=90000)
  await pg.wait_for_selector('.hub-main', timeout=120000); await pg.wait_for_timeout(2500)
  if hover: await pg.mouse.move(w - 3, h // 2); await pg.mouse.move(w - 120, h // 2, steps=6); await pg.wait_for_timeout(900)
  if open_batch: await pg.evaluate("()=>{const d=document.querySelector('[data-hub-batch-work]');if(d){d.open=true;d.scrollIntoView({block:'nearest'})}}"); await pg.wait_for_timeout(700)
  m = await pg.evaluate(BOX)
  await pg.screenshot(path=f'/home/claude/work2/shots/{tag}.png', timeout=120000)
  await b.close(); return m
async def main():
  async with async_playwright() as p:
    out = {}
    out['pinned-open'] = await shot(p, '1', 'mc-pinned-batch-open-1440x900', open_batch=True)
    out['unpinned-rest'] = await shot(p, '0', 'mc-unpinned-rest-1440x900')
    out['unpinned-hover'] = await shot(p, '0', 'mc-unpinned-revealed-1440x900', hover=True, open_batch=True)
    print(json.dumps(out, indent=1))
asyncio.run(main())
