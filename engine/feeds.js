/* Earthlight: shared live public data feeds (NOAA SWPC, USGS, NWS, NOAA CO-OPS, Wikipedia), cached so rotating panels
   don't refetch. Every function resolves to data or throws; panels that can't load are skipped. */
(function(){
  "use strict";
  const cache = {};
  /* sources whose servers don't let other websites read them (no CORS header): a GitHub Action copies them every 15 minutes
     to the repository's "data" branch (.github/workflows/data-mirror.yml), read here first, with the source itself as fallback */
  const MIRROR = "https://raw.githubusercontent.com/pcachey-ops/earthlight-radio/data/";
  const MIRRORED = { "https://www.nhc.noaa.gov/CurrentStorms.json": MIRROR + "nhc/CurrentStorms.json" };
  async function get(url, ttl){ // JSON with a time-to-live in seconds
    const c = cache[url]; if (c && Date.now() - c.t < (ttl || 300) * 1000) return c.v;
    let err;
    for (const u of MIRRORED[url] ? [MIRRORED[url], url] : [url]) {
      try { const r = await fetch(u, { headers: u.includes("weather.gov") ? { Accept:"application/geo+json" } : {} });
        if (!r.ok) throw new Error(r.status); const v = await r.json(); cache[url] = { t: Date.now(), v }; return v; } catch(e) { err = e; }
    }
    throw err;
  }
  const SWPC = "https://services.swpc.noaa.gov/", USGS = "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/";
  const rows = j => { // SWPC products come as arrays with a header row, or as arrays of objects
    if (!Array.isArray(j) || !j.length) return [];
    if (Array.isArray(j[0])) { const h = j[0]; return j.slice(1).map(r => Object.fromEntries(h.map((k, i) => [k, r[i]]))); }
    return j; };
  const num = (...v) => { for (const x of v) { const n = parseFloat(x); if (isFinite(n)) return n; } return NaN; }; // first real number (0 counts)
  const utc = s => new Date(String(s).replace(" ", "T").replace(/(\d)$/, "$1Z").replace(/ZZ$/, "Z"));
  const F = window.FEEDS = {
    get, rows, utc, num, SWPC, USGS, MIRROR,
    async kpForecast(){ // NOAA 3-day planetary K-index forecast: max predicted Kp per UTC day
      const r = rows(await get(SWPC + "products/noaa-planetary-k-index-forecast.json", 900)).filter(x => /predicted/i.test(x.observed || ""));
      const days = {}; for (const x of r) { const t = utc(x.time_tag), d = t.toISOString().slice(0, 10); days[d] = Math.max(days[d] || 0, +x.kp); }
      return Object.entries(days).slice(0, 3).map(([d, kp]) => ({ day: new Date(d + "T12:00:00Z"), kp }));
    },
    async scales(){ // NOAA space weather scales: R (radio blackouts), S (radiation storms), G (geomagnetic storms)
      const j = await get(SWPC + "products/noaa-scales.json", 900); return { now: j["0"], d1: j["1"], d2: j["2"], d3: j["3"] };
    },
    async latestAlert(){ // newest SWPC alert, warning, watch or summary: its first headline line
      const j = await get(SWPC + "products/alerts.json", 600); if (!j.length) return null;
      const a = j.slice().sort((x, y) => utc(y.issue_datetime) - utc(x.issue_datetime))[0];
      const line = (a.message || "").split(/\r?\n/).find(l => /^(ALERT|WARNING|WATCH|SUMMARY|EXTENDED WARNING|CONTINUED ALERT|CANCEL)/.test(l.trim()));
      return line ? { text: line.trim(), at: utc(a.issue_datetime) } : null;
    },
    async solarWind(){ const s = await get(SWPC + "products/summary/solar-wind-speed.json", 300), m = await get(SWPC + "products/summary/solar-wind-mag-field.json", 300);
      const S = Array.isArray(s) ? s[0] : s, M = Array.isArray(m) ? m[0] : m;
      return { speed: num(S.proton_speed, S.WindSpeed), bt: num(M.bt, M.Bt), bz: num(M.bz_gsm, M.Bz), at: utc(S.time_tag || S.TimeStamp) }; },
    async flux10cm(){ const j = await get(SWPC + "products/summary/10cm-flux.json", 1800); const x = Array.isArray(j) ? j[0] : j; return { flux: num(x.flux, x.Flux), at: utc(x.time_tag || x.TimeStamp) }; },
    async quakes(feed){ const j = await get(USGS + feed + ".geojson", 120);
      return j.features.filter(f => f.properties.mag != null).map(f => ({ id:f.id, mag:f.properties.mag, place:f.properties.place || "location not named",
        time:new Date(f.properties.time), lon:f.geometry.coordinates[0], lat:f.geometry.coordinates[1], depth:f.geometry.coordinates[2], tsunami:f.properties.tsunami, felt:f.properties.felt, url:f.properties.url || "" })); },
    async kpNow(){ // the latest 3-hour planetary K-index
      const r = rows(await get(SWPC + "products/noaa-planetary-k-index.json", 300)), l = r[r.length - 1]; if (!l) return null;
      const k = num(l.Kp, l.kp, l.estimated_kp); return isFinite(k) ? { k, at: utc(l.time_tag) } : null; },
    async nwsCount(){ return get("https://api.weather.gov/alerts/active/count", 300); },
    async nwsAlerts(q){ return (await get("https://api.weather.gov/alerts/active?" + q, 300)).features.map(f => f.properties); },
    async coops(station, product, extra){ // NOAA CO-OPS latest value at a tide station
      const j = await get(`https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?station=${station}&product=${product}&date=latest&units=english&time_zone=gmt&format=json&application=earthlight${extra || ""}`, 600);
      return (j.data || [])[0] || null; },
    async onThisDay(){ const d = new Date(), mm = String(d.getMonth() + 1).padStart(2, "0"), dd = String(d.getDate()).padStart(2, "0");
      return get(`https://api.wikimedia.org/feed/v1/wikipedia/en/onthisday/events/${mm}/${dd}`, 6 * 3600); }
  };
})();

