import json, html, sys
R=sys.argv[1]; S=json.load(open(sys.argv[2])); e=html.escape
secs=[]
for s in S:
    ps="".join(f"<p>{e(p)}</p>" for p in s["about"])
    src=", ".join(f'<a href="{u}" rel="noopener">{e(n)}</a>' for n,u in s["sources"])
    secs.append(f'''  <section id="{s["id"]}">
    <h2><a href="/{s["id"]}/">{e(s["name"])}</a></h2>
    {ps}
    <p class="src">Sources: {src}</p>
    <p><a class="go" href="/{s["id"]}/">Open {e(s["name"])}</a></p>
  </section>''')
import os   # hand-written sections that are not one station (live cams), kept in about_extra.html
if os.path.exists(os.path.join(os.path.dirname(sys.argv[2]), "about_extra.html")): secs.append(open(os.path.join(os.path.dirname(sys.argv[2]), "about_extra.html")).read().rstrip("\n"))
open(f"{R}/about/index.html","w").write(f'''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>About Earthlight Radio · Stations and data sources</title>
<meta name="description" content="What each Earthlight Radio station shows and where its footage and live data come from: NASA, NOAA, the National Weather Service, the National Park Service, USGS and Wikimedia Commons.">
<meta name="theme-color" content="#05070d">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<style>
:root{{--ink:#eef3ff;--dim:#a9b6d3;--faint:#8592ae;--edge:rgba(255,255,255,.1)}}
*{{box-sizing:border-box}}
html,body{{margin:0;background:#05070d;color:var(--ink);font-family:-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased}}
body{{background:radial-gradient(ellipse at 50% -10%,#14305a 0%,#070b16 45%,#05070d 100%) no-repeat}}
main{{max-width:820px;margin:0 auto;padding:clamp(28px,6vw,64px) 20px calc(40px + env(safe-area-inset-bottom))}}
a{{color:#bcd3ff}}
.home{{font-size:15px;letter-spacing:.2em;text-decoration:none;color:var(--dim)}}
h1{{font-size:clamp(28px,5vw,42px);font-weight:600;margin:18px 0 12px}}
.lead,section p{{font-size:18px;line-height:1.6;color:var(--dim)}}
nav.toc{{display:flex;flex-wrap:wrap;gap:8px;margin:18px 0 8px}}
nav.toc a{{font-size:15px;text-decoration:none;border:1px solid var(--edge);border-radius:999px;padding:8px 14px;color:var(--dim)}}
section{{margin-top:34px;padding-top:24px;border-top:1px solid var(--edge)}}
h2{{font-size:24px;margin:0 0 8px}} h2 a{{color:var(--ink);text-decoration:none}}
section p.src{{font-size:15px;color:var(--faint)}}
.go{{font-weight:600}}
footer{{margin-top:44px;font-size:14px;line-height:1.6;color:var(--faint)}}
</style>
</head>
<body>
<main>
  <a class="home" href="/">EARTHLIGHT RADIO</a>
  <h1>About Earthlight Radio</h1>
  <p class="lead">Earthlight Radio is a set of {len(S)} stations that run around the clock in a web browser. Each one plays public domain or freely licensed footage, shows live data from public sources, and plays ambient music that the page generates live, so no recorded music is used. Every word on screen is live data, a source's own title or caption, or a fact with its source shown.</p>
  <p class="lead">The Earthlight Radio YouTube channel is <a href="https://www.youtube.com/@EarthlightRadio" rel="me noopener">@EarthlightRadio</a>.</p>
  <nav class="toc" aria-label="Stations">{"".join(f'<a href="#{s["id"]}">{e(s["name"])}</a>' for s in S)}</nav>
{chr(10).join(secs)}
  <footer>Earthlight Radio is not affiliated with or endorsed by NASA, NOAA, the National Park Service, USGS or any other source. Footage from Wikimedia Commons is shown with its creator and license. · © 2026 Earthlight Radio · All rights reserved · <a href="/privacy/">Privacy</a> · <a href="/terms/">Terms</a> · <a href="https://ko-fi.com/earthlightradio" rel="noopener">Support on Ko-fi</a></footer>
</main>
</body>
</html>
''')
# sitemap
import datetime
d=datetime.date.today().isoformat()
urls=["/","/about/","/apps/","/privacy/","/terms/"]+[f"/{s['id']}/" for s in S]
open(f"{R}/sitemap.xml","w").write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+"".join(f"  <url><loc>https://earthlightradio.com{u}</loc><lastmod>{d}</lastmod></url>\n" for u in urls)+"</urlset>\n")
open(f"{R}/robots.txt","w").write("User-agent: *\nAllow: /\n\nSitemap: https://earthlightradio.com/sitemap.xml\n")
SHORTCUTS=["iss","night","abyss","storm","aurora","deepspace"]   # app icon long-press menu (phones show about 4)
json.dump({"id":"/","name":"Earthlight Radio","short_name":"Earthlight","description":"Live Earth and space stations with live data and ambient music, around the clock.","start_url":"/","scope":"/","display":"standalone","orientation":"any","background_color":"#05070d","theme_color":"#05070d",
 "categories":["entertainment","music","education"],
 "shortcuts":[{"name":s["name"],"url":f"/{s['id']}/"} for i in SHORTCUTS for s in S if s["id"]==i],
 "icons":[{"src":"/icons/icon-192.png","sizes":"192x192","type":"image/png"},{"src":"/icons/icon-512.png","sizes":"512x512","type":"image/png"},{"src":"/icons/icon-maskable-512.png","sizes":"512x512","type":"image/png","purpose":"maskable"}]},open(f"{R}/site.webmanifest","w"),indent=1)
# prerendered home grid
grid="".join(f'<a href="/{s["id"]}/"><div><b>{e(s["name"])}</b><span class="line">{e(s["short"])}</span><span class="src">{e(" · ".join(n for n,_ in s["sources"]))}</span></div></a>' for s in S)
open("/tmp/seo-grid.html","w").write(grid)
