/* Earth Watch as a live data terminal (preview 12/17). Peter: "as robust with data as possible, overwhelmingly full of information".
   Numbers come from the page's own live data (Q from /pulse/, EL_EW.data and EL_EW.temps from the Earth Watch globe), plus the
   carry-overs from the paused streams: the aurora forecast (Night, NOAA SWPC) and NASA EPIC's latest photo of the whole Earth (ISS). */
"use strict";
(() => {
  const { esc, n, ago, tm, head, row, none } = TERM;
  const D = () => (window.EL_EW && EL_EW.data) || {}, TT = () => (window.EL_EW && EL_EW.temps) || {};
  try { EL_EW.start("night"); } catch(e) {}   // aurora forecast, carried over from Night
  const ll = (lat, lon) => `${Math.abs(Math.round(lat))}°${lat >= 0 ? "N" : "S"} ${Math.abs(Math.round(lon))}°${lon >= 0 ? "E" : "W"}`;
  const cf = c => `${Math.round(c)}°C · ${Math.round(c * 9 / 5 + 32)}°F`;
  const quakes = () => (typeof Q !== "undefined" && Q.list.length ? Q.list.map(q => ({ mag: q.mag, place: q.place, at: q.time })) : (D().quakes || []));
  const EPIC = { src: null, when: null };
  async function epic(){ try { const a = await (await fetch("https://epic.gsfc.nasa.gov/api/natural")).json(), im = a[a.length - 1]; if (!im) return;
      EPIC.src = `https://epic.gsfc.nasa.gov/archive/natural/${im.date.slice(0, 10).replace(/-/g, "/")}/jpg/${im.image}.jpg`; EPIC.when = new Date(im.date.replace(" ", "T") + "Z"); } catch(e) {} }
  epic(); setInterval(epic, 3 * 3600e3);
  const auroraMax = () => { const a = D().auroraAll || D().aurora || []; return a.length ? Math.max(...a.map(c => c[2])) : null; };
  TERM.start({
    strip: () => { const q = quakes(), big = q.reduce((a, b) => (!a || b.mag > a.mag ? b : a), null), d = D(), am = auroraMax(), t = TT();
      return [["#ffb030", q.length, "Earthquakes M2.5+, 24 h"], ["#ff3b3b", big ? "M" + big.mag.toFixed(1) : "–", "Strongest earthquake, 24 h"],
        ["#ff7a30", q.filter(x => x.mag >= 4.5).length, "Earthquakes M4.5+"], ["#ff5a1f", d.at && d.at.fires ? d.fireN : "–", "Fires seen from space, 24 h"],
        ["#ff3bd0", d.at && d.at.volcanoes ? d.volcanoes.length : "–", "U.S. volcanoes above normal"], ["#ff5ad2", d.storms ? d.storms.length : 0, "Tropical cyclones"],
        ["#ff8a8a", t.hi ? `${Math.round(t.hi.c)}°C` : "–", "Hottest place on Earth"], ["#7fe0a0", am != null ? `${am}%` : "–", "Aurora chance, highest"]]; },
    panels: [
      { id: "tq", x: 72, y: 300, w: 380, h: 360, html: () => { const q = quakes().slice().sort((a, b) => b.at - a.at);
        return head("Latest earthquakes", `${n(q.length)} in 24 h`) + (q.length ? q.slice(0, 10).map(x => row(ago(x.at), esc(x.place || "location not named"), "M" + x.mag.toFixed(1))).join("") : none("Loading USGS")); } },
      { id: "tbig", x: 72, y: 676, w: 380, h: 268, html: () => { const q = quakes().slice().sort((a, b) => b.mag - a.mag).slice(0, 6), mx = q.length ? q[0].mag : 1;
        return head("Strongest in 24 hours") + q.map(x => `<div class="row" style="display:block;padding:3px 0"><div style="display:flex;justify-content:space-between;gap:8px"><span class="b">${esc(x.place)}</span><span class="c">M${x.mag.toFixed(1)}</span></div><div class="bar" style="background:#ff7a30;width:${Math.max(6, x.mag / mx * 100)}%"></div></div>`).join(""); } },
      { id: "tepic", x: 1484, y: 300, w: 364, h: 330, html: () => head("Earth from space", EPIC.when ? `NASA EPIC · ${EPIC.when.toLocaleDateString("en-US", { month: "short", day: "numeric" })}` : "NASA EPIC") +
        (EPIC.src ? `<img class="pic" src="${EPIC.src}" alt="" style="width:260px;margin:6px auto 0">` : none("Loading NASA EPIC")) },
      { id: "ttemp", x: 1484, y: 646, w: 364, h: 132, html: () => { const t = TT();
        return head("Hottest, coldest", t.at ? "NOAA GFS " + tm(t.at) : "") + (t.hi ? row("Hottest", ll(t.hi.lat, t.hi.lon), cf(t.hi.c), 80) + row("Coldest", ll(t.lo.lat, t.lo.lon), cf(t.lo.c), 80) : none("Loading NOAA GFS")); } },
      { id: "tvol", x: 1484, y: 794, w: 364, h: 150, html: () => { const d = D(), v = (d.volcanoes || []).slice().sort((a, b) => (b.level === "WARNING") - (a.level === "WARNING")), s = d.storms || [];
        return head("Volcanoes and storms") + (s.length ? s.slice(0, 1).map(x => row(null, esc(x.name), x.mph ? `${x.mph} mph` : "")).join("") : "") +
          (v.length ? v.slice(0, s.length ? 2 : 3).map(x => row(null, esc(x.name), esc(String(x.level).toLowerCase()))).join("") : none(d.at && d.at.volcanoes ? "No U.S. volcanoes above normal" : "Loading USGS volcanoes")); } }],
    fresh: () => { const a = D().at || {};
      return `Updated · earthquakes <b>${tm(typeof Q !== "undefined" ? Q.at : a.quakes)}</b> · fires <b>${tm(a.fires)}</b> · volcanoes <b>${tm(a.volcanoes)}</b> · storms <b>${tm(a.storms)}</b> · temperatures <b>${tm(TT().at)}</b> · aurora <b>${tm(a.aurora)}</b> · sources: USGS, NASA FIRMS and EPIC, NOAA NHC, GFS and SWPC`; } });
})();
