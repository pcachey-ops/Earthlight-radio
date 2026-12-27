/* Music for Weather, Earth Watch and Winter Storms from December 27, 2026: six slow ambient pieces of 7 minutes each, made for Earthlight Radio.
   Original music, rendered by tools/ambient/make.py (no samples, no outside recordings), so there is nothing to license or credit to others.
   Long chords, soft notes, no drums and no beat. The files sit next to this one: no outside server is needed. */
"use strict";
window.EL_AMBIENT = (() => {
  const AT = new URL("ambient/", document.currentScript.src).href, KEYS = ["D major", "A minor", "F lydian", "C dorian", "G major", "E mixolydian"];
  const LIST = KEYS.map((key, i) => ({ src:`${AT}ambient-${i + 1}.mp3`, title:`Ambient ${i + 1}`, sub:`${key} · original music by Earthlight Radio`, credit:"Made for this station" }));
  return { LIST, records: async () => LIST.map(r => ({ ...r })) };
})();
