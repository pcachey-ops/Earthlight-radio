/* Earthlight · current weather near a point from airport METAR reports, via the Iowa Environmental Mesonet (IEM).
   Replaces Open-Meteo, whose free API is non-commercial only. IEM groups airports by country ("FR__ASOS");
   the U.S. and Canada are split by state/province, so those countries map to the network around their capital.
   EL_metar(lat, lon, a2) -> { tC, tF, text, name, station, mins } or null when no airport within 120 km reported in the last 3 h. */
(function(){
  const NET = { US:"VA_ASOS", CA:"CA_ON_ASOS", PR:"PR_ASOS", GU:"GU_ASOS", VI:"VI_ASOS", AS:"AS_ASOS", MP:"MP_ASOS",
    VA:"IT__ASOS", SM:"IT__ASOS", MC:"FR__ASOS", LI:"CH__ASOS", AD:"ES__ASOS" };   // small states use the neighbor's airports
  const cache = {};   // network -> { at, data }
  const WX = { TS:"Thunderstorm", SH:"Showers", FZ:"Freezing", DZ:"Drizzle", RA:"Rain", SN:"Snow", SG:"Snow grains", PL:"Ice pellets", GR:"Hail", GS:"Small hail",
    BR:"Mist", FG:"Fog", HZ:"Haze", FU:"Smoke", DU:"Dust", SA:"Sand", VA:"Volcanic ash", SQ:"Squalls", BL:"Blowing", DR:"Drifting", MI:"Shallow", BC:"Patches of", PR:"Partial", VC:"Nearby" };
  const SKY = { CLR:"Clear", SKC:"Clear", NSC:"No significant cloud", CAVOK:"Clear", NCD:"Clear", FEW:"Few clouds", SCT:"Partly cloudy", BKN:"Mostly cloudy", OVC:"Overcast", VV:"Sky obscured" };
  function wxText(code){
    const one = c => { let s = c.replace(/^[+-]/, ""), out = [];
      while (s.length >= 2) { const k = s.slice(0, 2); if (!WX[k]) return ""; out.push(WX[k]); s = s.slice(2); }
      const w = out.join(" ").replace("Showers Rain", "Rain showers").replace("Showers Snow", "Snow showers").replace("Thunderstorm Rain", "Thunderstorm with rain");
      return (c[0] === "-" ? "Light " + w.toLowerCase() : c[0] === "+" ? "Heavy " + w.toLowerCase() : w); };
    return code.split(" ").map(one).filter(Boolean).join(", ");
  }
  const km = (a, b, c, d) => { const r = Math.PI / 180, x = Math.sin((c - a) * r / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin((d - b) * r / 2) ** 2; return 12742 * Math.asin(Math.sqrt(x)); };
  async function net(n){
    const c = cache[n]; if (c && Date.now() - c.at < 15 * 60000) return c.data;
    const r = await fetch("https://mesonet.agron.iastate.edu/api/1/currents.json?network=" + n); if (!r.ok) throw new Error(r.status);
    const data = ((await r.json()).data || []); cache[n] = { at: Date.now(), data }; return data;
  }
  window.EL_metar = async function(lat, lon, a2){
    try {
      const rows = await net(NET[a2] || (a2 + "__ASOS")), now = Date.now();
      let best = null;
      for (const x of rows) {
        if (x.tmpf == null || x.lat == null || !x.utc_valid) continue;
        const mins = (now - Date.parse(x.utc_valid)) / 60000; if (mins > 180 || mins < -10) continue;
        const d = km(lat, lon, x.lat, x.lon); if (d > 120) continue;
        if (!best || d < best.d) best = { x, d, mins };
      }
      if (!best) return null;
      const x = best.x, tC = (x.tmpf - 32) * 5 / 9;
      const text = (x.wxcodes && wxText(x.wxcodes)) || SKY[x.skyc1] || "";
      let name = String(x.name || x.station);
      if (name === name.toUpperCase()) name = name.toLowerCase().replace(/(^|[\s\/(-])([a-z])/g, (m, a, b) => a + b.toUpperCase());
      name = name.replace(/\s+(intl|international|airport|apt|arpt)\.?$/i, "").replace(/\//g, " / ");
      return { tC, tF: x.tmpf, text, name, station: x.station, mins: Math.max(0, Math.round(best.mins)) };
    } catch(e) { return null; }
  };
})();
