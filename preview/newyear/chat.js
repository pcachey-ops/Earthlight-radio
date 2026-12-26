/* The chat panel (12/23, Peter: "Add a chat element"). It understands a few commands and shows only what they mean, so nothing a viewer writes
   is ever printed on the stream except a city from the GeoNames list and a cleaned-up name:
     !city Paris   finds that city's midnight, puts it on the board and flies the map there      !A !B !C !D   votes in the poll
   YouTube chat is read when the server passes ?yt=VIDEO&key=API_KEY (earthlight-content chat-key; each read costs 5 of the key's 10,000 daily units, so every 90 s).
   On the website the box under it does the same for the person typing. ?chat=demo fills the panel with made-up names, says so, and never works in ?stream.
   A stream with no chat reader shows facts and what is next here, and nothing asks viewers to type. */
"use strict";
window.NYCHAT = (() => {
const $ = K.$, esc = K.esc, Q = K.Q, D = NYDATA, live = !!(Q.get("yt") && Q.get("key")), demo = Q.get("chat") === "demo" && !K.STREAM, reading = live || demo;
const POLL = { q: "Where will you be at midnight?", a: ["At a party", "Home on the couch", "Already asleep", "At work"], votes: new Map() };
const pins = [], queue = [], seen = new Map(); let idx = null, loading = null;
const norm = s => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim();
const region = (() => { try { return new Intl.DisplayNames(["en"], { type: "region" }); } catch(e) { return null; } })(), where = r => r.cc === "US" ? r.a1 : region ? region.of(r.cc) : r.cc;
const load = () => loading = loading || new Promise((ok, no) => { const s = document.createElement("script"); s.src = "../../engine/cities.js?v=66"; s.onerror = () => { loading = null; no(new Error("cities")); };
  s.onload = () => { idx = { map: new Map(), rows: [] }; for (const l of EL_CITIES.rows.split("\n")) { const [nm, cc, a1, la, lo] = l.split("|"), [name, asc] = nm.split("~"), r = { name, cc, a1, lat: +la, lon: +lo, keys: [...new Set([norm(name), norm(asc || name)])] }; idx.rows.push(r); for (const k of r.keys) { if (!idx.map.has(k)) idx.map.set(k, []); idx.map.get(k).push(r); } } ok(); }; document.head.appendChild(s); });
const ALIAS = { nyc: "new york city", "new york": "new york city", la: "los angeles", vegas: "las vegas", "st johns": "st john s", "washington dc": "washington", rio: "rio de janeiro" };
async function find(q){ await load(); const [p, hint] = q.split(/\s*,\s*/); let k = norm(p); let l = idx.map.get(k) || idx.map.get(ALIAS[k]); if (ALIAS[k] && idx.map.get(ALIAS[k])) l = idx.map.get(ALIAS[k]); if (!l) return null; if (!hint) return l[0]; const h = norm(hint); return l.find(r => [norm(r.a1), norm(r.cc), norm(where(r) || "")].includes(h)) || l[0]; }
function place(r){ const off = NY.zoneAt(r.lat, r.lon); if (off == null) return null; const known = Object.values(NY.C).find(c => c.off === off && Math.abs(c.lat - r.lat) < .3 && Math.abs(c.lon - r.lon) < .3); return known || { id: "user", name: r.name.replace(/ City$/, m => r.name === "New York City" ? "" : m), country: where(r), lat: r.lat, lon: r.lon, off, at: D.T0 - off * 6e4, greet: "" }; }
const BAD = /fuc|shit|cunt|nig|fag|rape|hitl|nazi|porn|sex|dick|cock|puss|whor|slut|bitch|kill|penis|vagin|anal|cum|tits|kkk|jew|isis/i;
const clean = n => { const s = String(n || "").replace(/^@/, "").replace(/[-_.]?[a-z0-9]{2,4}$/i, m => /\d/.test(m) ? "" : m).replace(/[^\p{L}\p{N} ]/gu, " ").trim().slice(0, 14).trim(); return !s || BAD.test(s) || BAD.test(s.replace(/\W|\d/g, "")) ? "A viewer" : s; };
/* one message in; returns what was understood */
async function handle(user, text, own){ const t = String(text).trim().slice(0, 80); let m;
  if ((m = t.match(/^!?([a-d])$/i)) && (own || t[0] === "!")) { POLL.votes.set(user, m[1].toUpperCase().charCodeAt(0) - 65); paint("vote"); return "vote"; }
  m = t.match(/^!(?:city|here|hello|hi)\s+(.{2,60})$/i) || (own && t.match(/^([^!].{1,60})$/)); if (!m) return null; let r = null; try { r = await find(m[1]); } catch(e) { return null; } const p = r && place(r); if (!p) { if (own) NYHOST.say("notfound", { now: true }); return "unknown"; }
  const name = own ? "You" : clean(user), i = pins.findIndex(q => q.user === user); if (i >= 0) pins.splice(i, 1); pins.unshift({ user, name, p }); if (pins.length > 60) pins.pop(); paint("pin");
  if (own) { NY.visit(p, name, true); NYHOST.say("found", { now: true }); } else if (!(seen.get(user) > Date.now() - 6e5)) { seen.set(user, Date.now()); if (queue.length < 6) queue.push({ p, name }); } return "city"; }
const nextVisit = () => queue.shift();

/* ---- the panel: one big message at a time, in the space beside Tick while he is quiet ---- */
let face = -1, faceAt = 0, fi = Math.floor(Math.random() * 9), pi = 0; const short = p => p.name.split(",")[0], when = p => NY.now() >= p.at ? "It is already 2027 there" : `2027 gets there ${NY.ET(p.at, { weekday: "short" })} ET`;
const say = (h, p, small) => `<div class="fx"><h4>${h}</h4><p class="${p.replace(/<[^>]*>/g, "").length > 74 ? "xs" : p.length > 46 ? "sm" : ""}">${p}</p>${small ? `<small>${small}</small>` : ""}</div>`;
const FACES = {
  how: () => live || demo ? say(demo ? "Chat preview, made-up names" : "Live chat", "Type <b>!city</b> and your city. I\u2019ll find your midnight") : !K.STREAM ? say("Find your midnight", "Type your city in the box below") : "",
  pin: () => { if (!pins.length) return ""; const q = pins[pi++ % Math.min(6, pins.length)]; return say(`${esc(q.name)} checked in`, `<b>${esc(short(q.p))}</b><br>${when(q.p)}`); },
  poll: () => { if (!reading) return ""; const c = [0, 0, 0, 0]; POLL.votes.forEach(v => c[v]++); const n = POLL.votes.size; return `<div class="fx"><h4>At midnight, I\u2019ll be\u2026 vote in chat</h4><ol>${POLL.a.map((a, i) => `<li style="--p:${n ? c[i] / n : 0}"><b>!${"ABCD"[i]}</b>${a}<em>${n ? Math.round(c[i] / n * 100) + "%" : ""}</em></li>`).join("")}</ol></div>`; },
  // before the day: how long until 2027 in one more place
  mine: () => { const t = NY.now(), c = NY.C[MINE[mi++ % MINE.length]]; return t < c.at ? say("2027 begins in", `${D.FLAG[c.id] ? `<img class="fl" src="flags/${D.FLAG[c.id]}.svg" alt="">` : ""}<b>${esc(short(c))}</b><br>in ${NY.left(c.at - t)}`) : say("Already 2027 in", `<b>${esc(short(c))}</b>`); },
  soon: () => { const t = NY.now(); if (NY.drops(t)) return ""; const z = NY.Z.filter(z => z.at > t)[1]; return z ? say(`After ${esc(short(NY.nextZone(t).cities[0]))}`, `<b>${esc(short(z.cities[0]))}</b><br>${NY.ET(z.at, { weekday: "short" })} ET`) : ""; },
  fact: () => { const k = fi++, ev = Object.entries(D.EVENTS), t = NY.now(); if (k % 2) { const [id, e] = ev[(k >> 1) % ev.length], c = NY.C[id]; if (t < c.at) return say(`${esc(c.name)}, December 31`, esc(e[0]), esc(e[1])); } const f = D.FACTS[(k >> 1) % D.FACTS.length]; return say("Did you know?", esc(f[0]), esc(f[1])); } };
const TURN = ["mine", "how", "pin", "mine", "fact", "mine", "poll", "pin", "soon", "mine", "fact"], MINE = ["chicago", "losangeles", "london", "delhi", "denver", "toronto", "manila", "mexicocity", "sydney", "houston", "paris", "lagos"]; let mi = 0;
/* fresh: somebody just wrote. Their city shows at once; a new vote only redraws the poll if it is up */
function paint(fresh){ if (!window.NY) return; const box = $("chat"), t = Date.now(); if (NYHOST.busy() && !fresh) { faceAt = Math.max(faceAt, t - 6500); return; }
  if (fresh === "pin") { pi = 0; box.innerHTML = FACES.pin(); face = TURN.indexOf("pin"); faceAt = t; return; }
  if (fresh === "vote") { if (TURN[face] === "poll") box.innerHTML = FACES.poll().replace(' class="fx"', ""); return; }
  if (t - faceAt < 8500) return; for (let i = 0; i < TURN.length; i++) { face = (face + 1) % TURN.length; const h = FACES[TURN[face]](); if (h) { box.innerHTML = h; break; } } faceAt = t; }

/* ---- where messages come from ---- */
if (live) { const vid = Q.get("yt"), key = Q.get("key"), EV = Math.max(45, +Q.get("chatEvery") || 90) * 1000, G = "https://www.googleapis.com/youtube/v3/"; let id = null, page = null, first = true;
  const go = async () => { let w = EV; try { if (!id) { const j = await K.json(`${G}videos?part=liveStreamingDetails&id=${encodeURIComponent(vid)}&key=${encodeURIComponent(key)}`); id = (((j.items || [])[0] || {}).liveStreamingDetails || {}).activeLiveChatId || null; page = null; }
      if (id) { const j = await K.json(`${G}liveChat/messages?liveChatId=${encodeURIComponent(id)}&part=snippet,authorDetails&maxResults=200&key=${encodeURIComponent(key)}${page ? "&pageToken=" + encodeURIComponent(page) : ""}`); page = j.nextPageToken; let l = (j.items || []).filter(m => m.snippet && m.snippet.type === "textMessageEvent"); if (first) l = l.slice(-20); first = false; l.forEach((m, i) => setTimeout(() => handle(m.authorDetails.displayName, m.snippet.displayMessage || ""), i * Math.min(3000, w / l.length))); } else w = 120e3; } catch(e) { id = null; w = 120e3; } setTimeout(go, w); }; setTimeout(go, 6000); }
if (demo) { const N = ["Maya", "Leo", "Aiko", "Sam", "Priya", "Jonas", "Ana", "Kofi", "Rosa", "Finn"], T = ["!city Paris", "!b", "!city Osaka", "!a", "!city Reykjavik", "!c", "!city Nairobi", "!a", "!city Austin, TX", "!b", "!city Lisbon", "!a", "!city Detroit", "!d", "!city Buenos Aires", "!b"]; let i = 0; const go = () => { handle(N[(i * 7 + (i >> 3)) % N.length] , T[i % T.length]); i++; setTimeout(go, i < 6 ? 1500 : 7000 + Math.random() * 6000); }; setTimeout(go, 3500); }
if (!K.STREAM) { const f = $("find"), q = $("q"), hits = $("hits"); q.onfocus = () => load().catch(() => {});
  const send = v => { hits.innerHTML = ""; q.value = ""; q.blur(); handle("you", v, true); };
  f.onsubmit = e => { e.preventDefault(); if (q.value.trim()) send(q.value.trim()); };
  q.oninput = async () => { const v = norm(q.value.replace(/^!city\s*/i, "")); hits.innerHTML = ""; if (v.length < 2) return; await load(); const l = idx.rows.filter(r => r.keys.some(k => k.startsWith(v))).slice(0, 4); if (norm(q.value.replace(/^!city\s*/i, "")) !== v) return; hits.innerHTML = ""; l.forEach(r => { const b = document.createElement("button"); b.type = "button"; b.textContent = `${r.name}, ${where(r)}`; b.onclick = () => send(`${r.name}, ${r.cc === "US" ? r.a1 : r.cc}`); hits.appendChild(b); }); }; }
return { live: reading, handle, pins, paint, nextVisit, find };
})();
