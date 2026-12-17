/* Earthlight quake desk: the main picture for Earth Watch (preview 12/17).
   One full-screen view that answers "what just shook?" like a news desk:
     1. a replay of the past 24 hours: every M2.5+ earthquake appears where and in the order it happened, with a clock;
     2. then the map flies to the largest earthquakes of the day, one at a time, with the magnitude huge, the place, the time and the depth.
   A panel on the right keeps the day's count, quakes per hour and the count by magnitude.
   Data: USGS earthquake feed (the page passes its list); land and borders: Natural Earth via world-atlas. All numbers come from the feed.
   Use: QUAKEDESK.view({ quakes: () => list, at: () => Date }) → a view for EL.start (secs, label, credit, draw). */
(function(){
  "use strict";
  const FONT = '-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif';
  const R = Math.PI / 180, DAY = 864e5;
  const MAP = { land:null, borders:null };
  (async () => { try { const w = await EL.getJSON("https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json");
    MAP.land = topojson.feature(w, w.objects.land); MAP.borders = topojson.mesh(w, w.objects.countries, (a, b) => a !== b); } catch(e) {} })();

  const colorOf = m => m >= 6 ? "#ff3b7a" : m >= 5 ? "#ff4a3a" : m >= 4 ? "#ff8a3a" : "#ffc44d";
  const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
  const ease = x => x <= 0 ? 0 : x >= 1 ? 1 : x < .5 ? 4*x*x*x : 1 - Math.pow(-2*x + 2, 3) / 2;
  const ago = (now, d) => { const m = Math.max(0, Math.round((now - d) / 60000)); return m < 60 ? `${m} min ago` : m < 120 ? "1 hour ago" : `${Math.round(m / 60)} hours ago`; };
  const ord = ["Largest", "Second largest", "Third largest"];
  const tz = () => { try { const p = new Intl.DateTimeFormat("en-US", { timeZone: EL.TZ, timeZoneName:"short" }).formatToParts(new Date()).find(x => x.type === "timeZoneName"); return p ? p.value : ""; } catch(e) { return ""; } };

  // camera: centre (lon, lat), scale (pixels per radian), and where on screen the centre sits
  function camera(W, H, lon, lat, s, sx, sy){
    return d3.geoEquirectangular().rotate([-lon, 0]).scale(s).translate([sx, sy + lat * R * s]);
  }
  function drawMap(g, W, H, proj, lit){
    g.fillStyle = "#04070d"; g.fillRect(0, 0, W, H);
    const path = d3.geoPath(proj, g);
    g.strokeStyle = "rgba(120,150,190,.07)"; g.lineWidth = 1; g.beginPath(); path(d3.geoGraticule10()); g.stroke();
    if (MAP.land) { g.beginPath(); path(MAP.land); g.fillStyle = lit ? "#1d2533" : "#161d29"; g.fill();
      g.strokeStyle = "rgba(170,195,230,.35)"; g.lineWidth = 1.3; g.stroke(); }
    if (MAP.borders) { g.beginPath(); path(MAP.borders); g.strokeStyle = "rgba(170,195,230,.16)"; g.lineWidth = 1; g.stroke(); }
  }
  function dot(g, x, y, m, a, glow){
    const r = 3 + Math.pow(m, 1.75) * 1.25, c = colorOf(m);
    if (glow) { const gr = g.createRadialGradient(x, y, 0, x, y, r * 3.2); gr.addColorStop(0, rgba(c, .5 * a)); gr.addColorStop(1, rgba(c, 0)); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r * 3.2, 0, 7); g.fill(); }
    g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = rgba(c, .9 * a); g.fill(); g.lineWidth = 1.5; g.strokeStyle = `rgba(255,255,255,${.55 * a})`; g.stroke();
    return r;
  }
  function rings(g, x, y, r0, c, t, n, span){
    for (let i = 0; i < n; i++) { const ph = ((t / 2.4) + i / n) % 1;
      g.beginPath(); g.arc(x, y, r0 + ph * span, 0, 7); g.strokeStyle = rgba(c, (1 - ph) * .8); g.lineWidth = 3 * (1 - ph) + 1; g.stroke(); }
  }
  function txt(g, s, x, y, font, fill, shadow){
    g.font = font; g.fillStyle = fill; if (shadow) { g.shadowColor = "rgba(0,0,0,.85)"; g.shadowBlur = 18; }
    g.fillText(s, x, y); g.shadowBlur = 0; return g.measureText(s).width;
  }

  // the right-hand panel: today's count, quakes per hour, count by magnitude
  function panel(g, W, H, list, now, at, shown){
    const x = 1310, w = 540, y0 = 236;
    const bg = g.createLinearGradient(x - 60, 0, W, 0); bg.addColorStop(0, "rgba(4,7,13,0)"); bg.addColorStop(.18, "rgba(4,7,13,.82)"); bg.addColorStop(1, "rgba(4,7,13,.92)");
    g.fillStyle = bg; g.fillRect(x - 60, 196, W - x + 60, H - 330);
    g.textAlign = "left";
    txt(g, "EARTHQUAKES · PAST 24 HOURS", x, y0, `700 20px ${FONT}`, "rgba(255,196,77,.95)");
    const n = shown == null ? list.length : shown;
    txt(g, String(n), x - 4, y0 + 132, `800 138px ${FONT}`, "#ffffff");
    txt(g, "of magnitude 2.5 or more", x, y0 + 172, `500 26px ${FONT}`, "rgba(225,233,250,.85)");
    // per hour, oldest left, now right
    const by = new Array(24).fill(0); for (const q of list) { const h = Math.floor((now - q.time) / 36e5); if (h >= 0 && h < 24) by[23 - h]++; }
    const top = Math.max(3, ...by), bx = x, bw = w, bh = 120, byy = y0 + 230;
    txt(g, "PER HOUR", bx, byy - 12, `700 16px ${FONT}`, "rgba(190,205,235,.75)");
    for (let i = 0; i < 24; i++) { const hh = Math.max(2, by[i] / top * bh), cw = bw / 24;
      g.fillStyle = i === 23 ? "#ff4a3a" : "rgba(255,196,77,.75)"; g.fillRect(bx + i * cw + 2, byy + bh - hh + 4, cw - 4, hh); }
    g.fillStyle = "rgba(190,205,235,.6)"; g.font = `15px ${FONT}`; g.fillText("24 h ago", bx, byy + bh + 28); g.textAlign = "right"; g.fillText("past hour", bx + bw, byy + bh + 28); g.textAlign = "left";
    // by magnitude
    const bands = [[6, 99, "6+"], [5, 6, "5–6"], [4, 5, "4–5"], [2.5, 4, "2.5–4"]];
    let yy = byy + bh + 80; txt(g, "BY MAGNITUDE", x, yy, `700 16px ${FONT}`, "rgba(190,205,235,.75)"); yy += 14;
    bands.forEach(([lo, hi, lab], i) => { const k = list.filter(q => q.mag >= lo && q.mag < hi).length, cx = x + i * (w / 4);
      g.beginPath(); g.arc(cx + 12, yy + 30, 9, 0, 7); g.fillStyle = colorOf(lo); g.fill();
      txt(g, "M" + lab, cx + 28, yy + 37, `600 19px ${FONT}`, "rgba(225,233,250,.9)");
      txt(g, String(k), cx + 4, yy + 86, `800 44px ${FONT}`, k ? "#ffffff" : "rgba(255,255,255,.35)"); });
    txt(g, "Source: U.S. Geological Survey" + (at ? " · updated " + EL.fmtTime(at) : ""), x, yy + 128, `16px ${FONT}`, "rgba(190,205,235,.6)");
  }

  function view(o){
    const SECS = o.secs || 96, REPLAY = 22, EACH = 24, FLY = 2.6;
    let plan = null;
    return { secs: SECS, label: "Earthquakes today", credit: "Map drawn in this page · earthquakes: U.S. Geological Survey · land and borders: Natural Earth",
      draw(g, W, H, t){
        const list = (o.quakes() || []).filter(q => q && isFinite(q.lat) && isFinite(q.lon)); if (!list.length) return false;
        const now = Date.now(), at = o.at && o.at();
        if (!plan || t === 0) { // the day's largest, up to three, chosen when the view opens so the tour doesn't jump mid-flight
          const top = [...list].sort((a, b) => b.mag - a.mag).slice(0, 3);
          plan = { feat: top, t0: now - DAY };
        }
        const world = { lon: -170, lat: 8, s: W / (2 * Math.PI) * 1.05, sx: W * .38, sy: H * .55 };   // the Pacific Ring of Fire in the middle
        const zoom = q => ({ lon: q.lon, lat: Math.max(-55, Math.min(68, q.lat)), s: q.mag >= 6 ? 1000 : 1300, sx: W * .40, sy: H * .62 });
        // where are we in the show?
        let cam = world, phase = "replay", fi = -1, local = t;
        if (t >= REPLAY) { fi = Math.min(plan.feat.length - 1, Math.floor((t - REPLAY) / EACH)); local = t - REPLAY - fi * EACH; phase = "feature"; }
        if (phase === "feature") { const to = zoom(plan.feat[fi]), from = fi === 0 ? world : zoom(plan.feat[fi - 1]), k = ease(local / FLY);
          // fly: ease the centre, scale through a zoom-out between two far-apart quakes
          let dl = to.lon - from.lon; if (dl > 180) dl -= 360; if (dl < -180) dl += 360;
          const far = Math.min(1, Math.abs(dl) / 90), dip = 1 - Math.sin(Math.PI * k) * .7 * far;
          cam = { lon: from.lon + dl * k, lat: from.lat + (to.lat - from.lat) * k, s: Math.exp(Math.log(from.s) + (Math.log(to.s) - Math.log(from.s)) * k) * dip, sx: from.sx + (to.sx - from.sx) * k, sy: from.sy + (to.sy - from.sy) * k }; }
        const proj = camera(W, H, cam.lon, cam.lat, cam.s, cam.sx, cam.sy);
        drawMap(g, W, H, proj, phase === "feature");
        // replay clock: the past 24 hours in REPLAY-3 seconds, then all of them stay on the map
        const rp = phase === "replay" ? Math.min(1, t / (REPLAY - 3)) : 1, tNow = plan.t0 + rp * DAY;
        let shown = 0;
        for (const q of [...list].sort((a, b) => a.mag - b.mag)) {
          if (+q.time > tNow) continue; shown++;
          const p = proj([q.lon, q.lat]); if (!p || p[0] < -60 || p[0] > W + 60 || p[1] < -60 || p[1] > H + 60) continue;
          const age = (tNow - q.time) / 36e5, fresh = phase === "replay" && age < 1.6;
          const isFeat = phase === "feature" && q === plan.feat[fi];
          const r = dot(g, p[0], p[1], q.mag, isFeat ? 1 : phase === "feature" ? .55 : Math.max(.45, 1 - age / 30), fresh || isFeat || q.mag >= 5);
          if (fresh) { const ph = age / 1.6; g.beginPath(); g.arc(p[0], p[1], r + ph * (30 + q.mag * 12), 0, 7); g.strokeStyle = rgba(colorOf(q.mag), 1 - ph); g.lineWidth = 2.5; g.stroke(); }
          if (isFeat && local > FLY * .7) rings(g, p[0], p[1], r, colorOf(q.mag), t, 3, 150 + q.mag * 20);
        }
        g.textAlign = "left";
        if (phase === "replay") { // headline + clock
          txt(g, "EVERY EARTHQUAKE OF THE PAST 24 HOURS", 90, 250, `700 24px ${FONT}`, "rgba(255,196,77,.95)", true);
          txt(g, EL.fmtTime(new Date(tNow)) + " " + new Intl.DateTimeFormat("en-US", { weekday:"short", timeZone: EL.TZ }).format(new Date(tNow)), 90, 330, `800 72px ${FONT}`, "#ffffff", true);
          txt(g, rp < 1 ? "replaying the day, in the order they happened" : "all " + list.length + " on the map · " + tz(), 90, 374, `500 26px ${FONT}`, "rgba(225,233,250,.85)", true);
        } else { // the featured quake, big
          const q = plan.feat[fi], a = Math.min(1, Math.max(0, (local - FLY * .6) / .8)); g.globalAlpha = a;
          const big = list.length > 1 ? ord[fi] + " in the past 24 hours" : "Largest in the past 24 hours";
          txt(g, big.toUpperCase(), 90, 250, `700 24px ${FONT}`, "rgba(255,196,77,.95)", true);
          const wM = txt(g, "M" + q.mag.toFixed(1), 82, 400, `900 168px ${FONT}`, colorOf(q.mag), true);
          txt(g, "magnitude", 98 + wM, 398, `600 26px ${FONT}`, "rgba(225,233,250,.8)", true);
          const place = String(q.place || "location not named"); let fs = 46; g.font = `700 ${fs}px ${FONT}`; while (g.measureText(place).width > 1120 && fs > 28) { fs -= 2; g.font = `700 ${fs}px ${FONT}`; }
          txt(g, place, 90, 466, `700 ${fs}px ${FONT}`, "#ffffff", true);
          txt(g, `${ago(now, q.time)} · ${EL.fmtTime(q.time)} ${tz()} · ${Math.round(q.depth)} km deep`, 90, 512, `500 28px ${FONT}`, "rgba(225,233,250,.88)", true);
          g.globalAlpha = 1;
        }
        panel(g, W, H, list, now, at, phase === "replay" ? shown : null);
        g.textAlign = "left";
      } };
  }
  window.QUAKEDESK = { view };
})();
