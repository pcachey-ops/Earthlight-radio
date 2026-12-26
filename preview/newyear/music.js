/* Music for the New Year countdown: a fixed list, checked by hand on Wikimedia Commons on December 23, 2026 (license and playback). Each is a U.S. military
   band recording (a work of the U.S. government) or was recorded more than 101 years ago, of a public domain composition. No live search.
   Between them play four party tracks from music/, made for this countdown on December 25, 2026 with ElevenLabs Music (station account, prompts for
   original instrumentals, no artist or song named). */
"use strict";
const NYOLD = [ // [file under upload.wikimedia.org/wikipedia/commons/, title shown, performer shown]
  ["e/ef/USMC_Band_-_Radetzky_March.mp3", "Radetzky March (Johann Strauss I, 1848)", "United States Marine Band, 1992 · U.S. government work, public domain"],
  ["4/46/%22Auld_Lang_Syne%22_performed_by_the_United_States_Marine_Band.mp3", "Auld Lang Syne", "United States Marine Band · U.S. government work, public domain"],
  ["9/9e/Auld_Lang_Syne_-_Concert_Band_-_United_States_Air_Force_Heritage_of_America_Band.mp3", "Auld Lang Syne", "United States Air Force Heritage of America Band · U.S. government work, public domain"],
  ["transcoded/7/74/Auld_Lang_Syne_-_U.S._Navy_Band.ogg/Auld_Lang_Syne_-_U.S._Navy_Band.ogg.mp3", "Auld Lang Syne", "United States Navy Band · U.S. government work, public domain"],
  ["transcoded/4/44/Auld_Lang_Syne_-_Nelly_Melba_(1905).ogg/Auld_Lang_Syne_-_Nelly_Melba_(1905).ogg.mp3", "Auld Lang Syne", "Nellie Melba, recorded 1905"],
  ["transcoded/e/e3/Auld_Lang_Syne.ogg/Auld_Lang_Syne.ogg.mp3", "Auld Lang Syne", "Frank C. Stanley, recorded 1910"],
  ["transcoded/d/d7/Overture_to_The_Gypsy_Baron_-_U.S._Marine_Band.ogg/Overture_to_The_Gypsy_Baron_-_U.S._Marine_Band.ogg.mp3", "Overture to The Gypsy Baron (Johann Strauss II, 1885)", "United States Marine Band · U.S. government work, public domain"],
  ["transcoded/9/93/Sousa_The_Liberty_Bell_United_States_Marine_Band.ogg/Sousa_The_Liberty_Bell_United_States_Marine_Band.ogg.mp3", "The Liberty Bell (John Philip Sousa, 1893)", "United States Marine Band · U.S. government work, public domain"],
  ["transcoded/d/da/Sousa_The_High_School_Cadets_United_States_Marine_Band.ogg/Sousa_The_High_School_Cadets_United_States_Marine_Band.ogg.mp3", "The High School Cadets (John Philip Sousa, 1890)", "United States Marine Band · U.S. government work, public domain"],
  ["transcoded/1/18/Sousa_The_Fairest_of_the_Fair_United_States_Marine_Band.ogg/Sousa_The_Fairest_of_the_Fair_United_States_Marine_Band.ogg.mp3", "The Fairest of the Fair (John Philip Sousa, 1908)", "United States Marine Band · U.S. government work, public domain"],
  ["8/80/Sousa's_%22The_Gladiator%22_-_United_States_Marine_Band_(2016).mp3", "The Gladiator (John Philip Sousa, 1886)", "United States Marine Band · U.S. government work, public domain"],
  ["8/8b/Sousa's_%22The_Crusader%22_-_United_States_Marine_Band_(2016).mp3", "The Crusader (John Philip Sousa, 1888)", "United States Marine Band · U.S. government work, public domain"],
  ["9/9d/Sousa's_%22Semper_Fidelis%22_-_United_States_Marine_Band_(2016).mp3", "Semper Fidelis (John Philip Sousa, 1888)", "United States Marine Band · U.S. government work, public domain"],
  ["e/ea/Sousa's_%22The_Picador%22_-_United_States_Marine_Band_(2016).mp3", "The Picador (John Philip Sousa, 1889)", "United States Marine Band · U.S. government work, public domain"],
  ["a/ab/Sousa's_%22The_Thunderer%22_-_United_States_Marine_Band_(2017).mp3", "The Thunderer (John Philip Sousa, 1889)", "United States Marine Band · U.S. government work, public domain"]
].map(([f, title, sub]) => ({ src: "https://upload.wikimedia.org/wikipedia/commons/" + f, title, sub, credit: "Public domain recording · Wikimedia Commons" }));
const NYNEW = [["midnight-lights", "Midnight Lights"], ["ball-drop-swing", "Ball Drop Swing"], ["confetti-street", "Confetti Street"], ["ten-seconds-to-go", "Ten Seconds to Go"]]
  .map(([f, title]) => ({ src: `music/${f}.mp3`, title, sub: "Made for this countdown with ElevenLabs AI", credit: "Original instrumental" }));
// two party tracks, then one classic, all the way through the classics
window.NYMUSIC = async () => NYOLD.flatMap((o, i) => [NYNEW[2 * i % 4], NYNEW[(2 * i + 1) % 4], o]);
