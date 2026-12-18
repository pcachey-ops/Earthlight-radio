/* Earthlight rotation schedule logic, shared by the rotation page and the TV guide (/guide/).
   Normal time: one station per block_hours block (block n = floor(t / block), station = stations[(n + offset) % count]).
   Specials (schedule.json "specials": Christmas Eve, New Year) replace whatever block they overlap, from their start to their end;
   a block cut by a special keeps its station for the part outside the special. */
(function(){
  const H = S => S.block_hours * 3600e3;
  const ms = s => Date.parse(s);
  const stationOf = (S, n) => S.stations[((n + (S.offset||0)) % S.stations.length + S.stations.length) % S.stations.length];
  const specials = S => (S.specials || []).filter(x => x && x.path && ms(x.start) < ms(x.end));
  /* the segment on air at time t: {id, st, start, end, special} ; id is unique per segment (block number, or the special's id) */
  function segAt(S, t){
    for (const x of specials(S)) if (ms(x.start) <= t && t < ms(x.end)) return { id: x.id, st: x, start: ms(x.start), end: ms(x.end), special: true };
    const n = Math.floor(t / H(S)); let start = n * H(S), end = (n + 1) * H(S);
    for (const x of specials(S)) { const a = ms(x.start), b = ms(x.end);
      if (a > t && a < end) end = a;          // a special starts later in this block
      if (b <= t && b > start) start = b; }   // a special ended earlier in this block
    return { id: n, st: stationOf(S, n), start, end, special: false };
  }
  /* the segments from the one on air at t until t + hours */
  function list(S, t, hours){
    const out = []; let s = segAt(S, t);
    while (s.start < t + hours * 3600e3 && out.length < 200) { out.push(s); s = segAt(S, s.end); }
    return out;
  }
  window.ROT = { segAt, list, stationOf, H };
})();