/* ---------- shared panels (each returns html or null) ---------- */
(function(){
  "use strict";
  const F = window.FEEDS, esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;" })[c]);
  const day = d => d.toLocaleDateString("en-US", { weekday:"short", month:"short", day:"numeric", timeZone:"UTC" });
  const tm = (d, tz) => new Intl.DateTimeFormat("en-US", { hour:"numeric", minute:"2-digit", timeZone: tz || "UTC" }).format(d);
  const G = k => k >= 9 ? "G5" : k >= 8 ? "G4" : k >= 7 ? "G3" : k >= 6 ? "G2" : k >= 5 ? "G1" : "";
  const more = (l, b) => window.EL_MORE ? window.EL_MORE(l, b) : "";   // links and longer text a visitor sees by tapping the card (website only)
  const quakeLink = x => [`M${x.mag.toFixed(1)} · ${x.place}: USGS event page`, x.url];
  const alertBody = l => l.slice(0, 6).map(a => `<b>${esc(a.headline || a.event || "")}</b>${esc(String(a.description || "").trim().slice(0, 900))}${a.instruction ? "\n" + esc(String(a.instruction).trim().slice(0, 500)) : ""}`).join("\n");
  const P = window.PANELS = {
    esc, day, tm, more, alertBody,
    async kpOutlook(){
      const f = await F.kpForecast(); if (!f.length) return null; const mx = Math.max(...f.map(x => x.kp));
      return `<small class="k">Geomagnetic outlook · NOAA</small><h3>Highest Kp forecast: ${mx.toFixed(2)}${G(mx) ? " (" + G(mx) + " storm)" : ""}</h3>` +
        `<table>${f.map(x => `<tr><td>${day(x.day)} (UTC)</td><td>Kp ${x.kp.toFixed(2)}${G(x.kp) ? " · " + G(x.kp) : ""}</td></tr>`).join("")}</table>` +
        `<div class="src">Source: NOAA SWPC 3-day planetary K-index forecast</div>`;
    },
    async scales(){
      const s = await F.scales(), n = s.now; if (!n) return null;
      const act = [["R", "Radio blackout"], ["S", "Radiation storm"], ["G", "Geomagnetic storm"]].filter(([k]) => n[k] && +n[k].Scale > 0).map(([k, t]) => `${t} ${k}${n[k].Scale}`);
      const days = [s.d1, s.d2, s.d3].filter(Boolean);
      const rp = d => d.R && d.R.MinorProb != null ? d.R.MinorProb + "%" : "–", gp = d => d.G && +d.G.Scale > 0 ? "G" + d.G.Scale : "none";
      return `<small class="k">Space weather scales · NOAA</small><h3>${act.length ? "Active now: " + act.join(", ") : "No radio blackout, radiation or geomagnetic storm in progress"}</h3>` +
        `<table><tr><td>Chance of R1+ radio blackout, next ${days.length} days</td><td>${days.map(rp).join(" · ")}</td></tr>` +
        `<tr><td>Geomagnetic storm forecast</td><td>${days.map(gp).join(" · ")}</td></tr></table>` +
        `<div class="src">Source: NOAA Space Weather Prediction Center (NOAA Space Weather Scales)</div>`;
    },
    async solarWind(){
      const w = await F.solarWind(); if (!(w.speed > 0)) return null;
      return `<small class="k">Solar wind at L1 · NOAA</small><h3>${Math.round(w.speed)} km/s</h3><div class="facts">` +
        `${w.bt > 0 ? `<span>Field strength Bt <b>${w.bt.toFixed(1)} nT</b></span>` : ""}${!isNaN(w.bz) ? `<span>Bz <b>${w.bz.toFixed(1)} nT</b> (${w.bz < 0 ? "southward" : "northward"})</span>` : ""}</div>` +
        `<p>A southward Bz lets more solar wind energy into Earth's magnetic field.</p><div class="src">Source: NOAA SWPC, measured about 1.5 million km sunward of Earth</div>`;
    },
    async alert(){
      const a = await F.latestAlert(); if (!a) return null;
      return `<small class="k">Latest space weather message · NOAA</small><h3>${esc(a.text.replace(/^(\w+):\s*/, (m, w) => w.charAt(0) + w.slice(1).toLowerCase() + ": "))}</h3>` +
        `<p>Issued ${day(a.at)} at ${tm(a.at)} UTC.</p><div class="src">Source: NOAA SWPC alerts, watches and warnings</div>`;
    },
    async flux(){
      const f = await F.flux10cm(); if (!(f.flux > 0)) return null;
      return `<small class="k">Solar radio flux · NOAA</small><h3>F10.7 index: ${Math.round(f.flux)} sfu</h3><p>The Sun's radio brightness at 10.7 cm wavelength, a daily measure of solar activity. Quiet-Sun values are near 70.</p><div class="src">Source: NOAA SWPC (Penticton, Canada observation)</div>`;
    },
    async quakeBands(){
      const q = await F.quakes("all_day"); if (!q.length) return null;
      const bands = [["<2", -Infinity, 2], ["2–3", 2, 3], ["3–4", 3, 4], ["4–5", 4, 5], ["5+", 5, 99]].map(([l, a, b]) => [l, q.filter(x => x.mag >= a && x.mag < b).length]);
      const mx = Math.max(...bands.map(b => b[1]), 1), deep = q.reduce((a, b) => b.depth > a.depth ? b : a);
      return `<small class="k">Earthquakes · past 24 hours · USGS</small><h3>${q.length.toLocaleString()} recorded, by magnitude</h3>` +
        `<div class="bars">${bands.map(b => `<i style="height:${Math.max(4, b[1] / mx * 100)}%" title="${b[1]}"></i>`).join("")}</div>` +
        `<div class="axis">${bands.map(b => `<span>M${b[0]}: ${b[1]}</span>`).join("")}</div>` +
        `<p>Deepest: ${Math.round(deep.depth)} km, ${esc(deep.place)}.</p><div class="src">Source: U.S. Geological Survey (all magnitudes, mostly U.S. networks)</div>`;
    },
    async quakeWeek(){
      const q = await F.quakes("4.5_week"); if (!q.length) return null;
      const top = q.slice().sort((a, b) => b.mag - a.mag).slice(0, 4);
      return `<small class="k">Largest earthquakes · past 7 days · USGS</small><h3>M${top[0].mag.toFixed(1)} · ${esc(top[0].place)}</h3>` +
        `<table>${top.slice(1).map(x => `<tr><td>${esc(x.place)}</td><td>M${x.mag.toFixed(1)}</td></tr>`).join("")}</table>` +
        `<div class="src">Source: U.S. Geological Survey · ${q.length} earthquakes of M4.5+ this week</div>` + more(top.map(quakeLink));
    },
    async cyclones(){ // NOAA National Hurricane Center: active tropical cyclones, Atlantic and Pacific
      const l = (await F.cyclones()).sort((a, b) => (b.kt || 0) - (a.kt || 0)), c = l[0];
      if (!c) return `<small class="k">Tropics · National Hurricane Center</small><h3>No active tropical cyclones</h3><p>Covers the Atlantic, eastern Pacific and central Pacific.</p><div class="src">Source: NOAA National Hurricane Center</div>`;
      return `<small class="k">Tropics · National Hurricane Center</small><h3>${esc(F.cycloneTitle(c))}</h3>` +
        `<table><tr><td>Maximum sustained wind</td><td>${c.kt} kt (about ${c.mph} mph)</td></tr>${c.pos ? `<tr><td>Position</td><td>${esc(c.pos)}</td></tr>` : ""}` +
        `${c.move ? `<tr><td>Movement</td><td>${esc(c.move.replace(/^moving /, ""))}</td></tr>` : ""}${isFinite(c.hpa) ? `<tr><td>Pressure</td><td>${c.hpa} mb</td></tr>` : ""}` +
        `${l.slice(1, 3).map(x => `<tr><td>${esc(F.cycloneTitle(x))}</td><td>${x.kt} kt</td></tr>`).join("")}</table>` +
        `<div class="src">Source: NOAA National Hurricane Center${c.at ? " · updated " + tm(c.at) + " UTC" : ""} · category: Saffir-Simpson scale</div>` +
        more([[`${F.cycloneTitle(c)}: public advisory`, c.adv], [`${F.cycloneTitle(c)}: forecast cone and graphics`, c.graphics], ...l.slice(1, 3).map(x => [`${F.cycloneTitle(x)}: public advisory`, x.adv])]);
    },
    async extreme(){ // NWS warnings of extreme severity, other than tornado warnings
      const l = await F.extremeAlerts(); if (!l.length) return null;
      const g = {}; for (const a of l) (g[a.event] = g[a.event] || []).push(a);
      return `<small class="k">Extreme-severity warnings · NWS</small><h3>${l.length} active</h3>` +
        `<table>${Object.entries(g).slice(0, 5).map(([e, a]) => `<tr><td>${esc(e)}</td><td>${esc((a[0].areaDesc || "").split(";")[0])}${a.length > 1 ? ` and ${a.length - 1} more` : ""}</td></tr>`).join("")}</table>` +
        `<div class="src">Source: National Weather Service · alerts the NWS rates Extreme in severity</div>` + more([["All active alerts: weather.gov", "https://alerts.weather.gov/"]], alertBody(l));
    },
    async tsunami(){ // NOAA tsunami warning centers: the latest message
      const l = await F.tsunami(), m = l[0]; if (!m) return null;
      return `<small class="k">Tsunami messages · NOAA</small><h3>${esc(m.title)}</h3><p>${esc(m.sum)}</p>` +
        `<p>${m.serious ? "Follow local officials and tsunami.gov." : "Information statements mean no tsunami threat is expected from the event described."}</p>` +
        `<div class="src">Source: ${m.center}, issued ${tm(m.at)} UTC ${day(m.at)} · tsunami.gov</div>` + more([["This message at tsunami.gov", m.link]], m.full && m.full.length > m.sum.length ? esc(m.full) : "");
    },
    async quakeHours(){
      const q = await F.quakes("2.5_day"); if (!q.length) return null;
      const now = Date.now(), h = Array(24).fill(0); for (const x of q) { const k = Math.floor((now - x.time) / 36e5); if (k >= 0 && k < 24) h[23 - k]++; }
      const mx = Math.max(...h, 1), busiest = h.indexOf(Math.max(...h));
      return `<small class="k">M2.5+ earthquakes per hour · USGS</small><h3>${q.length} in the past 24 hours</h3>` +
        `<div class="bars">${h.map(n => `<i style="height:${Math.max(4, n / mx * 100)}%"></i>`).join("")}</div><div class="axis"><span>24 hours ago</span><span>now</span></div>` +
        `<p>Busiest hour: ${h[busiest]} earthquakes, ${23 - busiest} hour${23 - busiest === 1 ? "" : "s"} ago.</p><div class="src">Source: U.S. Geological Survey</div>`;
    }
  };
})();

