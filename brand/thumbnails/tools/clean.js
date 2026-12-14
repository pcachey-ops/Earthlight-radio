const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required']});
  const pages = process.argv.slice(2);
  await Promise.all(pages.map(async p => {
    const ctx = await b.newContext({viewport:{width:1920,height:1080}});
    const pg = await ctx.newPage();
    try { await pg.goto(`https://earthlightradio.com/${p}/?stream`, {timeout:60000}); } catch(e){console.log(p,e.message)}
    for (let i=1;i<=8;i++){ await pg.waitForTimeout(12000);
      const h = await pg.addStyleTag({content:'body *{visibility:hidden!important} video,canvas,img{visibility:visible!important} img[width="16"],img[height="16"]{visibility:hidden!important}'});
      await pg.screenshot({path:`/tmp/th/clean/${p}-${i}.png`});
      await h.evaluate(e=>e.remove());
    }
    await ctx.close();
  }));
  await b.close();
})();
