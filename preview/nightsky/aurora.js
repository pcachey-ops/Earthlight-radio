/* Northern Lights Tonight (preview 12/17). Peter: Aurora, Night and the space station are one stream.
   Night's page underneath (night side of Earth, city lights, aurora oval on the globe, NASA ISS night time-lapses), with
   live panels around it: NOAA SWPC planetary K-index (observed and 3-day forecast), real-time solar wind (DSCOVR/SOLAR1 via SWPC),
   NOAA's OVATION aurora probability for named cities, the newest NOAA geomagnetic storm watch/warning, and the ISS position
   from CelesTrak orbit data. All numbers are NOAA's or computed in this page. */
"use strict";
(() => {
  const { esc, n, ago, tm, head, row, none } = TERM;
  const SW = "https://services.swpc.noaa.gov/";
  const A = { kp: null, kpAt: null, fc: [], wind: null, mag: null, ov: null, alert: null, at: {} };
  const getJSON = async u => { const r = await fetch(u, { cache: "no-store" }); if (!r.ok) throw new Error(r.status); return r.json(); };
  const utc = s => new Date(String(s).replace(" ", "T").replace(/Z?$/, "Z"));
  const G = k => k >= 9 ? "G5" : k >= 8 ? "G4" : k >= 7 ? "G3" : k >= 6 ? "G2" : k >= 5 ? "G1" : null;
  const KC = k => k >= 7 ? "#ff3b3b" : k >= 5 ? "#ff7a30" : k >= 4 ? "#ffd23a" : "#6fd08a";
  async function kp(){ try { const j = await getJSON(SW + "products/noaa-planetary-k-index.json"), l = j[j.length - 1]; A.kp = +l.Kp; A.kpAt = utc(l.time_tag); A.at.kp = new Date(); } catch(e) {}
    try { const j = await getJSON(SW + "products/noaa-planetary-k-index-forecast.json"); A.fc = j.map(r => ({ t: utc(r.time_tag), kp: +r.kp, kind: r.observed })); A.at.fc = new Date(); } catch(e) {} }
  async function wind(){ try { const w = (await getJSON(SW + "json/rtsw/rtsw_wind_1m.json")).find(r => r.active && r.proton_speed != null); if (w) A.wind = { v: w.proton_speed, d: w.proton_density, t: utc(w.time_tag), src: w.source }; } catch(e) {}
    try { const m = (await getJSON(SW + "json/rtsw/rtsw_mag_1m.json")).find(r => r.active && r.bz_gsm != null); if (m) A.mag = { bz: m.bz_gsm, bt: m.bt, t: utc(m.time_tag) }; } catch(e) {}
    A.at.wind = new Date(); }
  async function ovation(){ try { const o = await getJSON(SW + "json/ovation_aurora_latest.json"), g = new Map();
      let nmax = 0, smax = 0; for (const [lo, la, v] of o.coordinates) { g.set(lo + "," + la, v); if (la > 0) nmax = Math.max(nmax, v); else smax = Math.max(smax, v); }
      A.ov = { g, nmax, smax, at: new Date(o["Forecast Time"]) }; A.at.ov = new Date(); } catch(e) {} }
  async function alerts(){ try { const j = await getJSON(SW + "products/alerts.json");
      const m = j.map(x => ({ t: utc(x.issue_datetime), msg: String(x.message || "") })).filter(x => /Geomagnetic|K-index/i.test(x.msg) && /^(WATCH|WARNING|ALERT)/m.test(x.msg) && Date.now() - x.t < 3 * 864e5).sort((a, b) => b.t - a.t)[0];
      if (m) { const line = (m.msg.match(/^(WATCH|WARNING|ALERT):.*$/m) || [""])[0].trim(), days = (m.msg.match(/Highest Storm Level Predicted by Day:\s*\n([^\n]+)/) || [])[1];
        A.alert = { t: m.t, line, days: days ? [...days.matchAll(/([A-Z][a-z]{2} \d{1,2})\s*:\s*(.+?)(?=\s{2,}[A-Z][a-z]{2} \d|\s*$)/g)].map(x => [x[1], x[2].trim()]) : [] }; } else A.alert = null; A.at.alert = new Date(); } catch(e) {} }
  kp(); wind(); ovation(); alerts();
  setInterval(kp, 10 * 60e3); setInterval(wind, 60e3); setInterval(ovation, 5 * 60e3); setInterval(alerts, 10 * 60e3);

  /* ISS from CelesTrak orbit data (satellite.js) */
  let rec = null; const ISS = { at: null };
  async function tle(){ try { const t = (await (await fetch("https://celestrak.org/NORAD/elements/gp.php?CATNR=25544&FORMAT=TLE", { cache: "no-store" })).text()).trim().split(/\r?\n/).map(s => s.trim());
      const i = t.findIndex(s => s.startsWith("1 25544")); if (i >= 0 && window.satellite) { rec = satellite.twoline2satrec(t[i], t[i + 1]); ISS.at = new Date(); } } catch(e) {} }
  const FALLBACK = ["1 25544U 98067A   26344.55044189  .00007326  00000+0  13703-3 0  9999", "2 25544  51.6300 147.2492 0007198 114.5231 245.6509 15.49820634599093"];   // same as engine/iss.js
  if (window.satellite) { rec = satellite.twoline2satrec(...FALLBACK); }
  tle(); setInterval(tle, 6 * 3600e3);
  const issAt = d => { if (!rec) return null; const pv = satellite.propagate(rec, d); if (!pv || !pv.position) return null;
    const gd = satellite.eciToGeodetic(pv.position, satellite.gstime(d)), v = pv.velocity;
    return { lat: satellite.degreesLat(gd.latitude), lon: satellite.degreesLong(gd.longitude), alt: gd.height, kmh: Math.hypot(v.x, v.y, v.z) * 3600 }; };
  const ll = (lat, lon) => `${Math.abs(lat).toFixed(1)}°${lat >= 0 ? "N" : "S"} ${Math.abs(lon).toFixed(1)}°${lon >= 0 ? "E" : "W"}`;

  const CITIES = [["Fairbanks, AK", 64.84, -147.72], ["Anchorage, AK", 61.22, -149.9], ["Tromsø, Norway", 69.65, 18.96], ["Reykjavík, Iceland", 64.15, -21.94],
    ["Yellowknife, Canada", 62.45, -114.37], ["Duluth, MN", 46.79, -92.1], ["Marquette, MI", 46.54, -87.4], ["Minneapolis, MN", 44.98, -93.27],
    ["Grand Rapids, MI", 42.96, -85.67], ["Seattle, WA", 47.61, -122.33], ["Boston, MA", 42.36, -71.06], ["Edinburgh, UK", 55.95, -3.19]];
  const ovAt = (lat, lon) => { if (!A.ov) return null; const lo = ((Math.round(lon) % 360) + 360) % 360, la = Math.round(lat); return A.ov.g.get(lo + "," + la) ?? null; };
  const et = d => d.toLocaleString("en-US", { timeZone: "America/New_York", weekday: "short", hour: "numeric" });
  const next = () => A.fc.filter(f => f.t > Date.now() - 3 * 3600e3);
  const fcMax = () => { const f = A.fc.filter(x => x.kind !== "observed" && x.t > Date.now() && x.t - Date.now() < 3 * 864e5); return f.length ? f.reduce((a, b) => b.kp > a.kp ? b : a) : null; };

  TERM.start({
    strip: () => { const m = fcMax(), s = issAt(new Date());
      return [[A.kp != null ? KC(A.kp) : "#9fc3ff", A.kp != null ? A.kp.toFixed(2) : "–", A.kp != null && G(A.kp) ? `Kp now · storm ${G(A.kp)}` : "Kp index now (0 to 9)"],
        [m ? KC(m.kp) : "#9fc3ff", m ? m.kp.toFixed(2) : "–", m ? `Highest forecast · ${et(m.t)} ET` : "Highest Kp forecast, 3 days"],
        ["#7fe0a0", A.ov ? A.ov.nmax + "%" : "–", "Highest aurora chance, north"],
        ["#c39bff", A.ov ? A.ov.smax + "%" : "–", "Highest aurora chance, south"],
        ["#7fd0ff", A.wind ? `${Math.round(A.wind.v)}` : "–", "Solar wind, km/s"],
        [A.mag && A.mag.bz < -5 ? "#ff7a30" : "#ffd23a", A.mag ? `${A.mag.bz > 0 ? "+" : ""}${A.mag.bz.toFixed(1)}` : "–", "Bz, nT (south = aurora)"],
        ["#ffd9a0", A.alert ? (A.alert.line.match(/G\d/) || ["Watch"])[0] : "None", A.alert ? A.alert.line.split(":")[0].toLowerCase().replace(/^./, c => c.toUpperCase()) + " in effect" : "NOAA storm watch"],
        ["#5aa8ff", s ? `${Math.round(s.alt)} km` : "–", "Space station altitude"]]; },
    panels: [
      { id: "afc", x: 72, y: 300, w: 380, h: 300, html: () => { const f = next().slice(0, 8);
        return head("Kp forecast", "NOAA · Eastern time") + (f.length ? f.map(x => row(et(x.t), `<div class="bar" style="background:${KC(x.kp)};width:${Math.max(4, x.kp / 9 * 100)}%;margin:0"></div>`, `${x.kp.toFixed(1)}${x.kind === "observed" ? "" : x.kind === "estimated" ? " e" : " f"}`, 78)).join("") : none("Loading NOAA")); } },
      { id: "acity", x: 72, y: 616, w: 380, h: 328, html: () => head("Aurora chance overhead", "NOAA") +
        (A.ov ? CITIES.map(([nm, la, lo]) => [nm, ovAt(la, lo)]).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([nm, v]) => row(null, esc(nm), `${v ?? "–"}%`)).join("") : none("Loading NOAA")) },
      { id: "awatch", x: 1484, y: 300, w: 364, h: 230, html: () => { const a = A.alert;
        return head("NOAA storm watch", a ? `${ago(a.t)} ago` : "SWPC") + (a ? `<div style="font-size:19px;font-weight:700;margin:4px 0 6px">${esc(a.line)}</div>` + a.days.map(([d, v]) => row(esc(d), esc(v), null, 70)).join("") : none(A.at.alert ? "No geomagnetic watch or warning in the past 3 days" : "Loading NOAA")); } },
      { id: "awind", x: 1484, y: 546, w: 364, h: 200, html: () => head("Solar wind now", A.wind ? `${esc(A.wind.src)} · ${tm(A.wind.t)}` : "NOAA") +
        (A.wind ? row("Speed", `${Math.round(A.wind.v)} km/s`, null, 96) + row("Density", `${A.wind.d.toFixed(1)} p/cm³`, null, 96) + (A.mag ? row("Bz", `${A.mag.bz.toFixed(1)} nT ${A.mag.bz < 0 ? "(south)" : "(north)"}`, null, 96) + row("Bt", `${A.mag.bt.toFixed(1)} nT`, null, 96) : "") : none("Loading NOAA")) },
      { id: "aiss", x: 1484, y: 762, w: 364, h: 182, html: () => { const s = issAt(new Date());
        return head("Space station now", "CelesTrak orbit") + (s ? row("Over", ll(s.lat, s.lon), null, 86) + row("Altitude", `${Math.round(s.alt)} km · ${n(Math.round(s.alt * .621))} mi`, null, 86) + row("Speed", `${n(Math.round(s.kmh))} km/h`, null, 86) : none("Loading the orbit")); } }],
    fresh: () => `Updated · Kp <b>${tm(A.at.kp)}</b> · solar wind <b>${tm(A.wind && A.wind.t)}</b> · aurora forecast <b>${tm(A.ov && A.ov.at)}</b> · watches <b>${tm(A.at.alert)}</b> · ISS orbit <b>${ISS.at ? tm(ISS.at) : "stored copy"}</b> · e = estimated, f = forecast · sources: NOAA Space Weather Prediction Center, CelesTrak`
  });
})();
