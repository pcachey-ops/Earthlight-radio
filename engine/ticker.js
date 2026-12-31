/* Earthlight · newsreel ticker: one line of live facts scrolling along the bottom of the screen.
   A station turns it on with CFG.ticker: an async function returning items { k, t } where k is a short tag
   ("Tornado warning", "River", ...) and t is the text. Only live, sourced facts go in it (no invented wording).
   Other code can add a source with EL_ticker.add(async () => items). The line refreshes between passes, never mid-scroll. */
(function(){
  const $ = id => document.getElementById(id), esc = s => String(s).replace(/[&<>"]/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;" })[c]);
  const SOURCES = [], SPEED = 60;   // pixels per second on the 1920-wide stage (slower so it can be read)
  let items = [], track = null, busy = false;
  async function collect(){
    const all = [];
    for (const f of SOURCES) { try { const r = await f(); if (Array.isArray(r)) all.push(...r.filter(x => x && x.t)); } catch(e) {} }
    if (all.length) all.push(...await sponsor());
    return all;
  }
  function render(list){
    if (!track) return;
    if (!list.length) { document.body.classList.remove("tickerOn"); track.innerHTML = ""; return; }
    document.body.classList.add("tickerOn");
    const html = list.map(x => `<span class="ti${x.hot ? " hot" : ""}"${x.c ? ` style="--tc:${esc(x.c)}"` : ""}>${x.k ? `<i>${esc(x.k)}</i>` : ""}${x.u ? `<a href="${esc(x.u)}" target="_blank" rel="sponsored noopener">${esc(x.t)}</a>` : esc(x.t)}</span>`).join('<span class="tsep">·</span>');
    track.innerHTML = `<div class="tseg">${html}<span class="tsep">·</span></div><div class="tseg" aria-hidden="true">${html}<span class="tsep">·</span></div>`;
    const w = track.firstChild.offsetWidth;
    track.style.animation = "none"; void track.offsetWidth;
    const dur = Math.max(20, w / SPEED), q = new URLSearchParams(location.search), lite = (q.has("stream") || q.has("lite")) && !q.has("full");
    track.style.animation = `elTick ${dur}s ${lite ? `steps(${Math.round(dur * 12)})` : "linear"} infinite`;   // ?stream: 12 moves a second, not every frame
  }
  async function refresh(force){
    if (busy) return; busy = true;
    try { const next = await collect(); const same = JSON.stringify(next) === JSON.stringify(items);
      if (!same || force) { items = next; if (force || !track.firstChild) render(items); else track.dataset.pending = "1"; } } finally { busy = false; }
  }
  function css(){
    const s = document.createElement("style"); s.textContent = `
#ticker{position:absolute;left:0;right:0;bottom:0;height:50px;z-index:8;display:none;align-items:center;overflow:hidden;
  background:linear-gradient(180deg,rgba(4,8,16,.82),rgba(4,8,16,.94));border-top:1px solid rgba(160,190,255,.22);font-size:21px;color:var(--ink,#eef3ff)}
body.tickerOn #ticker{display:flex}
#tickerLab{flex:none;height:100%;display:flex;align-items:center;padding:0 22px 0 72px;font-size:15px;letter-spacing:.24em;text-transform:uppercase;font-weight:700;
  color:var(--accent,#b9d4ff);background:rgba(4,8,16,.96);box-shadow:12px 0 18px rgba(4,8,16,.96);z-index:1}
#tickerLab b{display:inline-block;width:9px;height:9px;border-radius:50%;background:#ff4a4a;margin-right:12px;animation:elTickDot 2s ease-in-out infinite}
#tickerWin{flex:1;overflow:hidden;height:100%;display:flex;align-items:center}
#tickerTrack{display:flex;white-space:nowrap;will-change:transform}
.tseg{display:flex;align-items:center;flex:none}
.ti{display:inline-flex;align-items:baseline}
.ti i{font-style:normal;font-size:14px;letter-spacing:.16em;text-transform:uppercase;font-weight:700;color:var(--tc,var(--glow,#7fb8ff));margin-right:12px}
.ti.hot i{color:var(--tc,#ff6a6a)}
.tsep{margin:0 26px;color:rgba(238,243,255,.35)}
@keyframes elTick{from{transform:translateX(0)}to{transform:translateX(-50%)}}
@keyframes elTickDot{50%{opacity:.25}}
.ti a{color:inherit;text-decoration:none;pointer-events:auto}
body.tickerOn #credit{bottom:62px}
body.tickerOn.xLow #xAlso,body.tickerOn.xLow #xNext{bottom:100px}
body.tickerOn #now,body.tickerOn #side,body.tickerOn #iss{bottom:136px}
body.tickerOn:not(.portrait) #ctrl{bottom:128px}
body.tickerOn.land #now,body.tickerOn.land #side,body.tickerOn.land #iss{bottom:300px}   /* clear of the Stations / Full screen buttons */
body.portrait #ticker{height:66px;font-size:30px}
body.portrait #tickerLab{padding:0 18px 0 24px;font-size:19px}
body.portrait .ti i{font-size:20px}
body.land #ticker{height:72px;font-size:31px}
body.land #tickerLab{font-size:20px}
body.land .ti i{font-size:20px}
body.clean #ticker{display:none!important}
body.tickerOn #stationsBtn,body.tickerOn #watchBtn,body.tickerOn #cardsBack,body.tickerOn #chatBtn,body.tickerOn #sleepBtn,body.tickerOn .swipeHint{margin-bottom:var(--tickH,0px)}
@media (prefers-reduced-motion: reduce){#tickerTrack{animation-duration:1e6s!important}}`;
    document.head.appendChild(s);
  }
  function boot(){
    const stage = $("stage") || document.body;
    const t = document.createElement("div"); t.id = "ticker";
    t.innerHTML = `<div id="tickerLab"><b></b>${esc((window.EL && EL.cfg && EL.cfg.tickerLabel) || window.EL_TICKER_LABEL || "Live")}</div><div id="tickerWin"><div id="tickerTrack"></div></div>`;
    stage.appendChild(t); track = $("tickerTrack");
    const h = () => document.documentElement.style.setProperty("--tickH", Math.ceil(t.getBoundingClientRect().height) + "px"); addEventListener("resize", () => setTimeout(h, 300)); setInterval(h, 5000); setTimeout(h, 1500);
    track.addEventListener("animationiteration", () => { if (track.dataset.pending) { delete track.dataset.pending; render(items); } });
    refresh(true); setTimeout(() => refresh(true), 9000); setTimeout(() => refresh(true), 30000); setInterval(refresh, 60 * 1000);
  }
  /* The text sponsor (events/sponsor.json): one line at the end of each pass, labeled, never among the warnings.
     It only runs next to live facts, so a page whose feeds are all down shows no line at all. */
  let spon = null, sponAt = 0;
  async function sponsor(){
    if (Date.now() - sponAt > 15 * 60e3) { sponAt = Date.now();
      try { const r = await fetch("/events/sponsor.json", { cache:"no-cache" }); if (r.ok) spon = await r.json(); } catch(e) {} }
    if (!spon) return [];
    const day = new Date().toISOString().slice(0, 10), here = location.pathname.split("/").filter(Boolean).pop();
    const paid = (spon.sponsors || []).filter(x => x.name && x.text && x.from <= day && day <= x.until && (!x.stations || x.stations.includes(here)));
    const s = paid.length ? paid[Math.floor(Date.now() / 36e5) % paid.length] : spon.house;
    if (!s || !s.text) return [];
    const u = /^https:\/\//.test(s.url || "") ? s.url : "";
    return [{ k: paid.length ? "Paid sponsor" : "Today's sponsor", t: (s.name ? s.name + ": " : "") + s.text + (u ? " · " + u.replace(/^https:\/\/(www\.)?/, "").replace(/\/$/, "") : ""), u, c:"#ffd27a" }];
  }
  window.EL_ticker = { add(f){ SOURCES.push(f); if (track) refresh(true); }, refresh: () => refresh(true), sources: SOURCES };
  css();
  if (window.EL && EL.cfg && typeof EL.cfg.ticker === "function") SOURCES.push(EL.cfg.ticker);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
