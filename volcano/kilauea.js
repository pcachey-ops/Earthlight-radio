/* Kīlauea Eruption Tracker (preview 12/17). Peter: build the Kīlauea tracker into the Volcano station.
   Episode table: USGS Hawaiian Volcano Observatory, "Kīlauea eruption information" (usgs.gov/volcanoes/kilauea/science/eruption-information),
   read 12/17/2026. Start times are HST (UTC−10); length = the episode's listed duration in hours; height = highest fountain in metres.
   Live on top of the table: the newest USGS notices (HANS), the alert level, earthquakes near the summit (USGS) and HVO webcam images.
   When a USGS notice names an episode newer than the table, the tracker shows it as the latest episode. */
"use strict";
window.KIL = (() => {
  const EPS = [
  [1,"2024-12-23T02:20",14,158],
  [2,"2024-12-24T08:00",27,95],
  [3,"2024-12-26T08:00",204,86],
  [4,"2025-01-15T09:00",72,95],
  [5,"2025-01-22T14:30",14,41],
  [6,"2025-01-24T23:28",13,70],
  [7,"2025-01-27T18:41",16,89],
  [8,"2025-02-03T21:52",22,114],
  [9,"2025-02-11T10:16",22,135],
  [10,"2025-02-19T20:22",13,146],
  [11,"2025-02-25T18:26",13,157],
  [12,"2025-03-04T07:30",27,176],
  [13,"2025-03-11T02:36",13,215],
  [14,"2025-03-19T09:26",28,225],
  [15,"2025-03-25T12:04",31,322],
  [16,"2025-03-31T22:57",37,326],
  [17,"2025-04-07T22:15",35.5,73],
  [18,"2025-04-22T03:30",10,266],
  [19,"2025-05-01T21:28",8,126],
  [20,"2025-05-06T17:28",4,153],
  [21,"2025-05-11T12:45",8,217],
  [22,"2025-05-16T05:13",10,276],
  [23,"2025-05-25T16:15",6,345],
  [24,"2025-06-04T20:55",7.5,364],
  [25,"2025-06-11T11:57",8,350],
  [26,"2025-06-20T01:40",9,371],
  [27,"2025-06-29T09:05",11,332],
  [28,"2025-07-09T04:10",9,321],
  [29,"2025-07-20T05:15",13,63],
  [30,"2025-08-06T01:20",12,52],
  [31,"2025-08-22T14:04",13,88],
  [32,"2025-09-02T06:35",12,101],
  [33,"2025-09-19T03:11",9,249],
  [34,"2025-10-01T00:53",6,383],
  [35,"2025-10-17T20:05",7,479],
  [36,"2025-11-09T11:15",5,386],
  [37,"2025-11-25T14:30",9,174],
  [38,"2025-12-06T08:45",12,384],
  [39,"2025-12-23T20:10",6,407],
  [40,"2026-01-12T08:22",10,250],
  [41,"2026-01-24T11:10",8,450],
  [42,"2026-02-15T13:50",10,400],
  [43,"2026-03-10T09:17",9,540],
  [44,"2026-04-09T11:10",8.5,240],
  [45,"2026-04-23T01:34",8.5,265],
  [46,"2026-05-05T08:17",9,200],
  [47,"2026-05-14T15:27",9,200],
  [48,"2026-06-01T04:40",9,200],
  [49,"2026-06-14T09:36",7.5,210],
  [50,"2026-06-27T10:10",7,300],
  [51,"2026-07-15T08:30",8,290],
  [52,"2026-07-28T19:10",7,150],
  [53,"2026-08-12T15:45",10,150],
  [54,"2026-08-25T10:30",9,150],
  [55,"2026-10-17T03:19",6,220],
  [56,"2026-11-05T12:10",6,200],
  [57,"2026-11-23T00:15",6,200],
  [58,"2026-12-13T22:25",6,150]  ].map(([n, s, h, m]) => { const [d, t] = s.split("T"), [Y, M, D] = d.split("-").map(Number), [hh, mm] = t.split(":").map(Number);
    const start = new Date(Date.UTC(Y, M - 1, D, hh + 10, mm)); return { n, start, hours: h, m, end: new Date(start.getTime() + h * 3600e3) }; });
  const BEGAN = EPS[0].start, VOL = { m3: 330.3e6, through: 56 };   // USGS: 330.3 million m³ erupted through episode 56
  const SUMMIT = { lat: 19.407, lon: -155.283 };
  const S = { quakes: [], alert: null, notice: null, newer: null, at: {} };
  const kmTo = (a, b) => { const R = Math.PI / 180, x = Math.sin((b.lat - a.lat) * R / 2) ** 2 + Math.cos(a.lat * R) * Math.cos(b.lat * R) * Math.sin((b.lon - a.lon) * R / 2) ** 2; return 12742 * Math.asin(Math.sqrt(x)); };
  const pauses = () => EPS.slice(1).map((e, i) => ({ n: e.n, days: (e.start - EPS[i].end) / 864e5 }));
  const last = () => EPS[EPS.length - 1];
  const HANS = "https://volcanoes.usgs.gov/hans-public/api/";
  const getJSON = async u => { const r = await fetch(u, { cache: "no-store" }); if (!r.ok) throw new Error(r.status); return r.json(); };
  async function loadHans(){
    try { const j = await getJSON(HANS + "volcano/getElevatedVolcanoes");
      S.alert = (Array.isArray(j) ? j : []).find(v => /k[iī]lauea/i.test(v.volcano_name || "")) || { alert_level: "NORMAL", color_code: "GREEN", none: true }; S.at.alert = new Date(); } catch(e) {}
    try { const j = await getJSON(HANS + "notice/getNewestOrRecent");
      const k = (Array.isArray(j) ? j : []).filter(n => /k[iī]lauea/i.test((n.volcanoes || "") + " " + JSON.stringify(n.sections || [])));
      if (k.length) { const n = k[0], sec = (n.sections || []).find(s => /k[iī]lauea/i.test(s.volcanoName || "")) || (n.sections || [])[0] || {};
        const txt = String(sec.synopsis || sec.observations || "").replace(/<[^>]*>/g, " ").replace(/&[a-z#0-9]+;/gi, " ").replace(/\s+/g, " ").trim();
        S.notice = { type: n.noticeType || "Notice", sent: new Date(String(n.sentUtc).replace(" ", "T") + "Z"), text: txt };
        const eps = [...txt.matchAll(/episode\s+(\d{2,3})/gi)].map(m => +m[1]).filter(x => x > last().n && x < last().n + 5);
        S.newer = eps.length ? Math.max(...eps) : null; }
      S.at.notice = new Date(); } catch(e) {}
  }
  async function loadQuakes(){
    try { const j = await getJSON("https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_day.geojson");
      S.quakes = j.features.map(f => ({ mag: f.properties.mag, at: new Date(f.properties.time), place: f.properties.place, lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0], depth: f.geometry.coordinates[2] }))
        .filter(q => q.mag != null && kmTo(SUMMIT, q) <= 20).sort((a, b) => b.at - a.at);
      S.at.quakes = new Date(); } catch(e) {}
  }
  loadHans(); loadQuakes(); setInterval(loadHans, 5 * 60e3); setInterval(loadQuakes, 3 * 60e3);
  return { EPS, S, pauses, last, BEGAN, VOL };
})();

(() => {
  /* only on the Volcano pages: Earth Watch borrows this page through engine/combo.js, which also loads this file, and the tracker
     must not take over the Earth Watch screen there (12/18: it boxed the Earth Watch globe inside the Kīlauea panels) */
  if (!/\/volcano\//.test(location.pathname)) return;
  const { esc, n, ago, tm, head, row, none } = TERM, K = KIL;
  const dhm = ms => { const m = Math.max(0, Math.floor(ms / 60000)), d = Math.floor(m / 1440), h = Math.floor(m / 60) % 24; return d ? `${d}d ${h}h` : `${h}h ${m % 60}m`; };
  const day = d => d.toLocaleDateString("en-US", { timeZone: "Pacific/Honolulu", month: "short", day: "numeric", year: "2-digit" });
  const avg = a => a.reduce((x, y) => x + y, 0) / (a.length || 1);
  const ft = m => Math.round(m * 3.281 / 10) * 10;
  const COLOR = c => ({ RED: "#ff5a4a", ORANGE: "#ff9a3a", YELLOW: "#ffd84a", GREEN: "#6fd08a" })[String(c || "").toUpperCase()] || "#cfd6e6";
  const CAMS = [["V1cam", "West Halemaʻumaʻu"], ["F1cam", "Thermal, west rim"], ["V2cam", "East Halemaʻumaʻu"], ["K2cam", "Caldera from Uēkahuna"]];
  const camSrc = id => `https://volcanoes.usgs.gov/observatories/hvo/cams/${id}/images/M.jpg?t=${Math.floor(Date.now() / 60000)}`;
  /* only cameras whose latest image actually loads are shown (Peter 12/17: one camera showed, the next was blank) */
  const OKCAM = new Set(); let camI = 0;
  const probe = () => CAMS.forEach(([id]) => { const im = new Image(); im.onload = () => { if (im.naturalWidth > 50) OKCAM.add(id); else OKCAM.delete(id); }; im.onerror = () => OKCAM.delete(id); im.src = camSrc(id); });
  probe(); setInterval(probe, 5 * 60e3); setInterval(() => camI++, 20000);
  TERM.start({
    strip: () => { const L = K.last(), p = K.pauses(), a = K.S.alert, q = K.S.quakes;
      return [["#ff5a1f", K.S.newer || L.n, "Lava fountain episodes"],
        ["#ffb030", dhm(Date.now() - L.end), `Since episode ${L.n} ended`],
        ["#ffd23a", `${avg(p.slice(-10).map(x => x.days)).toFixed(1)} d`, "Average pause, last 10"],
        ["#ff7a30", `${L.m} m`, `Episode ${L.n} highest fountain`],
        ["#ff3b3b", `${Math.max(...K.EPS.map(e => e.m))} m`, `Highest fountain (episode ${K.EPS.reduce((b, e) => e.m > b.m ? e : b).n})`],
        [a ? COLOR(a.color_code) : "#cfd6e6", a ? a.alert_level : "–", a ? `Alert level · ${a.color_code || ""}` : "USGS alert level"],
        ["#ffa070", q.length, "Earthquakes within 20 km, 24 h"],
        ["#c39bff", `${Math.round(K.VOL.m3 / 1e6)}M m³`, `Lava erupted through ep. ${K.VOL.through}`]]; },
    panels: [
      { id: "kep", x: 72, y: 300, w: 380, h: 420, html: () => { const e = K.EPS.slice(-11).reverse(), mx = Math.max(...e.map(x => x.m));
        return head("Episodes", "highest fountain") + e.map(x => `<div class="row" style="display:block;padding:3px 0"><div style="display:flex;justify-content:space-between;gap:8px"><span class="a" style="min-width:44px">#${x.n}</span><span class="b">${day(x.start)} · ${x.hours < 48 ? x.hours + " h" : (x.hours / 24).toFixed(1) + " days"}</span><span class="c">${x.m} m · ${n(ft(x.m))} ft</span></div><div class="bar" style="background:#ff5a1f;width:${Math.max(4, x.m / mx * 100)}%"></div></div>`).join(""); } },
      { id: "kpause", x: 72, y: 736, w: 380, h: 208, html: () => { const p = K.pauses().slice(-4), now = (Date.now() - K.last().end) / 864e5, mx = Math.max(now, ...p.map(x => x.days));
        return head("Pause before each episode", "days") + p.map(x => row(`#${x.n}`, `<div class="bar" style="background:#ffb030;width:${Math.max(4, x.days / mx * 100)}%;margin:0"></div>`, x.days.toFixed(1), 44)).join("") +
          row("now", `<div class="bar" style="background:#7fd0ff;width:${Math.max(4, now / mx * 100)}%;margin:0"></div>`, now.toFixed(1), 44); } },
      { id: "kcam", x: 1484, y: 300, w: 364, h: 300, html: () => { const ok = CAMS.filter(([id]) => OKCAM.has(id)); if (!ok.length) return head("Summit webcams", "USGS") + none("Waiting for a USGS webcam image"); const c = ok[camI % ok.length];
        return head(`${c[0]} · ${c[1]}`, "USGS webcam") + `<img class="pic" src="${camSrc(c[0])}" alt="" onerror="this.style.display='none'" style="height:228px;object-fit:cover">`; } },
      { id: "knote", x: 1484, y: 616, w: 364, h: 196, html: () => { const x = K.S.notice;
        return head("Latest from USGS", x ? `${esc(x.type)} · ${ago(x.sent)} ago` : "HVO") + (x ? `<div style="font-size:15px;line-height:1.38;display:-webkit-box;-webkit-line-clamp:6;-webkit-box-orient:vertical;overflow:hidden">${esc(x.text)}</div>` : none("Loading USGS notices")); } },
      { id: "kq", x: 1484, y: 828, w: 364, h: 116, html: () => { const q = K.S.quakes;
        return head("Quakes at the summit", "24 h") + (q.length ? q.slice(0, 2).map(x => row(ago(x.at), `${x.depth.toFixed(0)} km deep`, "M" + x.mag.toFixed(1))).join("") : none(K.S.at.quakes ? "None within 20 km" : "Loading USGS")); } }],
    fresh: () => `Updated · USGS notices <b>${tm(K.S.at.notice)}</b> · earthquakes <b>${tm(K.S.at.quakes)}</b> · episode table USGS HVO, read Dec 17, 2026${K.S.newer ? ` · USGS now reports episode ${K.S.newer}` : ""} · times since are computed in this page · sources: USGS Hawaiian Volcano Observatory, USGS Earthquake Hazards Program`
  });
})();
