/* Earthlight live-stream extras (?stream, or ?extras to preview in a browser):
   1. "Also live on Earthlight": a thin strip under the title, every few minutes, with a live number from the other streams
   2. "Next on this stream": one line under the clock (the next rotation change, or the station's next real countdown)
   3. Schedule card: rotation 1 and 2 now and next, the always-on streams, and a subscribe line (a rotating data panel)
   4. Picture-in-picture: a small live image from a related source, for a minute every few minutes
   5. Event sounds: a short sound per kind of live event (earthquake, solar flare, warning, launch)
   Schedule data: engine/rotation.json, the same file the stream servers switch from. Words on screen are plain labels
   and live numbers with their source. */
(function(){
const Q = new URLSearchParams(location.search);
if (!(Q.has("stream") || Q.has("extras")) || Q.has("noextras")) return;
const DIR = (document.currentScript && document.currentScript.src || "").replace(/[?#].*$/, "").replace(/[^/]*$/, "");
const TZ = Q.get("tz") || "America/New_York";
const HERE = "/" + (location.pathname.split("/").filter(Boolean)[0] || "") + "/";
const ALWAYS = [["Space Station","/iss/"],["Night","/night/"],["Abyss","/abyss/"],["Weather","/storm/"],["Launch & Sky","/sky/"]];   // plus each one-page slot in rotation.json (Space, Earth Watch)
const SUB = "Subscribe and turn on notifications for new streams";
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;" }[c]));
const tzAbbr = d => (new Intl.DateTimeFormat("en-US", { timeZone:TZ, timeZoneName:"short" }).formatToParts(d || new Date()).find(x => x.type === "timeZoneName") || {}).value || "";
const hm = d => d.toLocaleTimeString("en-US", { hour:"numeric", minute:"2-digit", timeZone:TZ }) + " " + tzAbbr(d);
const until = ms => { const m = Math.round(ms / 60000); if (m < 1) return "now"; if (m < 60) return `in ${m} min`;
  const h = Math.floor(m / 60), d = Math.floor(h / 24); return d >= 2 ? `in ${d} days` : d === 1 ? `in 1 day ${h - 24} h` : `in ${h} h ${m % 60} min`; };
const getJSON = async (u, ms) => { const c = new AbortController(), t = setTimeout(() => c.abort(), ms || 12000);
  try { const r = await fetch(u, { signal:c.signal, cache:"no-store" }); if (!r.ok) throw new Error(r.status); return await r.json(); } finally { clearTimeout(t); } };
const nameOf = path => { const s = (window.EARTHLIGHT_STATIONS || []).find(x => x.path === path); return s ? s.name : path.replace(/\//g, "").replace(/^./, c => c.toUpperCase()); };

/* ---------- schedule: engine/rotation.json ---------- */
let ROT = null;
async function loadRot(){ try { ROT = await getJSON(DIR + "rotation.json?t=" + Math.floor(Date.now() / 600000)); } catch(e) {} }
function rotation(at){   // { rotation1: { label, now:{name,path}, next:{name,path}, at:Date }, ... }
  if (!ROT || !ROT.slots) return null;
  const B = (ROT.block_hours || 12) * 3600, t = (at || Date.now()) / 1000, k = Math.floor(t / B), out = {};
  for (const [id, s] of Object.entries(ROT.slots)) { const n = (s.pages || []).length; if (n < 2) continue;   // a one-page slot is 24/7, not a rotation
    const p = i => s.pages[(((i + (s.offset || 0)) % n) + n) % n];
    out[id] = { id, label: s.label || id, now:{ path:p(k), name:nameOf(p(k)) }, next:{ path:p(k + 1), name:nameOf(p(k + 1)) }, at: new Date((k + 1) * B * 1000) }; }
  return out;
}
window.EL_rotation = rotation;
function always(){ const l = ALWAYS.slice(); if (ROT && ROT.slots) for (const s of Object.values(ROT.slots)) if ((s.pages || []).length === 1 && !l.some(a => a[1] === s.pages[0])) l.push([nameOf(s.pages[0]), s.pages[0]]); return l; }
function mySlot(){ const r = rotation(); return r && Object.values(r).find(s => s.now.path === HERE); }

async function schedulePanel(){
  const r = rotation() || {}, slots = Object.values(r), mine = mySlot(), all = always();
  if (!slots.length) return `<small class="k">Earthlight live streams</small><h3>${all.length} streams, live 24/7</h3>` +
    `<table>${all.map(a => `<tr><td>${a[1] === HERE ? "This stream" : "24/7"}</td><td>${esc(a[0])}</td></tr>`).join("")}</table><p>${SUB}</p><div class="src">youtube.com/@EarthlightRadio</div>`;
  const at = slots[0].at;
  return `<small class="k">Earthlight live schedule</small>` +
    `<h3>${mine ? `On ${esc(mine.label)} now: ${esc(mine.now.name)} · next at ${hm(mine.at)}: ${esc(mine.next.name)}` : `Next change ${hm(at)} · ${until(at - Date.now())}`}</h3>` +
    `<table>${slots.map(s => `<tr><td>${esc(s.label)}</td><td>${esc(s.now.name)} now · ${esc(s.next.name)} at ${hm(s.at)}</td></tr>`).join("")}` +
    `<tr><td>24/7</td><td>${all.map(a => a[0]).join(" · ")}</td></tr></table>` +
    `<p>${SUB}</p><div class="src">Rotations change every ${ROT.block_hours || 12} hours, at ${(() => { const d = new Date(), a = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())); return [0, 12].map(h => hm(new Date(+a + h * 3600e3))).sort().join(" and "); })()}</div>`;
}

/* ---------- 2. next on this stream ---------- */
async function comingUp(){
  const el = $("xNext"); if (!el) return; const now = Date.now(), mine = mySlot();
  let txt = "";
  if (mine) txt = `Next on this stream: ${mine.next.name} · ${hm(mine.at)} · ${until(mine.at - now)}`;
  else { const cfg = window.EL && EL.cfg;
    if (cfg && cfg.countdowns) try { const l = ((await cfg.countdowns(EL)) || []).filter(x => x && x.at && x.at.getTime() > now).sort((a, b) => a.at - b.at)[0];
      if (l) txt = `Coming up: ${l.label} · ${until(l.at - now)}`; } catch(e) {}
    if (!txt) { const r = rotation(); const s = r && Object.values(r)[0]; if (s) txt = `Rotation streams change at ${hm(s.at)} · ${until(s.at - now)}`; } }
  el.textContent = txt; el.classList.toggle("on", !!txt);
}

/* ---------- 1. also live on Earthlight: one live number per stream ---------- */
const BIG = [["Tokyo",35.69,139.69],["Delhi",28.61,77.21],["Shanghai",31.23,121.47],["São Paulo",-23.55,-46.63],["Mexico City",19.43,-99.13],["Cairo",30.04,31.24],
  ["Mumbai",19.08,72.88],["Beijing",39.9,116.41],["Dhaka",23.81,90.41],["Osaka",34.69,135.5],["New York",40.71,-74.01],["Karachi",24.86,67.01],["Buenos Aires",-34.6,-58.38],
  ["Istanbul",41.01,28.98],["Lagos",6.52,3.38],["Manila",14.6,120.98],["Los Angeles",34.05,-118.24],["Moscow",55.76,37.62],["London",51.51,-0.13],["Paris",48.86,2.35]];
function sunAlt(lat, lon, d){ // low-precision solar altitude, degrees
  const n = d / 864e5 - 10957.5, L = (280.46 + .9856474 * n) % 360, g = (357.528 + .9856003 * n) * Math.PI / 180;
  const lam = (L + 1.915 * Math.sin(g) + .02 * Math.sin(2 * g)) * Math.PI / 180, eps = (23.439 - 4e-7 * n) * Math.PI / 180;
  const dec = Math.asin(Math.sin(eps) * Math.sin(lam)), ra = Math.atan2(Math.cos(eps) * Math.sin(lam), Math.cos(lam));
  const gmst = (18.697374558 + 24.06570982441908 * n) % 24, H = ((gmst * 15 + lon) * Math.PI / 180) - ra, la = lat * Math.PI / 180;
  return Math.asin(Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(H)) * 180 / Math.PI;
}
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
const HEAD = {
  "/iss/": async () => { const j = await getJSON("https://corquaid.github.io/international-space-station-APIs/JSON/people-in-space.json");
    const n = (j.people || []).filter(p => p.iss).length; return n ? `${n} people aboard` : null; },
  "/night/": async () => { const d = Date.now(), dark = BIG.filter(c => sunAlt(c[1], c[2], d) < -6);
    return dark.length ? `dark now in ${dark.length} of the 20 largest cities, ${dark.slice(0, 2).map(c => c[0]).join(" and ")} among them` : null; },
  "/abyss/": async () => { for (const [id, nm] of [["1612340","Honolulu"],["8724580","Key West"],["9413450","Monterey"],["8723214","Virginia Key"]]) { try {
      const j = await getJSON(`https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?station=${id}&product=water_temperature&date=latest&time_zone=gmt&units=english&format=json&application=earthlightradio`);
      const v = j.data && j.data[0] && j.data[0].v !== "" && +j.data[0].v; if (isFinite(v) && v) return `water ${Math.round(v)}°F at ${nm}`; } catch(e) {} } return null; },
  "/storm/": async () => { const ev = ["Tornado Warning","Severe Thunderstorm Warning","Flash Flood Warning","Flood Warning","Winter Storm Warning","Blizzard Warning","Hurricane Warning"];
    const j = await getJSON("https://api.weather.gov/alerts/active?status=actual&message_type=alert,update&event=" + encodeURIComponent(ev.join(",")));
    const c = {}; for (const f of j.features || []) c[f.properties.event] = (c[f.properties.event] || 0) + 1;
    const top = ev.filter(e => c[e]).slice(0, 2).map(e => plural(c[e], e.toLowerCase())); return top.length ? top.join(" · ") : "no tornado, severe or flood warnings"; },
  "/sun/": async () => { const j = await getJSON("https://services.swpc.noaa.gov/json/goes/primary/xray-flares-latest.json"); const f = j && j[0];
    return f && f.max_class ? `latest flare ${f.max_class}` : null; },
  "/aurora/": async () => { const j = await getJSON("https://services.swpc.noaa.gov/json/planetary_k_index_1m.json"); const k = j && j.length && +j[j.length - 1].estimated_kp;
    return isFinite(k) ? `Kp ${k.toFixed(1)}` : null; },
  "/sky/": async () => { const j = await getJSON("https://ll.thespacedevs.com/2.2.0/launch/upcoming/?limit=1&mode=list"); const l = j && j.results && j.results[0];
    if (!l || !l.net) return null; const h = (new Date(l.net) - Date.now()) / 3600e3; return h > 0 ? `next launch ${l.name.split("|")[0].trim()} in ${h < 1 ? Math.round(h * 60) + " min" : Math.round(h) + " h"}` : null; },
  "/pulse/": async () => { const j = await getJSON("https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson"); const q = (j.features || []).sort((a, b) => b.properties.mag - a.properties.mag)[0];
    return j.features ? `${plural(j.features.length, "earthquake")} M2.5+ today${q ? `, largest M${q.properties.mag.toFixed(1)}` : ""}` : null; },
};
let AL_I = 0;
async function alsoLive(){
  const el = $("xAlso"); if (!el || document.body.classList.contains("takeoverOn") || document.body.classList.contains("clean")) return;
  const r = rotation() || {}, list = always().map(a => ({ name:a[0], path:a[1] }));
  for (const s of Object.values(r)) list.push({ name: s.now.name, path: s.now.path, slot: s.label });
  const others = list.filter(x => x.path !== HERE); if (!others.length) return;
  const pickN = [], n = Math.min(2, others.length); for (let i = 0; i < n; i++) pickN.push(others[(AL_I + i) % others.length]); AL_I += n;
  const parts = await Promise.all(pickN.map(async x => { let h = null; try { h = HEAD[x.path] ? await HEAD[x.path]() : null; } catch(e) {}
    return `<b>${esc(x.name)}</b>${h ? ": " + esc(h) : x.slot ? " on " + esc(x.slot) : ""}`; }));
  el.innerHTML = `<i>Also live on Earthlight</i>${parts.join('<span class="sep">·</span>')}`;
  el.classList.add("on"); document.body.classList.add("xAlsoOn"); setTimeout(() => { el.classList.remove("on"); document.body.classList.remove("xAlsoOn"); }, 30000);
}

/* ---------- 4. picture-in-picture: a related live image ---------- */
const GOES_FD = { src:"https://cdn.star.nesdis.noaa.gov/GOES19/ABI/FD/GEOCOLOR/678x678.jpg", label:"Earth now · GOES-19 full disk", by:"NOAA GOES (NESDIS STAR)", sq:true };
const PIP = {
  "/iss/":   [GOES_FD],
  "/abyss/": [GOES_FD],
  "/night/": [{ src:"https://services.swpc.noaa.gov/images/animations/ovation/north/latest.jpg", label:"Aurora forecast · northern hemisphere", by:"NOAA SWPC", sq:true }],
  "/aurora/":[{ src:"https://sdo.gsfc.nasa.gov/assets/img/latest/latest_512_0193.jpg", label:"The Sun now · 19.3 nm", by:"NASA SDO", sq:true }],
  "/wild/":  [{ src:"https://mesonet.agron.iastate.edu/GIS/radmap.php?layers[]=nexrad&layers[]=uscounties&width=480&height=360&bbox=-116.5,33.2,-111.0,37.4", label:"Radar · Grand Canyon to Joshua Tree", by:"NWS NEXRAD via Iowa Environmental Mesonet" }],
  "/train/": [{ src:"https://mesonet.agron.iastate.edu/GIS/radmap.php?layers[]=nexrad&layers[]=uscounties&width=480&height=300&sector=conus", label:"U.S. radar now", by:"NWS NEXRAD via Iowa Environmental Mesonet" }],
  "/ship/":  [GOES_FD],
};
let PIP_I = 0;
function pip(){
  const list = PIP[HERE], el = $("xPip"); if (!list || !el) return;
  const b = document.body.classList; if (b.contains("takeoverOn") || b.contains("clean") || b.contains("portrait") || b.contains("featureOn")) return;
  const it = list[PIP_I++ % list.length], img = new Image(); img.crossOrigin = "anonymous";
  img.onload = () => { el.innerHTML = ""; el.classList.toggle("sq", !!it.sq); el.appendChild(img);
    el.insertAdjacentHTML("beforeend", `<div class="cap"><b>${esc(it.label)}</b> · ${hm(new Date())}<br>${esc(it.by)}</div>`);
    const hit = () => { const r2 = el.getBoundingClientRect(); return ["side","below","feature","panel","now","chatBox"].some(id => { const c = $(id); if (!c || c.hidden || !c.offsetParent) return false;
      const cs = getComputedStyle(c); if (+cs.opacity < .1 || cs.visibility === "hidden") return false; const s = c.getBoundingClientRect();
      return s.width > 0 && r2.top < s.bottom + 6 && r2.bottom > s.top - 6 && r2.left < s.right + 6 && r2.right > s.left - 6; }); };
    el.classList.remove("left"); if (hit()) { el.classList.add("left"); if (hit()) return; }   // top right, else top left, else skip this time
    el.classList.add("on");
    setTimeout(() => el.classList.remove("on"), 50000); };
  img.onerror = () => {}; img.src = it.src + (it.src.includes("?") ? "&" : "?") + "t=" + Math.floor(Date.now() / 300000);
}

/* ---------- 5. event sounds ---------- */
function stingKind(o){ const s = ((o.kind || "") + " " + (o.id || "") + " " + (o.title || "")).toLowerCase();
  if (/earthquake|quake|tsunami/.test(s)) return "quake"; if (/volcano|eruption/.test(s)) return "quake";
  if (/flare|geomagnetic|solar|kp/.test(s)) return "flare"; if (/launch/.test(s)) return "launch";
  if (/warning|watch|emergency|hurricane|tropical|flood|alert|wildfire|fire|blizzard|outlook/.test(s)) return "warning"; return null; }
function sting(kind){
  const M = window.EL && EL.M; if (!M || !M.ctx || !M.on) return false; const ctx = M.ctx, t = ctx.currentTime + .05, out = ctx.createGain();
  out.gain.value = 1; out.connect(M.master); if (M.rev) out.connect(M.rev);
  const tone = (f, t0, dur, type, peak, f2) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type || "sine"; o.frequency.setValueAtTime(f, t0);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + dur * .8); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(peak, t0 + .02);
    g.gain.exponentialRampToValueAtTime(.0001, t0 + dur); o.connect(g); g.connect(out); o.start(t0); o.stop(t0 + dur + .05); };
  const noise = (t0, dur, f1, f2, peak) => { const len = Math.floor(ctx.sampleRate * dur), buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1; const n = ctx.createBufferSource(); n.buffer = buf;
    const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.Q.value = 2.5; bp.frequency.setValueAtTime(f1, t0); bp.frequency.exponentialRampToValueAtTime(f2, t0 + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(peak, t0 + dur * .6); g.gain.exponentialRampToValueAtTime(.0001, t0 + dur);
    n.connect(bp).connect(g); g.connect(out); n.start(t0); n.stop(t0 + dur + .05); };
  if (kind === "quake") { tone(70, t, 1.8, "sine", .12, 38); tone(105, t + .05, 1.2, "sine", .05, 60); noise(t, 1.4, 180, 60, .12); }
  else if (kind === "flare") { [0, 7, 12].forEach((d, i) => tone(523.25 * Math.pow(2, d / 12), t + i * .09, 1.6, "sine", .03, 523.25 * Math.pow(2, (d + 12) / 12))); }
  else if (kind === "launch") { noise(t, 1.8, 200, 2400, .08); tone(98, t, 1.8, "triangle", .04, 196); }
  else if (kind === "warning") { tone(659.25, t, 1.1, "triangle", .045); tone(493.88, t + .38, 1.5, "triangle", .045); }
  else return false;
  return true;
}
function hookTakeover(){
  if (!window.EL || !EL.takeover || EL.takeover._x) return false;
  const orig = EL.takeover;
  const wrapped = function(o){ const k = o && !o.sound && stingKind(o); const o2 = k ? Object.assign({}, o, { sound:"none" }) : o;
    const ok = orig(o2); if (ok && k && !sting(k)) {} return ok; };
  wrapped._x = true; EL.takeover = wrapped; return true;
}
window.EL_sting = sting;

/* ---------- boot ---------- */
function css(){
  const s = document.createElement("style"); s.textContent = `
#xAlso{position:absolute;left:72px;top:158px;max-width:1300px;font-size:19px;letter-spacing:.02em;color:var(--dim,#c9d3ea);text-shadow:0 1px 10px rgba(0,0,0,.9);
  opacity:0;transition:opacity 1.2s;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;z-index:6}
#xAlso.on{opacity:1}#xAlso i{font-style:normal;color:var(--glow,#7fb8ff);text-transform:uppercase;letter-spacing:.16em;font-size:15px;margin-right:14px}
#xAlso b{color:var(--ink,#fff);font-weight:600}#xAlso .sep{margin:0 12px;color:var(--faint,#8892a8)}
#xNext{position:absolute;left:72px;top:160px;font-size:17px;letter-spacing:.04em;color:var(--dim,#c9d3ea);text-shadow:0 1px 10px rgba(0,0,0,.9);opacity:0;transition:opacity 1.2s;z-index:6;white-space:nowrap}
#xNext.on{opacity:1}body.xAlsoOn #xNext{opacity:0}
body.xLow #xAlso,body.xLow #xNext{top:auto;bottom:58px;max-width:1270px}
#xPip{position:absolute;right:72px;top:232px;width:360px;border-radius:14px;overflow:hidden;background:rgba(6,10,20,.82);box-shadow:0 8px 40px rgba(0,0,0,.6);
  opacity:0;transition:opacity 1.2s;z-index:5;border-top:2px solid color-mix(in srgb,var(--glow,#7fb8ff) 55%,transparent)}
#xPip.on{opacity:1}#xPip.left{right:auto;left:72px}#xPip img{display:block;width:100%;height:220px;object-fit:cover}#xPip.sq img{height:240px;object-fit:contain;background:#000}
#xPip .cap{padding:8px 12px 10px;font-size:14px;line-height:1.35;color:var(--faint,#9aa4ba)}#xPip .cap b{color:var(--ink,#fff);font-weight:600}
body.portrait #xAlso,body.portrait #xPip,body.takeoverOn #xAlso,body.takeoverOn #xPip,body.clean #xAlso,body.clean #xPip{opacity:0!important}
body.portrait #xNext,body.land #xNext,body.land #xAlso,body.land #xPip{display:none}`;
  document.head.appendChild(s);
}
async function boot(){
  const stage = ($("brand") || {}).parentNode || document.body;
  css();
  const a = document.createElement("div"); a.id = "xAlso"; stage.appendChild(a);
  const p = document.createElement("div"); p.id = "xPip"; stage.appendChild(p);
  const n = document.createElement("div"); n.id = "xNext"; stage.appendChild(n);
  if (HERE === "/iss/") document.body.classList.add("xLow");   // the Space Station page has its own up-next bar under the title
  await loadRot(); setInterval(loadRot, 30 * 60 * 1000);
  // the schedule card joins the station's rotating data panels (engine stations only; Space Station shows the strip and line)
  const addPanel = () => { const cfg = window.EL && EL.cfg; if (!cfg) return false; cfg.panels = cfg.panels || []; if (!cfg.panels.includes(schedulePanel)) cfg.panels.push(schedulePanel);
    if (window.EL_startPanels && !document.body.classList.contains("panels")) setTimeout(window.EL_startPanels, 20000); return true; };
  const tryHook = n => { const a1 = addPanel(), a2 = hookTakeover(); if ((!a1 || !a2) && n > 0) setTimeout(() => tryHook(n - 1), 1000); };
  tryHook(30);
  comingUp(); setInterval(comingUp, 30000);
  setTimeout(alsoLive, 75000); setInterval(alsoLive, 4 * 60 * 1000);
  setTimeout(pip, 150000); setInterval(pip, 6 * 60 * 1000);
}
window.EL_extras = { alsoLive, pip, comingUp, schedulePanel, sting, rotation };
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
