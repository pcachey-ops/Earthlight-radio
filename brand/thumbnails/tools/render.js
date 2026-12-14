const { chromium } = require('playwright');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1280,height:720}});
for (const k of ['iss','night','storm','sky','abyss','pulse']){await p.goto('file:///tmp/th/t-'+k+'.html');await p.waitForTimeout(400);await p.screenshot({path:'/tmp/th/out/'+k+'.png'});}
await b.close();})();
