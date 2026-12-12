"use strict";
/* Rolling GOES-19 GeoColor loops from NOAA NESDIS STAR (cdn.star.nesdis.noaa.gov), about the last 4 hours, rebuilt by STAR
   every few minutes. STAR's terms: free to use with credit to NOAA/NESDIS STAR; GeoColor is a CIRA/NOAA product.
   At night GeoColor shows city lights from a fixed background map, not live light, so every label says so.
   GOESLOOPS.items(keys) returns playlist items whose src and label always point at STAR's newest loop:
   the folder listing is read again every 10 minutes. Each loop is about 4 seconds long, so it plays at half speed and repeats. */
window.GOESLOOPS = (() => {
  const STAR = "https://cdn.star.nesdis.noaa.gov/GOES19/ABI/";
  const SECTORS = {
    CONUS:["CONUS/GEOCOLOR/", "CONUS", "625x375", "continental United States"],
    EUS:["SECTOR/eus/GEOCOLOR/", "EUS", "1000x1000", "eastern United States"],
    CAR:["SECTOR/car/GEOCOLOR/", "CAR", "1000x1000", "Caribbean"],
    MEX:["SECTOR/mex/GEOCOLOR/", "MEX", "1000x1000", "Mexico"],
    CAN:["SECTOR/can/GEOCOLOR/", "CAN", "1125x560", "Canada"],
    TAW:["SECTOR/taw/GEOCOLOR/", "TAW", "900x540", "tropical Atlantic"]
  };
  const S = {};
  const day = (y, d, H, M) => new Date(Date.UTC(+y, 0, +d, +H, +M));
  const hm = d => d.toLocaleString("en-US", { month:"short", day:"numeric", hour:"2-digit", minute:"2-digit", hourCycle:"h23", timeZone:"UTC" });
  async function refresh(key){
    const [dir, code, size] = SECTORS[key], st = S[key];
    try {
      const html = await (await fetch(STAR + dir, { cache:"no-store" })).text();
      const re = new RegExp(`(\\d{4})(\\d{3})(\\d{2})(\\d{2})-(\\d{4})(\\d{3})(\\d{2})(\\d{2})-GOES19-ABI-${code}-GEOCOLOR-${size}\\.mp4`, "g");
      const all = [...html.matchAll(re)].sort((a, b) => a[0] < b[0] ? -1 : 1), m = all.pop();
      if (m) { st.file = m[0]; st.from = day(m[1], m[2], m[3], m[4]); st.to = day(m[5], m[6], m[7], m[8]); }
    } catch(e) {}
    st.at = Date.now();
  }
  function item(key){
    const [dir, code, size, place] = SECTORS[key];
    const st = S[key] = S[key] || { file:null, from:null, to:null, at:0 };
    refresh(key); setInterval(() => refresh(key), 10 * 60 * 1000);
    const fixed = `${STAR}${dir}GOES19-${code}-GEOCOLOR-${size}.mp4`;
    return {
      get src(){ return st.file ? STAR + dir + st.file : fixed + "?t=" + Math.floor(Date.now() / 6e5); },
      get alt(){ return st.file ? [fixed + "?t=" + Math.floor(Date.now() / 6e5)] : []; },
      get label(){ return `GOES-19 GeoColor loop · ${place}${st.from ? ` · ${hm(st.from)} to ${hm(st.to)} UTC` : " · about the last 4 hours"} · night side: city lights are a fixed map layer`; },
      credit:"NOAA/NESDIS STAR · GeoColor: CIRA/NOAA",
      minWidth: 500, rate: .5, minView: 40, maxView: 1
    };
  }
  return { items: keys => keys.map(item) };
})();
