/* Earthlight "terminal" layout (12/17). Peter: "I want all of them to be as robust with data as possible, like overwhelmingly
   full of information." The page's map or footage becomes one panel in the middle; live panels fill the rest of the screen.
   Used by preview pages only, until Peter approves them for the streams.
   TERM.start({ strip: () => [[colour, value, label], ...] (up to 8), panels: [{ id, x, y, w, h, html: () => string }], fresh: () => string })
   Stage coordinates are 1920 x 1080. Panels re-render every 2 s; a panel only touches the DOM when its text changed. */
"use strict";
window.TERM = (() => {
  const FRAME = { x: 468, y: 300, w: 1000, h: 563 };
  const CSS = `
body.term .bg,body.term #vfill{inset:auto!important;left:${FRAME.x}px!important;top:${FRAME.y}px!important;width:${FRAME.w}px!important;height:${FRAME.h}px!important;border-radius:14px}
body.term #now,body.term #side,body.term #musicLine,body.term #globePip{display:none!important}
body.term #brand .live{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:1560px}
body.term.land #brand .logo,body.term.land #brand .live,body.term.land #clock{transform:none!important;margin-top:0}
#term{position:absolute;inset:0;pointer-events:none;z-index:3;font-family:-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;color:#eef3ff}
#term .tp{position:absolute;background:rgba(6,12,24,.78);border:1px solid rgba(160,190,255,.22);border-radius:14px;padding:12px 16px;overflow:hidden}
#term .tk{font-size:14px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:#9fc3ff;display:flex;justify-content:space-between;gap:8px;margin-bottom:2px}
#term .tk em{font-style:normal;color:rgba(238,243,255,.55);letter-spacing:.04em;text-transform:none;font-weight:500}
#term .row{display:flex;gap:10px;align-items:baseline;font-size:17px;line-height:1.25;padding:5px 0;border-top:1px solid rgba(160,190,255,.10)}
#term .tk + .row{border-top:0}
#term .row .a{color:rgba(238,243,255,.6);font-size:14px;min-width:58px;font-variant-numeric:tabular-nums}
#term .row .b{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#term .row .c{font-weight:700;font-variant-numeric:tabular-nums;white-space:nowrap}
#term .bar{height:8px;border-radius:4px;background:#5aa8ff;margin-top:4px}
#term .pic{display:block;width:100%;border-radius:10px;margin-top:6px}
#term #tframe{left:${FRAME.x - 2}px;top:${FRAME.y - 2}px;width:${FRAME.w}px;height:${FRAME.h}px;padding:0;background:none;border:2px solid rgba(160,190,255,.35)}
#term #tstrip{left:72px;top:196px;width:1776px;height:88px;padding:0;display:grid;grid-template-columns:repeat(8,1fr);background:none;border:0;gap:10px}
#term #tstrip div{background:rgba(6,12,24,.78);border:1px solid rgba(160,190,255,.22);border-radius:12px;padding:8px 12px 6px;border-top:4px solid var(--c,#9fc3ff);overflow:hidden}
#term #tstrip b{display:block;font-size:36px;line-height:1.05;font-weight:800;font-variant-numeric:tabular-nums;white-space:nowrap}
#term #tstrip span{font-size:13px;font-weight:600;color:rgba(238,243,255,.75);letter-spacing:.03em;white-space:nowrap}
#term #tfresh{left:${FRAME.x}px;top:${FRAME.y + FRAME.h + 10}px;width:${FRAME.w - 34}px;height:auto;font-size:14px;color:rgba(238,243,255,.7);padding:9px 16px;line-height:1.5}
#term #tfresh b{color:#eef3ff;font-weight:600}`;
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;" }[c]));
  const n = x => Number(x).toLocaleString("en-US");
  const ago = d => { if (!d) return ""; const m = Math.max(0, Math.round((Date.now() - d) / 60000)); return m < 60 ? `${m} min` : m < 2880 ? `${Math.floor(m / 60)} h ${m % 60} m` : `${Math.floor(m / 1440)} d`; };
  const tm = d => d ? EL.fmtTime(d) : "loading";
  const head = (k, right) => `<div class="tk"><span>${k}</span><em>${right || ""}</em></div>`;
  const row = (a, b, c, aw) => `<div class="row">${a != null ? `<span class="a"${aw ? ` style="min-width:${aw}px"` : ""}>${a}</span>` : ""}<span class="b">${b}</span>${c != null ? `<span class="c">${c}</span>` : ""}</div>`;
  const none = s => `<div class="row"><span class="b">${s}</span></div>`;
  function start(o){
    const st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st);
    document.body.classList.add("term");
    const el = document.createElement("div"); el.id = "term";
    el.innerHTML = `<div class="tp" id="tframe"></div><div class="tp" id="tstrip"></div>` +
      o.panels.map(p => `<div class="tp" id="${p.id}" style="left:${p.x}px;top:${p.y}px;width:${p.w}px;height:${p.h}px"></div>`).join("") + `<div class="tp" id="tfresh"></div>`;
    const mount = () => { const s = document.getElementById("stage"); if (s) s.appendChild(el); else setTimeout(mount, 200); }; mount();
    const last = {};
    const set = (id, html) => { const e = document.getElementById(id); if (!e || last[id] === html) return; last[id] = html; e.innerHTML = html; };
    const render = () => {
      try { set("tstrip", o.strip().slice(0, 8).map(([c, v, k]) => `<div style="--c:${c}"><b>${typeof v === "number" ? n(v) : esc(v)}</b><span>${esc(k)}</span></div>`).join("")); } catch(e) {}
      for (const p of o.panels) { try { set(p.id, p.html()); } catch(e) {} }
      try { if (o.fresh) set("tfresh", o.fresh()); } catch(e) {} };
    setTimeout(() => { render(); setInterval(render, 2000); }, 1500); }
  return { start, esc, n, ago, tm, head, row, none, FRAME };
})();
