/* Earthlight: tap a card to see more, on the website only (never in ?stream, so OBS and YouTube see no change).
   Works the way news stories open in Future You: tapping a card opens a sheet with the card's full text, any longer
   text that came with the data (an alert's full statement, a mission description) and links that open the record
   itself (the USGS event page, the NHC advisory, the launch's mission page, the NASA video's page) or, failing that,
   the agency page the card's data comes from. Cards with nothing more behind them (numbers computed in the page)
   stay as they are.
   A card asks for links in two ways:
     1. a hidden <div class="more"> with <a href> links and an optional <div class="mbody"> of longer text
        (EL.more(links, body) or window.EL_MORE builds it; it returns "" in ?stream)
     2. its "Source:" line (div.src), matched against the agencies below
   Any element with data-more="url" (the footage credit, the pinned event strip) opens the same sheet.
   The Ko-fi line in the footer becomes a real link. Used by every station page, and /iss/. */
(function(){
  "use strict";
  if (new URLSearchParams(location.search).has("stream")) return;

  /* where each source's own pages are: [test, link text, url]. More specific first; one link per url. */
  const SRC = [
    [/Volcano Hazards|HANS/i, "USGS Volcano Hazards Program", "https://www.usgs.gov/programs/VHP"],
    [/Hawaiian Volcano Observatory/i, "USGS Hawaiian Volcano Observatory", "https://www.usgs.gov/observatories/hvo"],
    [/USGS Water|streamgage/i, "USGS Water Data", "https://waterdata.usgs.gov/"],
    [s => /U\.S\. Geological Survey|USGS Earthquake|\bUSGS\b/i.test(s) && !/Volcano|Water|streamgage/i.test(s), "USGS earthquake map", "https://earthquake.usgs.gov/earthquakes/map/"],
    [/OVATION/i, "NOAA aurora forecast", "https://www.swpc.noaa.gov/products/aurora-30-minute-forecast"],
    [/K-index/i, "NOAA planetary K-index", "https://www.swpc.noaa.gov/products/planetary-k-index"],
    [/Space Weather Prediction|SWPC|Space Weather Scales/i, "NOAA Space Weather Prediction Center", "https://www.swpc.noaa.gov/"],
    [/Hurricane Center|nhc\.noaa/i, "NOAA National Hurricane Center", "https://www.nhc.noaa.gov/"],
    [/Storm Prediction Center/i, "NOAA Storm Prediction Center", "https://www.spc.noaa.gov/"],
    [/Water Prediction/i, "NOAA National Water Prediction Service", "https://water.noaa.gov/"],
    [/tsunami/i, "tsunami.gov", "https://www.tsunami.gov/"],
    [/coastal and offshore|marine/i, "NWS marine forecasts", "https://www.weather.gov/marine/"],
    [/National Weather Service|api\.weather\.gov|\bNWS\b/i, "National Weather Service", "https://www.weather.gov/"],
    [/CO-OPS|Tides and Currents/i, "NOAA Tides and Currents", "https://tidesandcurrents.noaa.gov/"],
    [/Ocean Service/i, "NOAA Ocean Service", "https://oceanservice.noaa.gov/"],
    [/Ocean Exploration/i, "NOAA Ocean Exploration", "https://oceanexplorer.noaa.gov/"],
    [/NOHRSC/i, "NOAA NOHRSC snow analysis", "https://www.nohrsc.noaa.gov/"],
    [/NESDIS|GOES-R|GOES imagery/i, "NOAA GOES imagery", "https://www.star.nesdis.noaa.gov/goes/"],
    [/Launch Library|Space Devs/i, "Launch Library 2 (The Space Devs)", "https://thespacedevs.com/llapi"],
    [/Meteor Organization/i, "International Meteor Organization calendar", "https://www.imo.net/resources/calendar/"],
    [s => /eclipse/i.test(s) && /NASA/i.test(s), "NASA eclipse website", "https://eclipse.gsfc.nasa.gov/"],
    [/CNEOS|Near Earth Object/i, "NASA JPL close approaches", "https://cneos.jpl.nasa.gov/ca/"],
    [/Exoplanet Archive/i, "NASA Exoplanet Archive", "https://exoplanetarchive.ipac.caltech.edu/"],
    [/\bEPIC\b/i, "NASA EPIC", "https://epic.gsfc.nasa.gov/"],
    [/Deep Space Network|DSN Now/i, "NASA DSN Now", "https://eyes.nasa.gov/apps/dsn-now/"],
    [/planetary fact sheet/i, "NASA planetary fact sheets", "https://nssdc.gsfc.nasa.gov/planetary/factsheet/"],
    [/Solar Dynamics Observatory|\bSDO\b/i, "NASA Solar Dynamics Observatory", "https://sdo.gsfc.nasa.gov/data/"],
    [/SOHO/i, "SOHO (ESA & NASA)", "https://soho.nascom.nasa.gov/"],
    [/NIFC|WFIGS/i, "National Interagency Fire Center", "https://www.nifc.gov/fire-information"],
    [/FIRMS/i, "NASA FIRMS fire map", "https://firms.modaps.eosdis.nasa.gov/map/"],
    [/AirNow/i, "U.S. EPA AirNow", "https://www.airnow.gov/"],
    [/NSIDC|Sea Ice Index/i, "NSIDC Sea Ice Index", "https://nsidc.org/data/seaice_index"],
    [/people-in-space|corquaid/i, "NASA: Space Station crew", "https://www.nasa.gov/international-space-station/"],
    [/CelesTrak/i, "CelesTrak", "https://celestrak.org/"],
    [/Naval Observatory/i, "U.S. Naval Observatory", "https://aa.usno.navy.mil/"],
    [/Copyright Office/i, "U.S. Copyright Office: Music Modernization Act", "https://www.copyright.gov/music-modernization/"],
    [/On this day/i, "Wikipedia: On this day", "https://en.wikipedia.org/wiki/Wikipedia:Selected_anniversaries"],
    [/National Archives/i, "National Archives: Universal Newsreels", "https://www.archives.gov/research/motion-pictures/newsreels"],
    [/Image and Video Library/i, "NASA Image and Video Library", "https://images.nasa.gov/"],
    [/Wikimedia Commons/i, "Wikimedia Commons", "https://commons.wikimedia.org/"],
    [/National Park Service|\bNPS\b/i, "National Park Service", "https://www.nps.gov/"],
    [/Mesonet/i, "Iowa Environmental Mesonet", "https://mesonet.agron.iastate.edu/"],
    [/Gutenberg/i, "Project Gutenberg", "https://www.gutenberg.org/"]
  ];
  const srcLinks = text => { const out = [], seen = new Set();
    for (const [t, name, url] of SRC) { if (seen.has(url)) continue; if (typeof t === "function" ? t(text) : t.test(text)) { seen.add(url); out.push({ name, url }); } }
    return out; };
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
  const okUrl = u => /^https:\/\//.test(String(u || ""));

  /* what a card has behind it: its own record links first, then its sources */
  function linksOf(el){
    if (!el) return [];
    const own = [], seen = new Set();
    const add = (name, url) => { if (okUrl(url) && !seen.has(url)) { seen.add(url); own.push({ name, url, own:true }); } };
    if (el.dataset && el.dataset.more) add(el.dataset.moreLabel || "Open the record", el.dataset.more);
    el.querySelectorAll(".more a[href]").forEach(a => add(a.textContent.trim() || "Open the record", a.href));
    const src = [...el.querySelectorAll(".src,#sideSrc")].map(s => s.textContent).join(" · ") + (el.matches("#pin") ? " " + el.textContent : "");
    for (const l of srcLinks(src)) if (!seen.has(l.url)) { seen.add(l.url); own.push(l); }
    return own;
  }

  /* ---------- the sheet ---------- */
  const css = document.createElement("style");
  css.textContent = `
.more{display:none!important}
.hasMore{cursor:pointer}
.moreTag{position:absolute;top:10px;right:12px;width:22px;height:22px;border-radius:50%;display:grid;place-items:center;
  font:600 13px/1 -apple-system,"Segoe UI",Roboto,sans-serif;color:rgba(238,243,255,.75);background:rgba(255,255,255,.1);
  border:1px solid rgba(255,255,255,.18);pointer-events:none}
#footage.hasMore,#pin.hasMore{text-decoration:underline;text-decoration-color:rgba(238,243,255,.3);text-underline-offset:3px;pointer-events:auto}
#credit a.kofi{color:inherit;text-decoration:underline;text-decoration-color:rgba(238,243,255,.3);text-underline-offset:3px;pointer-events:auto}
#credit a.kofi:hover{color:#eef3ff}
#moreSheet{position:fixed;inset:0;z-index:80;display:none;align-items:center;justify-content:center;background:rgba(2,4,10,.62);
  backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);padding:20px}
#moreSheet.on{display:flex}
#moreBox{position:relative;width:min(640px,100%);max-height:min(86vh,900px);overflow:auto;-webkit-overflow-scrolling:touch;
  background:rgba(10,14,26,.96);border:1px solid rgba(255,255,255,.14);border-radius:18px;padding:26px 26px 22px;
  color:#eef3ff;font:16px/1.5 -apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;box-shadow:0 20px 80px rgba(0,0,0,.6)}
#moreBox .body{font-size:16px}
#moreBox .body small.k{display:block;font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:#a9b6d3;margin:0 0 6px}
#moreBox .body h3{font-size:22px;line-height:1.25;margin:0 0 10px;font-weight:650}
#moreBox .body p{margin:0 0 10px;color:#d6deef}
#moreBox .body table{width:100%;border-collapse:collapse;margin:6px 0 10px;font-size:15px}
#moreBox .body td{padding:6px 0;border-top:1px solid rgba(255,255,255,.08);vertical-align:top}
#moreBox .body td+td{text-align:right;padding-left:12px;white-space:nowrap}
#moreBox .body img{max-width:100%;border-radius:10px}
#moreBox .body .facts{display:flex;flex-wrap:wrap;gap:6px 16px;margin:0 0 10px}
#moreBox .body .rows>div{display:flex;justify-content:space-between;gap:12px;padding:6px 0;border-top:1px solid rgba(255,255,255,.08)}
#moreBox .body .axis{display:flex;justify-content:space-between;font-size:12px;color:#93a1c0}
#moreBox .body .src{font-size:13px;color:#93a1c0;margin-top:8px}
#moreBox .body .dots,#moreBox .body .moreTag,#moreBox .body canvas{display:none}
#moreBox .body .bars{display:flex;align-items:flex-end;gap:3px;height:60px;margin:6px 0}
#moreBox .body .bars i{flex:1;background:rgba(150,190,255,.5);border-radius:2px 2px 0 0}
#moreBox .mbody{white-space:pre-line;font-size:15px;color:#d6deef;border-top:1px solid rgba(255,255,255,.1);margin-top:12px;padding-top:12px}
#moreBox .mbody b{display:block;color:#eef3ff;margin-top:8px}
#moreLinks{display:flex;flex-direction:column;gap:8px;margin-top:16px}
#moreLinks a{display:block;padding:12px 14px;border-radius:12px;background:rgba(120,160,255,.14);border:1px solid rgba(150,180,255,.25);
  color:#eef3ff;text-decoration:none;font-weight:600;font-size:15px}
#moreLinks a.src{background:rgba(255,255,255,.05);border-color:rgba(255,255,255,.12);font-weight:500;color:#cdd6ea}
#moreLinks a:hover{background:rgba(120,160,255,.24)}
#moreX{position:absolute;top:10px;right:12px;width:36px;height:36px;border-radius:50%;border:1px solid rgba(255,255,255,.2);
  background:rgba(255,255,255,.06);color:#eef3ff;font:400 22px/34px -apple-system,sans-serif;cursor:pointer}`;
  document.head.appendChild(css);

  let sheet = null;
  function ensureSheet(){
    if (sheet) return sheet;
    sheet = document.createElement("div"); sheet.id = "moreSheet"; sheet.setAttribute("role", "dialog"); sheet.setAttribute("aria-modal", "true");
    sheet.innerHTML = `<div id="moreBox"><button id="moreX" aria-label="Close">×</button><div class="body"></div><div id="moreLinks"></div></div>`;
    document.body.appendChild(sheet);
    sheet.addEventListener("click", e => { if (e.target === sheet) close(); });
    sheet.querySelector("#moreX").onclick = close;
    addEventListener("keydown", e => { if (e.key === "Escape" && sheet.classList.contains("on")) { e.stopPropagation(); close(); } }, true);
    return sheet;
  }
  function close(){ if (sheet) sheet.classList.remove("on"); }
  function open(el){
    const links = linksOf(el); if (!links.length) return;
    const s = ensureSheet(), body = s.querySelector(".body");
    const c = el.cloneNode(true);
    c.querySelectorAll(".dots,.moreTag,script,canvas,video").forEach(x => x.remove());
    const bodies = [...c.querySelectorAll(".more .mbody")].map(m => m.innerHTML);
    c.querySelectorAll(".more").forEach(x => x.remove());
    c.removeAttribute("id");
    body.innerHTML = (el.matches("#footage,#pin") ? `<small class="k">${el.matches("#pin") ? "Live event" : "On screen now"}</small><h3>${esc(el.textContent.trim())}</h3>` : c.innerHTML) +
      bodies.map(h => `<div class="mbody">${h}</div>`).join("");
    s.querySelector("#moreLinks").innerHTML = links.map(l => `<a href="${esc(l.url)}" target="_blank" rel="noopener"${l.own ? "" : ' class="src"'}>${esc(l.own ? l.name : "Source: " + l.name)} ↗</a>`).join("");
    s.classList.add("on"); s.querySelector("#moreBox").scrollTop = 0;
  }

  /* ---------- which cards have something behind them ---------- */
  const CARDS = "#panel,#below,#feature,#side,#pin,#footage,[data-more]";
  function scan(){
    document.querySelectorAll(CARDS).forEach(el => {
      const has = linksOf(el).length > 0;
      el.classList.toggle("hasMore", has);
      if (!el.matches("#footage,#pin")) {
        let t = el.querySelector(":scope > .moreTag");
        if (has && getComputedStyle(el).position === "static") el.style.position = "relative";   // only where the layout leaves it unpositioned
        if (has && !t) { t = document.createElement("span"); t.className = "moreTag"; t.textContent = "↗"; t.setAttribute("aria-hidden", "true"); el.appendChild(t); }
        else if (!has && t) t.remove();
      }
      if (has) { el.setAttribute("role", "button"); el.setAttribute("tabindex", "0"); el.title = "Open details and source"; }
      else if (el.title === "Open details and source") { el.removeAttribute("role"); el.removeAttribute("tabindex"); el.removeAttribute("title"); }
    });
  }
  // a tap, not a swipe: phones put a card away by swiping it sideways (engine/swipe.js)
  let down = null;
  addEventListener("pointerdown", e => { down = { x: e.clientX, y: e.clientY }; }, true);
  addEventListener("click", e => {
    if (sheet && sheet.contains(e.target)) return;
    if (e.target.closest("a,button,input,select,textarea,#map,canvas,#ctrl,#gate")) return;
    const el = e.target.closest(CARDS); if (!el || !el.classList.contains("hasMore") || el.classList.contains("swiped") || el.classList.contains("dragging")) return;
    if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 12) return;
    if (String(getSelection && getSelection()).length) return;
    e.stopPropagation(); open(el);
  }, true);
  addEventListener("keydown", e => { if ((e.key === "Enter" || e.key === " ") && document.activeElement && document.activeElement.matches && document.activeElement.matches(CARDS + ",.hasMore") && document.activeElement.classList.contains("hasMore")) { e.preventDefault(); e.stopPropagation(); open(document.activeElement); } }, true);

  /* the Ko-fi line becomes a real link */
  function kofi(){
    document.querySelectorAll("span.kofi").forEach(sp => {
      const a = document.createElement("a"); a.className = "kofi"; a.href = "https://ko-fi.com/earthlightradio"; a.target = "_blank"; a.rel = "noopener";
      a.textContent = sp.textContent; sp.replaceWith(a); });
  }
  // re-check a card as soon as its content changes (the data panel rotates every 12 s), not only on the 1.5 s tick
  const mo = new MutationObserver(() => { if (!mo.t) mo.t = requestAnimationFrame(() => { mo.t = 0; scan(); }); }), watched = new WeakSet();
  function watch(){ document.querySelectorAll("#panel,#below,#feature,#side").forEach(el => { if (!watched.has(el)) { watched.add(el); mo.observe(el, { childList:true }); } }); }
  function tick(){ kofi(); watch(); scan(); }
  if (document.readyState === "loading") addEventListener("DOMContentLoaded", tick); else tick();
  setInterval(tick, 1500);
  window.EL_MORE_OPEN = open;
})();
