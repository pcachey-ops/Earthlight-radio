"use strict";
/* Earthlight Christmas preview (12/17): more flash and fun. Peter: "Needs more content. Needs more flash and fun. Add Xmas trivia."
   Adds two full-screen views and a trivia card to /christmas/ (classic script: reads the page's Z(), offsetMin, midnight, fmtOff, place).
   - countdownView: a big live countdown to midnight on December 25 in New York, a drawn tree with twinkling lights, string lights, snow.
   - triviaView: a Christmas trivia question with four answers and a timer, then the answer with its source.
   - triviaCard: the same questions as a side card; the answer appears after 12 seconds.
   Every answer is a documented fact with its source on screen (Peter's rule: only factually verifiable words). */
const XQ = [ // question, [answers], index of the right one, fact shown with the answer, source
  ["Which country sends London a Christmas tree for Trafalgar Square every year?", ["Sweden", "Norway", "Denmark", "Finland"], 1, "Oslo has given the tree every year since 1947, a thank-you for Britain's help in the Second World War.", "Westminster City Council"],
  ["What was the first song played in space?", ["Silent Night", "Deck the Halls", "Jingle Bells", "Joy to the World"], 2, "On December 16, 1965, the Gemini 6 crew played \"Jingle Bells\" on a harmonica and small bells.", "Smithsonian National Air and Space Museum"],
  ["In which country was \"Silent Night\" first sung?", ["Germany", "Switzerland", "Austria", "Italy"], 2, "It was first performed on December 24, 1818, in Oberndorf, Austria. Words by Joseph Mohr, music by Franz Xaver Gruber.", "Silent Night Society"],
  ["In what year was the first commercial Christmas card sold?", ["1801", "1843", "1880", "1910"], 1, "Henry Cole commissioned it in London in 1843. The same year Dickens published A Christmas Carol.", "Victoria and Albert Museum"],
  ["Which Apollo crew orbited the Moon on Christmas Eve 1968?", ["Apollo 7", "Apollo 8", "Apollo 11", "Apollo 13"], 1, "Apollo 8 were the first people to orbit the Moon, and broadcast to Earth from lunar orbit on Christmas Eve.", "NASA"],
  ["Which president lit the first National Christmas Tree?", ["Theodore Roosevelt", "Woodrow Wilson", "Calvin Coolidge", "Franklin D. Roosevelt"], 2, "Calvin Coolidge lit it on the Ellipse in Washington, D.C., in 1923.", "National Park Service, President's Park"],
  ["The poinsettia is named after Joel Roberts Poinsett. Who was he?", ["A botanist in Brazil", "The first U.S. minister to Mexico", "A New York florist", "A Spanish explorer"], 1, "Poinsett was the first U.S. minister to Mexico and brought the plant to the United States in the 1820s.", "U.S. Department of Agriculture"],
  ["Which ballet with music by Tchaikovsky premiered in 1892?", ["Swan Lake", "The Nutcracker", "Giselle", "Sleeping Beauty"], 1, "The Nutcracker premiered at the Mariinsky Theatre in St. Petersburg in December 1892.", "Mariinsky Theatre"],
  ["In what year did Christmas become a U.S. federal holiday?", ["1776", "1836", "1870", "1915"], 2, "President Ulysses S. Grant signed the law in 1870.", "Library of Congress"],
  ["Which place is among the first on Earth to reach Christmas Day?", ["Tokyo", "Sydney", "Kiritimati, Kiribati", "Honolulu"], 2, "Kiritimati uses UTC+14, the earliest time zone. James Cook named it Christmas Island after landing there on Christmas Eve 1777.", "IANA time zone database · Britannica"],
  ["Who first showed electric Christmas tree lights, in 1882?", ["Thomas Edison", "Edward H. Johnson", "Nikola Tesla", "Alexander Graham Bell"], 1, "Edward H. Johnson, Edison's associate, lit a tree in New York with 80 red, white and blue electric bulbs.", "Smithsonian Magazine"],
  ["\"A Visit from St. Nicholas\" (\"'Twas the Night Before Christmas\") was first published in which year?", ["1823", "1850", "1871", "1902"], 0, "It appeared, unsigned, in the Troy Sentinel in New York on December 23, 1823.", "Library of Congress"],
  ["The tune of \"Deck the Halls\" comes from which country?", ["Scotland", "Ireland", "Wales", "England"], 2, "The melody is the Welsh New Year's tune \"Nos Galan\".", "Britannica"],
  ["How does NOAA define a white Christmas?", ["Any snow falling on Dec 25", "At least 1 inch of snow on the ground", "Snow on Christmas Eve", "A low below 32°F"], 1, "At least 1 inch of snow on the ground on the morning of December 25.", "NOAA National Centers for Environmental Information"],
  ["Which German city's Christmas market, the Striezelmarkt, dates back to 1434?", ["Nuremberg", "Dresden", "Cologne", "Munich"], 1, "The Striezelmarkt in Dresden is one of the oldest Christmas markets on record.", "City of Dresden"],
  ["Who wrote the words of \"Joy to the World\"?", ["Charles Wesley", "Isaac Watts", "John Newton", "Martin Luther"], 1, "Isaac Watts published them in 1719 in The Psalms of David Imitated.", "Library of Congress"],
  ["In 1955 a misprinted ad sent children's calls for Santa to which military command?", ["NASA", "CONAD, NORAD's predecessor", "The Pentagon", "The U.S. Coast Guard"], 1, "The colonel on duty had his staff give the children Santa's position, and the tradition carried on at NORAD.", "NORAD"],
  ["When did the Rockefeller Center Christmas tree tradition begin?", ["1931", "1948", "1962", "1977"], 0, "Construction workers put up the first tree in 1931. The first official lighting was in 1933.", "Rockefeller Center"]
];
const XQS = { i: Math.floor(Math.random() * XQ.length), card: Math.floor(Math.random() * XQ.length) };
const XF = "-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif";
const BULB = ["#ff4d4d", "#ffd23f", "#3fd16b", "#4da6ff", "#ff8a3d", "#ff6ec7"];
const XFLAKES = Array.from({ length: 140 }, () => ({ x: Math.random(), y: Math.random(), z: .3 + Math.random() * .7 }));
function xSnow(g, W, H, t){ for (const f of XFLAKES) { const y = ((f.y + t * .025 * f.z) % 1) * H, x = (f.x + Math.sin(t * .4 + f.y * 9) * .01) * W;
  g.fillStyle = `rgba(255,255,255,${.25 + .45 * f.z})`; g.beginPath(); g.arc(x, y, 1.2 + 2.2 * f.z, 0, 7); g.fill(); } }
