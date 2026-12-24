/* Earthlight: the list of stations (air:true = the 7 main stations, the ones planned for the 24/7 streams; listed first, the rest under "More stations"), a "Stations" button on every station page, and the picker it opens.
   The home page (/) uses the same list for its grid. Nothing is shown in ?stream (OBS) or in full screen. */
(function(){
  "use strict";
  const S = window.EARTHLIGHT_STATIONS = [
    { id:"space", air:true, name:"Sky & Space", path:"/space/", line:"The solar system live on one ride: tonight's sky, the next rocket launch, the aurora, the space station, the Moon, asteroids, the Sun, the planets and Voyager 1", src:"NOAA · NASA · Launch Library 2 · CelesTrak · computed in the page", c:["#5aa5ff","#050a1c"] },
    { id:"iss", air:true, name:"Space Station", path:"/iss/", line:"Earth from the International Space Station, with its position live", src:"NASA · CelesTrak", c:["#3d7bd9","#0a1a36"] },
    { id:"night", air:true, name:"Night", path:"/night/", line:"The night side of Earth live: city lights wherever the Sun is down, night skies, the aurora forecast and slow music for sleep", src:"Computed in the page · Wikimedia Commons · NASA · NOAA SWPC", c:["#4b5fa8","#070b1c"] },
    { id:"abyss", air:true, name:"Abyss", path:"/abyss/", line:"Deep-sea footage, live ocean temperatures and tides", src:"NOAA Ocean Exploration · NOAA CO-OPS · USGS", c:["#1f6f8b","#02121a"] },
    { id:"storm", air:true, name:"Weather", path:"/storm/", line:"Live U.S. weather: radar loop, satellite color loops, warnings, hurricanes, rivers and snow on one map with a key", src:"NWS · NOAA · NHC · NPS", c:["#5c6f86","#0b0f15"] },
    { id:"winter", air:true, name:"Winter Storms", path:"/winter/", line:"Live U.S. winter storms: snow totals, winter alerts and travel impacts on one map", src:"NWS · NOAA WPC · Environment Canada", c:["#3a5a80","#080f1a"] },
    { id:"sun", air:true, name:"Space", path:"/sun/", line:"The Sun and space weather live, with the planets, the Moon, Mars and the farthest spacecraft right now", src:"NOAA SWPC · NASA SDO · NASA JPL · computed in the page", c:["#ff9b3d","#3a1404"] },
    { id:"pulse", air:true, name:"Earth Watch", path:"/pulse/", line:"Earthquakes, volcano alert levels, wildfires and sea ice right now: one live map with a key, Yellowstone cams and real footage", src:"USGS · NIFC · NASA · NSIDC · Wikimedia Commons", c:["#c4542e","#1a0804"] },
    { id:"sky", air:true, name:"Launch & Sky", path:"/sky/", line:"Rocket launches, meteor showers and eclipses: live countdowns, and where to look right now", src:"Launch Library 2 · International Meteor Organization · NASA · computed in the page", c:["#7fa8ff","#040814"] },
    { id:"wild", name:"Wild", path:"/wild/", line:"Grand Canyon and Joshua Tree, with live park weather", src:"National Park Service · National Weather Service", c:["#c98a55","#1a0f07"] },
    { id:"aurora", name:"Aurora", path:"/aurora/", line:"The live aurora forecast for both poles and the K-index", src:"NOAA SWPC · NASA", c:["#1f8f63","#031510"] },
    { id:"moon", name:"Moon", path:"/moon/", line:"The Moon's phase, distance and position right now", src:"NASA · computed in the page", c:["#bdbab0","#121216"] },
    { id:"mars", name:"Mars", path:"/mars/", line:"The time and sol at NASA's two Mars rovers right now", src:"NASA/JPL-Caltech · computed in the page", c:["#d0643a","#1c0904"] },
    { id:"volcano", name:"Volcano", path:"/volcano/", line:"Live USGS volcano webcams, alert levels and lava footage", src:"USGS · NASA · Wikimedia Commons", c:["#e0552a","#1a0603"] },
    { id:"train", name:"Train", path:"/train/", line:"Train footage with credit, and live weather along long-distance U.S. rail routes", src:"Wikimedia Commons · National Weather Service", c:["#b8743a","#1a1108"] },
    { id:"ship", name:"Ship", path:"/ship/", line:"Ship footage with credit, and live conditions at U.S. cruise ports", src:"Wikimedia Commons · NOAA · National Weather Service", c:["#3a7fb8","#050d16"] },
    { id:"motivation", name:"Motivation", path:"/motivation/", line:"Real public domain speeches, word-for-word wisdom, astronaut footage and live beats", src:"Wikimedia Commons · Project Gutenberg · NASA · CDC", c:["#ff9d3c","#1d0c03"] },
    { id:"sunrise", name:"Sunrise", path:"/sunrise/", line:"Sunrise and sunset footage, and where the Sun is rising and setting right now", src:"NASA · Wikimedia Commons · computed in the page", c:["#ff8f5a","#1f0b10"] },
    { id:"christmas", name:"Christmas", path:"/christmas/", line:"Countdowns to Christmas Day in every time zone, snow falling now in the U.S., public domain Christmas music", src:"Computed in the page from time zones · National Weather Service · NPS · Wikimedia Commons · GeoNames", c:["#e2b04a","#0b1d14"] },
    { id:"newyear", name:"New Year", path:"/newyear/", line:"New Year around the world: a live countdown to midnight in every time zone", src:"Computed in the page from time zones · Wikimedia Commons · GeoNames", c:["#ffd66e","#0c0a1f"] },
    { id:"deepspace", name:"Deep Space", path:"/deepspace/", line:"Hubble and Webb images, the Deep Space Network live, and how far Voyager is", src:"NASA · ESA · STScI · JPL", c:["#8a6cff","#0a0620"] },
    { id:"wildfire", name:"Wildfire", path:"/wildfire/", line:"Fires seen from space, U.S. wildfires and red flag warnings, live", src:"NASA FIRMS · NIFC · National Weather Service", c:["#e0662a","#1d0a04"] },
    { id:"rivers", name:"Rivers", path:"/rivers/", line:"River flow right now at famous U.S. rivers and waterfalls", src:"USGS · Wikimedia Commons", c:["#2c8fc4","#031420"] },
    { id:"ice", name:"Ice", path:"/ice/", line:"Arctic and Antarctic sea ice today, against the average and every year since 1979", src:"NSIDC · NASA · Wikimedia Commons", c:["#9fd4f0","#061620"] },
    { id:"snow", name:"Snow", path:"/snow/", line:"Where it is snowing in the U.S. right now, winter alerts and snow depth", src:"National Weather Service · NOAA NOHRSC · NPS", c:["#cfe0f5","#0b1220"] },
    { id:"solarsystem", name:"Planets", path:"/solarsystem/", line:"The planets, the Moon, Mars and the farthest spacecraft right now: live orbit maps, the Moon's month and NASA footage", src:"NASA JPL · computed in the page", c:["#e8c79a","#0a0716"] },
    { id:"atlas", name:"Atlas", path:"/atlas/", line:"A geography quiz on a live globe: country, capital or flag, then the capital's time and weather", src:"Natural Earth · GeoNames · Iowa Environmental Mesonet · Wikidata", c:["#66c2a5","#04101a"] },
    { id:"history", name:"History", path:"/history/", line:"On this day in history, a guess-the-year quiz and public domain newsreels", src:"Wikipedia · Universal Newsreel (National Archives) · Wikimedia Commons", c:["#d9b26f","#120d07"] },
    { id:"spanish", name:"Spanish", path:"/spanish/", line:"A Spanish word every minute, with real example sentences", src:"Tatoeba · Iowa Environmental Mesonet", c:["#f2b24a","#140808"] },
    { id:"air", name:"Air", path:"/air/", line:"Air quality across the U.S. right now, at thousands of monitors", src:"U.S. EPA AirNow · National Weather Service", c:["#7ec8e8","#071520"] },
    { id:"launch", name:"Launch", path:"/launch/", line:"Every rocket launch coming up, with live countdowns", src:"Launch Library 2 · NASA", c:["#ff9a4a","#120a06"] },
    { id:"floods", name:"Floods", path:"/floods/", line:"Rivers in flood and flood warnings across the U.S. right now", src:"NOAA river gauges · National Weather Service", c:["#2fd06a","#04140c"] },
    { id:"hurricanes", name:"Hurricanes", path:"/hurricanes/", line:"Every active tropical storm and hurricane, with NHC forecast cones", src:"NOAA National Hurricane Center · NOAA GOES", c:["#ff7a2e","#1a0a06"] },
    { id:"tornadoes", name:"Tornadoes", path:"/tornadoes/", line:"Tornado warnings, watches and today's storm reports", src:"National Weather Service · NOAA Storm Prediction Center", c:["#e67f7f","#1a0a10"] },
    { id:"vintage", name:"Vintage", path:"/vintage/", line:"Records made in " + (new Date().getUTCFullYear() - 101) + " and earlier, all in the public domain", src:"Wikimedia Commons", c:["#c9a46a","#1a120a"] }
  ];
  /* Installable app: register the service worker (offline shell). Not in ?stream (OBS) or the Mac screensaver. */
  try {
    const q = new URLSearchParams(location.search);
    if ("serviceWorker" in navigator && location.protocol === "https:" && !q.has("stream"))
    { const reg = () => navigator.serviceWorker.register("/sw.js").catch(() => {});
      if (document.readyState === "complete") reg(); else addEventListener("load", reg); }
  } catch(e) {}
  const isHome = !!document.getElementById("homeGrid");
  if (new URLSearchParams(location.search).has("stream") || isHome) return;
  const here = location.pathname.replace(/index\.html$/, "");
  const css = document.createElement("style");
  css.textContent = `
#stationsBtn{position:fixed;right:150px;bottom:calc(16px + env(safe-area-inset-bottom));z-index:13;
  font:600 14px/1 -apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;color:#eef3ff;background:rgba(8,12,24,.55);
  border:1px solid rgba(255,255,255,.16);border-radius:999px;padding:10px 14px;backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);cursor:pointer}
body.portrait #stationsBtn{right:auto;left:50%;transform:translateX(-50%)}
body.watch #stationsBtn{display:none}
#stationsPick{position:fixed;inset:0;z-index:60;background:rgba(3,5,10,.985);overflow:auto;display:none;padding:28px 20px calc(28px + env(safe-area-inset-bottom));
  font-family:-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;color:#eef3ff}
#stationsPick.on{display:block}
#stationsPick .top{display:flex;justify-content:space-between;align-items:center;max-width:1100px;margin:0 auto 18px}
#stationsPick h2{margin:0;font-size:22px;letter-spacing:.18em;font-weight:500}
#stationsPick .x{font:600 16px/1 inherit;color:#eef3ff;background:none;border:1px solid rgba(255,255,255,.25);border-radius:999px;padding:10px 16px;cursor:pointer}
#stationsPick .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:12px;max-width:1100px;margin:0 auto}
#stationsPick a{display:flex;gap:14px;align-items:flex-start;text-decoration:none;color:inherit;padding:16px;border-radius:16px;
  background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.1)}
#stationsPick a.here{border-color:rgba(255,255,255,.5)}
#stationsPick i{flex:0 0 40px;height:40px;border-radius:50%}
#stationsPick b{display:block;font-size:18px;margin-bottom:4px}
#stationsPick span{display:block;font-size:14px;color:#a9b6d3;line-height:1.35}
#stationsPick .moreH{display:block;max-width:1100px;margin:30px auto 14px;font-size:17px;letter-spacing:.18em;font-weight:500;color:#a9b6d3}
#stationsPick a.home{grid-column:1/-1;justify-content:center;font-size:15px;color:#a9b6d3}`;
  document.head.appendChild(css);
  const card = s => `<a href="${s.path}"${here === s.path ? ' class="here"' : ""}><i style="background:url(/brand/icons/png/${s.id}-128.png) center/cover no-repeat,radial-gradient(circle at 35% 35%,${s.c[0]},${s.c[1]})"></i><div><b>${s.name}</b><span>${s.line}</span></div></a>`;
  const pick = document.createElement("div"); pick.id = "stationsPick";
  pick.innerHTML = `<div class="top"><h2>MAIN STATIONS</h2><button class="x" type="button">Close</button></div><div class="grid">${S.filter(s => s.air).map(card).join("")}</div>` +
    `<div class="moreH">MORE STATIONS</div><div class="grid">${S.filter(s => !s.air).map(card).join("")}<a class="home" href="/">Earthlight Radio home</a></div>`;
  const btn = document.createElement("button"); btn.id = "stationsBtn"; btn.type = "button"; btn.textContent = "Stations";
  btn.onclick = () => pick.classList.add("on");
  pick.querySelector(".x").onclick = () => pick.classList.remove("on");
  addEventListener("keydown", e => { if (e.key === "Escape") pick.classList.remove("on"); });
  const add = () => { document.body.appendChild(btn); document.body.appendChild(pick); };
  if (document.body) add(); else addEventListener("DOMContentLoaded", add);
})();
