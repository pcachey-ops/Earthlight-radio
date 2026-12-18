"use strict";
/* Earthlight live cams: the newest pictures from public cameras and satellites, mixed into a station's footage.

   Two kinds, kept apart on purpose:
   1. STREAM-SAFE (shown on the website and in ?stream, our YouTube streams): U.S. government work, public domain,
      loaded straight from the agency's own server and shown with its credit:
        - NOAA National Data Buoy Center BuoyCAMs (ocean surface, daylight only)
        - National Park Service air quality webcams (22 parks) and Yellowstone webcams (daylight only)
        - NOAA GOES-19 / GOES-18 full-disk and mesoscale images, and rolling loops (NOAA/NESDIS STAR)
        - NASA EPIC (DSCOVR) whole-Earth image
        - NASA SDO 48-hour movies, SOHO LASCO coronagraph movies (credit SOHO, ESA & NASA)
   2. WEBSITE ONLY (never in ?stream): live video from official YouTube channels, played in YouTube's own player
      (NASA, SpaceX, NOAA Ocean Exploration, USGS, Yellowstone NPS, explore.org...). Re-showing another channel's
      video in our own YouTube stream would be reused content, so ?stream never loads these.

   Every item says what it is: the engine shows a tag before the credit line (LIVE, LATEST WEBCAM IMAGE, LATEST
   IMAGE, LATEST LOOP, LATEST 48 HOURS, LIVE DATA, RECORDED), from item.live:
     "video" (YouTube live), "cam" (newest webcam still), "still" (newest satellite image),
     "loop" (rolling loop of the newest images), "movie" (agency's rolling movie of the newest images).
   ?nolivecams turns stream-safe cams off; ?noytlive turns the YouTube live feeds off. */
