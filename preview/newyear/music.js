/* Music for the New Year countdown from December 31, 2026 (Peter: the brass bands and party tracks were "too brassy, loud and chaotic", the music "has to be
   more ambient"): the station's six slow ambient pieces from engine/ambient/, 7 minutes each. Original music rendered by tools/ambient/make.py, no samples.
   Long chords, soft notes, no drums and no beat. */
"use strict";
window.NYMUSIC = async () => ["D major", "A minor", "F lydian", "C dorian", "G major", "E mixolydian"]
  .map((key, i) => ({ src: `../../engine/ambient/ambient-${i + 1}.mp3`, title: `Ambient ${i + 1}`, sub: `${key} · original music by Earthlight Radio`, credit: "Made for this station" }));
