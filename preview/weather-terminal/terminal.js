/* Earthlight Weather, "terminal" layout (preview, 12/17). Peter: "I want all of them to be as robust with data as possible,
   like overwhelmingly full of information." The map (and the footage) becomes one panel in the middle of the screen, and live
   panels fill the rest: a row of counters, the latest storm reports, the states with the most warnings, what the airports
   report, the extremes, rivers and tropics, and when each source last updated. Every number comes from the page's own live
   data (HY, OBS, TROP from /storm/) or from NWS local storm reports via Iowa Environmental Mesonet. Nothing is invented. */
"use strict";
(() => {
  const FRAME = { x: 468, y: 300, w: 1000, h: 563 };
  const css = `
body.term .bg,body.term #vfill{inset:auto!important;left:${FRAME.x}px!important;top:${FRAME.y}px!important;width:${FRAME.w}px!important;height:${FRAME.h}px!important;border-radius:14px}
body.term #now,body.term #side,body.term #musicLine{display:none!important}
body.term #brand .live{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:1180px}
body.term.land #brand .logo,body.term.land #brand .live,body.term.land #clock{transform:none!important;margin-top:0}   /* phones: the terminal panels need the room the 1.5x header took */
#term{position:absolute;inset:0;pointer-events:none;z-index:3;font-family:-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;color:#eef3ff}
#term .tp{position:absolute;background:rgba(6,12,24,.78);border:1px solid rgba(160,190,255,.22);border-radius:14px;padding:12px 16px;overflow:hidden}
#term .tk{font-size:14px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:#9fc3ff;display:flex;justify-content:space-between;gap:8px}
#term .tk em{font-style:normal;color:rgba(238,243,255,.55);letter-spacing:.04em;text-transform:none;font-weight:500}
#term .row{display:flex;gap:10px;align-items:baseline;font-size:17px;line-height:1.25;padding:5px 0;border-top:1px solid rgba(160,190,255,.10)}
#term .row:first-of-type{border-top:0}
#term .row .a{color:rgba(238,243,255,.6);font-size:14px;min-width:58px;font-variant-numeric:tabular-nums}
#term .row .b{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#term .row .c{font-weight:700;font-variant-numeric:tabular-nums;white-space:nowrap}
#term .bar{height:8px;border-radius:4px;background:#5aa8ff;margin-top:4px}
#term #tframe{left:${FRAME.x - 2}px;top:${FRAME.y - 2}px;width:${FRAME.w}px;height:${FRAME.h}px;padding:0;background:none;border:2px solid rgba(160,190,255,.35)}
#term #tstrip{left:72px;top:196px;width:1776px;height:88px;padding:0;display:grid;grid-template-columns:repeat(8,1fr);background:none;border:0;gap:10px}
#term #tstrip div{background:rgba(6,12,24,.78);border:1px solid rgba(160,190,255,.22);border-radius:12px;padding:8px 12px 6px;border-top:4px solid var(--c,#9fc3ff)}
#term #tstrip b{display:block;font-size:36px;line-height:1.05;font-weight:800;font-variant-numeric:tabular-nums}
#term #tstrip span{font-size:13px;font-weight:600;color:rgba(238,243,255,.75);letter-spacing:.03em}
#term #tfresh{left:${FRAME.x}px;top:${FRAME.y + FRAME.h + 10}px;width:${FRAME.w - 34}px;height:auto;font-size:14px;color:rgba(238,243,255,.7);padding:9px 16px;line-height:1.5}
#term #tfresh b{color:#eef3ff;font-weight:600}
#term .flash{animation:tflash 1.2s}
@keyframes tflash{from{background:rgba(255,210,63,.35)}to{background:transparent}}
`;
  const st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);
  document.body.classList.add("term");
  const el = document.createElement("div"); el.id = "term";
  const P = (id, x, y, w, h) => `<div class="tp" id="${id}" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px"></div>`;
  el.innerHTML = `<div class="tp" id="tframe"></div><div class="tp" id="tstrip"></div>` +
    P("trep", 72, 300, 380, 360) + P("tstates", 72, 676, 380, 268) +
    P("tair", 1484, 300, 364, 300) + P("text", 1484, 616, 364, 168) + P("triv", 1484, 800, 364, 144) +
    `<div class="tp" id="tfresh"></div>`;
  const mount = () => { const s = document.getElementById("stage"); if (s) s.appendChild(el); else setTimeout(mount, 200); }; mount();

  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;" }[c]));
  const $ = id => document.getElementById(id);
  const n = x => Number(x).toLocaleString("en-US");
  const ago = d => { const m = Math.max(0, Math.round((Date.now() - d) / 60000)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} m`; };
  const tm = d => d ? `${EL.fmtTime(d)}` : "loading";
  const f = c => c == null ? null : Math.round(c * 9 / 5 + 32);
  const mph = k => k == null ? null : Math.round(k / 1.609);   // NWS API wind is km/h
  const head = (k, right) => `<div class="tk"><span>${k}</span><em>${right || ""}</em></div>`;

  /* NWS local storm reports, past 6 hours (the same feed the desk zooms to) */
  const LS = { list: [], at: null };
  const KEEP = /snow|tornado|funnel|hail|tstm wnd|wind|flood|ice|sleet|freezing|blizzard|heavy rain|rain|surge|waterspout|debris/i;
  async function loadLs(){ try { const j = await EL.getJSON("https://mesonet.agron.iastate.edu/geojson/lsr.geojson?hours=6");
      LS.list = (j.features || []).map(x => x.properties).filter(p => KEEP.test(p.typetext || ""))
        .map(p => ({ type: p.typetext, mag: p.magnitude, unit: p.unit, city: p.city, st: p.st || p.state, t: new Date(/Z$/.test(p.valid) ? p.valid : p.valid + "Z") }))
        .filter(r => !isNaN(r.t)).sort((a, b) => b.t - a.t);
      LS.at = new Date(); } catch(e) {} }
  loadLs(); setInterval(loadLs, 4 * 60 * 1000);
  const NAMES = [[/^non-tstm wnd dmg/i, "wind damage"], [/^non-tstm wnd gst/i, "wind gust"], [/^tstm wnd dmg/i, "storm wind damage"], [/^tstm wnd gst/i, "storm wind gust"],
    [/^marine tstm wind/i, "marine storm wind"], [/^flash flood/i, "flash flood"], [/^heavy snow/i, "snow"], [/^snow/i, "snow"]];
  const nice = t => { for (const [re, s] of NAMES) if (re.test(t)) return s; return String(t).toLowerCase(); };
  const what = r => { const m = +r.mag, u = (r.unit || "").toLowerCase(), ty = nice(r.type);
    if (isFinite(m) && m > 0) { if (u === "inch" || u === "in") return `${m}" ${ty}`; if (/mph/.test(u)) return `${ty} ${Math.round(m)} mph`; return `${ty} ${m} ${u}`; }
    return ty; };
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

  let last = {};
  function set(id, html){ const e = $(id); if (!e || last[id] === html) return; last[id] = html; e.innerHTML = html; }
  function render(){
    const W = (typeof HY !== "undefined" && HY.warn) || [], O = (typeof OBS !== "undefined" && OBS.list) || [];
    const cnt = k => W.filter(w => w.t && w.t.k === k).length;
    const gauges = (typeof HY !== "undefined" && HY.gauges) || [], flood = gauges.filter(g => g.cat !== "action");
    const trop = (typeof TROP !== "undefined" && TROP.list) || [];
    const wet = O.filter(o => o.wet);
    set("tstrip", [
      ["#ff3030", cnt("tor"), "Tornado warnings"], ["#ffd23a", cnt("svr"), "Severe storm warnings"], ["#2fd06a", cnt("fld"), "Flood warnings"],
      ["#5aa8ff", cnt("win"), "Winter warnings"], ["#ff5ad2", cnt("tro"), "Tropical warnings"], ["#ffb030", LS.list.length, "Storm reports, 6 h"],
      ["#c33cff", flood.length, "River gauges in flood"], ["#9fd0ff", O.length ? `${wet.length}/${O.length}` : "–", "Airports with rain or snow"]]
      .map(([c, v, k]) => `<div style="--c:${c}"><b>${typeof v === "number" ? n(v) : v}</b><span>${k}</span></div>`).join(""));

    set("trep", head("Latest storm reports", `${n(LS.list.length)} in 6 h`) + (LS.list.length ? LS.list.slice(0, 10).map(r =>
      `<div class="row"><span class="a">${ago(r.t)}</span><span class="b">${esc(cap(what(r)))} · ${esc(r.city || "")}${r.st ? ", " + esc(r.st) : ""}</span></div>`).join("")
      : `<div class="row"><span class="b">No storm reports in the past 6 hours</span></div>`));

    const by = {}; for (const w of W) { const s = (w.ugc[0] || "").slice(0, 2); if (s) by[s] = (by[s] || 0) + 1; }
    const top = Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 7), mx = top.length ? top[0][1] : 1;
    set("tstates", head("Most warnings by state", `${n(W.length)} warnings`) + (top.length ? top.map(([s, k]) =>
      `<div class="row" style="display:block;padding:3px 0"><div style="display:flex;justify-content:space-between"><span>${esc((typeof STATE !== "undefined" && STATE[s]) || s)}</span><span class="c">${k}</span></div><div class="bar" style="width:${Math.max(4, k / mx * 100)}%"></div></div>`).join("")
      : `<div class="row"><span class="b">No warnings in effect</span></div>`));

    const rank = o => (/thunder/i.test(o.d) ? 0 : /snow|sleet|ice|freezing/i.test(o.d) ? 1 : o.wet ? 2 : 3);
    const air = O.slice().sort((a, b) => rank(a) - rank(b) || (f(a.tC) ?? 99) - (f(b.tC) ?? 99)).slice(0, 8);
    set("tair", head("Airports right now", `${O.length} reporting`) + air.map(o =>
      `<div class="row"><span class="b" style="flex:0 0 118px">${esc(o.city)}</span><span class="b" style="text-align:right;color:rgba(238,243,255,.8);font-size:15px">${esc(o.d || "–")}</span><span class="c">${f(o.tC) != null ? f(o.tC) + "°F" : ""}</span></div>`).join(""));

    const withT = O.filter(o => o.tC != null), withG = O.filter(o => (o.gust ?? o.wind) != null);
    const lo = withT.reduce((a, b) => (!a || b.tC < a.tC ? b : a), null), hi = withT.reduce((a, b) => (!a || b.tC > a.tC ? b : a), null);
    const gu = withG.reduce((a, b) => (!a || (b.gust ?? b.wind) > (a.gust ?? a.wind) ? b : a), null);
    set("text", head("Extremes at the airports") + [
      lo && ["Coldest", `${lo.city}`, `${f(lo.tC)}°F`], hi && ["Warmest", `${hi.city}`, `${f(hi.tC)}°F`],
      gu && ["Strongest wind", `${gu.city}`, `${mph(gu.gust ?? gu.wind)} mph${gu.gust != null ? " gust" : ""}`]].filter(Boolean)
      .map(([a, b, c]) => `<div class="row"><span class="a" style="min-width:120px">${a}</span><span class="b">${esc(b)}</span><span class="c">${c}</span></div>`).join(""));

    const cat = k => gauges.filter(g => g.cat === k).length, newest = W.filter(w => w.sent).sort((a, b) => b.sent - a.sent)[0];
    set("triv", head("Rivers, tropics, newest") +
      `<div class="row"><span class="b">Rivers</span><span class="c">${cat("major")} major · ${cat("moderate")} mod · ${cat("minor")} minor</span></div>` +
      `<div class="row"><span class="b">${trop.length ? `${trop.length} tropical cyclone${trop.length > 1 ? "s" : ""}: ${esc(trop[0].name || "")}` : "No active tropical cyclones"}</span></div>` +
      `<div class="row"><span class="b">${newest ? `Newest: ${esc(newest.ev)} · ${esc((newest.area || "").split(";")[0])}` : "Newest warning: none"}</span><span class="c">${newest ? ago(newest.sent) : ""}</span></div>`);

    const R0 = typeof R !== "undefined" ? R.at : null, HA = typeof HY !== "undefined" ? HY.at : {};
    set("tfresh", `Updated · radar <b>${tm(R0)}</b> · warnings <b>${tm(HA.warn)}</b> · storm reports <b>${tm(LS.at)}</b> · airports <b>${tm(typeof OBS !== "undefined" ? OBS.at : null)}</b> · rivers <b>${tm(HA.gauges)}</b> · all times ${typeof zone === "function" ? zone(new Date()) : ""} · sources: NWS, NOAA, Iowa Environmental Mesonet`);
  }
  setTimeout(() => { render(); setInterval(render, 2000); }, 1500);
})();
