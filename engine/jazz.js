/* Jazz for Weather, Earth Watch and Winter Storms from December 26, 2026 (it follows the Christmas jazz): U.S. military jazz bands on Wikimedia Commons.
   A fixed list, no live search. Each recording is public domain (U.S. government work) or CC0, and each tune is traditional or was
   published before 1931, so the composition is public domain in the United States too. License and file names checked December 26, 2026.
   Left out on purpose: the bands' newer originals and later standards, whose composers' rights could not be confirmed. */
"use strict";
window.EL_JAZZ = (() => {
  const AT = "https://upload.wikimedia.org/wikipedia/commons/", AF = "United States Air Force ", GOV = "U.S. government work, public domain";
  const LIST = [ // folder, file, title shown, band shown, license note
    ["2/26", "After You've Gone - U.S. Coast Guard Band.ogg", "After You've Gone (1918)", "U.S. Coast Guard Band"],
    ["8/84", "At the Jazz Band Ball - U.S. Coast Guard Band.ogg", "At the Jazz Band Ball (1917)", "U.S. Coast Guard Band"],
    ["d/da", "Clarinet Marmalade - Dixie Players - United States Air Force Heritage of America Band.mp3", "Clarinet Marmalade (1918)", "Dixie Players, " + AF + "Heritage of America Band"],
    ["f/f0", "Panama - Dixie Players - United States Air Force Heritage of America Band.mp3", "Panama (1911)", "Dixie Players, " + AF + "Heritage of America Band"],
    ["8/8f", "That Da-Da Strain - Dixie Players - United States Air Force Heritage of America Band.mp3", "That Da-Da Strain (1922)", "Dixie Players, " + AF + "Heritage of America Band"],
    ["2/2d", "Tiger Rag - Dixie Players - United States Air Force Heritage of America Band.mp3", "Tiger Rag (1917)", "Dixie Players, " + AF + "Heritage of America Band"],
    ["9/9d", "US Army Blues - 05 - Stardust.ogg", "Stardust (1927)", "U.S. Army Blues", "CC0"],
    ["6/66", "US Army Jazz Ambassadors Sweet Georgia Brown.opus", "Sweet Georgia Brown (1925)", "U.S. Army Jazz Ambassadors"],
    ["a/a8", "St. James Infirmary - Stellar Brass - United States Air Force Academy Band.mp3", "St. James Infirmary (traditional)", "Stellar Brass, " + AF + "Academy Band"],
    ["3/36", "When the Saints Go Marching In - Gateway Brass - United States Air Force Band of the West.mp3", "When the Saints Go Marching In (traditional)", "Gateway Brass, " + AF + "Band of the West"],
    ["c/c9", "The Stars and Stripes Forever (jazz version) - Stellar Brass - United States Air Force Academy Band.mp3", "The Stars and Stripes Forever (1896), jazz version", "Stellar Brass, " + AF + "Academy Band"],
    ["4/4d", "America the Beautiful - Final Approach - United States Air Force Band of the Pacific-Asia.mp3", "America the Beautiful (1910)", "Final Approach, " + AF + "Band of the Pacific-Asia"],
    ["d/d6", "Arirang - Airmen of Note - United States Air Force Band.mp3", "Arirang (Korean traditional)", "Airmen of Note, " + AF + "Band"],
    ["2/22", "Sakura - Airmen of Note - United States Air Force Band.mp3", "Sakura (Japanese traditional)", "Airmen of Note, " + AF + "Band"]];
  const records = async () => LIST.map(([dir, file, title, band, lic]) => { const f = encodeURIComponent(file.replace(/ /g, "_")), url = `${AT}${dir}/${f}`, mp3 = `${AT}transcoded/${dir}/${f}/${f}.mp3`;
    return { src: /\.mp3$/.test(file) ? url : mp3, alt:[url], title, sub: `${band} · ${lic || GOV}`, credit:"Free recording · Wikimedia Commons", band:true }; });
  return { LIST, records };
})();