/* ---------- live event watchers: each calls EL.takeover() when a real event happens ----------
   hold: hours the event stays pinned under the station title (the same as the stream title's hold in
   content/earthlight_content/daemon.py HOLD_HOURS); at: the event's own time; live(): the pin's refreshed value;
   rank: a bigger event replaces a smaller one's pin, never the other way round. */
(function(){
  "use strict";
  const F = window.FEEDS, esc = window.PANELS.esc, tm = window.PANELS.tm;
  /* ---- tropical cyclones (NOAA NHC), extreme warnings (NWS), tsunami messages (NOAA tsunami.gov) ---- */
  const NHC = { TD:"Tropical Depression", STD:"Subtropical Depression", TS:"Tropical Storm", STS:"Subtropical Storm", HU:"Hurricane", MH:"Major Hurricane", TY:"Typhoon", PTC:"Potential Tropical Cyclone", PC:"Post-tropical Cyclone" };
  const category = kt => kt >= 137 ? 5 : kt >= 113 ? 4 : kt >= 96 ? 3 : kt >= 83 ? 2 : kt >= 64 ? 1 : 0;   // Saffir-Simpson, sustained wind in knots
  F.cyclones = async () => { const j = await F.get("https://www.nhc.noaa.gov/CurrentStorms.json", 600);
    return (j.activeStorms || []).map(x => { const kt = F.num(x.intensity), cat = /HU|MH|TY/.test(x.classification) ? category(kt) : 0;
      return { id: x.id, name: x.name, kind: NHC[x.classification] || x.classification, cls: x.classification, kt, mph: isFinite(kt) ? Math.round(kt * 1.15078 / 5) * 5 : NaN, cat,
        pos: x.latitude && x.longitude ? `${x.latitude}, ${x.longitude}` : "", lat: F.num(x.latitudeNumeric), lon: F.num(x.longitudeNumeric),
        move: x.movementDir != null && x.movementSpeed != null ? `moving ${x.movementDir}° at ${x.movementSpeed} mph` : "", hpa: F.num(x.pressure), at: x.lastUpdate ? new Date(x.lastUpdate) : null,
        adv: (x.publicAdvisory || {}).url || "", graphics: (x.forecastGraphics || {}).url || "" }; }); };
  F.cycloneTitle = c => c.cat ? `Hurricane ${c.name}, Category ${c.cat}` : `${c.kind} ${c.name}`;
  F.extremeAlerts = async () => (await F.nwsAlerts("severity=Extreme&status=actual&message_type=alert")).filter(a => !/tornado warning/i.test(a.event || ""));
  const TSU_CACHE = {}, TSU = ["https://www.tsunami.gov/events/xml/PAAQAtom.xml", "https://www.tsunami.gov/events/xml/PHEBAtom.xml"];
  F.tsunami = async () => { // the latest messages from the National and the Pacific Tsunami Warning Centers
    const out = [];
    for (const u of TSU) { try { const c = TSU_CACHE[u]; let x = c && Date.now() - c.t < 300e3 ? c.v : null;
      if (!x) { const r = await fetch(u); if (!r.ok) continue; x = new DOMParser().parseFromString(await r.text(), "text/xml"); TSU_CACHE[u] = { t: Date.now(), v: x }; }
      for (const e of [...x.getElementsByTagName("entry")].slice(0, 5)) { const txt = k => ((e.getElementsByTagName(k)[0] || {}).textContent || "").trim();
        const title = txt("title"), sum = txt("summary").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim(), at = new Date(txt("updated"));
        const level = (title.match(/warning|advisory|watch|threat|information statement|cancellation/i) || ["message"])[0];
        const ln = [...e.getElementsByTagName("link")].map(x => x.getAttribute("href") || "").find(h => /^https?:\/\//.test(h)) || "";
        out.push({ center: u.includes("PAAQ") ? "National Tsunami Warning Center" : "Pacific Tsunami Warning Center", title, sum: sum.slice(0, 240), full: sum.slice(0, 2000), link: ln.replace(/^http:/, "https:"), at, level: level.toLowerCase(),
          serious: /warning|advisory|watch|threat/i.test(level) && !/cancel/i.test(title) }); } } catch(e) {} }
    return out.filter(m => !isNaN(m.at)).sort((a, b) => b.at - a.at);
  };
  const every = (fn, mins) => { fn(); setInterval(fn, mins * 60000); };
  F.watch = {
    kp(EL){ // a geomagnetic storm: the latest 3-hour planetary K-index of 5 or more (G1+)
      every(async () => { try {
        const r = F.rows(await F.get(F.SWPC + "products/noaa-planetary-k-index.json", 300)), l = r[r.length - 1]; if (!l) return;
        const k = F.num(l.Kp, l.kp, l.estimated_kp), t = F.utc(l.time_tag); if (!(k >= 5) || Date.now() - t > 6 * 36e5) return;
        const g = k >= 9 ? 5 : k >= 8 ? 4 : k >= 7 ? 3 : k >= 6 ? 2 : 1;
        EL.takeover({ id:`kp-${l.time_tag}-${g}`, kind:"Geomagnetic storm · NOAA", title:`G${g} storm, Kp ${k.toFixed(2)}`, hold:6, at:t, rank:g,
          live: async () => { const r2 = F.rows(await F.get(F.SWPC + "products/noaa-planetary-k-index.json", 300)), l2 = r2[r2.length - 1]; const k2 = l2 && F.num(l2.Kp, l2.kp, l2.estimated_kp);
            return isFinite(k2) ? `G${g} storm · latest Kp ${k2.toFixed(2)} (${tm(F.utc(l2.time_tag))} UTC)` : null; },
          html:`<h3>Geomagnetic storm in progress (G${g})</h3><p>The planetary K-index reached ${k.toFixed(2)} for the 3 hours from ${tm(t)} UTC. During geomagnetic storms the aurora can be seen farther from the poles than usual.</p><div class="src">Source: NOAA Space Weather Prediction Center</div>` });
      } catch(e) {} }, 10);
    },
    flares(EL){ // an M- or X-class solar flare that peaked in the past 3 hours
      every(async () => { try {
        const j = await F.get(F.SWPC + "json/goes/primary/xray-flares-latest.json", 300), f = Array.isArray(j) ? j[0] : j; if (!f || !f.max_class) return;
        const t = F.utc(f.max_time); if (!/^[MX]/.test(f.max_class) || isNaN(t) || Date.now() - t > 3 * 36e5) return;
        EL.takeover({ id:`flare-${f.max_time}`, kind:"Solar flare · NOAA GOES", title:`${f.max_class} flare, peak ${tm(t)} UTC`, hold:4, at:t, rank: f.max_class[0] === "X" ? 3 : 1,
          html:`<h3>${esc(f.max_class)} solar flare</h3><p>X-ray brightness peaked at ${tm(t)} UTC, measured by NOAA's GOES satellite. ${f.max_class[0] === "X" ? "X-class flares are the strongest class." : "M-class flares are the second-strongest class, after X."}</p><div class="src">Source: NOAA Space Weather Prediction Center</div>` });
      } catch(e) {} }, 5);
    },
    cyclones(EL){ // a tropical cyclone that becomes a hurricane, or moves up a category
      const seen = {}; let first = true;
      every(async () => { try { for (const c of await F.cyclones()) { const was = seen[c.id]; seen[c.id] = c.cat;
        if (first || !c.cat || (was != null && c.cat <= was)) continue;
        EL.takeover({ id:`hu-${c.id}-${c.cat}`, kind:"Hurricane · NOAA National Hurricane Center", title: F.cycloneTitle(c), secs:35, hold:12, rank:4 + c.cat / 10, url: c.adv,
          live: async () => { const n = (await F.cyclones()).find(x => x.id === c.id); return n && `${F.cycloneTitle(n)} · ${n.mph} mph${n.move ? " · " + n.move : ""}`; },
          html:`<h3>${esc(F.cycloneTitle(c))}</h3><p>Maximum sustained wind ${c.kt} knots (about ${c.mph} mph)${c.pos ? `, at ${esc(c.pos)}` : ""}${c.move ? `, ${esc(c.move)}` : ""}.</p><div class="src">Source: NOAA National Hurricane Center</div>` }); }
        first = false; } catch(e) {} }, 10);
    },
    extreme(EL){ // a new NWS warning of extreme severity (tornado warnings have their own card on Storm)
      const seen = new Set(); let first = true;
      every(async () => { try { for (const a of await F.extremeAlerts()) { if (seen.has(a.id)) continue; seen.add(a.id); if (first) continue;
        const area = (a.areaDesc || "").split(";").slice(0, 3).join(";");
        EL.takeover({ id:`ext-${a.id}`, kind:"Extreme warning · National Weather Service", title:`${a.event}: ${area}`, secs:30, rank:4,
          hold: a.expires ? Math.max(.5, Math.min(6, (new Date(a.expires) - new Date(a.sent)) / 36e5)) : 6, at: new Date(a.sent),
          html:`<h3>${esc(a.event)}</h3><p>${esc(area)}. Issued ${tm(new Date(a.sent))} UTC${a.expires ? `, until ${tm(new Date(a.expires))} UTC` : ""}.</p><div class="src">Source: National Weather Service</div>${window.PANELS.more(null, window.PANELS.alertBody([a]))}` }); }
        first = false; } catch(e) {} }, 5);
    },
    tsunami(EL){ // a new tsunami warning, advisory, watch or threat message
      const seen = new Set(); let first = true;
      every(async () => { try { for (const m of await F.tsunami()) { const k = m.center + m.at.toISOString(); if (seen.has(k)) continue; seen.add(k);
        if (first || !m.serious || Date.now() - m.at > 6 * 36e5) continue;
        EL.takeover({ id:`tsu-${k}`, kind:`Tsunami ${m.level} · ${m.center}`, title: m.title, sound:"none", secs:40, hold:6, at:m.at, rank:5, url: m.link,
          html:`<h3>${esc(m.title)}</h3><p>${esc(m.sum)}</p><p>Issued ${tm(m.at)} UTC. Follow local officials and tsunami.gov.</p><div class="src">Source: ${m.center} (NOAA)</div>` }); }
        first = false; } catch(e) {} }, 3);
    },
    quakes(EL, min){ // the largest new earthquake of magnitude min or more in the past hour
      every(async () => { try {
        const q = (await F.quakes("4.5_hour")).filter(x => x.mag >= (min || 4.5) && Date.now() - x.time < 36e5).sort((a, b) => b.mag - a.mag)[0]; if (!q) return;
        EL.takeover({ id:`quake-${q.id}`, kind:"Earthquake · USGS", title:`M${q.mag.toFixed(1)} ${q.place}`, sound:"thunder", strength: Math.min(1, (q.mag - 3.5) / 4), hold: q.mag >= 6 ? 6 : 2, at:q.time, rank:q.mag - 3, url:q.url,
          html:`<h3>M${q.mag.toFixed(1)} · ${esc(q.place)}</h3><p>${tm(q.time)} UTC, ${Math.round(q.depth)} km deep.${q.tsunami ? " USGS flags it in an ocean region (see tsunami.gov for any tsunami message)." : ""}</p><div class="src">Source: U.S. Geological Survey</div>` });
      } catch(e) {} }, 2);
    }
  };
})();
