/* Music for the private test pages: only recordings by U.S. military bands (works of the U.S. government) that Wikimedia Commons
   marks public domain, and only when the composition is public domain too. The list is looked up in the viewer's browser and kept for a day.
   LABMUSIC("christmas") = the Christmas jazz used on the live streams; LABMUSIC("planets") = Gustav Holst, The Planets (1914 to 1917). */
"use strict";
window.LABMUSIC = (() => {
const API = "https://commons.wikimedia.org/w/api.php?origin=*&format=json&action=query&generator=search&gsrnamespace=6&gsrlimit=50" +
  "&prop=imageinfo&iiprop=url|mediatype|size|extmetadata&iiextmetadatafilter=LicenseShortName|DateTimeOriginal|Artist|ObjectName|Categories&gsrsearch=";
const strip = h => String(h || "").replace(/<[^>]*>/g, " ").replace(/&amp;/g, "&").replace(/&#0?39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim();
const isPD = meta => /public domain|^PD\b|PD-/i.test(strip(meta.LicenseShortName && meta.LicenseShortName.value)) || /public domain/i.test(strip(meta.Categories && meta.Categories.value).replace(/\|/g, " "));
const clean = t => t.replace(/\.(ogg|oga|opus|flac|wav|mp3)$/i, "").replace(/_/g, " ").replace(/\s+/g, " ").trim();
const mp3 = url => { const m = url.match(/\/wikipedia\/commons\/(\w\/\w\w)\/(.+)$/); return m ? `https://upload.wikimedia.org/wikipedia/commons/transcoded/${m[1]}/${m[2]}/${m[2]}.mp3` : url; };
/* U.S. military band recordings: public domain as works of the U.S. government, only when the composition is in the public domain too */
const GOVBAND = /United States (Air Force|Army|Navy|Marine|Coast Guard)|U\.\s?S\.\s(Air Force|Army|Navy|Marine|Coast Guard)|USAF |Air Force (Band|Academy Band|Reserve Band)|Marine Band|Army Band|Navy Band|Coast Guard Band/i;
const PD_SONGS = [ // compositions published before 1930: [match, title shown]
  [/silent night|stille nacht/i, "Silent Night"], [/o holy night|cantique de no[eë]l/i, "O Holy Night"], [/joy to the world/i, "Joy to the World"],
  [/hark!? the herald/i, "Hark! The Herald Angels Sing"], [/o come,? all ye faithful|adeste fideles/i, "O Come, All Ye Faithful"], [/o come,? o come,? emmanuel/i, "O Come, O Come, Emmanuel"],
  [/it came upon the midnight clear/i, "It Came Upon the Midnight Clear"], [/good king wenceslas/i, "Good King Wenceslas"], [/deck the hall/i, "Deck the Halls"],
  [/we wish you a merry christmas/i, "We Wish You a Merry Christmas"], [/god rest ye merry/i, "God Rest Ye Merry, Gentlemen"], [/first no[ew]l/i, "The First Noel"],
  [/little town of bethlehem/i, "O Little Town of Bethlehem"], [/away in a manger/i, "Away in a Manger"], [/we three kings/i, "We Three Kings"],
  [/angels we have heard/i, "Angels We Have Heard on High"], [/jingle bells/i, "Jingle Bells"], [/o christmas tree|tannenbaum/i, "O Christmas Tree"],
  [/wassail/i, "Here We Come A-wassailing"], [/bleak midwinter/i, "In the Bleak Midwinter"], [/go tell it on the mountain/i, "Go Tell It on the Mountain"],
  [/coventry carol/i, "Coventry Carol"], [/what child is this/i, "What Child Is This?"], [/up on the house ?top/i, "Up on the Housetop"],
  [/jolly old st\.? nicholas/i, "Jolly Old St. Nicholas"], [/twelve days of christmas/i, "The Twelve Days of Christmas"], [/ding,? dong,? merrily/i, "Ding Dong Merrily on High"],
  [/gesu bambino/i, "Gesù Bambino"], [/le divin enfant|il est n[ée]/i, "Il est né, le divin Enfant"], [/moon of wintertime|huron carol/i, "'Twas in the Moon of Wintertime"],
  [/nutcracker|sugar plum|waltz of the flowers/i, "The Nutcracker (Tchaikovsky)"], [/i saw three ships/i, "I Saw Three Ships"], [/lo,? how a rose/i, "Lo, How a Rose E'er Blooming"],
  [/o holy night/i, "O Holy Night"], [/christians,? awake/i, "Christians, Awake"], [/good christian men,? rejoice|in dulci jubilo/i, "Good Christian Men, Rejoice"],
  [/once in royal david/i, "Once in Royal David's City"], [/angels from the realms/i, "Angels from the Realms of Glory"], [/jauchzet,? frohlocket/i, "Jauchzet, frohlocket (Bach)"],
  [/hallelujah chorus|messiah/i, "Hallelujah (Handel, Messiah)"], [/patapan/i, "Patapan"], [/bring a torch|jeanette,? isabella/i, "Bring a Torch, Jeannette, Isabella"]];
const NOT_PD = /medley|celebration of|overture|prelude|fantasy on|sleigh ride|christmas song|white christmas|rudolph|frosty|let it snow|winter wonderland|santa claus is|little drummer|carol of the bells|holly jolly|rockin|have yourself|silver bells|home for|back home|blue christmas|feliz|grown-up|march of the toys/i;
const JAZZ = /jazz|airmen of note|army blues|commodores|jazz ambassadors|big band|swing|falconaires|rhythm in blue|high flight|nightwatch|four star|blues/i;
const BAND_QUERIES = ["filetype:audio Christmas Airmen of Note", "filetype:audio Christmas jazz Air Force Band", "filetype:audio Christmas Army Blues", "filetype:audio Christmas Navy Band Commodores",
  "filetype:audio Christmas Jazz Ambassadors", "filetype:audio Christmas jazz band", "filetype:audio jingle bells jazz","filetype:audio Christmas United States Air Force Band", "filetype:audio Christmas Air Force Band Rockies", "filetype:audio carol United States Air Force Band",
  "filetype:audio Christmas United States Marine Band", "filetype:audio Christmas United States Army Band", "filetype:audio Christmas United States Navy Band",
  "filetype:audio Silent Night band"];
const HOLST_QUERIES = ["filetype:audio Holst Marine Band", "filetype:audio Holst Planets Air Force Band", "filetype:audio Holst Planets Army Band", "filetype:audio Holst Navy Band"];
const HOLST = [[/neptune/i, "Neptune"], [/venus/i, "Venus"], [/saturn/i, "Saturn"], [/mars/i, "Mars"], [/jupiter/i, "Jupiter"], [/uranus/i, "Uranus"], [/mercury/i, "Mercury"]];
async function find(kind){ const seen = new Set(), list = []; let bad = 0;
  for (const q of kind === "planets" ? HOLST_QUERIES : BAND_QUERIES) { try { const j = await K.json(API + encodeURIComponent(q));
    for (const p of Object.values((j.query || {}).pages || {})) { const ii = (p.imageinfo || [])[0]; if (!ii || ii.mediatype !== "AUDIO") continue;
      const meta = ii.extmetadata || {}, title = p.title.slice(5), url = ii.url.split("?")[0], artist = strip(meta.Artist && meta.Artist.value);
      if (seen.has(url) || !isPD(meta) || /\.mid$/i.test(url) || !GOVBAND.test(title + " " + artist)) continue; let name;
      if (kind === "planets") { const h = /holst/i.test(title + " " + artist) && HOLST.find(([re]) => re.test(title)); if (!h) continue; name = h[1] + ", from The Planets (Holst)"; }
      else { if (NOT_PD.test(title)) continue; const s = PD_SONGS.find(([re]) => re.test(title)); if (!s) continue; name = s[1]; }
      if (ii.duration && (ii.duration < 60 || ii.duration > 700)) continue; seen.add(url);
      list.push({ src: /\.mp3$/i.test(url) ? url : mp3(url), title: name, jazz: JAZZ.test(title + " " + artist), vol: .42 }); } } catch(e) { if (++bad > 1) break; } }
  const jz = kind === "planets" ? [] : list.filter(x => x.jazz); return jz.length ? jz : list; }
return async kind => { const k = "labmusic-" + kind; let l = null; try { const c = JSON.parse(localStorage.getItem(k)); if (c && Date.now() - c.t < 864e5 && c.l.length) l = c.l; } catch(e) {}
  if (!l) { l = await find(kind); if (l.length) try { localStorage.setItem(k, JSON.stringify({ t: Date.now(), l })); } catch(e) {} }
  for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } if (l.length) K.audio.music(l); return l; };
})();
