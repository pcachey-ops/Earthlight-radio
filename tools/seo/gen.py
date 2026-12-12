import json, re, html, sys, os
R = sys.argv[1]; S = json.load(open(sys.argv[2]))
BASE = "https://earthlightradio.com"
YT = "https://www.youtube.com/@EarthlightRadio"
ORG = {"@type":"Organization","@id":BASE+"/#org","name":"Earthlight Radio","url":BASE+"/","logo":BASE+"/icons/icon-512.png","sameAs":[YT]}
SITE = {"@type":"WebSite","@id":BASE+"/#website","name":"Earthlight Radio","url":BASE+"/","publisher":{"@id":BASE+"/#org"},"inLanguage":"en"}
esc = lambda s: html.escape(s, quote=True)
START, END = "<!-- seo:start -->", "<!-- seo:end -->"

def block(url, title, desc, img, alt, ld, icon=None):
    return "\n".join([START,
      f'<link rel="canonical" href="{url}">',
      '<meta name="robots" content="index,follow,max-image-preview:large">',
      '<link rel="manifest" href="/site.webmanifest">',
      f'<link rel="apple-touch-icon" href="/brand/icons/png/{icon}-180.png">' if icon else '<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">',
      '<meta property="og:site_name" content="Earthlight Radio">',
      '<meta property="og:type" content="website">',
      f'<meta property="og:url" content="{url}">',
      f'<meta property="og:title" content="{esc(title)}">',
      f'<meta property="og:description" content="{esc(desc)}">',
      f'<meta property="og:image" content="{img}">',
      '<meta property="og:image:width" content="1200">','<meta property="og:image:height" content="630">',
      f'<meta property="og:image:alt" content="{esc(alt)}">',
      '<meta name="twitter:card" content="summary_large_image">',
      f'<meta name="twitter:title" content="{esc(title)}">',
      f'<meta name="twitter:description" content="{esc(desc)}">',
      f'<meta name="twitter:image" content="{img}">',
      '<script type="application/ld+json">' + json.dumps(ld, ensure_ascii=False, separators=(",",":")).replace("</","<\\/") + '</script>',
      f'<link rel="icon" href="/brand/icons/png/{icon}-48.png" type="image/png" sizes="48x48">' if icon else '<link rel="icon" href="/favicon-48.png" type="image/png" sizes="48x48">',
      END])

def inject(path, url, img, alt, ld, title=None, desc=None, icon=None):
    t = open(path).read()
    t = re.sub(re.escape(START)+r".*?"+re.escape(END)+r"\n?", "", t, flags=re.S)
    if title: t = re.sub(r"<title>.*?</title>", "<title>"+esc(title).replace("&#x27;","'")+"</title>", t, count=1)
    if desc: t = re.sub(r'<meta name="description" content=".*?">', f'<meta name="description" content="{esc(desc)}">', t, count=1)
    T = html.unescape(re.search(r"<title>(.*?)</title>", t).group(1))
    D = html.unescape(re.search(r'<meta name="description" content="(.*?)">', t).group(1))
    m = re.search(r'<meta name="description" content=".*?">\n', t)
    t = t[:m.end()] + block(url, T, D, img, alt, ld(T, D), icon) + "\n" + t[m.end():]
    open(path, "w").write(t)
    return T, D

meta = {}
for s in S:
    url = f"{BASE}/{s['id']}/"
    def ld(T, D, s=s, url=url):
        return {"@context":"https://schema.org","@graph":[ORG, SITE,
          {"@type":"WebPage","@id":url+"#page","url":url,"name":T,"description":D,"isPartOf":{"@id":BASE+"/#website"},
           "publisher":{"@id":BASE+"/#org"},"inLanguage":"en","primaryImageOfPage":f"{BASE}/og/{s['id']}.jpg",
           "isBasedOn":[{"@type":"Organization","name":n,"url":u} for n,u in s["sources"]],
           "breadcrumb":{"@type":"BreadcrumbList","itemListElement":[
             {"@type":"ListItem","position":1,"name":"Earthlight Radio","item":BASE+"/"},
             {"@type":"ListItem","position":2,"name":s["name"],"item":url}]}}]}
    meta[s["id"]] = inject(f"{R}/{s['id']}/index.html", url, f"{BASE}/og/{s['id']}.jpg", f"Earthlight Radio {s['name']} station card", ld, s.get("title"), s.get("desc"), s["id"] if os.path.exists(f"{R}/brand/icons/png/{s['id']}-512.png") else None)

# home
def hld(T, D):
    items = [{"@type":"ListItem","position":i+1,"url":f"{BASE}/{s['id']}/","name":s["name"]} for i,s in enumerate(S)]
    return {"@context":"https://schema.org","@graph":[ORG, SITE,
      {"@type":"CollectionPage","@id":BASE+"/#page","url":BASE+"/","name":T,"description":D,"isPartOf":{"@id":BASE+"/#website"},"inLanguage":"en",
       "mainEntity":{"@type":"ItemList","name":"Earthlight Radio stations","itemListElement":items}}]}
inject(f"{R}/index.html", BASE+"/", BASE+"/og/home.jpg", "Earthlight Radio card", hld,
       desc=f"Earthlight Radio: {len(S)} live stations pairing public domain and freely licensed footage from NASA, NOAA, the National Park Service, USGS and Wikimedia Commons with live data and ambient music generated in your browser.")

# about
def aboutld(T, D):
    return {"@context":"https://schema.org","@graph":[ORG, SITE,
      {"@type":"AboutPage","@id":BASE+"/about/#page","url":BASE+"/about/","name":T,"description":D,"isPartOf":{"@id":BASE+"/#website"},"about":{"@id":BASE+"/#org"},"inLanguage":"en",
       "breadcrumb":{"@type":"BreadcrumbList","itemListElement":[{"@type":"ListItem","position":1,"name":"Earthlight Radio","item":BASE+"/"},{"@type":"ListItem","position":2,"name":"About and sources","item":BASE+"/about/"}]}}]}
inject(f"{R}/about/index.html", BASE+"/about/", BASE+"/og/home.jpg", "Earthlight Radio card", aboutld)
def gearld(T, D):
    return {"@context":"https://schema.org","@graph":[ORG, SITE,
      {"@type":"WebPage","@id":BASE+"/gear/#page","url":BASE+"/gear/","name":T,"description":D,"isPartOf":{"@id":BASE+"/#website"},"inLanguage":"en",
       "breadcrumb":{"@type":"BreadcrumbList","itemListElement":[{"@type":"ListItem","position":1,"name":"Earthlight Radio","item":BASE+"/"},{"@type":"ListItem","position":2,"name":"Gear","item":BASE+"/gear/"}]}}]}
inject(f"{R}/gear/index.html", BASE+"/gear/", BASE+"/og/home.jpg", "Earthlight Radio card", gearld)
json.dump(meta, open("/tmp/seo-meta.json","w"), indent=1)
