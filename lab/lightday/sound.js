/* The sound of One Light-Day is made here, live, from the same events that are drawn: no recordings.
   A sunrise is a rising three-note chord (higher the farther north the city), an earthquake a low long note (lower and longer the stronger it is),
   a weather report a short plucked note, a launch a climbing run. The quiet chord underneath changes every quarter of the record. */
"use strict";
window.TONE = (() => {
  let x, dry, wet, pad = [], root = 0; const A = K.audio;
  const CH = [[146.83, 220, 277.18, 329.63], [123.47, 185, 293.66, 369.99], [98, 196, 246.94, 369.99], [110, 220, 277.18, 329.63]];   // D major 7 (no 7th doubled), B minor, G major 7, A major
  const SC = [293.66, 329.63, 369.99, 440, 493.88, 587.33, 659.26, 739.99, 880, 987.77, 1174.66];                                       // D major pentatonic with the A string's neighbours: fits all four chords
  function build(){ if (x || !A.ctx) return; x = A.ctx; dry = x.createGain(); dry.gain.value = .8; dry.connect(A.out);
    const n = x.sampleRate * 5, b = x.createBuffer(2, n, x.sampleRate); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let l = 0; for (let i = 0; i < n; i++) { const t = i / n; l += (Math.random() * 2 - 1 - l) * (.5 - .42 * t); d[i] = l * Math.pow(1 - t, 3.2); } }
    const v = x.createConvolver(); v.buffer = b; wet = x.createGain(); wet.gain.value = .55; wet.connect(v); v.connect(A.out);
    for (let i = 0; i < 4; i++) { const o = x.createOscillator(), o2 = x.createOscillator(), g = x.createGain(), f = x.createBiquadFilter(), l = x.createOscillator(), lg = x.createGain();
      o.type = "triangle"; o2.type = "sine"; o2.detune.value = 5; f.type = "lowpass"; f.frequency.value = 420; g.gain.value = 0; g.gain.linearRampToValueAtTime([.075, .05, .034, .024][i], x.currentTime + 6);
      l.frequency.value = .045 + i * .017; lg.gain.value = .012; l.connect(lg).connect(g.gain); o.connect(f); o2.connect(f); f.connect(g); g.connect(dry); g.connect(wet); o.frequency.value = o2.frequency.value = CH[0][i]; o.start(); o2.start(); l.start(); pad.push([o, o2]); } }
  function note(f, v, a, d, when, type){ if (!A.on || !x) return; const t = x.currentTime + (when || 0), o = x.createOscillator(), h = x.createOscillator(), g = x.createGain(), hg = x.createGain(); o.type = type || "sine"; o.frequency.value = f; h.frequency.value = f * 2.002; hg.gain.value = .16;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.setTargetAtTime(0, t + a, d / 4); o.connect(g); h.connect(hg).connect(g); g.connect(dry); g.connect(wet); o.start(t); h.start(t); o.stop(t + a + d * 1.6); h.stop(t + a + d * 1.6); }
  const near = (f, list) => list.reduce((a, b) => Math.abs(b - f) < Math.abs(a - f) ? b : a);
  return { build,
    chord(i){ i = ((i % 4) + 4) % 4; if (i === root) return; root = i; if (x) pad.forEach((p, k) => p.forEach(o => o.frequency.setTargetAtTime(CH[i][k], x.currentTime, 1.4))); },
    play(e){ build(); const c = CH[root];
      if (e.kind === "sun") { const s = Math.round(K.clamp((e.lat + 45) / 110, 0, 1) * 5); [0, 2, 4].forEach((k, i) => note(near(SC[s + k], SC), .085 - i * .014, .05, 3.6, i * .24)); }
      else if (e.kind === "quake") note(c[0] / (e.mag >= 6 ? 2 : 1), K.clamp(.1 + (e.mag - 4) * .06, .1, .26), .16, 3 + (e.mag - 4) * 1.6, 0, "triangle");
      else if (e.kind === "launch") [0, 1, 2, 3, 5, 7].forEach((k, i) => note(SC[k], .06, .02, 2.2, i * .13));
      else if (e.kind === "year") [[0, .09], [3, .06]].forEach(([k, v], i) => note(SC[(e.i * 3 + k) % 8 + 1], v, .03, 4.4, i * .32));
      else if (e.kind === "hello") [0, 2, 5].forEach((k, i) => note(SC[(e.i * 2 + k) % 9], .055, .6, 4.5, i * .5));
      else note(near(c[1] * 2, SC), .075, .008, 1.7); } };
})();
