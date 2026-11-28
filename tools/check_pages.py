import sys,re
from playwright.sync_api import sync_playwright
port=sys.argv[1]
pages=["","start/","shop/","link/","tip/","watch/","p/","t/","pay/","signin/","wallet/","wallet/app/","tools/","tools/decode/#sample","tools/address/","tools/multisig/","tools/builder/#sample","tools/units/","cli/","core/","backends/","node/"]
with sync_playwright() as p:
    b=p.chromium.launch(channel="chrome")
    for vw in (1360,400):
        c=b.new_context(viewport={"width":vw,"height":800})
        for u in pages:
            pg=c.new_page(); errs=[]
            pg.on("console",lambda m,e=errs: e.append(m.text[:140]) if m.type=="error" else None)
            pg.on("pageerror",lambda e,l=errs: l.append(str(e)[:140]))
            pg.on("requestfailed",lambda r,l=errs: l.append("FAILED "+r.url[-60:]))
            pg.on("response",lambda r,l=errs: l.append(f"{r.status} {r.url[-60:]}") if r.status>=400 else None)
            pg.goto(f"http://127.0.0.1:{port}/"+u,wait_until="networkidle"); pg.wait_for_timeout(600)
            sw=pg.evaluate("document.documentElement.scrollWidth")
            empty=pg.evaluate("[...document.querySelectorAll('.u-code pre')].filter(e=>e.offsetParent&&!e.textContent.trim()).length")
            emptysel=pg.evaluate("[...document.querySelectorAll('select')].filter(e=>e.offsetParent&&!e.options.length).length")
            flag = "BAD" if (errs or sw>vw or empty or emptysel) else "ok"
            print(vw,u or "/",flag,"sw",sw,"emptycode",empty,"emptysel",emptysel,errs[:3])
            if vw==1360 and len(sys.argv)>2: pg.screenshot(path=f"{sys.argv[2]}/{re.sub(r'[^a-z]+','_',u) or 'home'}.png",full_page=True)
            pg.close()
    b.close()
