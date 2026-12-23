/* Music for the New Year countdown: the same rules as /newyear/. U.S. military band recordings (works of the U.S. government) and recordings made
   101 or more years ago, public domain compositions only (PIECES), looked up on Wikimedia Commons in the viewer's browser and kept for a day. */
"use strict";
window.NYMUSIC = (() => {
const API = "https://commons.wikimedia.org/w/api.php?origin=*&format=json&action=query&generator=search&gsrnamespace=6&gsrlimit=50" +
  "&prop=imageinfo&iiprop=url|mediatype|size|extmetadata&iiextmetadatafilter=LicenseShortName|DateTimeOriginal|Artist|ObjectName|Categories&gsrsearch=";
const strip = h => String(h || "").replace(/<[^>]*>/g, " ").replace(/&amp;/g, "&").replace(/&#0?39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim();
const clean = t => t.replace(/\.(ogg|oga|opus|flac|wav|mp3)$/i, "").replace(/_/g, " ").replace(/\s+/g, " ").trim();
const mp3 = url => { const m = url.match(/\/wikipedia\/commons\/(\w\/\w\w)\/(.+)$/); return m ? `https://upload.wikimedia.org/wikipedia/commons/transcoded/${m[1]}/${m[2]}/${m[2]}.mp3` : url; };
const isPD = meta => /public domain|^PD\b|PD-/i.test(strip(meta.LicenseShortName && meta.LicenseShortName.value)) || /public domain/i.test(strip(meta.Categories && meta.Categories.value).replace(/\|/g, " "));
const REC_MAX_YEAR = new Date().getUTCFullYear() - 101;
const GOVBAND = /United States (Air Force|Army|Navy|Marine|Coast Guard)|U\.\s?S\.\s(Air Force|Army|Navy|Marine|Coast Guard)|Marine Band|Army Band|Navy Band|Air Force Band|Coast Guard Band/i;
const PIECES = [ // public domain compositions: [match, title shown]
  [/auld lang syne/i, "Auld Lang Syne"], [/blue danube|sch[öo]nen blauen donau/i, "The Blue Danube (Johann Strauss II, 1867)"],
  [/radetzky/i, "Radetzky March (Johann Strauss I, 1848)"], [/emperor waltz|kaiser-?walzer/i, "Emperor Waltz (Johann Strauss II, 1889)"],
  [/tales from the vienna woods|geschichten aus dem wiener ?wald/i, "Tales from the Vienna Woods (Johann Strauss II, 1868)"],
  [/fledermaus/i, "Die Fledermaus (Johann Strauss II, 1874)"], [/thunder and lightning|unter donner und blitz/i, "Thunder and Lightning Polka (Johann Strauss II, 1868)"],
  [/wine,? women and song|wein,? weib und gesang/i, "Wine, Women and Song (Johann Strauss II, 1869)"], [/voices of spring|fr[üu]hlingsstimmen/i, "Voices of Spring (Johann Strauss II, 1882)"],
  [/pizzicato polka/i, "Pizzicato Polka (Johann and Josef Strauss, 1869)"], [/tritsch.?tratsch/i, "Tritsch-Tratsch-Polka (Johann Strauss II, 1858)"],
  [/morning papers|morgenbl[äa]tter/i, "Morning Papers (Johann Strauss II, 1863)"], [/gypsy baron|zigeunerbaron/i, "The Gypsy Baron (Johann Strauss II, 1885)"]];
const NOT_PD = /medley|arr\. by .*20[0-9]{2}/i;
const MUSIC_QUERIES = ["filetype:audio Auld Lang Syne", "filetype:audio Blue Danube", "filetype:audio Radetzky March", "filetype:audio Strauss waltz band",
  "filetype:audio Strauss Marine Band", "filetype:audio Fledermaus overture", "filetype:audio Emperor Waltz", "filetype:audio Tales from the Vienna Woods"];
const YR = /\b(18[89]\d|19[0-3]\d)\b/;
// Checked by hand on Commons (public domain, U.S. Marine Band, 1992), so there is always one recording even if the lookup is refused.
const SEED = [{ src: "https://upload.wikimedia.org/wikipedia/commons/e/ef/USMC_Band_-_Radetzky_March.mp3", alt: ["https://upload.wikimedia.org/wikipedia/commons/b/b9/STRAUSS_Radetzky_March_-_%22The_President%27s_Own%22_U.S._Marine_Band.opus"],
  title: "Radetzky March (Johann Strauss I, 1848)", sub: "United States Marine Band · U.S. government work, public domain", credit: "Public domain recording · Wikimedia Commons" }];
async function records(){ const seen = new Set(SEED.map(s => s.src).concat(...SEED.map(s => s.alt))), list = [...SEED];
  for (const q of MUSIC_QUERIES) { try {
    const j = await K.json(API + encodeURIComponent(q));
    for (const p of Object.values((j.query || {}).pages || {})) { const ii = (p.imageinfo || [])[0]; if (!ii || ii.mediatype !== "AUDIO") continue;
      const meta = ii.extmetadata || {}, title = p.title.slice(5), url = ii.url.split("?")[0], artist = strip(meta.Artist && meta.Artist.value);
      if (seen.has(url) || !isPD(meta) || /\.mid$/i.test(url) || NOT_PD.test(title)) continue;
      const piece = PIECES.find(([re]) => re.test(title + " " + strip(meta.ObjectName && meta.ObjectName.value))); if (!piece) continue;
      if (ii.duration && (ii.duration < 60 || ii.duration > 900)) continue;
      const band = GOVBAND.test(title + " " + artist), ym = (strip(meta.DateTimeOriginal && meta.DateTimeOriginal.value) + " " + title).match(YR), year = ym ? +ym[1] : null;
      let sub;
      if (band) { const parts = clean(title).split(/\s+-\s+/); sub = [(parts.slice(1).join(", ") || artist).slice(0, 90), "U.S. government work, public domain"].filter(Boolean).join(" · "); }
      else if (year && year <= REC_MAX_YEAR) sub = [artist.slice(0, 80), "recorded " + year].filter(Boolean).join(" · ");
      else continue;
      seen.add(url); list.push({ src: /\.mp3$/i.test(url) ? url : mp3(url), alt:[url], title: piece[1], sub, credit:"Public domain recording · Wikimedia Commons" }); }
  } catch(e) {} }
  return list;
}
return async () => { const k = "nymusic"; let l = null;
  try { const c = JSON.parse(localStorage.getItem(k)); if (c && Date.now() - c.t < 864e5 && c.l.length) l = c.l; } catch(e) {}
  if (!l) { l = await records(); if (l.length > SEED.length) try { localStorage.setItem(k, JSON.stringify({ t: Date.now(), l })); } catch(e) {} }
  return l; };
})();
