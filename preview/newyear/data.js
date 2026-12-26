/* Earthlight New Year 2027 world countdown: places, time offsets and sourced facts.
   Offsets are minutes ahead of UTC on December 31, 2026, from the IANA time zone database release 2026e (they are written in, not read from
   the browser, because older browsers miss this year's changes, for example British Columbia, Alberta and Morocco).
   zones.png holds the same offsets for the whole map: pixel value = (offset + 720) / 15 + 20. Boundaries: OpenStreetMap contributors (ODbL)
   through geo-tz; coastal sea takes the nearest land's zone, open sea the nautical zone for its longitude. */
"use strict";
window.NYDATA = {
  YEAR: 2027,
  T0: Date.UTC(2027, 0, 1),
  // id: [name, country, lat, lon, offset, weather network + airport country, photo, greeting]
  CITIES: {
    kiritimati: ["Kiritimati", "Kiribati", 1.87, -157.4, 840], chatham: ["Waitangi, Chatham Islands", "New Zealand", -43.95, -176.56, 825],
    auckland: ["Auckland", "New Zealand", -36.85, 174.76, 780], nukualofa: ["Nuku\u02bbalofa", "Tonga", -21.14, -175.2, 780], apia: ["Apia", "Samoa", -13.83, -171.76, 780],
    suva: ["Suva", "Fiji", -18.14, 178.44, 720], majuro: ["Majuro", "Marshall Islands", 7.1, 171.38, 720],
    sydney: ["Sydney", "Australia", -33.87, 151.21, 660, "AU__ASOS"], melbourne: ["Melbourne", "Australia", -37.81, 144.96, 660, "AU__ASOS", "melbourne"], noumea: ["Nouméa", "New Caledonia", -22.27, 166.45, 660],
    adelaide: ["Adelaide", "Australia", -34.93, 138.6, 630, "AU__ASOS"], brisbane: ["Brisbane", "Australia", -27.47, 153.03, 600, "AU__ASOS"], moresby: ["Port Moresby", "Papua New Guinea", -9.44, 147.18, 600],
    darwin: ["Darwin", "Australia", -12.46, 130.84, 570, "AU__ASOS"], tokyo: ["Tokyo", "Japan", 35.68, 139.69, 540, "JP__ASOS", "tokyo", "明けましておめでとう"], seoul: ["Seoul", "South Korea", 37.57, 126.98, 540, "KR__ASOS", "seoul", "새해 복 많이 받으세요"],
    eucla: ["Eucla", "Australia", -31.68, 128.88, 525], singapore: ["Singapore", "Singapore", 1.35, 103.82, 480, "SG__ASOS"], hongkong: ["Hong Kong", "", 22.32, 114.17, 480, "HK__ASOS", "", "新年快樂"],
    shanghai: ["Shanghai", "China", 31.23, 121.47, 480, "CN__ASOS", "shanghai", "新年快乐"], beijing: ["Beijing", "China", 39.9, 116.4, 480, "CN__ASOS", "beijing", "新年快乐"], manila: ["Manila", "Philippines", 14.6, 120.98, 480, "PH__ASOS", "", "Manigong Bagong Taon"],
    taipei: ["Taipei", "Taiwan", 25.03, 121.57, 480, "TW__ASOS", "", "新年快樂"], perth: ["Perth", "Australia", -31.95, 115.86, 480, "AU__ASOS", "perth"],
    bangkok: ["Bangkok", "Thailand", 13.76, 100.5, 420, "TH__ASOS", "bangkok", "สวัสดีปีใหม่"], jakarta: ["Jakarta", "Indonesia", -6.2, 106.85, 420, "ID__ASOS", "", "Selamat Tahun Baru"], hanoi: ["Hanoi", "Vietnam", 21.03, 105.85, 420, "VN__ASOS", "", "Chúc mừng năm mới"],
    yangon: ["Yangon", "Myanmar", 16.87, 96.2, 390, "MM__ASOS"], dhaka: ["Dhaka", "Bangladesh", 23.81, 90.41, 360, "BD__ASOS", "", "শুভ নববর্ষ"], kathmandu: ["Kathmandu", "Nepal", 27.72, 85.32, 345, "NP__ASOS"],
    delhi: ["Delhi", "India", 28.61, 77.21, 330, "IN__ASOS", "delhi", "नया साल मुबारक"], mumbai: ["Mumbai", "India", 19.08, 72.88, 330, "IN__ASOS", "", "नया साल मुबारक"], colombo: ["Colombo", "Sri Lanka", 6.93, 79.85, 330, "LK__ASOS"],
    karachi: ["Karachi", "Pakistan", 24.86, 67.01, 300, "PK__ASOS", "karachi", "نیا سال مبارک"], tashkent: ["Tashkent", "Uzbekistan", 41.3, 69.24, 300, "UZ__ASOS"], almaty: ["Almaty", "Kazakhstan", 43.24, 76.89, 300, "KZ__ASOS"],
    kabul: ["Kabul", "Afghanistan", 34.53, 69.17, 270, "AF__ASOS"], dubai: ["Dubai", "United Arab Emirates", 25.2, 55.27, 240, "AE__ASOS", "dubai", "سنة جديدة سعيدة"], baku: ["Baku", "Azerbaijan", 40.41, 49.87, 240, "AZ__ASOS"],
    tehran: ["Tehran", "Iran", 35.69, 51.39, 210, "IR__ASOS"], moscow: ["Moscow", "Russia", 55.76, 37.62, 180, "RU__ASOS", "moscow", "С Новым годом"], istanbul: ["Istanbul", "Türkiye", 41.01, 28.98, 180, "TR__ASOS", "istanbul", "Mutlu Yıllar"],
    riyadh: ["Riyadh", "Saudi Arabia", 24.71, 46.68, 180, "SA__ASOS", "riyadh", "سنة جديدة سعيدة"], nairobi: ["Nairobi", "Kenya", -1.29, 36.82, 180, "KE__ASOS", "", "Heri ya Mwaka Mpya"],
    cairo: ["Cairo", "Egypt", 30.04, 31.24, 120, "EG__ASOS", "cairo", "سنة جديدة سعيدة"], athens: ["Athens", "Greece", 37.98, 23.73, 120, "GR__ASOS", "", "Καλή χρονιά"], capetown: ["Cape Town", "South Africa", -33.92, 18.42, 120, "ZA__ASOS"], kyiv: ["Kyiv", "Ukraine", 50.45, 30.52, 120, "UA__ASOS", "", "З Новим роком"],
    paris: ["Paris", "France", 48.86, 2.35, 60, "FR__ASOS", "paris", "Bonne année"], berlin: ["Berlin", "Germany", 52.52, 13.4, 60, "DE__ASOS", "", "Frohes neues Jahr"], rome: ["Rome", "Italy", 41.9, 12.5, 60, "IT__ASOS", "", "Buon anno"],
    madrid: ["Madrid", "Spain", 40.42, -3.7, 60, "ES__ASOS", "", "Feliz Año Nuevo"], lagos: ["Lagos", "Nigeria", 6.45, 3.39, 60, "NG__ASOS"],
    london: ["London", "United Kingdom", 51.51, -0.13, 0, "GB__ASOS", "london"], edinburgh: ["Edinburgh", "United Kingdom", 55.95, -3.19, 0, "GB__ASOS"], lisbon: ["Lisbon", "Portugal", 38.72, -9.14, 0, "PT__ASOS", "", "Feliz Ano Novo"], reykjavik: ["Reykjavík", "Iceland", 64.15, -21.94, 0, "IS__ASOS", "", "Gleðilegt nýtt ár"],
    praia: ["Praia", "Cabo Verde", 14.93, -23.51, -60, "", "", "Feliz Ano Novo"], nuuk: ["Nuuk", "Greenland", 64.18, -51.72, -120],
    rio: ["Rio de Janeiro", "Brazil", -22.91, -43.17, -180, "BR__ASOS", "", "Feliz Ano Novo"], saopaulo: ["São Paulo", "Brazil", -23.55, -46.63, -180, "BR__ASOS", "", "Feliz Ano Novo"], buenosaires: ["Buenos Aires", "Argentina", -34.6, -58.38, -180, "AR__ASOS", "", "Feliz Año Nuevo"], santiago: ["Santiago", "Chile", -33.45, -70.67, -180, "CL__ASOS", "", "Feliz Año Nuevo"],
    stjohns: ["St. John's", "Newfoundland, Canada", 47.56, -52.71, -210, "CA_NF_ASOS"], halifax: ["Halifax", "Canada", 44.65, -63.58, -240, "CA_NS_ASOS"], caracas: ["Caracas", "Venezuela", 10.48, -66.9, -240, "VE__ASOS", "", "Feliz Año Nuevo"], sanjuan: ["San Juan", "Puerto Rico", 18.47, -66.11, -240, "PR_ASOS", "", "Feliz Año Nuevo"],
    newyork: ["New York", "United States", 40.71, -74.01, -300, "NY_ASOS", "newyork"], toronto: ["Toronto", "Canada", 43.65, -79.38, -300, "CA_ON_ASOS"], miami: ["Miami", "United States", 25.76, -80.19, -300, "FL_ASOS"], lima: ["Lima", "Peru", -12.05, -77.04, -300, "PE__ASOS", "", "Feliz Año Nuevo"], bogota: ["Bogotá", "Colombia", 4.71, -74.07, -300, "CO__ASOS", "", "Feliz Año Nuevo"],
    chicago: ["Chicago", "United States", 41.88, -87.63, -360, "IL_ASOS", "chicago"], mexicocity: ["Mexico City", "Mexico", 19.43, -99.13, -360, "MX__ASOS", "mexicocity", "Feliz Año Nuevo"], houston: ["Houston", "United States", 29.76, -95.37, -360, "TX_ASOS"],
    denver: ["Denver", "United States", 39.74, -104.99, -420, "CO_ASOS"], vancouver: ["Vancouver", "Canada", 49.28, -123.12, -420, "CA_BC_ASOS", "vancouver"], phoenix: ["Phoenix", "United States", 33.45, -112.07, -420, "AZ_ASOS"],
    losangeles: ["Los Angeles", "United States", 34.05, -118.24, -480, "CA_ASOS", "losangeles"], lasvegas: ["Las Vegas", "United States", 36.17, -115.14, -480, "NV_ASOS"], seattle: ["Seattle", "United States", 47.61, -122.33, -480, "WA_ASOS"],
    anchorage: ["Anchorage", "United States", 61.22, -149.9, -540, "AK_ASOS"], taiohae: ["Taiohae, Marquesas Islands", "French Polynesia", -8.91, -140.1, -570, "", "", "Bonne année"],
    honolulu: ["Honolulu", "United States", 21.31, -157.86, -600, "HI_ASOS", "", "Hau\u02bboli Makahiki Hou"], papeete: ["Papeete", "Tahiti", -17.54, -149.57, -600, "PF__ASOS", "", "Bonne année"],
    pagopago: ["Pago Pago", "American Samoa", -14.28, -170.7, -660, "AS_ASOS"], baker: ["Baker Island and Howland Island", "uninhabited U.S. islands", .2, -176.48, -720] },
  // names on the wide map: [id, label side]
  LABELS: [["newyork","r"],["london","l"],["tokyo","r"],["sydney","l"],["losangeles","l"],["kiritimati","r"],["dubai","l"],["paris","r"],["rio","r"],["auckland","l"],["honolulu","r"],["chicago","l"],["mexicocity","l"],["delhi","r"],["moscow","r"],["cairo","l"],["lagos","l"],["hongkong","r"],["seoul","l"],["singapore","r"],["bangkok","l"],["shanghai","r"],["istanbul","r"],["nairobi","r"],["capetown","r"],["perth","l"],["suva","l"],["halifax","r"],["denver","l"],["bogota","l"],["santiago","l"],["buenosaires","r"],["reykjavik","l"],["nuuk","r"],["anchorage","r"],["pagopago","l"]],
  // timeline labels: [offset, text, row]
  RIBBON: [[840,"Kiritimati",0],[780,"Auckland",1],[720,"Suva",2],[660,"Sydney",0],[600,"Brisbane",1],[540,"Tokyo",2],[480,"Hong Kong",0],[420,"Bangkok",1],[360,"Dhaka",2],[330,"Delhi",0],[300,"Karachi",1],[240,"Dubai",2],[180,"Moscow",0],[120,"Cairo",1],[60,"Paris",2],[0,"London",0],[-60,"Praia",1],[-120,"Nuuk",2],[-180,"Rio",0],[-240,"Halifax",1],[-300,"New York",2],[-360,"Chicago",0],[-420,"Denver",1],[-480,"Los Angeles",2],[-540,"Anchorage",0],[-600,"Honolulu",1],[-660,"Pago Pago",2]],
  // places the camera visits before December 31, in the order midnight reaches them
  TOUR: ["kiritimati","auckland","sydney","melbourne","tokyo","seoul","hongkong","shanghai","singapore","perth","bangkok","delhi","karachi","dubai","moscow","istanbul","riyadh","cairo","paris","berlin","london","edinburgh","rio","newyork","toronto","chicago","mexicocity","denver","vancouver","losangeles","lasvegas","honolulu","pagopago"],
  // flags/ (flag-icons 7.10, MIT license), by city
  FLAG: {"newyork":"us","miami":"us","chicago":"us","houston":"us","denver":"us","losangeles":"us","lasvegas":"us","honolulu":"us","toronto":"ca","vancouver":"ca","mexicocity":"mx","bogota":"co","buenosaires":"ar","saopaulo":"br","rio":"br","lima":"pe","santiago":"cl","caracas":"ve","london":"gb","madrid":"es","paris":"fr","berlin":"de","rome":"it","lagos":"ng","istanbul":"tr","moscow":"ru","cairo":"eg","capetown":"za","delhi":"in","mumbai":"in","manila":"ph","tokyo":"jp","seoul":"kr","jakarta":"id","sydney":"au","melbourne":"au","perth":"au","auckland":"nz","kiritimati":"ki","singapore":"sg","bangkok":"th","shanghai":"cn","beijing":"cn","dubai":"ae","karachi":"pk","riyadh":"sa"},
  // announced for December 31, 2026 (checked December 23, 2026): [text, source]
  EVENTS: {
    sydney: ["Fireworks at 9 PM and midnight, launched from the Harbour Bridge and Opera House", "Sydney New Year's Eve"],
    hongkong: ["A 15-minute display of more than 50,000 fireworks over the harbour", "Hong Kong Tourism Board"],
    dubai: ["Fireworks at Burj Khalifa, with a performance by Cirque du Soleil", "Emaar"],
    london: ["The city's fireworks event runs from 8 PM to 12:30 AM, by ticket only", "Mayor of London"],
    edinburgh: ["Fireworks from Edinburgh Castle at midnight", "Edinburgh's Hogmanay"],
    rio: ["12 minutes of fireworks from 19 barges off Copacabana", "City of Rio, via ABIH-RJ"],
    newyork: ["The ball drops in Times Square at midnight", "Times Square Alliance"],
    lasvegas: ["An 8-minute display at midnight from nine Strip hotel-casinos", "Las Vegas Events"] },
  PHOTOS: { tokyo:"Dec 22, 2020", melbourne:"Apr 14, 2026", paris:"Apr 7, 2013", newyork:"Nov 23, 2017", dubai:"Aug 11, 2012", losangeles:"Nov 4, 2019", chicago:"Feb 23, 2024", moscow:"Jan 2021", cairo:"Oct 2013", seoul:"Mar 8, 2022", bangkok:"Feb 26, 2021", mexicocity:"Nov 19, 2023", istanbul:"May 10, 2021", shanghai:"Mar 27, 2012", karachi:"Jan 9, 2021", riyadh:"Nov 13, 2012", perth:"Jul 23, 2020", vancouver:"Mar 31, 2013", london:"London and Paris, Feb 6, 2015", delhi:"Aug 21, 2025", beijing:"Beijing and Tianjin, May 1, 2021" },
  // one line at a time along the bottom: [text, source]
  FACTS: [
    ["Midnight takes 26 hours to cross every time zone on Earth, from UTC+14 to UTC\u221212", "IANA time zone database"],
    ["Kiribati moved its eastern islands across the date line at the start of 1995, so Kiritimati now starts every year first", "IANA time zone database"],
    ["Samoa skipped Friday, December 30, 2011, when it moved to the other side of the date line", "IANA time zone database"],
    ["Robert Burns sent the words of \u201cAuld Lang Syne\u201d to the Scots Musical Museum in 1788", "National Trust for Scotland"],
    ["The first ball drop in Times Square was on December 31, 1907", "Times Square Alliance"],
    ["January is named for Janus, the Roman god of doorways and beginnings", "Encyclopaedia Britannica"],
    ["The Julian calendar, which began the year on January 1, took effect in 45 BC", "Encyclopaedia Britannica"],
    ["Nepal is 5 hours 45 minutes ahead of UTC. The Chatham Islands are 13 hours 45 minutes ahead", "IANA time zone database"],
    ["The Space Station crew sees about 16 sunrises and sunsets a day, and keeps its clocks on UTC", "NASA"],
    ["China officially uses one time zone, so the whole country starts 2027 at the same moment", "IANA time zone database"]
  ]
};
