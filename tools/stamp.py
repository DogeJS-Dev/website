# Adds ?v=<build id> to every local script, stylesheet, image and module import, so browsers and the CDN never mix old and new files.
# Idempotent. Skips wallet/app (its files are already named by content hash and are integrity-pinned).
import re,sys,os,time,glob
root=sys.argv[1]; v=sys.argv[2] if len(sys.argv)>2 else time.strftime("%Y%m%d%H%M")
ext=r'(?:js|css|webp|png|jpg|jpeg|svg|gif)'
attr=re.compile(r'\b(src|href)="(?!https?:|data:|mailto:|#|//)([^"?#]+\.'+ext+r')(?:\?v=\w+)?(#[^"]*)?"')
imp=re.compile(r'''((?:\bfrom|\bimport)\s*)(['"])(\.{1,2}/[^'"?]+\.js)(?:\?v=\w+)?\2''')
n=0
for p in glob.glob(root+"/**/*",recursive=True):
    rel=os.path.relpath(p,root)
    if not os.path.isfile(p) or rel.startswith(("wallet/app/","_to_delete")) or "/_to_delete/" in rel: continue
    if rel.endswith(".html"):
        t=open(p).read()
        def a(m):
            if m.group(2).startswith("app/") and rel.startswith("wallet/"): return m.group(0)
            return f'{m.group(1)}="{m.group(2)}?v={v}{m.group(3) or ""}"'
        u=attr.sub(a,t)
    elif rel.endswith(".js") and rel.split("/")[0] in ("demos","buttons","tools","lib"):
        t=open(p).read(); u=imp.sub(lambda m:f"{m.group(1)}{m.group(2)}{m.group(3)}?v={v}{m.group(2)}",t)
    else: continue
    if u!=t: open(p,"w").write(u); n+=1
# The shop till is an offline app: its service worker lists the same ?v= links, so keep the two in step.
sw=os.path.join(root,"shop/app/sw.js")
if os.path.exists(sw):
    t=open(sw).read()
    u=re.sub(r'\?v=\d+','?v='+v,t)
    u=re.sub(r"(const VERSION = '[0-9a-f]{12})(?:\.\d+)?'",lambda m:m.group(1)+"."+v+"'",u)
    if u!=t: open(sw,"w").write(u); n+=1
print("stamped",n,"files with",v)
