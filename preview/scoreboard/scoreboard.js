/* Planet Scoreboard (preview 12/17). Peter: "a new hybrid that is fast paced and entertaining".
   A sports-desk show for the whole planet: short segments with hard cuts, live leaderboards and a "Hotter or Colder?" round.
   Every number is live data or computed in this page:
   - air temperature: NOAA NCEP GFS model, 2 m above ground, 1° grid (mirrored hourly to the repo's data branch, same as Earth Watch)
   - earthquakes: USGS; U.S. weather alerts: National Weather Service; launches: Launch Library 2 (The Space Devs);
   - geomagnetic K-index: NOAA SWPC; sun position for day and night: computed in this page; cities: GeoNames (CC BY 4.0). */
"use strict";
(() => {
  const Q = new URLSearchParams(location.search), STREAM = Q.has("stream");
  const $ = id => document.getElementById(id), esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;" }[c]));
  const nf = x => Number(x).toLocaleString("en-US");
  const TZ = "America/New_York", tET = d => d.toLocaleTimeString("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit" });
  const getJSON = async (u, opt) => { const r = await fetch(u, Object.assign({ cache: "no-store" }, opt || {})); if (!r.ok) throw new Error(r.status); return r.json(); };
  /* stage scaling */
  const fit = () => { const s = Math.min(innerWidth / 1920, innerHeight / 1080); const st = $("stage"); st.style.transform = `scale(${s})`; st.style.left = (innerWidth - 1920 * s) / 2 + "px"; st.style.top = (innerHeight - 1080 * s) / 2 + "px"; };
  addEventListener("resize", fit); fit();
  if (!STREAM) { const b = document.createElement("div"); b.id = "pvBar"; b.textContent = "PREVIEW · not on the live streams"; document.body.appendChild(b); }
  setInterval(() => { const d = new Date(); $("ck1").textContent = d.toLocaleTimeString("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit", second: "2-digit" });
    $("ck2").textContent = `Eastern · ${d.toISOString().slice(11, 16)} UTC`; }, 1000);

  /* ---------- cities (GeoNames, largest 250) ---------- */
  const REG = new Intl.DisplayNames(["en"], { type: "region" });
  const CITIES = (window.EL_CITIES ? EL_CITIES.rows.split("\n") : []).slice(0, 250).map(l => { const p = l.split("|");
    let ctry = p[1]; try { ctry = REG.of(p[1]); } catch(e) {} return { name: p[0].split("~")[0], cc: p[1], ctry, lat: +p[3], lon: +p[4], tz: EL_CITIES.tz[+p[5]] }; })
    .filter((c, i, a) => a.findIndex(o => o.name === c.name && o.cc === c.cc) === i);
  const local = c => { try { return new Date().toLocaleTimeString("en-US", { timeZone: c.tz, hour: "numeric", minute: "2-digit" }); } catch(e) { return ""; } };

  /* ---------- data ---------- */
  const D = { t: null, tAt: null, lo: null, hi: null, quakes: [], qAll: 0, alerts: null, launches: [], kp: null, at: {} };
  const GFS = "https://raw.githubusercontent.com/pcachey-ops/earthlight-radio/data/gfs/";
  async function temps(){ try { const m = await getJSON(GFS + "t2m.json"); if (D.tAt && m.valid === D.valid) return;
      const [tb, lb] = await Promise.all(["t2m.bin", "land.bin"].map(f => fetch(GFS + f + "?v=" + encodeURIComponent(m.valid)).then(r => r.arrayBuffer()).then(b => new Uint8Array(b))));
      const at = (r, c) => tb[r * 360 + ((c % 360) + 360) % 360];
      D.cityT = CITIES.map(c => { const r = Math.round(90 - c.lat), col = Math.round(c.lon < 0 ? c.lon + 360 : c.lon), v = at(Math.max(0, Math.min(180, r)), col); return v === 255 ? null : Object.assign({}, c, { c: v / 2 - 70 }); }).filter(Boolean);
      let lo = null, hi = null; for (let r = 0; r < 181; r++) for (let c = 0; c < 360; c++) { const v = tb[r * 360 + c]; if (v === 255 || lb[r * 360 + c] < 125) continue;
        const pt = { c: v / 2 - 70, lat: 90 - r, lon: c > 180 ? c - 360 : c }; if (!lo || pt.c < lo.c) lo = pt; if (!hi || pt.c > hi.c) hi = pt; }
      Object.assign(D, { valid: m.valid, tAt: new Date(m.valid.replace("Z", ":00Z")), lo, hi }); } catch(e) {} }
  async function quakes(){ try { const j = await getJSON("https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_day.geojson");
      D.qAll = j.features.length; D.quakes = j.features.filter(f => f.properties.mag != null).map(f => ({ mag: f.properties.mag, place: f.properties.place || "Location not named", at: new Date(f.properties.time), id: f.id }));
      D.at.q = new Date(); } catch(e) {} }
  const STATES = { AL:"Alabama",AK:"Alaska",AZ:"Arizona",AR:"Arkansas",CA:"California",CO:"Colorado",CT:"Connecticut",DE:"Delaware",DC:"Washington, D.C.",FL:"Florida",GA:"Georgia",HI:"Hawaii",ID:"Idaho",IL:"Illinois",IN:"Indiana",IA:"Iowa",KS:"Kansas",KY:"Kentucky",LA:"Louisiana",ME:"Maine",MD:"Maryland",MA:"Massachusetts",MI:"Michigan",MN:"Minnesota",MS:"Mississippi",MO:"Missouri",MT:"Montana",NE:"Nebraska",NV:"Nevada",NH:"New Hampshire",NJ:"New Jersey",NM:"New Mexico",NY:"New York",NC:"North Carolina",ND:"North Dakota",OH:"Ohio",OK:"Oklahoma",OR:"Oregon",PA:"Pennsylvania",RI:"Rhode Island",SC:"South Carolina",SD:"South Dakota",TN:"Tennessee",TX:"Texas",UT:"Utah",VT:"Vermont",VA:"Virginia",WA:"Washington",WV:"West Virginia",WI:"Wisconsin",WY:"Wyoming",PR:"Puerto Rico" };
  async function alerts(){ try { const j = await getJSON("https://api.weather.gov/alerts/active/count", { headers: { Accept: "application/geo+json" } });
      D.alerts = { total: j.total, land: j.land, states: Object.entries(j.areas || {}).filter(([k]) => STATES[k]).sort((a, b) => b[1] - a[1]) }; D.at.a = new Date(); } catch(e) {} }
  async function launches(){ try { const k = "sb-ll2", c = JSON.parse(localStorage.getItem(k) || "null");
      let j = c && Date.now() - c.t < 30 * 60e3 ? c.j : null;
      if (!j) { j = await getJSON("https://ll.thespacedevs.com/2.2.0/launch/upcoming/?limit=12&mode=list"); localStorage.setItem(k, JSON.stringify({ t: Date.now(), j })); }
      D.launches = (j.results || []).map(l => ({ name: l.name, net: new Date(l.net), who: l.lsp_name, where: l.location, status: (l.status || {}).abbrev })); D.at.l = new Date(); } catch(e) {} }
  async function kp(){ try { const j = await getJSON("https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json"), l = j[j.length - 1]; D.kp = +l.Kp; } catch(e) {} }
  const sunAlt = (lat, lon, d) => { const R = Math.PI / 180, n = d.getTime() / 864e5 + 2440587.5 - 2451545, L = (280.46 + .9856474 * n) % 360, g = (357.528 + .9856003 * n) * R;
    const lam = (L + 1.915 * Math.sin(g) + .02 * Math.sin(2 * g)) * R, eps = 23.439 * R, ra = Math.atan2(Math.cos(eps) * Math.sin(lam), Math.cos(lam)), dec = Math.asin(Math.sin(eps) * Math.sin(lam));
    const ha = ((280.46061837 + 360.98564736629 * n) * R + lon * R) - ra; return Math.asin(Math.sin(lat * R) * Math.sin(dec) + Math.cos(lat * R) * Math.cos(dec) * Math.cos(ha)) / R; };
  temps(); quakes(); alerts(); launches(); kp();
  setInterval(temps, 20 * 60e3); setInterval(quakes, 60e3); setInterval(alerts, 2 * 60e3); setInterval(launches, 10 * 60e3); setInterval(kp, 10 * 60e3);

  /* ---------- sound: hard-cut stings and a light beat, generated in the page ---------- */
  let AC = null, beatOn = false;
  const audio = () => { if (AC) return AC; try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch(e) {} return AC; };
  function sting(kind){ const a = audio(); if (!a || a.state !== "running") return; const t = a.currentTime;
    if (kind === "whoosh") { const len = .45, b = a.createBuffer(1, a.sampleRate * len, a.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2);
      const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(); s.buffer = b; f.type = "bandpass"; f.Q.value = 1.2; f.frequency.setValueAtTime(400, t); f.frequency.exponentialRampToValueAtTime(5000, t + len);
      g.gain.value = .16; s.connect(f).connect(g).connect(a.destination); s.start(t); }
    else { [880, 1320, 1760].forEach((fr, i) => { const o = a.createOscillator(), g = a.createGain(); o.type = kind === "tick" ? "square" : "triangle"; o.frequency.value = kind === "tick" ? 1200 : fr;
      g.gain.setValueAtTime(0, t + i * .07); g.gain.linearRampToValueAtTime(kind === "tick" ? .03 : .12, t + i * .07 + .01); g.gain.exponentialRampToValueAtTime(.0001, t + i * .07 + (kind === "tick" ? .05 : .5));
      o.connect(g).connect(a.destination); o.start(t + i * .07); o.stop(t + i * .07 + .6); if (kind === "tick") i = 9; }); } }
  function beat(){ const a = audio(); if (!a || beatOn) return; beatOn = true; const bpm = 112, sp = 60 / bpm / 2; let step = 0, next = a.currentTime + .1;
    const BASS = [45, 45, 52, 45, 48, 48, 43, 43];
    setInterval(() => { while (next < a.currentTime + .2) { const s = step % 16;
      if (s % 4 === 0) { const o = a.createOscillator(), g = a.createGain(); o.frequency.setValueAtTime(120, next); o.frequency.exponentialRampToValueAtTime(45, next + .12); g.gain.setValueAtTime(.22, next); g.gain.exponentialRampToValueAtTime(.001, next + .2); o.connect(g).connect(a.destination); o.start(next); o.stop(next + .22); }
      if (s % 2 === 1) { const b = a.createBuffer(1, a.sampleRate * .04, a.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
        const src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(); src.buffer = b; f.type = "highpass"; f.frequency.value = 7000; g.gain.value = .035; src.connect(f).connect(g).connect(a.destination); src.start(next); }
      if (s % 2 === 0) { const nn = BASS[Math.floor(step / 16) % 8 * 0 + Math.floor(s / 2)], o = a.createOscillator(), f = a.createBiquadFilter(), g = a.createGain(); o.type = "sawtooth"; o.frequency.value = 440 * Math.pow(2, (nn - 69) / 12);
        f.type = "lowpass"; f.frequency.value = 600; g.gain.setValueAtTime(.05, next); g.gain.exponentialRampToValueAtTime(.001, next + sp * 1.8); o.connect(f).connect(g).connect(a.destination); o.start(next); o.stop(next + sp * 2); }
      next += sp; step++; } }, 50); }
  const startSound = () => { const a = audio(); if (!a) return; a.resume().then(() => { beat(); const b = $("tap"); if (b) b.remove(); }); };
  if (STREAM) startSound(); else { const b = document.createElement("button"); b.id = "tap"; b.textContent = "🔊 Sound on"; b.onclick = startSound; document.body.appendChild(b); }
  addEventListener("pointerdown", startSound, { once: true });

  /* ---------- segments ---------- */
  const f1 = c => `${Math.round(c)}°C`, ff = c => `${Math.round(c * 9 / 5 + 32)}°F`;
  const tColor = c => c >= 35 ? "#ff3b3b" : c >= 25 ? "#ff8a30" : c >= 15 ? "#ffd23a" : c >= 5 ? "#7fe0a0" : c >= -5 ? "#7fd0ff" : "#b59bff";
  const modelNote = () => D.tAt ? `Air temperature 2 m above ground at each city's nearest 1° grid point · NOAA GFS model for ${tET(D.tAt)} ET` : "Loading NOAA GFS model temperatures";
  const rowH = (i, name, sub, val, color, pct) => `<div class="r" style="transition-delay:${i * 60}ms"><div class="n">${i + 1}</div><div class="nm">${esc(name)}<small>${esc(sub)}</small></div><div class="v" style="color:${color}">${val}</div><div class="bar" style="width:${pct}%;background:${color}"></div></div>`;
  const board = (title, sub, rows) => `<div class="title">${title}</div><div class="sub">${sub}</div><div class="board">${rows.join("")}</div>`;
  const ord = (rows, n) => { const l = rows.slice(0, n), out = []; for (let i = 0; i < Math.ceil(l.length / 2); i++) { out.push(l[i]); if (l[i + Math.ceil(l.length / 2)]) out.push(l[i + Math.ceil(l.length / 2)]); } return out; };   // ranks 1-5 left, 6-10 right
  const SEG = {
    hot: { name: "Hottest big cities", secs: 18, ok: () => D.cityT, src: modelNote, html: () => { const l = D.cityT.slice().sort((a, b) => b.c - a.c).slice(0, 10), mx = l[0].c;
      return board("Hottest big cities right now", "The 250 largest cities on Earth, ranked by air temperature", ord(l.map((c, i) => rowH(i, c.name, `${c.ctry} · ${local(c)} local`, `${f1(c.c)} · ${ff(c.c)}`, tColor(c.c), Math.max(8, c.c / mx * 100))), 10)); } },
    cold: { name: "Coldest big cities", secs: 18, ok: () => D.cityT, src: modelNote, html: () => { const l = D.cityT.slice().sort((a, b) => a.c - b.c).slice(0, 10);
      return board("Coldest big cities right now", "The 250 largest cities on Earth, ranked by air temperature", ord(l.map((c, i) => rowH(i, c.name, `${c.ctry} · ${local(c)} local`, `${f1(c.c)} · ${ff(c.c)}`, tColor(c.c), 100 - i * 8)), 10)); } },
    hoc: { name: "Hotter or colder?", secs: 16, ok: () => D.cityT, src: modelNote, game: true },
    quake: { name: "Earthquakes today", secs: 18, ok: () => D.quakes.length, src: () => `Earthquakes of every size recorded in the past 24 hours · U.S. Geological Survey · updated ${D.at.q ? tET(D.at.q) : ""} ET`, html: () => { const l = D.quakes.slice().sort((a, b) => b.mag - a.mag).slice(0, 8), mx = l[0].mag;
      const ago = d => { const m = Math.round((Date.now() - d) / 60000); return m < 60 ? `${m} min ago` : `${Math.floor(m / 60)} h ${m % 60} min ago`; };
      return board(`${nf(D.qAll)} earthquakes in 24 hours`, "The strongest, ranked by magnitude", ord(l.map((q, i) => rowH(i, q.place, ago(q.at), "M" + q.mag.toFixed(1), q.mag >= 6 ? "#ff3b3b" : q.mag >= 5 ? "#ff8a30" : "#ffd23a", Math.max(8, q.mag / mx * 100))), 8)); } },
    alerts: { name: "U.S. weather alerts", secs: 18, ok: () => D.alerts && D.alerts.states.length, src: () => `Active alerts by state, land and coastal zones · National Weather Service · updated ${D.at.a ? tET(D.at.a) : ""} ET`, html: () => { const l = D.alerts.states.slice(0, 8), mx = l[0][1];
      return board(`${nf(D.alerts.total)} weather alerts active`, `The states with the most active National Weather Service alerts (${nf(D.alerts.land)} on land)`, ord(l.map(([k, v], i) => rowH(i, STATES[k], k, nf(v), "#ff8a30", Math.max(8, v / mx * 100))), 8)); } },
    launch: { name: "Countdown corner", secs: 18, ok: () => D.launches.some(l => l.net > Date.now()), src: () => "Next rocket launches worldwide · Launch Library 2 (The Space Devs) · countdowns computed in this page", html: () => {
      const l = D.launches.filter(x => x.net > Date.now()).slice(0, 6), tm = d => { let s = Math.max(0, Math.round((d - Date.now()) / 1000)); const dd = Math.floor(s / 86400), h = Math.floor(s / 3600) % 24, m = Math.floor(s / 60) % 60; s %= 60;
        return `T−${dd ? dd + "d " : ""}${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`; };
      return `<div class="title">Next launches</div><div class="sub">Live countdowns to the next ${l.length} rocket launches on Earth</div><div class="board" style="grid-template-columns:1fr">${l.map((x, i) => `<div class="r" style="transition-delay:${i * 60}ms;grid-template-columns:64px 1fr auto"><div class="n">${i + 1}</div><div class="nm">${esc(x.name)}<small>${esc(x.who || "")} · ${esc(x.where || "")} · ${esc(x.status || "")}</small></div><div class="v" data-cd="${x.net.getTime()}" style="color:#7fd0ff">${tm(x.net)}</div></div>`).join("")}</div>`; } },
    night: { name: "Day and night", secs: 16, ok: () => true, src: () => "Sun position computed in this page for the 250 largest cities · night: the Sun more than 6° below the horizon", html: () => {
      const now = new Date(), s = CITIES.map(c => ({ c, e: sunAlt(c.lat, c.lon, now), e2: sunAlt(c.lat, c.lon, new Date(now.getTime() + 30 * 60e3)) })), dark = s.filter(x => x.e < -6).length;
      const rising = s.filter(x => x.e < 0 && x.e2 >= 0).slice(0, 4), setting = s.filter(x => x.e > 0 && x.e2 <= 0).slice(0, 4);
      return `<div class="title">How much of the world is asleep?</div><div class="sub">Of the 250 largest cities, how many are in night right now</div>
        <div style="display:flex;gap:60px;align-items:center"><div><div class="big" style="color:#b59bff">${Math.round(dark / s.length * 100)}%</div><div style="font-size:30px">${dark} of ${s.length} cities in night</div></div>
        <div style="flex:1;display:grid;grid-template-columns:1fr 1fr;gap:12px 30px"><div style="font-size:24px;color:#ffd23a;font-weight:800">SUNRISE WITHIN 30 MIN</div><div style="font-size:24px;color:#ff8a30;font-weight:800">SUNSET WITHIN 30 MIN</div>
        <div>${rising.map(x => `<div style="font-size:30px;padding:6px 0">${esc(x.c.name)} <span style="color:rgba(238,243,255,.55);font-size:20px">${esc(x.c.ctry)}</span></div>`).join("") || '<div style="font-size:26px;color:rgba(238,243,255,.6)">None of the 250</div>'}</div>
        <div>${setting.map(x => `<div style="font-size:30px;padding:6px 0">${esc(x.c.name)} <span style="color:rgba(238,243,255,.55);font-size:20px">${esc(x.c.ctry)}</span></div>`).join("") || '<div style="font-size:26px;color:rgba(238,243,255,.6)">None of the 250</div>'}</div></div></div>`; } },
    extreme: { name: "Planet extremes", secs: 16, ok: () => D.hi && D.lo, src: () => `Warmest and coldest land points on NOAA's GFS model grid (1° apart), 2 m above ground, for ${D.tAt ? tET(D.tAt) : ""} ET`, html: () => {
      const ll = p => `${Math.abs(p.lat)}°${p.lat >= 0 ? "N" : "S"} ${Math.abs(p.lon)}°${p.lon >= 0 ? "E" : "W"}`, sp = D.hi.c - D.lo.c;
      return `<div class="title">The planet's temperature range</div><div class="sub">The hottest and coldest land on Earth right now, ${Math.round(sp)}°C (${Math.round(sp * 9 / 5)}°F) apart</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:40px"><div class="hc win" style="height:420px;transform:none"><div class="ctry">HOTTEST</div><div class="tmp" style="color:#ff5a3a">${f1(D.hi.c)}</div><div class="city" style="font-size:44px">${ff(D.hi.c)}</div><div class="lt">${ll(D.hi)}</div></div>
        <div class="hc" style="height:420px;border-color:#7fd0ff"><div class="ctry">COLDEST</div><div class="tmp" style="color:#9fd8ff">${f1(D.lo.c)}</div><div class="city" style="font-size:44px">${ff(D.lo.c)}</div><div class="lt">${ll(D.lo)}</div></div></div>`; } }
  };
  const ORDER = ["hot", "hoc", "quake", "cold", "hoc", "alerts", "launch", "hoc", "night", "extreme", "hoc"];
  let idx = -1, cur = null, t0 = 0, round = 0;
  function hocHTML(){ const l = D.cityT; let a, b, tries = 0;
    do { a = l[Math.floor(Math.random() * l.length)]; b = l[Math.floor(Math.random() * l.length)]; } while ((a === b || Math.abs(a.c - b.c) < 3 || a.cc === b.cc) && ++tries < 200);
    round++; cur.pair = [a, b];
    const card = (c, id) => `<div class="hc" id="${id}"><div class="city">${esc(c.name)}</div><div class="ctry">${esc(c.ctry)}</div><div class="lt">${local(c)} local time</div><div class="tmp"></div></div>`;
    return `<div class="title">Hotter or colder? <span style="color:#ffcc33">Round ${round}</span></div><div class="sub">Which city is warmer right now? Call it before the clock runs out.</div>
      <div id="hoc">${card(a, "hA")}<div><div id="vs">VS</div><div id="cd">10</div></div>${card(b, "hB")}</div>`; }
  function reveal(){ const [a, b] = cur.pair, w = a.c > b.c ? "hA" : "hB", l = w === "hA" ? "hB" : "hA";
    const tv = c => `<span style="color:${tColor(c.c)}">${f1(c.c)}</span><div style="font-size:40px;color:rgba(238,243,255,.8)">${ff(c.c)}</div>`; $("hA").querySelector(".tmp").innerHTML = tv(a); $("hB").querySelector(".tmp").innerHTML = tv(b);
    $(w).classList.add("win"); $(l).classList.add("lose"); $("cd").textContent = `+${Math.round(Math.abs(a.c - b.c))}°`; $("vs").textContent = w === "hA" ? "← WARMER" : "WARMER →";
    sting("ding"); flash(); }
  const flash = () => { const f = $("flash"); f.style.transition = "none"; f.style.opacity = .35; requestAnimationFrame(() => { f.style.transition = "opacity .5s"; f.style.opacity = 0; }); };
  function nextSeg(){ for (let k = 0; k < ORDER.length; k++) { idx = (idx + 1) % ORDER.length; const s = SEG[ORDER[idx]]; if (s.ok()) return ORDER[idx]; } return null; }
  function peek(){ for (let k = 1; k <= ORDER.length; k++) { const key = ORDER[(idx + k) % ORDER.length]; if (SEG[key].ok()) return SEG[key].name; } return ""; }
  /* ---------- side views beside the quiz: a new one each round (Peter 12/17): Earth from NASA EPIC, the Sun from NASA SDO ---------- */
  const EPIC = { at:0, v:null };
  async function epic(){ if (Date.now() - EPIC.at < 3 * 3600e3 && EPIC.v) return; EPIC.at = Date.now();
    try { const a = await getJSON("https://epic.gsfc.nasa.gov/api/natural"), im = a[a.length - 1]; if (!im) return;
      const at = new Date(im.date.replace(" ", "T") + "Z");
      EPIC.v = { head: "EARTH FROM SPACE", img: `https://epic.gsfc.nasa.gov/archive/natural/${im.date.slice(0, 10).replace(/-/g, "/")}/jpg/${im.image}.jpg`,
        cap: `The sunlit side of Earth from 1.5 million km · NASA's newest EPIC image, taken ${at.toLocaleString("en-US", { timeZone: TZ, month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })} ET · NASA EPIC camera on NOAA's DSCOVR` };
    } catch(e) {} }
  const sdoV = (code, what) => ({ head: "THE SUN NOW", live: true, vid: `https://sdo.gsfc.nasa.gov/assets/img/latest/mpeg/latest_1024_${code}.mp4`,
    img: `https://sdo.gsfc.nasa.gov/assets/img/latest/latest_1024_${code}.jpg`, cap: `${what} · NASA Solar Dynamics Observatory, movie of the latest 48 hours · NASA/SDO and the AIA science team` });
  const SUNV = [sdoV("0171", "Corona in extreme ultraviolet (AIA 171 Å)"), sdoV("0304", "Chromosphere (AIA 304 Å)"), sdoV("0193", "Corona and hot flare plasma (AIA 193 Å)")];
  let sideN = 0;
  function sideView(){
    const views = [EPIC.v, SUNV[0], EPIC.v, SUNV[1], EPIC.v, SUNV[2]].filter(Boolean), v = views[sideN++ % views.length]; if (!v) return;
    $("svHead").innerHTML = (v.live ? "<b>●</b>" : "") + esc(v.head); $("svCap").textContent = v.cap;
    const m = $("svMedia"); m.innerHTML = "";
    if (v.vid) { const el = document.createElement("video"); el.muted = true; el.loop = true; el.autoplay = true; el.playsInline = true; el.src = v.vid;
      el.onloadedmetadata = () => { el.playbackRate = .6; }; el.onerror = () => { m.innerHTML = `<img src="${v.img}" alt="">`; }; m.appendChild(el); el.play().catch(() => {}); }
    else m.innerHTML = `<img src="${v.img}" alt="">`;
  }
  epic(); setInterval(epic, 30 * 60e3);

  function show(key){ const s = SEG[key]; cur = { key, s }; t0 = Date.now();
    document.body.classList.toggle("game", !!s.game); if (s.game) sideView(); else setTimeout(() => { if (!cur.s.game) { const v = document.querySelector("#svMedia video"); if (v) v.pause(); } }, 600);
    const div = document.createElement("div"); div.className = "screen"; div.innerHTML = s.game ? hocHTML() : s.html(); const m = $("main"); m.innerHTML = ""; m.appendChild(div);
    requestAnimationFrame(() => requestAnimationFrame(() => div.classList.add("on")));
    $("segName").textContent = s.name; $("next").innerHTML = `Up next: <b>${esc(peek())}</b>`; $("src").textContent = s.src(); sting("whoosh"); }
  setInterval(() => { if (!cur) { if (!D.cityT && performance.now() < 9000) return; const k = nextSeg(); if (k) show(k); return; }
    const el = (Date.now() - t0) / 1000, s = cur.s; $("prog").firstChild.style.width = Math.min(100, el / s.secs * 100) + "%";
    if (s.game) { const left = Math.ceil(10 - el); if (left > 0) { const c = $("cd"); if (c && c.textContent !== String(left)) { c.textContent = left; sting("tick"); } } else if (!cur.revealed) { cur.revealed = true; reveal(); } }
    document.querySelectorAll("[data-cd]").forEach(e => { let x = Math.max(0, Math.round((+e.dataset.cd - Date.now()) / 1000)); const dd = Math.floor(x / 86400), h = Math.floor(x / 3600) % 24, m = Math.floor(x / 60) % 60; x %= 60;
      e.textContent = `T−${dd ? dd + "d " : ""}${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(x).padStart(2, "0")}`; });
    if (el >= s.secs) { const k = nextSeg(); if (k) show(k); } }, 200);

  /* ---------- breaking: a strong earthquake in the last 15 minutes jumps the queue once ---------- */
  const seen = new Set(); setInterval(() => { const q = D.quakes.find(x => x.mag >= 6 && Date.now() - x.at < 15 * 60e3 && !seen.has(x.id)); if (!q) return; seen.add(q.id);
    cur = { key: "breaking", s: { name: "Breaking", secs: 20, src: () => "U.S. Geological Survey", ok: () => true } }; t0 = Date.now();
    $("main").innerHTML = `<div class="screen on"><div class="title" style="color:#ff3b3b">BREAKING · Magnitude ${q.mag.toFixed(1)} earthquake</div><div class="big" style="font-size:96px;margin-top:40px">${esc(q.place)}</div><div class="sub" style="margin-top:30px;font-size:30px">${tET(q.at)} ET · U.S. Geological Survey</div></div>`;
    $("segName").textContent = "Breaking"; $("src").textContent = "U.S. Geological Survey"; sting("ding"); flash(); }, 30e3);

  /* ---------- ticker ---------- */
  let tx = 0, tw = 0; function ticker(){ const p = [];
    if (D.hi) p.push(`Hottest land <b>${f1(D.hi.c)}</b>`); if (D.lo) p.push(`Coldest land <b>${f1(D.lo.c)}</b>`);
    if (D.qAll) { const b = D.quakes.reduce((a, x) => !a || x.mag > a.mag ? x : a, null); p.push(`Earthquakes today <b>${nf(D.qAll)}</b>`); if (b) p.push(`Strongest <b>M${b.mag.toFixed(1)}</b> ${esc(b.place)}`); }
    if (D.alerts) p.push(`U.S. weather alerts <b>${nf(D.alerts.total)}</b>`); const nl = D.launches.find(l => l.net > Date.now()); if (nl) p.push(`Next launch <b>${esc(nl.name)}</b>`);
    if (D.kp != null) p.push(`Aurora Kp index <b>${D.kp.toFixed(1)}</b>`);
    const t = $("tick"); t.innerHTML = p.join("<i>•</i>") + "<i>•</i>" + p.join("<i>•</i>"); tw = t.scrollWidth / 2; }
  setInterval(ticker, 15000); setTimeout(ticker, 3000);
  (function roll(){ tx -= 1.6; if (tw && -tx > tw) tx += tw; $("tick").style.transform = `translateX(${tx}px)`; requestAnimationFrame(roll); })();
})();
