/* Visitor counter (GoatCounter: no cookies, no personal data, no consent banner needed).
   Counts one visit per page load on earthlightradio.com only. Never runs in ?stream (the YouTube
   stream servers' own browsers), with ?nocount, inside a frame, or when a combo page re-runs it.
   Stats: https://earthlightradio.goatcounter.com */
(function () {
  try {
    var q = new URLSearchParams(location.search);
    if (window.__elCounted || q.has("stream") || q.has("nocount") || window.top !== window.self) return;
    if (location.hostname !== "earthlightradio.com" && location.hostname !== "www.earthlightradio.com") return;
    window.__elCounted = true;
    window.goatcounter = { path: location.pathname };   // count /night/ not /night/?v=61
    var s = document.createElement("script");
    s.async = true;
    s.src = "https://gc.zgo.at/count.js";
    s.setAttribute("data-goatcounter", "https://earthlightradio.goatcounter.com/count");
    document.head.appendChild(s);
  } catch (e) {}
})();
