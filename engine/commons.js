/* Earthlight: freely licensed HD video from Wikimedia Commons.
   COMMONS.videos(queries, opts) searches Commons, keeps only files whose license is public domain, CC0, CC BY or CC BY-SA,
   that are landscape and at least opts.minWidth pixels wide, and returns playlist items whose credit line names the
   creator and the license, as CC BY and CC BY-SA require. Files whose titles match opts.skip are left out. */
(function(){
  "use strict";
  const API = "https://commons.wikimedia.org/w/api.php?origin=*&format=json&action=query&generator=search&gsrnamespace=6&gsrlimit=50" +
    "&prop=imageinfo&iiprop=url|mediatype|size|user|extmetadata&iiextmetadatafilter=LicenseShortName|Artist|ObjectName|UsageTerms&gsrsearch=";
  const strip = h => String(h || "").replace(/<[^>]*>/g, " ").replace(/&amp;/g, "&").replace(/&#0?39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
  const OK = /^(cc0|cc[ -]by(-sa)?( \d\.\d)?( [a-z-]+)?|public domain|pd\b|pd-)/i;   // allowed licenses
  const NO = /\b(nc|nd|gfdl)\b/i;                                                    // never: non-commercial, no-derivatives, GFDL-only
  function licenseOf(meta){ const l = strip(meta.LicenseShortName && meta.LicenseShortName.value); return OK.test(l) && !NO.test(l) ? l : null; }
  // production copies with slates, timecode or editor watermarks burned in, and 3D renders: never on air
  const EDIT = /rough[ _-]?cut|b[ _-]?roll|\d+[ _-]shot[ _-]sequence|\bslate\b|\bTRT\b|kinemaster|watermark|3d[ _-]model|model of|screen ?record/i;
  const clean = t => t.replace(/\.(webm|ogv|ogg|mp4|mpg|mpeg)$/i, "").replace(/_/g, " ").replace(/\s+/g, " ").trim();
  function transcode(url, suffix){
    const m = url.match(/\/wikipedia\/commons\/(\w\/\w\w)\/(.+)$/); return m ? `https://upload.wikimedia.org/wikipedia/commons/transcoded/${m[1]}/${m[2]}/${m[2]}${suffix}` : null; }
  async function search(q){
    const r = await fetch(API + encodeURIComponent(q)); if (!r.ok) throw new Error(r.status);
    const j = await r.json(), out = [];
    for (const p of Object.values((j.query || {}).pages || {})) {
      const ii = (p.imageinfo || [])[0]; if (!ii || ii.mediatype !== "VIDEO") continue;
      out.push({ title: p.title.slice(5), page: ii.descriptionurl || "", url: ii.url.split("?")[0], w: ii.width || 0, h: ii.height || 0, dur: ii.duration || 0, user: ii.user || "", meta: ii.extmetadata || {} });
    }
    return out;
  }
  async function videos(queries, opts){
    opts = Object.assign({ minWidth: 1280, minDur: 20, maxDur: 3600, skip: null, maxView: 5 }, opts || {});
    const seen = new Set(), list = [];
    await Promise.all(queries.map(async q => {
      let found = []; try { found = await search(q); } catch(e) { return; }
      for (const f of found) {
        if (seen.has(f.url)) continue;
        const lic = licenseOf(f.meta); if (!lic) continue;
        if (f.w < opts.minWidth || (f.h && f.h > f.w)) continue;                  // HD and landscape only
        if (f.dur && (f.dur < opts.minDur || f.dur > opts.maxDur)) continue;
        if (opts.skip && opts.skip.test(f.title)) continue;
        if (EDIT.test(f.title) || (opts.must && !opts.must.test(f.title))) continue;   // editing copies, and files whose title doesn't name the subject
        seen.add(f.url);
        const by = (strip(f.meta.Artist && f.meta.Artist.value) || f.user).replace(/^User:/i, "").slice(0, 60);
        // the converted WebM copies play on more phones and load faster than large originals
        const alts = [".1080p.vp9.webm", ".720p.vp9.webm", ".1080p.webm", ".720p.webm", ".480p.vp9.webm"].map(x => transcode(f.url, x)).filter(Boolean);
        list.push({ src: alts[0] || f.url, alt: [...alts.slice(1), f.url], maxView: opts.maxView,
          credit: `Video: ${by || "Wikimedia Commons contributor"} · ${lic} · Wikimedia Commons`,
          label: clean(strip(f.meta.ObjectName && f.meta.ObjectName.value) || f.title).slice(0, 90), license: lic });
      }
    }));
    return list.sort(() => Math.random() - .5);
  }
  window.COMMONS = { videos, search, licenseOf, strip };
})();