window.LIVECAMS = (() => {
  const EL = window.EL, Q = EL.Q, STREAM = EL.STREAM;
  const R = Math.PI / 180, t10 = () => Math.floor(Date.now() / 6e5);

  /* the Sun's height above the horizon in degrees, good to about a degree (cams are only shown in daylight) */
  function sunAlt(lat, lon, d){
    const n = (d || new Date()).getTime() / 864e5 - 10957.5;
    const g = (357.529 + .98560028 * n) * R, q = 280.459 + .98564736 * n;
    const lam = (q + 1.915 * Math.sin(g) + .02 * Math.sin(2 * g)) * R, eps = (23.439 - 3.6e-7 * n) * R;
    const ra = Math.atan2(Math.cos(eps) * Math.sin(lam), Math.cos(lam)), dec = Math.asin(Math.sin(eps) * Math.sin(lam));
    const ha = ((280.46061837 + 360.98564736629 * n + lon) * R) - ra;
    return Math.asin(Math.sin(lat * R) * Math.sin(dec) + Math.cos(lat * R) * Math.cos(dec) * Math.cos(ha)) / R;
  }
  const daylight = (lat, lon) => sunAlt(lat, lon) > 4;

  /* ---------- NOAA NDBC BuoyCAMs: six photos around the buoy, side by side in one 2880x300 strip ---------- */
  const BUOYS = [ // [station, name as NDBC lists it (shortened), lat, lon]; NDBC: "typically take photos only during daylight hours"
    ["41009", "20 NM east of Cape Canaveral, FL", 28.508, -80.185], ["41010", "120 NM east of Cape Canaveral, FL", 28.86, -78.478],
    ["41025", "Diamond Shoals, NC", 35.026, -75.38], ["41004", "41 NM southeast of Charleston, SC", 32.502, -79.099],
    ["41040", "470 NM east of Martinique", 14.568, -53.037], ["41043", "170 NM NNE of San Juan, PR", 21.083, -64.853],
    ["41046", "335 NM east of San Salvador, Bahamas", 23.84, -68.34], ["41049", "300 NM SSE of Bermuda", 27.505, -62.271],
    ["42001", "Mid Gulf, 180 NM south of Southwest Pass, LA", 25.922, -89.638], ["42035", "22 NM east of Galveston, TX", 29.235, -94.41],
    ["42036", "112 NM WNW of Tampa, FL", 28.5, -84.505], ["42056", "Yucatan Basin, 120 NM ESE of Cozumel", 19.82, -84.98],
    ["42057", "Western Caribbean, 195 NM WSW of Negril, Jamaica", 16.975, -81.578], ["42058", "Central Caribbean, 210 NM SSE of Kingston, Jamaica", 14.114, -75.949],
    ["44008", "54 NM southeast of Nantucket, MA", 40.5, -69.254], ["44011", "Georges Bank, 170 NM east of Hyannis, MA", 41.088, -66.546],
    ["44013", "16 NM east of Boston, MA", 42.346, -70.651], ["44027", "20 NM SE of Jonesport, ME", 44.284, -67.301],
    ["44065", "New York Harbor entrance", 40.368, -73.701], ["46002", "275 NM west of Coos Bay, OR", 42.56, -130.523],
    ["46005", "300 NM west of Aberdeen, WA", 46.147, -131.077], ["46013", "Bodega Bay, 48 NM NW of San Francisco, CA", 38.235, -123.317],
    ["46026", "18 NM west of San Francisco, CA", 37.75, -122.838], ["46042", "27 NM WNW of Monterey, CA", 36.787, -122.408],
    ["46025", "Santa Monica Basin, CA", 33.765, -119.077], ["46059", "357 NM west of San Francisco, CA", 38.067, -129.895],
    ["46035", "Central Bering Sea", 57.034, -177.468], ["46066", "310 NM SSW of Kodiak, AK", 52.776, -154.992],
    ["46072", "Central Aleutians, 230 NM SW of Dutch Harbor, AK", 51.645, -172.145], ["46076", "Cape Cleare, 17 NM south of Montague Island, AK", 59.508, -148.005],
    ["51000", "245 NM NE of Honolulu, HI", 23.534, -153.752], ["51001", "188 NM NW of Kauai, HI", 24.475, -162.03],
    ["51002", "215 NM SSW of Hilo, HI", 17.07, -157.755], ["51004", "205 NM southeast of Hilo, HI", 17.504, -152.197]
  ];
  const buoyImgs = {};
  function buoyItem([id, name, lat, lon]){
    const key = () => id + ":" + t10();
    const load = () => { const k = key(); if (buoyImgs[id] && buoyImgs[id].k === k) return buoyImgs[id];
      const im = new Image(); im.decoding = "async"; const b = buoyImgs[id] = { k, im, ok:false, bad:false };
      im.onload = () => { b.ok = im.naturalWidth >= 1000; b.bad = !b.ok; }; im.onerror = () => { b.bad = true; };
      im.src = `https://www.ndbc.noaa.gov/buoycam.php?station=${id}&t=${t10()}`; return b; };
    return { live:"cam", secs:40, credit:"NOAA National Data Buoy Center BuoyCAM", label:`Station ${id} · ${name}`,
      get ready(){ if (!daylight(lat, lon)) return false; const b = load(); return b.ok; },
      draw(g, W, H){ const b = buoyImgs[id]; if (!b || !b.ok) return false;
        const im = b.im, n = Math.max(1, Math.round(im.naturalWidth / 480)), fw = im.naturalWidth / n, fh = im.naturalHeight;
        const cols = 3, rows = Math.ceil(n / cols), gap = 12, cw = Math.min((W - 120 - gap * (cols - 1)) / cols, (H - 330 - gap * (rows - 1)) / rows * fw / fh), ch = cw * fh / fw;
        const x0 = (W - (cw * cols + gap * (cols - 1))) / 2, y0 = 150 + (H - 280 - (ch * rows + gap * (rows - 1))) / 2;
        g.fillStyle = "#03070c"; g.fillRect(0, 0, W, H);
        for (let i = 0; i < n; i++) g.drawImage(im, i * fw, 0, fw, fh, x0 + (i % cols) * (cw + gap), y0 + Math.floor(i / cols) * (ch + gap), cw, ch);
        EL.mapTitle(g, W, H, `NOAA buoy ${id} · ${name}`, "The latest BuoyCAM photos, taken from the buoy in daylight · NOAA National Data Buoy Center"); } };
  }

  /* ---------- National Park Service webcams ---------- */
  const NPS_AQ = "https://www.nps.gov/featurecontent/ard/webcams/images/";
  const NPS = [ // [file, park, view (from the NPS camera page), lat, lon]; all have 1600 px or larger images
    ["acad", "Acadia National Park", "View from McFarland Hill, looking northeast", 44.377, -68.261],
    ["bibe", "Big Bend National Park", "View from the Panther Junction area, looking north", 29.302, -103.178],
    ["brda", "Bryce Canyon National Park", "View from Yovimpa Point, looking east", 37.474, -112.24],
    ["dino", "Dinosaur National Monument", "View from the West Entrance, looking southwest", 40.437, -109.305],
    ["grca", "Grand Canyon National Park", "View from Yavapai Point, looking northwest", 36.066, -112.117],
    ["grte", "Grand Teton National Park", "View from Teton Science Center, looking west", 43.667, -110.6],
    ["grsm", "Great Smoky Mountains National Park", "View from Look Rock, looking east", 35.633, -83.942],
    ["grpk", "Great Smoky Mountains National Park", "View from the Purchase, looking northeast", 35.586, -83.075],
    ["grcd", "Great Smoky Mountains National Park", "View from Kuwohi, looking east", 35.563, -83.498],
    ["jotr", "Joshua Tree National Park", "View from Belle Mountain, looking southeast", 34.03, -116.03],
    ["maca", "Mammoth Cave National Park", "View of the Green River Valley, looking north-northwest", 37.217, -86.07],
    ["wash", "National Mall and Memorial Parks", "View from the George Washington Memorial Parkway, looking east", 38.886, -77.07],
    ["noca", "North Cascades National Park", "View from the visitor center, Newhalem, WA, looking northwest", 48.672, -121.265],
    ["olym", "Olympic National Park", "View of Lake Crescent, looking southeast", 48.06, -123.79],
    ["pore", "Point Reyes National Seashore", "View of Point Reyes Beach, looking north-northeast", 38.06, -122.97],
    ["seki", "Sequoia and Kings Canyon National Parks", "View from the edge of Giant Forest, looking southwest", 36.565, -118.773],
    ["shen", "Shenandoah National Park", "View from Pinnacles, Skyline Drive, looking northwest", 38.62, -78.35],
    ["thro", "Theodore Roosevelt National Park", "View of Painted Canyon, looking north-northwest", 46.89, -103.38],
    ["yose", "Yosemite National Park", "View from Turtleback Dome, looking southwest", 37.716, -119.7]
  ];
  const npsItem = ([f, park, view, lat, lon]) => ({ img:true, live:"cam", secs:45, credit:"National Park Service air quality webcam", place:{ lat, lon },
    label:`${park} · ${view}`, get ready(){ return daylight(lat, lon); },
    get src(){ return `${NPS_AQ}${f}large.jpg?t=${t10()}`; } });
  const YELL = [ // Yellowstone National Park webcams (NPS); names as on the NPS camera pages
    ["mammoth_parade", "Mammoth Hot Springs, Travertine Terraces"], ["washburn_ne", "Mount Washburn, northeastern view"],
    ["washburn_sw", "Mount Washburn, southern view"], ["mammoth_electric", "North Entrance, Electric Peak"]];
  const yellItem = ([f, view]) => ({ img:true, live:"cam", secs:45, credit:"National Park Service, Yellowstone National Park webcam",
    label:`Yellowstone National Park · ${view}`, get ready(){ return daylight(44.8, -110.5); },
    get src(){ return `https://www.nps.gov/webcams-yell/${f}.jpg?t=${t10()}`; } });

  /* ---------- GOES and EPIC: the newest images of the whole Earth and of the weather ---------- */
  const STAR = "https://cdn.star.nesdis.noaa.gov/";
  const goesFD = (sat, name) => ({ img:true, whole:true, live:"still", secs:50, credit:`NOAA ${name} · NESDIS STAR · GeoColor: CIRA/NOAA`,
    label:`The latest full-disk image of the Earth (a new one every 10 minutes) · night side: city lights are a fixed map layer`,
    get src(){ return `${STAR}${sat}/ABI/FD/GEOCOLOR/1808x1808.jpg?t=${t10()}`; } });
  const meso = n => ({ img:true, whole:true, live:"still", secs:40, credit:"NOAA GOES-19 · NESDIS STAR · GeoColor: CIRA/NOAA",
    label:`GOES-19 mesoscale sector ${n} · a 1,000 km square NOAA points at active weather, imaged every minute`,
    get src(){ return `${STAR}GOES19/ABI/MESO/M${n}/GEOCOLOR/1000x1000.jpg?t=${Math.floor(Date.now() / 6e4)}`; } });
  const EPIC = { at:0, item:null };
  async function epicLoad(){
    if (Date.now() - EPIC.at < 3 * 3600e3) return; EPIC.at = Date.now();
    try { const a = await EL.getJSON("https://epic.gsfc.nasa.gov/api/natural"), im = a[a.length - 1]; if (!im) return;
      const d = im.date.slice(0, 10).replace(/-/g, "/"), at = new Date(im.date.replace(" ", "T") + "Z");
      EPIC.item = { img:true, whole:true, live:"still", at, secs:45, src:`https://epic.gsfc.nasa.gov/archive/natural/${d}/jpg/${im.image}.jpg`,
        credit:"NASA EPIC camera on NOAA's DSCOVR spacecraft", label:`The sunlit side of the Earth from 1.5 million km · NASA's newest EPIC image, taken ${at.toISOString().slice(0, 16).replace("T", " ")} UTC` };
    } catch(e) {}
  }

  /* ---------- the Sun: NASA SDO and SOHO rolling movies of the newest images ---------- */
  const sdo = (code, what) => ({ live:"movie", span:"48 HOURS", credit:"NASA/SDO and the AIA, EVE and HMI science teams", src:`https://sdo.gsfc.nasa.gov/assets/img/latest/mpeg/latest_1024_${code}.mp4`,
    label:`Solar Dynamics Observatory · ${what} · SDO's movie of the latest 48 hours`, rate:.6, minView:45, maxView:1.2, minWidth:1000 });
  const soho = (code, what) => ({ live:"movie", credit:"SOHO (ESA & NASA) · LASCO", src:`https://soho.nascom.nasa.gov/data/LATEST/current_${code}.mp4`,
    label:`SOHO ${what} · the Sun is behind the disk · SOHO's movie of its latest images`, rate:.6, minView:45, maxView:1.2, minWidth:1000 });
  const SUN = [sdo("0171", "AIA 171 Å, quiet corona"), sdo("0193", "AIA 193 Å, corona and hot flare plasma"), sdo("0304", "AIA 304 Å, chromosphere"),
    sdo("211193171", "AIA 211, 193 and 171 Å combined"), sdo("HMIIC", "HMI intensitygram, sunspots"),
    soho("c2", "LASCO C2 coronagraph"), soho("c3", "LASCO C3 coronagraph")];

  /* ---------- website only: live video from official YouTube channels ---------- */
  const CH = {
    nasa:"UCLA_DiR1FfKNvjuUpBHmylQ", kennedy:"UCjJtr2fFcUp6yljzJOzpHUg", spacex:"UCtI0Hodo5o5dUb67FeUjDeA", ula:"UCnrGPRKAg1PgvuSHrRIl3jg",
    rocketlab:"UCbWs-5V-mqyZb_6jQ9yhCYQ", blue:"UCVxTHEKKLxNjGcvVaZindlg", esa:"UCIBaDdAbGlFDeS33shmlD0A",
    oceanx:"UCe_3CoEeinvPMze2u_aENBg", usgs:"UCeXH8GZyV3sVqAr45AvupOA", yell:"UCaiMu1oDfXlgIkzQwR04aYg", nps:"UCj_0DU9KRP_bQp_cOL4Ljbg",
    noaa:"UCe9IxQeBttZIYl5c43ycf9g", explore:"UC-2KSeUU5SMCX6XLRD-AEvw"
  };
  const yt = (ch, who, match, secs) => ({ yt:CH[ch], live:"video", who, match, secs: secs || 360, credit:`Live video: ${who}, on YouTube`, label:"" });
  const LAUNCH = /launch|liftoff|lift-off|countdown|webcast|mission|starship|falcon|vulcan|atlas|electron|new glenn|new shepard|artemis/i;

  /* ---------- which station gets what ---------- */
  const goes = keys => window.GOESLOOPS ? GOESLOOPS.items(keys) : [];
  function pool(id){
    switch (id) {
      case "storm": return { every:3, safe:[...NPS.map(npsItem), ...BUOYS.map(buoyItem), meso(1), meso(2),
        ...goes(["NE", "SE", "CGL", "UMV", "SP", "NR", "AK", "WUS", "PNW", "PSW", "HI"])], web:[yt("noaa", "NOAA"), yt("nps", "National Park Service", /cam|live/i)] };
      case "abyss": return { every:3, safe:BUOYS.map(buoyItem), web:[yt("oceanx", "NOAA Ocean Exploration"), yt("explore", "explore.org", /ocean|reef|underwater|kelp|sea|whale|coral/i)] };
      case "pulse": return { every:3, safe:[...YELL.map(yellItem), ...goes(["FIRE"])], web:[yt("usgs", "U.S. Geological Survey", /volcano|kilauea|kīlauea|eruption|lava|geyser|live/i), yt("yell", "Yellowstone National Park", /old faithful|geyser|live|webcam/i)] };
      case "sun": return { every:2, safe:SUN, web:[yt("nasa", "NASA", /sun|solar|eclipse|flare|aurora/i)] };
      case "christmas": return { every:4, safe:[...YELL.map(yellItem), ...NPS.filter(([f]) => ["grte", "noca"].includes(f)).map(npsItem)], web:[] };   // winter park webcams, daylight only (12/18: Acadia and Kuwohi dropped, often no snow in view)
      case "night": return { every:4, safe:[], web:[yt("explore", "explore.org", /aurora|northern lights/i, 480)] };
      case "sky": case "launch": return { every:3, safe:[], web:[yt("nasa", "NASA", LAUNCH), yt("spacex", "SpaceX"), yt("ula", "United Launch Alliance"), yt("rocketlab", "Rocket Lab"),
        yt("blue", "Blue Origin"), yt("kennedy", "NASA's Kennedy Space Center", LAUNCH), yt("esa", "European Space Agency", LAUNCH), yt("nasa", "NASA", /meteor|eclipse|sky/i)] };
      default: return null;
    }
  }

  const S = { p:null, n:0, i:0, w:0, lastYT:0 };
  function init(cfg){
    if (S.p !== null) return; S.p = pool(cfg.id) || false; if (!S.p) return;
    if (cfg.liveEvery) S.p.every = cfg.liveEvery;
    if (+Q.get("liveevery") > 0) S.p.every = +Q.get("liveevery");   // preview: ?liveevery=1 shows a live picture every time
    if (Q.has("nolivecams")) S.p.safe = [];
    if (STREAM || Q.has("noytlive")) S.p.web = [];   // YouTube streams never re-show other channels' video
    if (S.p.safe.includes("epic")) { epicLoad(); setInterval(epicLoad, 30 * 60e3); }
    S.p.safe.forEach(it => { if (it && typeof it === "object" && "ready" in it) try { it.ready; } catch(e) {} });   // start loading buoy photos
  }
  const recent = it => Date.now() - (it.shownAt || 0) < 25 * 60e3;
  function pickSafe(){
    const list = S.p.safe.map(it => it === "epic" ? EPIC.item : it).filter(Boolean);
    for (let k = 0; k < list.length; k++) {
      const it = list[(S.i + k) % list.length];
      if (it.dead || recent(it)) continue;
      let ok = true; try { if ("ready" in it) ok = it.ready; } catch(e) { ok = false; }
      if (ok) { S.i = (S.i + k + 1) % list.length; return it; }
    }
    return null;
  }
  function pickWeb(){   // one YouTube channel tried at a time, at most every 4 minutes; one that is not live waits 20 minutes
    if (!S.p.web.length || Date.now() - S.lastYT < 4 * 60e3) return null;
    for (let k = 0; k < S.p.web.length; k++) { const it = S.p.web[(S.w + k) % S.p.web.length];
      if (Date.now() < (it.notBefore || 0)) continue; S.w = (S.w + k + 1) % S.p.web.length; S.lastYT = Date.now(); return it; }
    return null;
  }
  /* called by the engine before each footage pick; null leaves the pick to the station */
  function next(cfg){
    init(cfg); if (!S.p) return null;
    const web = pickWeb(); if (web) return web;
    if (++S.n % S.p.every) return null;
    return pickSafe();
  }
  return { next, sunAlt, daylight, pool, channels:CH };
})();
