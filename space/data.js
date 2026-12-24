/* Earthlight Sky & Space: live data. Every feed is read on its own; a feed that fails leaves its part empty, never invented.
   NOAA SWPC (Kp, solar wind, aurora forecast, flares, sunspot regions, Sun pictures) · Launch Library 2 (launches, people in space)
   CelesTrak orbit, mirrored on our data branch · NASA JPL / DSN / CCMC through data branch space/now.json (tools/space_now.py)
   NOAA STAR (GOES full-disk picture). Positions of the Sun, Moon, planets: Astronomy Engine (Don Cross, MIT), computed here. */
"use strict";
window.DATA = (() => {
  const SW = "https://services.swpc.noaa.gov/", RAW = "https://raw.githubusercontent.com/pcachey-ops/earthlight-radio/data/";
  const D = { kp: null, fc: [], wind: null, mag: null, dens: null, ov: null, alert: null, flare: null, xr: [], spots: null, launches: [], crew: null, tle: null, tleAt: null, space: null, sun: null, goes: null, goesAt: null };
  const get = async u => { const r = await fetch(u, { cache: "no-store" }); if (!r.ok) throw r.status; return r.json(); };
  const utc = s => new Date(String(s).replace(" ", "T").replace(/Z?$/, "Z"));
  const every = (f, min) => { const g = () => Promise.resolve().then(f).catch(() => {}); g(); setInterval(g, min * 60e3); };
  every(async () => { const j = await get(SW + "products/noaa-planetary-k-index.json"), l = j[j.length - 1]; D.kp = +(l.Kp ?? l[1]); }, 5);
  every(async () => { D.fc = (await get(SW + "products/noaa-planetary-k-index-forecast.json")).map(r => ({ t: utc(r.time_tag), kp: +r.kp, kind: r.observed })).filter(r => isFinite(r.kp)); }, 20);
  every(async () => { const a = (await get(SW + "products/summary/solar-wind-speed.json"))[0]; D.wind = { v: +a.proton_speed, t: utc(a.time_tag) };
    const b = (await get(SW + "products/summary/solar-wind-mag-field.json"))[0]; D.mag = { bz: +b.bz_gsm, bt: +b.bt, t: utc(b.time_tag) }; }, 1);
  every(async () => { const j = await get(SW + "products/geospace/propagated-solar-wind-1-hour.json"), i = j[0].indexOf("density"); const l = j.slice(1).reverse().find(r => r[i] != null); D.dens = l ? +l[i] : null; }, 5);
  every(async () => { const o = await get(SW + "json/ovation_aurora_latest.json"), g = new Uint8Array(361 * 181); let n = 0, s = 0;
    for (const [lo, la, v] of o.coordinates) { g[(la + 90) * 361 + lo] = v; if (lo === 0) g[(la + 90) * 361 + 360] = v; if (la > 0) n = Math.max(n, v); else s = Math.max(s, v); }
    D.ov = { g, n, s, at: utc(o["Forecast Time"]) }; }, 6);
  every(async () => { const j = await get(SW + "products/alerts.json");
    const m = j.map(x => ({ t: utc(x.issue_datetime), msg: String(x.message || "") })).filter(x => /^WATCH: Geomagnetic Storm/m.test(x.msg) && Date.now() - x.t < 3 * 864e5).sort((a, b) => b.t - a.t)[0];
    D.alert = m ? { t: m.t, line: (m.msg.match(/^WATCH:.*$/m) || [""])[0].trim() } : null; }, 10);
  every(async () => { D.flare = (await get(SW + "json/goes/primary/xray-flares-latest.json"))[0]; }, 2);
  every(async () => { D.xr = (await get(SW + "json/goes/primary/xrays-6-hour.json")).filter(r => r.energy === "0.1-0.8nm" && r.flux > 0).map(r => ({ t: utc(r.time_tag), f: r.flux })); }, 6);
  every(async () => { const j = await get(SW + "json/solar_regions.json"), d = j.map(r => r.observed_date).sort().pop(), l = j.filter(r => r.observed_date === d);
    D.spots = { date: d, l: l.filter(r => r.number_spots > 0), m: Math.max(0, ...l.map(r => r.m_flare_probability || 0)) }; }, 60);
  /* launches: same browser cache as the launch pages, one call per 20 minutes at most */
  async function ll(path, key, min){ let c = null; try { c = JSON.parse(localStorage.getItem(key)); } catch(e) {}
    if (c && Date.now() - c.t < min * 60e3) return c.v;
    try { const v = await get("https://ll.thespacedevs.com/2.2.0/" + path); try { localStorage.setItem(key, JSON.stringify({ t: Date.now(), v })); } catch(e) {} return v; } catch(e) { if (c) return c.v; throw e; } }
  every(async () => { const p = "upcoming/?limit=20&mode=normal&hide_recent_previous=true", v = await ll("launch/" + p, "el_ll_" + p, 20);
    D.launches = v.results.map(l => { const c = (l.rocket && l.rocket.configuration) || {}, m = l.mission || {}, pad = l.pad || {};
      return { id: l.id, at: new Date(l.net), rocket: c.full_name || c.name || l.name.split("|")[0].trim(), mission: (m.name || l.name.split("|")[1] || "").trim(), who: (l.launch_service_provider || {}).name || "", kind: m.type || "", orbit: (m.orbit || {}).name || "",
        pad: pad.name || "", site: ((pad.location || {}).name || "").replace(/, (USA|People's Republic of China)$/, (_, x) => x === "USA" ? "" : ", China"), lat: +pad.latitude, lon: +pad.longitude, st: (l.status || {}).abbrev || "", p: l.probability }; }).sort((a, b) => a.at - b.at); }, 5);
  every(async () => { const v = await ll("astronaut/?in_space=true&limit=30&mode=list", "el_ll_inspace", 360); D.crew = v.results.filter(a => a.type && !/non-human/i.test(a.type.name)).map(a => ({ n: a.name, ag: a.agency })); }, 60);
  every(async () => { for (const u of [RAW + "celestrak/iss.tle", "https://celestrak.org/NORAD/elements/gp.php?CATNR=25544&FORMAT=TLE"]) try { const r = await fetch(u, { cache: "no-store" }); if (!r.ok) continue;
      const l = (await r.text()).trim().split(/\r?\n/).map(s => s.trim()), i = l.findIndex(s => s.startsWith("1 25544")); if (i >= 0) { D.tle = satellite.twoline2satrec(l[i], l[i + 1]); return; } } catch(e) {} }, 180);
  every(async () => { D.space = await get(RAW + "space/now.json"); }, 10);
  const pic = (u, k) => new Promise(res => { const im = new Image(); im.onload = () => { D[k] = im; D[k + "At"] = new Date(); res(); }; im.onerror = res; im.src = u + "?t=" + Math.floor(Date.now() / 6e5); });
  every(() => pic(SW + "images/animations/suvi/primary/304/latest.png", "sun304"), 15);
  every(() => pic(SW + "images/animations/suvi/primary/171/latest.png", "sun171"), 15);
  every(() => pic("https://cdn.star.nesdis.noaa.gov/GOES19/ABI/FD/GEOCOLOR/1808x1808.jpg", "goes"), 15);
  return D;
})();