function xLights(g, x0, x1, y, sag, n, t){ // a string of lights hanging between two points
  g.strokeStyle = "rgba(40,60,40,.9)"; g.lineWidth = 2; g.beginPath();
  for (let i = 0; i <= 40; i++) { const u = i / 40, x = x0 + (x1 - x0) * u, yy = y + sag * 4 * u * (1 - u); i ? g.lineTo(x, yy) : g.moveTo(x, yy); } g.stroke();
  for (let i = 0; i < n; i++) { const u = (i + .5) / n, x = x0 + (x1 - x0) * u, yy = y + sag * 4 * u * (1 - u) + 9, c = BULB[i % BULB.length];
    const on = .55 + .45 * Math.sin(t * 2.2 + i * 1.7) > .5;
    if (on) { const gl = g.createRadialGradient(x, yy, 0, x, yy, 26); gl.addColorStop(0, c + "aa"); gl.addColorStop(1, c + "00"); g.fillStyle = gl; g.beginPath(); g.arc(x, yy, 26, 0, 7); g.fill(); }
    g.fillStyle = on ? c : c + "66"; g.beginPath(); g.ellipse(x, yy, 6, 9, 0, 0, 7); g.fill(); } }
function xTree(g, cx, top, h, t){
  const w = h * .62; g.fillStyle = "#5a3a22"; g.fillRect(cx - h * .045, top + h * .92, h * .09, h * .1);
  for (let k = 0; k < 4; k++) { const y0 = top + h * (.06 + k * .2), y1 = top + h * (.36 + k * .19), hw = w * (.22 + k * .1);
    const gr = g.createLinearGradient(0, y0, 0, y1); gr.addColorStop(0, "#1f7a3c"); gr.addColorStop(1, "#0d4a24"); g.fillStyle = gr;
    g.beginPath(); g.moveTo(cx, y0); g.lineTo(cx + hw, y1); g.lineTo(cx - hw, y1); g.closePath(); g.fill(); }
  // tinsel garlands and bulbs
  for (let k = 0; k < 5; k++) { const y = top + h * (.24 + k * .15), hw = w * (.12 + k * .085);
    g.strokeStyle = "rgba(255,220,120,.55)"; g.lineWidth = 2.5; g.beginPath(); g.moveTo(cx - hw, y - 10); g.quadraticCurveTo(cx, y + 18, cx + hw, y - 4); g.stroke();
    for (let j = 0; j < 5 + k; j++) { const u = (j + .5) / (5 + k), x = cx - hw + 2 * hw * u, yy = y - 10 + 14 * u + 14 * 4 * u * (1 - u) * .5, c = BULB[(j + k) % BULB.length];
      const a = .5 + .5 * Math.sin(t * 3 + j * 2.1 + k); const gl = g.createRadialGradient(x, yy, 0, x, yy, 18); gl.addColorStop(0, c + "cc"); gl.addColorStop(1, c + "00");
      g.globalAlpha = .4 + .6 * a; g.fillStyle = gl; g.beginPath(); g.arc(x, yy, 18, 0, 7); g.fill(); g.fillStyle = c; g.beginPath(); g.arc(x, yy, 5.5, 0, 7); g.fill(); g.globalAlpha = 1; } }
  // star
  const sx = cx, sy = top + h * .04, r = h * .06, pulse = 1 + .12 * Math.sin(t * 2.5);
  const gl = g.createRadialGradient(sx, sy, 0, sx, sy, r * 3 * pulse); gl.addColorStop(0, "rgba(255,230,140,.9)"); gl.addColorStop(1, "rgba(255,230,140,0)"); g.fillStyle = gl; g.beginPath(); g.arc(sx, sy, r * 3 * pulse, 0, 7); g.fill();
  g.fillStyle = "#ffe27a"; g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * .45 : r; g.lineTo(sx + rr * Math.cos(a), sy + rr * Math.sin(a)); } g.closePath(); g.fill(); }
