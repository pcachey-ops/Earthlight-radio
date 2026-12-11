const { chromium } = require('playwright'); const fs = require('fs');
const R = process.argv[2]; const S = JSON.parse(fs.readFileSync('tools/seo/stations.json'));
const src = fs.readFileSync(R + '/engine/stations.js', 'utf8');
const col = {}, short = {}; for (const m of src.matchAll(/id:"(\w+)".*?src:"([^"]+)", c:\["(#\w+)","(#\w+)"\]/g)) { col[m[1]] = [m[3], m[4]]; short[m[1]] = m[2]; }
const svg = fs.readFileSync(R + '/favicon.svg', 'utf8');
const e = s => s.replace(/[&<>]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;'})[c]);
function card(name, line, srcs, c, id) {
  const ic = id && fs.existsSync(`${R}/brand/icons/png/${id}-512.png`) ? 'data:image/png;base64,' + fs.readFileSync(`${R}/brand/icons/png/${id}-512.png`).toString('base64') : '';
  return `<html><body style="margin:0;width:1200px;height:630px;overflow:hidden;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;color:#eef3ff;
  background:radial-gradient(ellipse at 80% 30%,${c[0]}55 0%,transparent 55%),radial-gradient(ellipse at 50% -10%,#14305a 0%,#070b16 55%,#05070d 100%)">
  <canvas id=s width=1200 height=630 style="position:absolute;inset:0"></canvas>
  ${ic ? `<img src="${ic}" style="position:absolute;right:90px;top:120px;width:300px;height:300px;border-radius:50%;box-shadow:0 0 120px ${c[0]}88">` : `<div style="position:absolute;right:90px;top:120px;width:300px;height:300px;border-radius:50%;background:radial-gradient(circle at 35% 35%,${c[0]},${c[1]});box-shadow:0 0 120px ${c[0]}88"></div>`}
  <div style="position:absolute;left:80px;top:70px;display:flex;align-items:center;gap:18px;font-size:30px;letter-spacing:.3em;font-weight:300">
   <span style="width:44px;height:44px;border-radius:50%;background:radial-gradient(circle at 50% 120%,#3d7bd9 0 55%,transparent 56%),radial-gradient(circle at 50% 30%,#ffd9a0,#5a3a14 70%)"></span>EARTHLIGHT <b style="font-weight:700">RADIO</b></div>
  <div style="position:absolute;left:80px;top:190px;width:640px">
   <div style="font-size:${name.length>12?72:96}px;font-weight:700;line-height:1.05">${e(name)}</div>
   <div style="font-size:34px;line-height:1.3;color:#c9d4ec;margin-top:26px">${e(line)}</div>
  </div>
  <div style="position:absolute;left:80px;bottom:60px;right:80px;display:flex;justify-content:space-between;font-size:24px;color:#8f9bb8">
   <span>${e(srcs)}</span><span style="color:#eef3ff">earthlightradio.com</span></div>
  <script>const g=s.getContext('2d');let x=7;const r=()=>(x=(x*16807)%2147483647)/2147483647;for(let i=0;i<260;i++){g.fillStyle='rgba(255,255,255,'+(r()*.6+.1)+')';g.beginPath();g.arc(r()*1200,r()*630,r()*1.4+.2,0,7);g.fill()}</script></body></html>`;
}
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1200, height: 630 } });
  for (const s of S) {
    const srcs = short[s.id] || s.sources.map(x => x[0]).slice(0, 2).join(' · ');
    await p.setContent(card(s.name, s.short, srcs, col[s.id] || ['#3d7bd9', '#0a1a36'], s.id));
    await p.screenshot({ path: `${R}/og/${s.id}.jpg`, type: "jpeg", quality: 86 });
  }
  await p.setContent(card('Live Earth and space stations', 'Footage, live data and ambient music, around the clock', 'NASA · NOAA · NPS · USGS · Wikimedia Commons', ['#3d7bd9', '#0a1a36']));
  await p.screenshot({ path: `${R}/og/home.jpg`, type: "jpeg", quality: 86 });
  for (const [n, sz, pad, bg] of [['favicon-48', 48, 0, 'transparent'], ['icons/icon-192', 192, 0, 'transparent'], ['icons/icon-512', 512, 0, 'transparent'], ['icons/apple-touch-icon', 180, 0, '#05070d'], ['icons/icon-maskable-512', 512, 0.2, '#05070d']]) {
    await p.setViewportSize({ width: sz, height: sz });
    const inner = Math.round(sz * (1 - pad));
    await p.setContent(`<html><body style="margin:0;background:${bg};display:flex;align-items:center;justify-content:center;width:${sz}px;height:${sz}px">${svg.replace('<svg ', `<svg width="${inner}" height="${inner}" `)}</body></html>`);
    await p.screenshot({ path: `${R}/${n}.png`, omitBackground: bg === 'transparent' });
  }
  await b.close();
})();
