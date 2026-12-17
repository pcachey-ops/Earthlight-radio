/* Launch & Sky as a live data terminal (preview 12/17). Peter: "as robust with data as possible, overwhelmingly full of information".
   Launches from Launch Library 2 (The Space Devs), the ISS position from CelesTrak orbit data (carried over from the paused ISS stream),
   the Moon, meteor showers and eclipses computed or listed in the page. */
"use strict";
(() => {
  const { esc, n, tm, head, row, none } = TERM;
  const D = () => (window.EL_SKYG && EL_SKYG.data) || {};
  try { EL_SKYG.start("sky"); } catch(e) {}
  const L = () => (D().launches || []).filter(l => l.net > Date.now() - 3600e3);
  const tminus = d => { let s = Math.round((d - Date.now()) / 1000); const neg = s < 0; s = Math.abs(s); const dd = Math.floor(s / 86400), h = Math.floor(s / 3600) % 24, m = Math.floor(s / 60) % 60, ss = s % 60;
    return (neg ? "T+" : "T−") + (dd ? `${dd}d ${h}h` : h ? `${h}h ${String(m).padStart(2, "0")}m` : `${m}m ${String(ss).padStart(2, "0")}s`); };
  const when = d => `${d.toLocaleDateString("en-US", { timeZone: EL.TZ, weekday: "short", month: "short", day: "numeric" })} ${EL.fmtTime(d)}`;
  const inDays = d => { const x = Math.round((d - Date.now()) / 864e5); return x <= 0 ? "today" : x === 1 ? "tomorrow" : `in ${x} days`; };
  const ll = (lat, lon) => `${Math.abs(lat).toFixed(1)}°${lat >= 0 ? "N" : "S"} ${Math.abs(lon).toFixed(1)}°${lon >= 0 ? "E" : "W"}`;
  const gc = (a, b, c, d) => { const R = Math.PI / 180, x = Math.sin((c - a) * R / 2) ** 2 + Math.cos(a * R) * Math.cos(c * R) * Math.sin((d - b) * R / 2) ** 2; return 2 * Math.asin(Math.sqrt(x)); };
  const iss = () => { try { const now = new Date(), p = EL_SKYG.issNow(now), q = EL_SKYG.issNow(new Date(now.getTime() + 60000)); if (!p) return null;
    return Object.assign(p, { kmh: q ? Math.round(gc(p.lat, p.lon, q.lat, q.lon) * (6371 + p.alt) * 60) : null }); } catch(e) { return null; } };
  const shower = () => (typeof nextShower === "function" ? nextShower() : null), ecl = () => (typeof ECLIPSES !== "undefined" ? ECLIPSES.filter(e => e.at > Date.now()) : []);
  TERM.start({
    strip: () => { const l = L(), nx = l.find(x => x.net > Date.now()), s = iss(), sh = shower(), m = EL.moonPhase(new Date()), e = ecl()[0];
      return [["#ffb030", nx ? tminus(nx.net) : "–", nx ? `Next launch: ${nx.rocket}` : "Next launch"], ["#ff7a30", l.filter(x => x.net - Date.now() < 864e5).length, "Launches in the next 24 h"],
        ["#ffd23a", l.length, "Launches in the next 14 days"], ["#7fd0ff", s ? `${Math.round(s.alt)} km` : "–", "ISS altitude now"],
        ["#5aa8ff", s && s.kmh ? n(s.kmh) : "–", "ISS speed, km/h"], ["#c39bff", sh ? inDays(sh.at) : "–", sh ? `${sh.name} peak` : "Next meteor shower"],
        ["#e6e6e6", `${Math.round(m.illum * 100)}%`, `Moon lit · ${m.name}`], ["#ff5ad2", e ? inDays(e.at) : "–", e ? e.kind : "Next eclipse"]]; },
    panels: [
      { id: "tsched", x: 72, y: 300, w: 380, h: 400, html: () => { const l = L();
        return head("Launch schedule", `${l.length} in 14 days`) + (l.length ? l.slice(0, 10).map(x => `<div class="row" style="display:block;padding:4px 0"><div style="display:flex;justify-content:space-between;gap:8px"><span class="b" style="font-weight:600">${esc(x.rocket)}</span><span class="c" style="font-size:15px">${tminus(x.net)}</span></div><div style="font-size:13px;color:rgba(238,243,255,.62);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(when(x.net))} · ${esc(x.place)}</div></div>`).join("") : none("Loading Launch Library 2")); } },
      { id: "tprov", x: 72, y: 716, w: 380, h: 228, html: () => { const c = {}; for (const x of L()) { const k = x.provider || "Other"; c[k] = (c[k] || 0) + 1; }
        const t = Object.entries(c).sort((a, b) => b[1] - a[1]).slice(0, 5), mx = t.length ? t[0][1] : 1;
        return head("Who is launching, 14 days") + t.map(([k, v]) => `<div class="row" style="display:block;padding:3px 0"><div style="display:flex;justify-content:space-between;gap:8px"><span class="b">${esc(k)}</span><span class="c">${v}</span></div><div class="bar" style="background:#ffb030;width:${Math.max(6, v / mx * 100)}%"></div></div>`).join(""); } },
      { id: "tnext", x: 1484, y: 300, w: 364, h: 330, html: () => { const x = L().find(l => l.net > Date.now() - 3600e3); if (!x) return head("Next launch") + none("Loading Launch Library 2");
        return head("Next launch", esc(x.statusName || x.status)) + `<div style="font-size:24px;font-weight:800;margin:4px 0 2px">${esc(x.rocket)}</div><div style="font-size:17px;color:#ffd9a0;margin-bottom:6px">${esc(x.mission)}</div>` +
          row("Launch", esc(when(x.net)), null, 86) + row("By", esc(x.provider), null, 86) + row("From", esc(x.pad), null, 86) + row("Orbit", esc(x.orbit || "–"), null, 86) +
          row("Window", x.ws && x.we ? `${EL.fmtTime(x.ws)} to ${EL.fmtTime(x.we)}` : "–", null, 86) +
          (x.desc ? `<div style="font-size:14px;line-height:1.35;color:rgba(238,243,255,.72);margin-top:6px;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden">${esc(x.desc)}</div>` : ""); } },
      { id: "tiss", x: 1484, y: 646, w: 364, h: 150, html: () => { const s = iss();
        return head("Space station now", "CelesTrak orbit") + (s ? row("Over", ll(s.lat, s.lon), null, 86) + row("Altitude", `${Math.round(s.alt)} km · ${n(Math.round(s.alt * .621))} mi`, null, 86) + row("Speed", s.kmh ? `${n(s.kmh)} km/h · ${n(Math.round(s.kmh * .621))} mph` : "–", null, 86) : none("Loading the orbit")); } },
      { id: "tsky", x: 1484, y: 812, w: 364, h: 132, html: () => { const sh = shower(), e = ecl()[0];
        return head("Sky calendar") + (sh ? row(null, `${esc(sh.name)} peak · ${sh.zhr} an hour`, inDays(sh.at)) : "") + (e ? row(null, esc(e.kind), inDays(e.at)) : "") +
          (ecl()[1] ? row(null, esc(ecl()[1].kind), inDays(ecl()[1].at)) : ""); } }],
    fresh: () => { const a = D().at || {};
      return `Updated · launches <b>${tm(a.launches)}</b> · ISS orbit <b>${tm(a.iss)}</b> · countdowns and the Moon computed in this page every second · sources: Launch Library 2 (The Space Devs), CelesTrak, NASA eclipse tables, International Meteor Organization`; } });
})();
