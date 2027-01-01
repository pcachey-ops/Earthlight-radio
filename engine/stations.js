/* Earthlight: the list of stations (air:true = on now, listed first; the rest are the quiet stations; until = when one comes off by itself),
   a "Stations" button on every station page, and the picker it opens. The home page keeps its own LINEUP list in index.html: change both together.
   Retired stations: <id>/index.html forwards to the station that replaced it, and <id>/station.html stays because Weather, Earth Watch and Night borrow maps from some of them.
   Nothing is shown in ?stream (OBS) or in full screen. */
(function(){
  "use strict";
  const S = window.EARTHLIGHT_STATIONS = [
    { id:"storm", air:true, name:"Weather", path:"/storm/", line:"Live U.S. weather: radar loop, satellite color loops, warnings, hurricanes, rivers and snow on one map with a key", src:"NWS · NOAA · NHC · NPS", c:["#5c6f86","#0b0f15"] },
    { id:"pulse", air:true, name:"Earth Watch", path:"/pulse/", line:"Earthquakes, volcano alert levels, wildfires and sea ice right now: one live map with a key, Yellowstone cams and real footage", src:"USGS · NIFC · NASA · NSIDC · Wikimedia Commons", c:["#c4542e","#1a0804"] },
    { id:"space", air:true, name:"Sky & Space", path:"/space/", line:"The solar system live on one ride: tonight's sky, the next rocket launch, the aurora, the space station, the Moon, asteroids, the Sun, the planets and Voyager 1", src:"NOAA · NASA · Launch Library 2 · CelesTrak · computed in the page", c:["#5aa5ff","#050a1c"] },
    { id:"technews", air:true, name:"Tech News", path:"/technews/", line:"AI and tech news on one screen: the big story, what developers are discussing, top AI models, new versions, outages and dates coming up", src:"Hacker News · Hugging Face · GitHub · company pages and news reports", c:["#d7261e","#14130f"] },
    { id:"winter", air:true, name:"Winter Storms", path:"/winter/", line:"Live U.S. winter storms: snow totals, winter alerts and travel impacts on one map", src:"NWS · NOAA WPC · Environment Canada", c:["#3a5a80","#080f1a"] },
    { id:"newyear", air:true, until:"2027-01-01T12:00:00Z", name:"New Year", path:"/preview/newyear/", line:"New Year around the world: a live countdown to midnight in every time zone", src:"Computed in the page from time zones · Wikimedia Commons · GeoNames", c:["#ffd66e","#0c0a1f"] },
    { id:"iss", name:"Space Station", path:"/iss/", line:"Earth from the International Space Station, with its position live", src:"NASA · CelesTrak", c:["#3d7bd9","#0a1a36"] },
    { id:"night", name:"Night", path:"/night/", line:"The night side of Earth live: city lights wherever the Sun is down, night skies, the aurora forecast and slow music for sleep", src:"Computed in the page · Wikimedia Commons · NASA · NOAA SWPC", c:["#4b5fa8","#070b1c"] },
    { id:"abyss", name:"Abyss", path:"/abyss/", line:"Deep-sea footage, live ocean temperatures and tides", src:"NOAA Ocean Exploration · NOAA CO-OPS · USGS", c:["#1f6f8b","#02121a"] }
  ].filter(s => !s.until || Date.now() < Date.parse(s.until));
  /* Installable app: register the service worker (offline shell). Not in ?stream (OBS) or the Mac screensaver. */
  try {
    const q = new URLSearchParams(location.search);
    if ("serviceWorker" in navigator && location.protocol === "https:" && !q.has("stream"))
    { const reg = () => navigator.serviceWorker.register("/sw.js").catch(() => {});
      if (document.readyState === "complete") reg(); else addEventListener("load", reg); }
  } catch(e) {}
  if (new URLSearchParams(location.search).has("stream")) return;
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
  pick.innerHTML = `<div class="top"><h2>ON NOW</h2><button class="x" type="button">Close</button></div><div class="grid">${S.filter(s => s.air).map(card).join("")}</div>` +
    `<div class="moreH">QUIET STATIONS</div><div class="grid">${S.filter(s => !s.air).map(card).join("")}<a class="home" href="/">Earthlight Radio home</a></div>`;
  const btn = document.createElement("button"); btn.id = "stationsBtn"; btn.type = "button"; btn.textContent = "Stations";
  btn.onclick = () => pick.classList.add("on");
  pick.querySelector(".x").onclick = () => pick.classList.remove("on");
  addEventListener("keydown", e => { if (e.key === "Escape") pick.classList.remove("on"); });
  const add = () => { document.body.appendChild(btn); document.body.appendChild(pick); };
  if (document.body) add(); else addEventListener("DOMContentLoaded", add);
})();
