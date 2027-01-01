/* The one-timer look (12/31, Peter: "Go look at competitors and make ours better"). The countdowns with the most viewers that morning showed one place, one
   huge timer and fireworks, the whole time. So: New York's timer over moving fireworks, with the next midnight and the other U.S. time zones underneath.
   After New York's midnight the big timer moves on to the next midnight. The last 20 seconds and the party at every midnight stay as they were (ny.js).
   The fireworks are an animation made for this page (tools/newyear/fireworks.py); the small label says so. The earlier look: ?look=old. */
"use strict";
window.NYONE = (() => {
  if (!NYSHOW.ONE) return null;
  document.body.classList.add("one"); const el = document.createElement("section"); el.id = "one";
  el.innerHTML = `<video muted playsinline loop autoplay src="clips/fire.mp4"></video><div class="k">Countdown to 2027</div><div class="d"></div><div class="p"></div><div class="row"></div><div class="cr">Animated fireworks</div>`;
  document.body.insertBefore(el, document.getElementById("big")); const v = el.children[0]; v.muted = true; v.play().catch(() => {});
  const [, , D, P, R] = el.children, esc = K.esc, set = NYSHOW.set, P2 = n => String(n).padStart(2, "0"), nm = c => c.name.split(",")[0], flag = c => NYDATA.FLAG[c.id] ? `<img src="flags/${NYDATA.FLAG[c.id]}.svg" alt="">` : "";
  const hms = ms => { const s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600); return (h ? h + ":" + P2(Math.floor(s / 60) % 60) : Math.floor(s / 60)) + ":" + P2(s % 60); };
  let guest = null, gt = 0;
  const cell = (cls, a, c, t) => `<div class="${cls}"><span>${a}</span><b>${t >= c.at ? "2027!" : hms(c.at - t)}</b></div>`;
  function tick(){ if (v.paused) v.play().catch(() => {}); const { C, now, nextZone } = window.NY, t = now(), z = nextZone(t), g = t < C.newyork.at ? C.newyork : z && z.cities[0];
    if (!g) { set(D, "<b>2027</b>"); set(P, "It is 2027 everywhere on Earth"); set(R, ""); el.children[1].textContent = "Happy New Year"; return; }
    const s = Math.max(0, Math.ceil((g.at - t) / 1000)), H = Math.floor(s / 3600);
    set(D, [[H, "hours"], [Math.floor(s / 60) % 60, "minutes"], [s % 60, "seconds"]].map(([n, w]) => `<div><b>${P2(n)}</b><i>${w}</i></div>`).join(""));
    set(P, `until midnight in <b>${esc(nm(g))}</b>`);
    const own = guest && performance.now() < gt, nx = own ? guest : z.cities[0];
    set(R, cell("n", own ? `${esc(guest.who && guest.who !== "You" ? guest.who + ": " : "")}${flag(nx)}${esc(nm(nx))}` : `Next: ${flag(nx)}${esc(nm(nx))}`, nx, t) + [["chicago", "Central"], ["denver", "Mountain"], ["losangeles", "Pacific"]].map(([id, n]) => cell("", n, C[id], t)).join("")); }
  return { tick, visit(c, name){ c.who = name; guest = c; gt = performance.now() + 14e3; } };
})();