function xBack(g, W, H, a, b){ const gr = g.createRadialGradient(W * .35, H * .55, 50, W * .35, H * .55, W * .8); gr.addColorStop(0, a); gr.addColorStop(1, b); g.fillStyle = gr; g.fillRect(0, 0, W, H); }
function xText(g, s, x, y, size, color, weight, align){ g.font = `${weight || 600} ${size}px ${XF}`; g.fillStyle = color; g.textAlign = align || "left"; g.fillText(s, x, y); g.textAlign = "left"; }
function xWrap(g, s, x, y, maxW, lh, size, color, weight){ g.font = `${weight || 400} ${size}px ${XF}`; g.fillStyle = color; let line = "", yy = y;
  for (const w of s.split(" ")) { const tr = line ? line + " " + w : w; if (g.measureText(tr).width > maxW && line) { g.fillText(line, x, yy); line = w; yy += lh; } else line = tr; }
  if (line) g.fillText(line, x, yy); return yy; }
const NY = "America/New_York";
let XON = 0; const xOn = () => { XON = Date.now(); document.body.classList.add("xshow"); };
setInterval(() => { if (Date.now() - XON > 1500) document.body.classList.remove("xshow"); }, 500);
const countdownView = { secs: 40, credit: "Countdown computed in this page from time zones · tree drawn in this page", label: "Countdown to Christmas",
  draw(g, W, H, t){ const now = Date.now(), m = offsetMin(NY, now), at = midnight(m, 25), first = Z()[0];
    if (now > midnight(m, 26)) return false;
    xOn(); xBack(g, W, H, "#123a26", "#04100a"); xSnow(g, W, H, t);
    xLights(g, -20, W * .66, 215, 46, 22, t);
    xTree(g, W * .53, 300, 600, t);
    const L = 90;
    if (now < at) { const d = at - now, D = Math.floor(d / 864e5), Hh = Math.floor(d / 36e5) % 24, Mm = Math.floor(d / 6e4) % 60, S = Math.floor(d / 1e3) % 60;
      xText(g, "CHRISTMAS DAY IN NEW YORK IN", L, 330, 30, "#ffe6a8", 700);
      [[D, "DAYS"], [Hh, "HOURS"], [Mm, "MINUTES"], [S, "SECONDS"]].forEach(([v, k], i) => { const x = L + i * 200;
        g.fillStyle = "rgba(0,0,0,.35)"; g.beginPath(); g.roundRect(x, 360, 180, 190, 18); g.fill(); g.strokeStyle = BULB[i] + "aa"; g.lineWidth = 3; g.stroke();
        xText(g, String(v).padStart(2, "0"), x + 90, 495, 120, "#ffffff", 800, "center"); xText(g, k, x + 90, 535, 20, "#ffe6a8", 700, "center"); });
      xText(g, `Midnight, December 25 · ${new Date(at - 1).toLocaleDateString("en-US", { weekday: "long", timeZone: NY })} night into ${new Date(at + 1).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: NY })}`, L, 610, 26, "rgba(238,243,255,.9)", 500);
      if (now < first.xmas) xText(g, `First to reach Christmas Day: ${place(first.cities[0])} (${fmtOff(first.m)}) ${EL.untilText(first.xmas - now)}`, L, 660, 26, "rgba(238,243,255,.9)", 500);
      else { const s = status(now); xText(g, `It is already Christmas Day in ${s.done.length} of ${Z().length} time zones`, L, 660, 28, "#ffd23f", 700); }
    } else { const s = status(now);
      xText(g, "MERRY CHRISTMAS", L, 430, 110, "#ffd23f", 800);
      xText(g, `It is Christmas Day in ${s.done.length} of ${Z().length} time zones`, L, 500, 34, "#ffffff", 600);
      if (s.next[0]) xText(g, `Next: ${fmtOff(s.next[0].m)} ${EL.untilText(s.next[0].xmas - now)}, including ${place(s.next[0].cities[0])}`, L, 550, 26, "rgba(238,243,255,.9)", 500); }
    EL.mapTitle(g, W, H, "Countdown to Christmas", "Computed in this page from the time zone database · the tree and lights are drawn for fun"); } };
