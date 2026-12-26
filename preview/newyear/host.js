/* Tick, the automated host (12/23, Peter: "make a chat host or something"): a clock in a party hat, drawn in the page. His hands show the time in the
   place whose midnight is next. Every line he says is a fixed recording in voice/ (ElevenLabs, a stock voice, not a real presenter), and the words are always shown too, for
   viewers with the sound off. A line is spoken at most once every `cool` minutes; sooner than that it only appears as text. */
"use strict";
window.NYHOST = (() => {
const $ = K.$, A = K.audio, L = {
  hello: [10.1, "Hi, I\u2019m Tick, your New Year host! I\u2019m automated, just like this whole show, so I never need a nap. We\u2019re counting down to midnight in every time zone on Earth."],
  hello2: [10.1, "If you just joined us, welcome! The clock at the bottom shows the very next place to reach 2027. When it hits zero, we celebrate. Then we do it all over again."],
  hello3: [7.4, "Welcome! We\u2019re counting down to 2027, and we practice the ball drop every five minutes. Stick around for the next one!"],
  soon: [3.8, "Ball drop in thirty seconds! Grab your party hat!"], zones: [5, "Find your time zone! That\u2019s exactly how long you\u2019ve got until 2027."],
  secs: [5.6, "That\u2019s every single second left until midnight in New York. And there goes another one!"],
  chat: [8.8, "Say hello in the chat! Type !city and then the name of your city. I\u2019ll find your midnight and put you on the board."],
  poll: [7.2, "Quick chat poll! Where will you be at midnight? Type !A, !B, !C or !D."],
  fireworks: [7.3, "Ooh, I love this part. These are fireworks over the National Mall in Washington, from a recorded Fourth of July show."],
  fireworks2: [3.8, "Fireworks break! No earplugs needed."],
  year1: [5.5, "Let\u2019s rewind. Here\u2019s some of what 2026 looked like, from rockets to lava."],
  year2: [5.6, "More from 2026 now: a volcano, a total solar eclipse, and two big launches."],
  trad1: [3.8, "Every country rings it in a little differently. Let\u2019s spin the globe!"],
  trad2: [5.8, "Time for New Year traditions. Take notes, because one of these involves jumping off the furniture."],
  board1: [4.5, "Here\u2019s the midnight board. Find your city, and you\u2019ll know exactly when to pop the cork."],
  board2: [4.1, "Now boarding: 2027! Check the board for your departure time."],
  quakes: [6.5, "Here\u2019s a different kind of recap. Every earthquake of magnitude five or stronger this year, in about thirty seconds."],
  trivia1: [3.4, "Trivia time! You\u2019ve got about ten seconds. No searching!"], trivia2: [3.4, "Pop quiz! Shout out your answer before the bar runs out."],
  ans1: [1.6, "There it is! Did you get it?"], ans2: [3.8, "And that\u2019s the answer. I knew that one. I looked it up."],
  film1: [6, "From the film vault! Bathing beauties riding the waves for 1938, and some brand new New Year babies."],
  film2: [7, "Times Square, 1945. These crowds were celebrating the end of the war. And wow, what a party."],
  ball: [5.9, "How did a giant glowing ball become New Year\u2019s Eve? Here\u2019s the story, one ball at a time."],
  jan1: [4.8, "January 1 has seen a lot of history. Here are four big moments."],
  practice: [5, "Let\u2019s practice! A ten second countdown. Everybody ready? Here we go!"], practiced: [4, "Nailed it! Now we just need it to be New Year\u2019s Eve."],
  wide: [4.4, "When midnight arrives, the map turns gold, one time zone at a time."],
  final: [4.4, "Here we go! Another midnight is coming up. Get ready to count with me!"],
  hny1: [3.1, "Happy New Year! Welcome to 2027!"], hny2: [4.2, "Happy New Year! Another time zone is in! That calls for fireworks."],
  newyork: [5.6, "This is the big one. Midnight in New York, and across the Eastern time zone. Here comes the ball!"],
  last: [7, "And that\u2019s it! The last time zone on Earth has reached 2027. Happy New Year, everybody, everywhere!"],
  f26: [6.8, "Fun fact! Midnight takes 26 hours to cross every time zone on Earth. That\u2019s one very long party."],
  f1907: [7.9, "The first New Year\u2019s Eve ball in Times Square came down in 1907. It weighed 700 pounds, and had 100 light bulbs."],
  nepal: [7.2, "Nepal runs 5 hours and 45 minutes ahead of universal time. Not five. Not six. Five forty-five."],
  webbox: [4.8, "On the website, you can type any city in the box over here, and I\u2019ll find its midnight."],
  found: [2.2, "Found it! Here\u2019s your midnight."], thanks: [2.2, "Thanks for checking in! You\u2019re on the board."], notfound: [3.4, "Hmm, I couldn\u2019t find that one. Try the nearest big city."],
  go1: [2.6, "Next stop on the map. Let\u2019s go!"], go2: [1.6, "Let\u2019s drop in on another city."], go3: [2.2, "Off we go! Hold on to your party hat."], go4: [2.4, "Where to next? Ah, this one!"], go5: [2.1, "Let\u2019s see what time it is over here."], go6: [.9, "Zooming in!"] };
"Ten Nine Eight Seven Six Five Four Three Two One".split(" ").forEach((w, i) => { L["n" + (10 - i)] = [.7, w + "!"]; });
const last = {}, buf = {}; let cur = null, until = 0, spokeAt = 0, src = null, an = null, amp = 0, mood = "idle", moodTo = 0;
const load = id => buf[id] = buf[id] || fetch(`voice/${id}.mp3?v=1`).then(r => { if (!r.ok) throw new Error("voice " + id); return r.arrayBuffer(); }).then(b => A.ctx.decodeAudioData(b)).catch(e => { delete buf[id]; throw e; });
const busy = () => performance.now() < until;
/* say one line. now: cut off whatever he is saying; cool: minutes before the same line is spoken aloud again; text: other words to show */
function say(id, o){ o = o || {}; const l = L[id], t = performance.now(); if (!l || (busy() && !o.now)) return false; const aloud = A.on && A.ctx && (o.now || t - (last[id] || -1e9) > (o.cool == null ? 12 : o.cool) * 6e4);
  if (src) { try { src.stop(); } catch(e) {} src = null; } cur = { id, aloud, t, text: o.text || l[1] }; until = t + l[0] * 1000 + 250; bubble(cur.text, /^n\d/.test(id));
  if (!aloud) return true; last[id] = t; spokeAt = t; const me = cur;
  load(id).then(b => { if (cur !== me || !A.on || performance.now() - t > 2500) return; if (!an) { an = A.ctx.createAnalyser(); an.fftSize = 512; an.connect(A.out); } src = A.ctx.createBufferSource(); src.buffer = b; const g = A.ctx.createGain(); g.gain.value = 1.15; src.connect(g).connect(an); src.start(); until = performance.now() + b.duration * 1000 + 250; }).catch(e => { console.warn("[newyear]", e.message); });
  return true; }
const pick = (...ids) => ids.sort((a, b) => (last[a] || Math.random() - 2) - (last[b] || Math.random() - 2))[0];   // the one heard longest ago
const intro = { zones: ["zones"], wall: ["zones"], year1: ["year1"], year2: ["year2"], traditions: ["trad1", "trad2"], board: ["board1", "board2"], quakes: ["quakes"], trivia: ["trivia1", "trivia2"], film1: ["film1"], film2: ["film2"], ball: ["ball"], jan1: ["jan1"] };
function segment(id){ const n = window.NY, t = n.now(); if (id === "hero") { if (n.drops(t)) say("hello3", { cool: 8 }); return; } if (id === "fireworks") { if (t < n.C.newyork.at) say(pick("secs", "fireworks2"), { cool: 10 }); return; } if (intro[id]) say(pick(...intro[id])); }
let cityN = 0, wideN = 0;
function city(){ const n = cityN++; if (n % 3 === 1) say(pick("f26", "f1907", "nepal"), { cool: 25 }); else say(pick("go1", "go2", "go3", "go4", "go5", "go6"), { cool: 4 }); }
function wide(){ const n = wideN++, ask = window.NYCHAT && NYCHAT.live; const early = NY.drops(NY.now()); if (n === 0) say(early ? "hello3" : "hello"); else if (n % 4 === 1) say(ask ? "chat" : !K.STREAM ? "webbox" : "wide"); else if (n % 4 === 2) say("wide"); else if (n % 4 === 3) say(ask && !early ? "poll" : early ? "hello3" : "hello2"); else say(early ? "hello" : "hello2"); }
// his words fill the space beside him while he talks; the chat has it the rest of the time
function bubble(t, count){ const b = $("bub"); b.firstElementChild.textContent = t; b.className = count ? "count" : t.length < 46 ? "s" : t.length > 112 ? "l" : ""; void b.offsetWidth; b.classList.add("in"); $("talk").classList.add("saying"); }
function setMood(m, secs){ mood = m; moodTo = performance.now() + secs * 1000; }
function tick(){ if (mood === "party" && performance.now() > moodTo) mood = "idle"; if (busy()) return; if (cur) { cur = null; src = null; $("talk").classList.remove("saying"); } }

/* ---- the drawing: 200 x 200 units, standing at (0,0), feet at y = 96 ---- */
let cv, x, W, H, S, blink = 0, next = 2, look = 0, lookTo = 0, lookAt = 0, conf = []; const spec = new Uint8Array(256);
function size(){ cv = cv || $("tick"); const d = K.STREAM ? 1 : Math.min(devicePixelRatio || 1, 2), r = cv.parentElement.getBoundingClientRect(); W = cv.clientWidth || r.width; H = cv.clientHeight || r.height; cv.width = Math.round(W * d); cv.height = Math.round(H * d); x = cv.getContext("2d"); x.setTransform(d, 0, 0, d, 0, 0); S = Math.min(H / 290, W / 240); }
const line = (w, c, ...p) => { x.lineWidth = w; x.strokeStyle = c; x.beginPath(); x.moveTo(p[0], p[1]); if (p.length === 6) x.quadraticCurveTo(p[2], p[3], p[4], p[5]); else x.lineTo(p[2], p[3]); x.stroke(); };
const disc = (cx, cy, r, c) => { x.fillStyle = c; x.beginPath(); x.arc(cx, cy, r, 0, 6.3); x.fill(); };
let held = 0;
function draw(s, dt){ if (!x || !W) return; if (K.STREAM && mood !== "party" && !busy()) { held += dt; if (held < .078) return; dt = held; } held = 0; const talk = busy() && cur, count = talk && /^n\d/.test(cur.id), party = mood === "party" && performance.now() < moodTo, up = party || count || (talk && /practice|soon|final|newyork/.test(cur.id));
  let v = 0; if (talk) { if (src && an) { an.getByteFrequencyData(spec); let q = 0; for (let i = 2; i < 40; i++) q += spec[i]; v = K.clamp(q / 38 / 120 - .12, 0, 1); } else if (!cur.aloud) v = Math.max(0, Math.sin(s * 13) * Math.sin(s * 4.3 + 1)) * .7; } amp += (v - amp) * Math.min(1, dt * 22);
  x.clearRect(0, 0, W, H); x.save(); const hop = party ? Math.abs(Math.sin(s * 6)) * 14 : count ? Math.max(0, 1 - (performance.now() - cur.t) / 380) * 12 : Math.sin(s * 1.9) * 2, tilt = party ? Math.sin(s * 6) * .07 : talk ? Math.sin(s * 2.6) * .045 : Math.sin(s * 1.1) * .025;
  x.translate(W / 2, H - 14 * S); x.scale(S, S); x.lineCap = "round"; x.lineJoin = "round";
  x.globalAlpha = .35; x.fillStyle = "#000"; x.beginPath(); x.ellipse(0, 3, 62 - hop, 7, 0, 0, 7); x.fill(); x.globalAlpha = 1;
  for (const k of [-1, 1]) { line(9, "#27407f", k * 24, -34 - hop, k * 26, -8 - hop * .4); x.fillStyle = "#ff6f61"; x.beginPath(); x.ellipse(k * 32, -4 - hop * .4, 17, 8, 0, 0, 7); x.fill(); }
  x.translate(0, -104 - hop); x.rotate(tilt);
  // arms and gloves
  const arm = (k, hx, hy) => { line(9, "#27407f", k * 66, 8, k * 92, (hy + 30) / 2, hx, hy); disc(hx, hy, 13, "#fff"); disc(hx - k * 9, hy - 7, 5.5, "#fff"); };
  const wave = Math.sin(s * (party ? 11 : 6)); arm(-1, up ? -96 + wave * 6 : -88 + Math.sin(s * 2.1) * 4, up ? -62 - wave * 6 : 44 + Math.sin(s * 3) * 3); if (up) arm(1, 96 + wave * 6, -62 + wave * 6); else if (talk) arm(1, 96 + Math.sin(s * 5) * 7, -8 + Math.sin(s * 3.7) * 12); else arm(1, 88, 44 + Math.sin(s * 2.4) * 3);
  // clock body
  disc(0, 0, 79, "#b97d12"); disc(0, -1.5, 76, "#ffc94d"); disc(0, 0, 65, "#c88d1d"); disc(0, 0, 62.5, "#fff8e6");
  for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6, q = i % 3 ? 56 : 53; line(i % 3 ? 2.2 : 4.5, "#8a6a2c", Math.sin(a) * 59, -Math.cos(a) * 59, Math.sin(a) * q, -Math.cos(a) * q); }
  // hands: the time in the place that is next
  const n = window.NY, z = n && n.nextZone(n.now()); if (n) { const d = (n.now() + (z ? z.off : -300) * 6e4) / 6e4 % 720, m = d % 60 / 60 * 6.2832, h = d / 720 * 6.2832; line(5, "#c9b98f", 0, 0, Math.sin(h) * 27, -Math.cos(h) * 27); line(3.4, "#c9b98f", 0, 0, Math.sin(m) * 44, -Math.cos(m) * 44); }
  // face
  next -= dt; if (next < 0) { blink = .16; next = 1.6 + Math.random() * 3.4; } blink = Math.max(0, blink - dt); if (s > lookAt) { lookAt = s + 1.4 + Math.random() * 2.6; lookTo = (Math.random() - .5) * 9; if (Math.random() < .4) lookTo = -8; } look += (lookTo - look) * Math.min(1, dt * 7);
  const joy = party || (talk && /hny|last|practiced/.test(cur.id)); for (const k of [-1, 1]) { const ex = k * 22, ey = -13; if (joy) { x.lineWidth = 5.5; x.strokeStyle = "#1b2445"; x.beginPath(); x.arc(ex, ey + 6, 11, Math.PI * 1.12, Math.PI * 1.88); x.stroke(); } else { x.save(); x.translate(ex, ey); x.scale(1, blink ? .1 : 1); x.fillStyle = "#fff"; x.strokeStyle = "#1b2445"; x.lineWidth = 2.6; x.beginPath(); x.ellipse(0, 0, 12.5, 15.5, 0, 0, 7); x.fill(); x.stroke(); disc(look * .55, 1, 7, "#1b2445"); disc(look * .55 + 2.4, -2.2, 2.4, "#fff"); x.restore(); }
    line(3.8, "#7a4d0c", ex - 9, ey - 22 - amp * 5 + (k < 0 ? 0 : -1), ex, ey - 26 - amp * 6, ex + 9, ey - 22 - amp * 5); x.globalAlpha = .5; disc(k * 41, 13, 8.5, "#ff9a8f"); x.globalAlpha = 1; }
  disc(0, 5, 6.5, "#ff6f61"); const op = Math.max(amp, party ? .55 : 0); if (op > .06) { x.fillStyle = "#7c1f2c"; x.beginPath(); x.ellipse(0, 28, 16 - op * 3, 3 + op * 14, 0, 0, 7); x.fill(); x.save(); x.clip(); disc(0, 34 + op * 9, 10, "#ff7d7d"); x.restore(); } else { x.lineWidth = 4.6; x.strokeStyle = "#7c1f2c"; x.beginPath(); x.arc(0, 15, 20, .55, Math.PI - .55); x.stroke(); }
  // party hat
  x.save(); x.translate(10, -70); x.rotate(.13 + tilt * .8); x.beginPath(); x.moveTo(-30, 4); x.lineTo(0, -58); x.lineTo(30, 4); x.quadraticCurveTo(0, 14, -30, 4); x.closePath(); x.fillStyle = "#4361d8"; x.fill(); x.clip(); for (let i = 0; i < 5; i++) line(8, i % 2 ? "#ff6f61" : "#ffc94d", -44, 4 - i * 19, 44, -18 - i * 19); x.restore();
  x.save(); x.translate(10, -70); x.rotate(.13 + tilt * .8); for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283 + s * (party ? 4 : .6); line(4, i % 2 ? "#fff" : "#ffc94d", 0, -58, Math.cos(a) * 11, -58 + Math.sin(a) * 11); } x.restore(); x.restore();
  if (party && conf.length < 70) for (let i = 0; i < 3; i++) conf.push({ x: Math.random() * W, y: -8, v: 60 + Math.random() * 90, p: Math.random() * 6, c: ["#ffc94d", "#ff6f61", "#7fb2ff", "#fff", "#8df0c0"][i + Math.floor(Math.random() * 3)] });
  conf = conf.filter(p => { p.y += p.v * dt; p.p += dt * 7; x.fillStyle = p.c; x.fillRect(p.x + Math.sin(p.p * .6) * 9, p.y, 7, 7 * Math.abs(Math.sin(p.p)) + 1); return p.y < H; }); }
return { L, say, pick, segment, city, wide, tick, draw, size, setMood, busy, get speaking(){ return busy() && cur && cur.aloud && A.on; }, get quietFor(){ return performance.now() - spokeAt; } };
})();
