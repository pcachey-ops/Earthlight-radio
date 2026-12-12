/* ============================================================
   Earthlight shared ISS module: live position from the public orbit
   (CelesTrak TLE + satellite.js), drawn on a world map, with the next
   country crossing and the next orbital sunrise or sunset.
   Needs: satellite.js, d3, topojson, engine/earthlight.js
   ============================================================ */
"use strict";
window.ISSMOD = (function(){
const FALLBACK_TLE = ["1 25544U 98067A   26344.55044189  .00007326  00000+0  13703-3 0  9999",
                      "2 25544  51.6300 147.2492 0007198 114.5231 245.6509 15.49820634599093"];
const S = { rec:null, lat:0, lon:0, alt:0, vel:0, sunlit:true, over:"", short:"", track:[], people:null, crew:[], pins:[] };
const MAP = { countries:null, land:null, base:null, proj:null };
let EL, $, opts;

async function loadTLE(){
  let l = FALLBACK_TLE;
  try {
    const t = await (await fetch("https://celestrak.org/NORAD/elements/gp.php?CATNR=25544&FORMAT=TLE",{cache:"no-store"})).text();
    const lines = t.trim().split(/\r?\n/).map(s=>s.trim()); const i = lines.findIndex(s=>s.startsWith("1 25544"));
    if (i >= 0 && lines[i+1] && lines[i+1].startsWith("2 25544")) l = [lines[i], lines[i+1]];
  } catch(e) {}
  if (window.satellite) S.rec = satellite.twoline2satrec(l[0], l[1]);
}
function at(date){
  const pv = satellite.propagate(S.rec, date); if (!pv || !pv.position) return null;
  const gmst = satellite.gstime(date), gd = satellite.eciToGeodetic(pv.position, gmst);
  return { lat: satellite.degreesLat(gd.latitude), lon: satellite.degreesLong(gd.longitude), alt: gd.height, eci: pv.position, vel: pv.velocity };
}
function sunEci(date){
  const n = date/864e5 + 2440587.5 - 2451545.0, rad = Math.PI/180;
  const L = (280.460 + .9856474*n)*rad, g = (357.528 + .9856003*n)*rad;
  const lam = L + (1.915*Math.sin(g) + .020*Math.sin(2*g))*rad, eps = (23.439 - 4e-7*n)*rad;
  return { x:Math.cos(lam), y:Math.cos(eps)*Math.sin(lam), z:Math.sin(eps)*Math.sin(lam), ra:Math.atan2(Math.cos(eps)*Math.sin(lam), Math.cos(lam)), dec:Math.asin(Math.sin(eps)*Math.sin(lam)) };
}
function inShadow(eci, date){ const s = sunEci(date), d = eci.x*s.x + eci.y*s.y + eci.z*s.z; return d < 0 && Math.hypot(eci.x - d*s.x, eci.y - d*s.y, eci.z - d*s.z) < 6371; }
function oceanName(lat, lon){
  if (lat < -58) return "Southern Ocean";
  if (lat > 68) return "Arctic Ocean";
  if (lat > 30 && lat < 46 && lon > -6 && lon < 36) return "Mediterranean Sea";
  if (lat > 18 && lat < 31 && lon > -98 && lon < -81) return "Gulf of Mexico";
  if (lat > 9 && lat < 22 && lon > -88 && lon < -60) return "Caribbean Sea";
  if (lat > 0 && lat < 25 && lon > 50 && lon < 77) return "Arabian Sea";
  if (lat > 5 && lat < 23 && lon > 80 && lon < 95) return "Bay of Bengal";
  if (lon > -70 && lon < 20 && !(lat < 10 && lon < -80)) return (lat >= 0 ? "North" : "South") + " Atlantic Ocean";
  if (lon >= 20 && lon < 120 && lat < 25) return "Indian Ocean";
  return (lat >= 0 ? "North" : "South") + " Pacific Ocean";
}
function placeName(lat, lon){
  if (MAP.countries) for (const f of MAP.countries) if (d3.geoContains(f, [lon, lat])) {
    let nm = f.properties.name || "land"; if (nm === "United States of America") nm = "United States";
    return { long:"Over " + nm, short:nm, sea:false };
  }
  const o = oceanName(lat, lon); return { long:"Over the " + o, short:"the " + o, sea:true };
}
async function loadMap(){
  try { const w = await EL.worldMap(); MAP.countries = w.countries; MAP.land = w.land; } catch(e) {}
  const W = 1024, H = 512, base = document.createElement("canvas"); base.width=W; base.height=H;
  const g = base.getContext("2d"), proj = d3.geoEquirectangular().scale(W/(2*Math.PI)).translate([W/2,H/2]), path = d3.geoPath(proj, g);
  g.fillStyle="#071733"; g.fillRect(0,0,W,H);
  g.strokeStyle="rgba(127,184,255,.12)"; g.lineWidth=1; g.beginPath(); path(d3.geoGraticule10()); g.stroke();
  if (MAP.land){ g.fillStyle="#2b4a6e"; g.beginPath(); path(MAP.land); g.fill(); g.strokeStyle="rgba(190,220,255,.35)"; g.stroke(); }
  MAP.base = base; MAP.proj = proj;
}
function computeTrack(){ if (!S.rec) return; const now = Date.now(), pts = []; for (let m = -46; m <= 46; m++) { const p = at(new Date(now + m*60000)); if (p) pts.push([p.lon, p.lat, m]); } S.track = pts; }
function drawMap(){
  const c = $("map"); if (!c || !MAP.base) return; const g = c.getContext("2d"), W = c.width;
  g.drawImage(MAP.base, 0, 0);
  const now = new Date(), sun = sunEci(now), gmst = satellite.gstime(now);
  let slon = (sun.ra - gmst) * 180/Math.PI; slon = ((slon + 540) % 360) - 180; const slat = sun.dec*180/Math.PI;
  const path = d3.geoPath(MAP.proj, g);
  g.fillStyle = "rgba(0,0,10,.5)"; g.beginPath(); path(d3.geoCircle().center([slon + 180, -slat]).radius(90)()); g.fill();
  g.fillStyle = "rgba(0,0,10,.18)"; g.beginPath(); path(d3.geoCircle().center([slon + 180, -slat]).radius(96)()); g.fill();
  if (opts.overlay) opts.overlay(g, MAP.proj);
  if (EL.drawPins) EL.drawPins(g, MAP.proj);   // chat check-ins
  const seg = (pts, dash, col) => { g.setLineDash(dash); g.strokeStyle = col; g.lineWidth = 3; g.beginPath(); let prev = null;
    for (const [lo, la] of pts) { const [x,y] = MAP.proj([lo, la]); if (prev && Math.abs(prev[0]-x) > W/2) g.moveTo(x,y); else if (prev) g.lineTo(x,y); else g.moveTo(x,y); prev=[x,y]; } g.stroke(); g.setLineDash([]); };
  seg(S.track.filter(p=>p[2]<=0), [], "rgba(255,217,160,.55)");
  seg(S.track.filter(p=>p[2]>=0), [10,10], "rgba(255,217,160,.32)");
  const [x,y] = MAP.proj([S.lon, S.lat]), t = EL.LITE ? .5 : (Date.now()%2000)/2000;
  g.beginPath(); g.arc(x,y,10+t*22,0,Math.PI*2); g.strokeStyle=`rgba(255,217,160,${.6*(1-t)})`; g.lineWidth=3; g.stroke();
  g.beginPath(); g.arc(x,y,9,0,Math.PI*2); g.fillStyle="#ffd9a0"; g.fill(); g.strokeStyle="#101522"; g.lineWidth=3; g.stroke();
}
let lastSun = null;
function tick(){
  if (!S.rec) return;
  const now = new Date(), p = at(now); if (!p) return;
  S.lat = p.lat; S.lon = p.lon; S.alt = p.alt; S.vel = Math.hypot(p.vel.x, p.vel.y, p.vel.z) * 3600;
  S.sunlit = !inShadow(p.eci, now);
  if (lastSun !== null && S.sunlit !== lastSun && opts.onSun) { opts.onSun(S.sunlit); setTimeout(upNext, 2000); }
  lastSun = S.sunlit;
  const pl = placeName(p.lat, p.lon); S.over = pl.long; S.short = pl.short;
  $("sideMain").textContent = S.over;
  const mph = Math.round(S.vel*0.621371).toLocaleString(), kmh = Math.round(S.vel).toLocaleString();
  $("sideStats").innerHTML =
    `<span><b>${Math.abs(p.lat).toFixed(1)}°${p.lat>=0?"N":"S"}</b> <b>${Math.abs(p.lon).toFixed(1)}°${p.lon>=0?"E":"W"}</b></span>` +
    `<span><b>${Math.round(p.alt)}</b> km up</span><span><b>${kmh}</b> km/h · ${mph} mph</span>` +
    `<span class="${S.sunlit?"sun":"shadow"}">${S.sunlit?"In sunlight":"In Earth's shadow"}</span>` +
    (S.people ? `<span><b>${S.people}</b> people in orbit</span>` : "") + (opts.extraStats ? opts.extraStats() : "");
}
async function loadPeople(){
  try { const j = await (await fetch("https://corquaid.github.io/international-space-station-APIs/JSON/people-in-space.json")).json();
    S.people = j.number; S.crew = (j.people||[]).filter(p=>p.iss).map(p=>p.name); } catch(e) {}
}
const UP = { place:null, sun:null };
const fmtMin = m => m < 1 ? "under 1 min" : "in " + Math.round(m) + " min";
function upNext(){
  if (!S.rec) return;
  const now = Date.now(), p0 = at(new Date(now)); if (!p0) return;
  const here = placeName(p0.lat, p0.lon).short; UP.place = null;
  for (let s = 30; s <= 45*60; s += 30) { const p = at(new Date(now + s*1000)); if (!p) break; const pl = placeName(p.lat, p.lon);
    if (pl.short !== here) { UP.place = { name: pl.short, sea: pl.sea, at: now + s*1000 }; break; } }
  UP.sun = null; const lit0 = !inShadow(p0.eci, new Date(now));
  for (let s = 15; s <= 95*60; s += 15) { const d = new Date(now + s*1000), p = at(d); if (!p) break;
    if (!inShadow(p.eci, d) !== lit0) { UP.sun = { rise: !lit0, at: now + s*1000 }; break; } }
  renderUp();
}
function renderUp(){
  const el = $("upnext"), now = Date.now(), parts = [];
  if (UP.place && UP.place.at > now - 5000) parts.push(`<span>${UP.place.sea ? "Over " + EL.esc(UP.place.name) : "Over " + EL.esc(UP.place.name)} · <b>${fmtMin((UP.place.at-now)/60000)}</b></span>`);
  if (UP.sun && UP.sun.at > now - 5000) parts.push(`<span class="${UP.sun.rise?"rise":"set"}">Orbital ${UP.sun.rise?"sunrise":"sunset"} · <b>${fmtMin((UP.sun.at-now)/60000)}</b></span>`);
  if (!parts.length) { el.classList.remove("show"); return; }
  el.innerHTML = `<small>Space station next</small>` + parts.join(`<i class="sep"></i>`); el.classList.add("show");
}
const kmBetween = (a, b, c, d) => { const R = Math.PI/180, x = Math.sin((c-a)*R/2)**2 + Math.cos(a*R)*Math.cos(c*R)*Math.sin((d-b)*R/2)**2; return 12742 * Math.asin(Math.sqrt(x)); };
function nextNear(lat, lon, km, hours){ // first time in the next hours the station passes within km of a place (30-second steps)
  if (!S.rec) return null; const now = Date.now();
  for (let t = now; t < now + (hours || 12) * 36e5; t += 30000) { const p = at(new Date(t)); if (p && kmBetween(lat, lon, p.lat, p.lon) < km) return new Date(t); }
  return null;
}
function countToday(rise){
  const now = new Date(), t0 = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()); let n = 0, prev = null;
  for (let t = t0; t <= now.getTime(); t += 20000) { const d = new Date(t), p = at(d); if (!p) continue; const lit = !inShadow(p.eci, d); if (prev !== null && lit !== prev && lit === rise) n++; prev = lit; }
  return n;
}
async function init(el, o){
  EL = el; $ = el.$; opts = o || {};
  await Promise.all([loadTLE(), loadMap(), loadPeople()]);
  computeTrack(); tick(); drawMap();
  setInterval(tick, 1000); setInterval(drawMap, EL.LITE ? 2000 : 250); setInterval(computeTrack, 30000);
  setInterval(loadTLE, 6*3600*1000); setInterval(loadPeople, 3600*1000);
  upNext(); setInterval(upNext, 20000); setInterval(renderUp, 5000);
}
return { init, S, MAP, countToday, placeName, nextNear, kmBetween, at };
})();
