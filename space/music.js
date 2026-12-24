/* Music for Sky & Space: a fixed list of slow Chopin piano pieces from "Musopen: The Complete Chopin Collection" at the Internet Archive.
   Uploaded there by Musopen itself and released under CC0 (public domain); license and file names checked December 24, 2026:
   https://archive.org/details/musopen-chopin . Played softly, with a slow fade in at the start of each piece. No live search. */
"use strict";
window.SPACEMUSIC = (() => {
  const AT = "https://archive.org/download/musopen-chopin/", VOL = .42, FADE = 9000, REST = 5000;
  const LIST = [["Nocturne Op. 9 no. 2 in E flat major.mp3", "Nocturne in E-flat, Op. 9 No. 2"], ["NocturneOp27No2.mp3", "Nocturne in D-flat, Op. 27 No. 2"], ["Nocturne B. 49 in C sharp minor 'Lento con gran espressione' (1).mp3", "Nocturne in C-sharp minor, B. 49"],
    ["Nocturne Op. 55 no. 2 in E flat major.mp3", "Nocturne in E-flat, Op. 55 No. 2"], ["Prelude Op. 28 no. 13.mp3", "Prelude in F-sharp, Op. 28 No. 13"], ["NocturneOp.72No.1InEMinor.mp3", "Nocturne in E minor, Op. 72 No. 1"], ["Nocturne Op. 32 no. 1 in B major.mp3", "Nocturne in B, Op. 32 No. 1"],
    ["Prelude Op. 28 no. 15.mp3", "Prelude in D-flat, Op. 28 No. 15"], ["NocturneOp.9No.1InBFlatMinor.mp3", "Nocturne in B-flat minor, Op. 9 No. 1"], ["Nocturne Op. 55 no. 1 in F minor.mp3", "Nocturne in F minor, Op. 55 No. 1"], ["Nocturne Op. 62 no. 2 in E major.mp3", "Nocturne in E, Op. 62 No. 2"], ["Nocturne B. 108 in C minor.mp3", "Nocturne in C minor, B. 108"]];
  const el = new Audio(); el.preload = "none"; let i = Math.floor(Date.now() / 36e5) % LIST.length, on = false, playing = false, timer = 0, fails = 0;
  const later = (f, ms) => { clearTimeout(timer); timer = setTimeout(f, ms); };
  function play(){ if (!on) return; playing = false; el.volume = 0; el.src = AT + encodeURIComponent(LIST[i][0]); el.play().catch(e => { if (e && e.name === "NotAllowedError") { on = false; api.onchange(); } }); }   // other failures arrive as "error"
  const skip = ms => { playing = false; i = (i + 1) % LIST.length; api.onchange(); later(play, ms); };
  el.addEventListener("playing", () => { playing = true; fails = 0; api.onchange(); });
  el.addEventListener("ended", () => skip(REST));
  el.addEventListener("error", () => { if (on && el.getAttribute("src")) skip(Math.min(6e5, 4000 * 2 ** fails++)); });
  /* volume follows the position in the piece: up at the start, down at the end */
  setInterval(() => { if (!playing) return; const a = el.currentTime * 1000 / FADE, b = isFinite(el.duration) ? (el.duration - el.currentTime) * 1000 / 4000 : 1, k = Math.max(0, Math.min(1, a, b)); el.volume = VOL * k * k; }, 120);
  /* a stalled download: move on */ let last = -1; setInterval(() => { if (!on || !playing) return; if (el.currentTime === last) skip(1000); last = el.currentTime; }, 30e3);
  const api = { LIST, el, onchange(){}, get on(){ return on; }, get title(){ return on && playing ? "Chopin, " + LIST[i][1] : ""; },
    start(){ on = true; play(); api.onchange(); }, stop(){ on = playing = false; clearTimeout(timer); el.pause(); el.removeAttribute("src"); el.load(); api.onchange(); } };
  return api;
})();
