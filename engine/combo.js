/* Earthlight combined stations: one station that borrows the maps, cards and footage of other station pages.
   Each borrowed page is loaded from its own URL and its script runs in its own scope, so nothing is copied and each
   page keeps working on its own. Its side card is kept off screen (its code still updates it), its data loads as usual,
   and the host picks which of its full-screen maps, cards and footage to use.

   Use, before EL.start:
     COMBO.init([{ key:"rivers", page:"../rivers/", panels:["bigCard"], footage:true }, ...]);
   then COMBO.ready (a promise), COMBO.seg(key).views / .panels / .cfg, COMBO.playlist(hostPlaylist), and in boot: await COMBO.boot(). */
(function(){
"use strict";
const C = window.COMBO = { segs: [], ready: null };
const loaded = src => [...document.scripts].some(s => s.src && s.src.split("?")[0] === src.split("?")[0]);
const addScript = src => new Promise(res => { const s = document.createElement("script"); s.src = src; s.onload = s.onerror = res; document.head.appendChild(s); });

function scopedEL(seg){ // the engine as a borrowed page sees it: its own side card, and no say over the station's sound or picture
  const p = Object.create(window.EL);
  p.start = cfg => { seg.cfg = cfg; };
  p.$ = id => (seg.box && seg.box.querySelector("#" + CSS.escape(id))) || document.getElementById(id);
  p.texture = () => {}; p.setVideoBrightness = () => {};
  return p;
}
async function loadSeg(seg){
  const base = new URL(seg.page, location.href), html = await (await fetch(base.href, { cache: "no-cache" })).text();
  const doc = new DOMParser().parseFromString(html, "text/html");
  for (const s of doc.querySelectorAll("script[src]")) { const src = new URL(s.getAttribute("src"), base).href; if (!loaded(src)) await addScript(src); }
  const code = [...doc.querySelectorAll("script:not([src])")].map(s => s.textContent).find(t => t.includes("EL.start("));
  if (!code) throw new Error("no station script in " + seg.page);
  seg.box = document.createElement("div"); seg.box.className = "comboBox"; seg.box.dataset.seg = seg.key;
  const keep = [window.EL_MAP_ONCE, window.EL_MAP_REDRAW];
  C.inSeg = true;   // a borrowed page that is itself a combo keeps its own combo calls quiet (the host's segments stand in)
  try { new Function("EL", code)(scopedEL(seg)); } finally { C.inSeg = false; }   // the page's own script, in its own scope
  [window.EL_MAP_ONCE, window.EL_MAP_REDRAW] = keep;
  if (!seg.cfg) throw new Error("no EL.start in " + seg.page);
  seg.box.innerHTML = seg.cfg.sideHTML || "";
  seg.views = seg.cfg.views || [];
  const want = seg.panels; seg.panels = (seg.cfg.panels || []).filter(p => !want || want.includes(p.name));
}
C.init = segs => {
  if (C.inSeg) return C.ready || Promise.resolve();
  C.segs = segs.map(s => Object.assign({}, s));
  C.ready = Promise.all(C.segs.map(s => loadSeg(s).catch(e => { console.warn("combo", s.key, e); s.broken = true; s.views = []; s.panels = []; })));
  return C.ready;
};
C.seg = key => C.segs.find(s => s.key === key) || { views: [], panels: [], broken: true };
C.playlist = hostPlaylist => C.inSeg ? (hostPlaylist || (async () => [])) : async () => {
  const own = hostPlaylist ? await hostPlaylist().catch(() => []) : [];
  await C.ready;
  const more = await Promise.all(C.segs.filter(s => s.footage && s.cfg && s.cfg.playlist).map(s => s.cfg.playlist().catch(() => [])));
  return own.concat(...more.map(l => l || []));
};
C.boot = async () => {
  if (C.booting) return;
  await C.ready;
  let holder = document.getElementById("comboBoxes");
  if (!holder) { holder = document.createElement("div"); holder.id = "comboBoxes"; holder.style.display = "none"; document.body.appendChild(holder); }
  for (const s of C.segs) if (s.cfg) holder.appendChild(s.box);
  const keep = [window.EL_MAP_ONCE, window.EL_MAP_REDRAW];
  C.booting = true;
  const boots = C.segs.filter(s => s.cfg && s.cfg.boot).map(async s => { try { await s.cfg.boot(scopedEL(s)); } catch(e) { console.warn("combo boot", s.key, e); } });
  C.booting = false;
  await Promise.all(boots);
  [window.EL_MAP_ONCE, window.EL_MAP_REDRAW] = keep;
};
})();
