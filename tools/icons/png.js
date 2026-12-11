// PNG exports of brand/icons/<id>.svg: <id>-512.png (transparent), <id>-180.png (apple-touch, square dark background), <id>-48.png (favicon).
// Also writes brand/icons/preview.png, a sheet of every icon at large and favicon size.  Run: node tools/icons/png.js "$PWD"
const { chromium } = require('playwright'); const fs = require('fs');
const R = process.argv[2], D = R + '/brand/icons';
const ids = ["iss","night","abyss","storm","wild","sun","aurora","moon","mars","pulse","volcano","train","ship","vintage","deepspace","sunrise","christmas"].filter(i => fs.existsSync(`${D}/${i}.svg`));
const names = {iss:"Space Station",night:"Night",abyss:"Abyss",storm:"Storm",wild:"Wild",sun:"Sun",aurora:"Aurora",moon:"Moon",mars:"Mars",pulse:"Pulse",volcano:"Volcano",train:"Train",ship:"Ship",vintage:"Vintage",deepspace:"Deep Space",sunrise:"Sunrise",christmas:"Christmas Eve"};
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  fs.mkdirSync(D + '/png', { recursive: true });
  for (const id of ids) {
    const svg = fs.readFileSync(`${D}/${id}.svg`, 'utf8');
    for (const [sz, bg, inner] of [[512, 'transparent', 512], [180, '#05070d', 172], [48, 'transparent', 48]]) {
      await p.setViewportSize({ width: sz, height: sz });
      await p.setContent(`<html><body style="margin:0;background:${bg};display:flex;align-items:center;justify-content:center;width:${sz}px;height:${sz}px">${svg.replace('<svg ', `<svg width="${inner}" height="${inner}" `)}</body></html>`);
      await p.screenshot({ path: `${D}/png/${id}-${sz}.png`, omitBackground: bg === 'transparent' });
    }
  }
  const cell = id => `<div class=c><img src="data:image/svg+xml;base64,${Buffer.from(fs.readFileSync(`${D}/${id}.svg`)).toString('base64')}" width=200 height=200><div class=sm>` +
    [64, 32, 16].map(s => `<img src="data:image/png;base64,${fs.readFileSync(`${D}/png/${id}-48.png`).toString('base64')}" width=${s} height=${s}>`).join('') + `</div><b>${names[id]}</b></div>`;
  await p.setViewportSize({ width: 1600, height: 1000 });
  await p.setContent(`<html><body style="margin:0;padding:48px 56px;background:radial-gradient(ellipse at 50% -10%,#14305a 0%,#070b16 55%,#05070d 100%);color:#eef3ff;font-family:Helvetica,Arial,sans-serif;width:1488px">
  <style>.g{display:grid;grid-template-columns:repeat(6,1fr);gap:28px 18px}.c{text-align:center}.sm{display:flex;gap:12px;justify-content:center;align-items:center;margin:12px 0 6px;height:64px}b{font-size:20px;font-weight:600}</style>
  <div style="font-size:30px;letter-spacing:.3em;font-weight:300;margin-bottom:36px">EARTHLIGHT <b style="font-size:30px;font-weight:700">RADIO</b> <span style="font-size:18px;letter-spacing:.2em;color:#8f9bb8;margin-left:18px">STATION ICONS</span></div>
  <div class=g>${ids.map(cell).join('')}</div></body></html>`);
  await p.screenshot({ path: `${D}/preview.png`, fullPage: true });
  await b.close();
})();
