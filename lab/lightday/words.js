/* Fixed facts for One Light-Day, checked December 25, 2026.
   GREETINGS: from the 55 recorded on the Voyager Golden Record (1977). English wording as NASA gives it:
     science.nasa.gov/mission/voyager/golden-record-contents/greetings/ ; original wording: Wikipedia, "Contents of the Voyager Golden Record".
   YEARS: dated events of the past 100 years. STARS: distances in light-years from the HYG star database (Hipparcos and Gliese catalogues); RA in hours, declination in degrees. */
"use strict";
window.WORDS = {
GREETINGS: [
  ["Greek (ancient)", "Οἵτινές ποτ’ ἔστε χαίρετε! Εἰρηνικῶς πρὸς φίλους ἐληλύθαμεν φίλοι.", "Greetings to you, whoever you are. We come in friendship to those who are friends."],
  ["Thai", "สวัสดีค่ะ สหายในธรณีโพ้น พวกเราในธรณีนี้ขอส่งมิตรจิตมาถึงท่านทุกคน", "We in this world send you our good will."],
  ["Arabic", "تحياتنا للأصدقاء في النجوم. يا ليت يجمعنا الزمان", "Greetings to our friends in the stars. We wish that we will meet you someday.", "rtl"],
  ["Mandarin Chinese", "各位都好吧？我们都很想念你们，有空请到这儿来玩。", "Hope everyone’s well. We are thinking about you all. Please come here to visit when you have time."],
  ["Portuguese", "Paz e felicidade a todos", "Peace and happiness to all."],
  ["Bengali", "নমস্কার, বিশ্বে শান্তি হোক", "Hello! Let there be peace everywhere."],
  ["Hebrew", "שלום", "Peace.", "rtl"],
  ["Japanese", "こんにちは。お元気ですか？", "Hello? How are you?"],
  ["Latin", "Salvete quicumque estis; bonam erga vos voluntatem habemus, et pacem per astra ferimus", "Greetings to you, whoever you are; we have good will towards you and bring peace across space."],
  ["Hindi", "धरती के वासियों की ओर से नमस्कार", "Greetings from the inhabitants of this world."],
  ["Burmese", "နေကောင်းပါသလား", "Are you well?"],
  ["Welsh", "Iechyd da i chi yn awr, ac yn oesoedd", "Good health to you now and forever."],
  ["Russian", "Здравствуйте! Приветствую вас!", "Greetings! I welcome you!"],
  ["Telugu", "నమస్తే, తెలుగు మాట్లాడే జనముననించి మా శుభాకాంక్షలు.", "Greetings. Best wishes from Telugu-speaking people."],
  ["Korean", "안녕하세요", "How are you?"],
  ["French", "Bonjour tout le monde", "Hello everybody."],
  ["German", "Herzliche Grüße an alle", "Heartfelt greetings to all."],
  ["Spanish", "Hola y saludos a todos", "Hello and greetings to all."]],
HELLO: ["English", "Hello from the children of planet Earth.", ""],
YEARS: [   // written as someone far away would see them happen
  ["1928-09-28", "Alexander Fleming is noticing penicillin"], ["1930-02-18", "Clyde Tombaugh is discovering Pluto"], ["1932-05-21", "Amelia Earhart is finishing her solo flight across the Atlantic"],
  ["1937-05-27", "The Golden Gate Bridge is opening"], ["1945-10-24", "The United Nations is being founded"], ["1947-12-23", "The first transistor is being shown at Bell Labs"],
  ["1953-05-29", "Hillary and Norgay are standing on top of Everest"], ["1957-10-04", "Sputnik 1, the first satellite, is being launched"],
  ["1961-04-12", "Yuri Gagarin is becoming the first person in space"], ["1969-07-20", "Apollo 11 is landing on the Moon"], ["1977-09-05", "Voyager 1 is being launched"], ["1980-05-08", "Smallpox is being declared eradicated"],
  ["2000-11-02", "The first crew is moving into the International Space Station"], ["2015-07-14", "New Horizons is flying past Pluto"], ["2021-12-25", "The James Webb Space Telescope is being launched"]],
/* stars the needle stops at, and what they are */
STOPS: { "Mizar": "a star in the handle of the Big Dipper", "Castor": "one of the two bright stars of Gemini, the Twins", "Capella": "the brightest star in Auriga", "Arcturus": "the brightest star in Boötes", "Pollux": "one of the two bright stars of Gemini, the Twins",
  "Vega": "the brightest star in Lyra", "Altair": "the brightest star in Aquila", "Sirius": "the brightest star in the night sky", "Alpha Centauri": "the closest star system to our own" },
STARS: [
  ["Alpha Centauri", "Centaurus", 4.3, 14.661, -60.834], ["Barnard’s Star", "Ophiuchus", 5.9, 17.963, 4.693], ["Sirius", "Canis Major", 8.6, 6.752, -16.716], ["Procyon", "Canis Minor", 11.5, 7.655, 5.225],
  ["Altair", "Aquila", 16.7, 19.846, 8.868], ["Vega", "Lyra", 25.0, 18.616, 38.784], ["Fomalhaut", "Piscis Austrinus", 25.1, 22.961, -29.622], ["Pollux", "Gemini", 33.8, 7.755, 28.026],
  ["Denebola", "Leo", 35.9, 11.818, 14.572], ["Arcturus", "Boötes", 36.7, 14.261, 19.182], ["Beta Trianguli Australis", "Triangulum Australe", 40.4, 15.919, -63.431], ["Capella", "Auriga", 42.8, 5.278, 45.998],
  ["Eta Cephei", "Cepheus", 46.5, 20.755, 61.839], ["Alderamin", "Cepheus", 49.0, 21.31, 62.586], ["Castor", "Gemini", 50.9, 7.577, 31.888], ["Caph", "Cassiopeia", 54.7, .153, 59.15], ["Iota Centauri", "Centaurus", 58.8, 13.343, -36.712],
  ["Hamal", "Aries", 65.8, 2.12, 23.462], ["Aldebaran", "Taurus", 66.6, 4.599, 16.509], ["Alpha Hydri", "Hydrus", 71.8, 1.979, -61.57], ["Unukalhai", "Serpens", 74.0, 15.738, 6.426], ["Alphecca", "Corona Borealis", 75.0, 15.578, 26.715],
  ["Regulus", "Leo", 79.3, 10.14, 11.967], ["Menkalinan", "Auriga", 81.1, 5.992, 44.947], ["Mizar", "Ursa Major", 85.8, 13.399, 54.925], ["Algol", "Perseus", 89.9, 3.136, 40.956], ["Diphda", "Cetus", 96.3, .726, -17.987], ["Alpheratz", "Andromeda", 97.0, .14, 29.09]],
/* cities for the sunrises: name, latitude, longitude, time zone */
CITIES: [["Auckland", -36.85, 174.76, "Pacific/Auckland"], ["Sydney", -33.87, 151.21, "Australia/Sydney"], ["Tokyo", 35.68, 139.69, "Asia/Tokyo"], ["Manila", 14.6, 120.98, "Asia/Manila"], ["Bangkok", 13.75, 100.5, "Asia/Bangkok"], ["Kathmandu", 27.72, 85.32, "Asia/Kathmandu"], ["Mumbai", 19.08, 72.88, "Asia/Kolkata"],
  ["Nairobi", -1.29, 36.82, "Africa/Nairobi"], ["Cairo", 30.04, 31.24, "Africa/Cairo"], ["Rome", 41.9, 12.5, "Europe/Rome"], ["London", 51.51, -.13, "Europe/London"], ["Reykjavik", 64.15, -21.94, "Atlantic/Reykjavik"], ["São Paulo", -23.55, -46.63, "America/Sao_Paulo"], ["New York", 40.71, -74.01, "America/New_York"],
  ["Mexico City", 19.43, -99.13, "America/Mexico_City"], ["Denver", 39.74, -104.99, "America/Denver"], ["Los Angeles", 34.05, -118.24, "America/Los_Angeles"], ["Anchorage", 61.22, -149.9, "America/Anchorage"], ["Honolulu", 21.31, -157.86, "Pacific/Honolulu"]] };