const TQ = 15;   // seconds before the answer shows
const triviaView = { secs: 26, credit: "Trivia: each answer's source is on screen", label: "Christmas trivia",
  draw(g, W, H, t){ if (this._t == null || t < this._t) XQS.i = (XQS.i + 1) % XQ.length; this._t = t;
    const [q, opts, ok, fact, src] = XQ[XQS.i], rev = t >= TQ, L = 90, MW = 1100;
    xOn(); xBack(g, W, H, "#4a0f14", "#12060a"); xSnow(g, W, H, t); xLights(g, -20, W * .66, 215, 40, 20, t);
    xText(g, "CHRISTMAS TRIVIA", L, 310, 30, "#ffd23f", 800);
    let y = xWrap(g, q, L, 375, MW, 54, 46, "#ffffff", 700) + 40;
    opts.forEach((o, i) => { const x = L + (i % 2) * 560, yy = y + Math.floor(i / 2) * 104, good = rev && i === ok, bad = rev && i !== ok;
      g.fillStyle = good ? "rgba(63,209,107,.9)" : bad ? "rgba(255,255,255,.06)" : "rgba(255,255,255,.12)"; g.beginPath(); g.roundRect(x, yy, 530, 84, 16); g.fill();
      g.strokeStyle = good ? "#b9ffcf" : "rgba(255,230,168,.35)"; g.lineWidth = 2; g.stroke();
      xText(g, "ABCD"[i], x + 26, yy + 55, 32, good ? "#05300f" : "#ffd23f", 800);
      g.save(); g.beginPath(); g.rect(x + 66, yy, 450, 84); g.clip(); xText(g, o, x + 66, yy + 54, o.length > 26 ? 24 : 30, good ? "#05300f" : bad ? "rgba(255,255,255,.45)" : "#ffffff", 600); g.restore(); });
    y += 230;
    if (!rev) { const left = Math.ceil(TQ - t), cx = L + 40, cy = y + 30;
      g.strokeStyle = "rgba(255,255,255,.15)"; g.lineWidth = 8; g.beginPath(); g.arc(cx, cy, 34, 0, 7); g.stroke();
      g.strokeStyle = "#ffd23f"; g.beginPath(); g.arc(cx, cy, 34, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * (1 - t / TQ)); g.stroke();
      xText(g, String(left), cx, cy + 13, 36, "#ffffff", 800, "center"); xText(g, "Answer in a few seconds", cx + 60, cy + 10, 26, "rgba(238,243,255,.8)", 500); }
    else { xText(g, `Answer: ${opts[ok]}`, L, y + 20, 34, "#7dffa6", 800); xWrap(g, fact, L, y + 66, MW, 38, 28, "rgba(238,243,255,.92)", 400); }
    EL.mapTitle(g, W, H, "Christmas trivia", rev ? `Source: ${src}` : "Play along · the answer appears with its source"); } };
async function triviaCard(){ XQS.card = (XQS.card + 7) % XQ.length; const [q, opts, ok, fact, src] = XQ[XQS.card];
  return `<small class="k">Christmas trivia</small><h3>${EL.esc(q)}</h3><table>${opts.map((o, i) => `<tr><td><b>${"ABCD"[i]}</b> ${EL.esc(o)}</td></tr>`).join("")}</table>` +
    `<p class="xans"><b>Answer: ${"ABCD"[ok]}, ${EL.esc(opts[ok])}.</b> ${EL.esc(fact)}</p><div class="src">Source: ${EL.esc(src)}</div>`; }
