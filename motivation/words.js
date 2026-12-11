/* Earthlight Motivation: the words on this station.
   Every quote is copied word for word from a public domain edition (checked against the Project Gutenberg text named in
   "src"), and shown with its author, work, translator and year. Nothing here is paraphrased or invented.
   Speeches are real recordings marked public domain on Wikimedia Commons (license checked on each file page, 2026-12-11).
   MLK's speeches are left out on purpose: they are under copyright (the King estate). */
window.MOTIVATION_WORDS = {

QUOTES: [
  // Marcus Aurelius, Meditations, translated by George Long (1862). Project Gutenberg #15877.
  { by:"Marcus Aurelius", work:"Meditations, Book V.1", tr:"George Long, 1862", src:"Project Gutenberg #15877", morning:true,
    text:"In the morning when thou risest unwillingly, let this thought be present,--I am rising to the work of a human being." },
  { by:"Marcus Aurelius", work:"Meditations, Book X.16", tr:"George Long, 1862", src:"Project Gutenberg #15877",
    text:"No longer talk at all about the kind of man that a good man ought to be, but be such." },
  { by:"Marcus Aurelius", work:"Meditations, Book IV.17", tr:"George Long, 1862", src:"Project Gutenberg #15877",
    text:"Do not act as if thou wert going to live ten thousand years. Death hangs over thee. While thou livest, while it is in thy power, be good." },
  { by:"Marcus Aurelius", work:"Meditations, Book V.16", tr:"George Long, 1862", src:"Project Gutenberg #15877",
    text:"Such as are thy habitual thoughts, such also will be the character of thy mind; for the soul is dyed by the thoughts." },
  { by:"Marcus Aurelius", work:"Meditations, Book VII.59", tr:"George Long, 1862", src:"Project Gutenberg #15877",
    text:"Look within. Within is the fountain of good, and it will ever bubble up, if thou wilt ever dig." },
  { by:"Marcus Aurelius", work:"Meditations, Book II.5", tr:"George Long, 1862", src:"Project Gutenberg #15877",
    text:"And thou wilt give thyself relief if thou doest every act of thy life as if it were the last" },
  { by:"Marcus Aurelius", work:"Meditations, Book VII.67", tr:"George Long, 1862", src:"Project Gutenberg #15877",
    text:"very little indeed is necessary for living a happy life." },
  // Epictetus, Discourses, translated by George Long (1877). Project Gutenberg #10661.
  { by:"Epictetus", work:"Discourses, Book I.24", tr:"George Long, 1877", src:"Project Gutenberg #10661",
    text:"It is circumstances (difficulties) which show what men are. Therefore when a difficulty falls upon you, remember that God, like a trainer of wrestlers, has matched you with a rough young man." },
  // Seneca, translated by Sir Roger L'Estrange (1678; Belford, Clarke & Co. edition, 1882). Project Gutenberg #56075.
  { by:"Seneca", work:"Seneca's Morals", tr:"Sir Roger L'Estrange", src:"Project Gutenberg #56075",
    text:"The shortness of life, I know, is the common complaint both of fools and philosophers; as if the time we have were not sufficient for our duties." },
  { by:"Seneca", work:"Seneca's Morals", tr:"Sir Roger L'Estrange", src:"Project Gutenberg #56075",
    text:"What greater folly can there be in the world than this loss of time, the future being so uncertain, and the damages so irreparable?" },
  { by:"Seneca", work:"Seneca's Morals", tr:"Sir Roger L'Estrange", src:"Project Gutenberg #56075",
    text:"for it is not the place we are weary of, but ourselves." },
  // Ralph Waldo Emerson, Essays: First Series (1841). Project Gutenberg #2944.
  { by:"Ralph Waldo Emerson", work:"Self-Reliance, 1841", src:"Project Gutenberg #2944",
    text:"Trust thyself: every heart vibrates to that iron string." },
  { by:"Ralph Waldo Emerson", work:"Self-Reliance, 1841", src:"Project Gutenberg #2944",
    text:"Insist on yourself; never imitate." },
  { by:"Ralph Waldo Emerson", work:"Self-Reliance, 1841", src:"Project Gutenberg #2944",
    text:"Nothing can bring you peace but yourself. Nothing can bring you peace but the triumph of principles." },
  { by:"Ralph Waldo Emerson", work:"Circles, 1841", src:"Project Gutenberg #2944",
    text:"Nothing great was ever achieved without enthusiasm." },
  // Henry David Thoreau, Walden (1854). Project Gutenberg #205.
  { by:"Henry David Thoreau", work:"Walden, 1854", src:"Project Gutenberg #205",
    text:"if one advances confidently in the direction of his dreams, and endeavors to live the life which he has imagined, he will meet with a success unexpected in common hours." },
  // Frederick Douglass, Narrative of the Life of Frederick Douglass (1845). Project Gutenberg #23.
  { by:"Frederick Douglass", work:"Narrative of the Life of Frederick Douglass, 1845", src:"Project Gutenberg #23",
    text:"You have seen how a man was made a slave; you shall see how a slave was made a man." },
  // Benjamin Franklin, Autobiography. Project Gutenberg #20203.
  { by:"Benjamin Franklin", work:"Autobiography (the virtue of Industry)", src:"Project Gutenberg #20203",
    text:"Lose no time; be always employ'd in something useful; cut off all unnecessary actions." },
  { by:"Benjamin Franklin", work:"Autobiography (the virtue of Resolution)", src:"Project Gutenberg #20203",
    text:"Resolve to perform what you ought; perform without fail what you resolve." }
],

/* Franklin's list of virtues, with his own precepts (Autobiography, Project Gutenberg #20203).
   He gave each one a week of strict attention in turn. Numbers 12 and 13 are left off this list. */
VIRTUES: [
  ["Temperance", "Eat not to dullness; drink not to elevation."],
  ["Silence", "Speak not but what may benefit others or yourself; avoid trifling conversation."],
  ["Order", "Let all your things have their places; let each part of your business have its time."],
  ["Resolution", "Resolve to perform what you ought; perform without fail what you resolve."],
  ["Frugality", "Make no expense but to do good to others or yourself; i. e., waste nothing."],
  ["Industry", "Lose no time; be always employ'd in something useful; cut off all unnecessary actions."],
  ["Sincerity", "Use no hurtful deceit; think innocently and justly; and, if you speak, speak accordingly."],
  ["Justice", "Wrong none by doing injuries, or omitting the benefits that are your duty."],
  ["Moderation", "Avoid extreams; forbear resenting injuries so much as you think they deserve."],
  ["Cleanliness", "Tolerate no uncleanliness in body, cloaths, or habitation."],
  ["Tranquillity", "Be not disturbed at trifles, or at accidents common or unavoidable."]
],

/* The daily challenge: one a day, the same for everyone, each from a public health guideline that is named with it. */
CHALLENGES: [
  { do:"Walk briskly for 22 minutes", why:"Adults need 150 minutes of moderate-intensity physical activity a week. That is about 22 minutes a day.", src:"CDC · Physical Activity Guidelines for Americans, 2nd edition" },
  { do:"Do a muscle-strengthening workout", why:"Adults need muscle-strengthening activity that works all major muscle groups at least 2 days a week.", src:"CDC · Physical Activity Guidelines for Americans, 2nd edition" },
  { do:"Get 7 or more hours of sleep tonight", why:"Adults aged 18 to 60 need 7 or more hours of sleep a night.", src:"CDC · How Much Sleep Do I Need?" },
  { do:"Eat 2½ cups of vegetables today", why:"On a 2,000-calorie diet, the recommended amount is 2½ cups of vegetables a day.", src:"Dietary Guidelines for Americans, 2020–2025" },
  { do:"Eat 2 cups of fruit today", why:"On a 2,000-calorie diet, the recommended amount is 2 cups of fruit a day.", src:"Dietary Guidelines for Americans, 2020–2025" },
  { do:"Drink water instead of sugary drinks", why:"Sugary drinks are the leading source of added sugars in the American diet.", src:"CDC · Get the Facts: Sugar-Sweetened Beverages" },
  { do:"Sit less: get up and move", why:"Adults should move more and sit less throughout the day. Some physical activity is better than none.", src:"CDC · Physical Activity Guidelines for Americans, 2nd edition" },
  { do:"Do 75 minutes of vigorous activity this week", why:"75 minutes a week of vigorous-intensity aerobic activity, such as running, meets the weekly guideline too.", src:"CDC · Physical Activity Guidelines for Americans, 2nd edition" }
],

/* Public domain speech recordings (Wikimedia Commons; license "Public domain" on each file page).
   file: the Commons file name. long: a full speech, played at most once every 3 hours. */
SPEECHES: [
  { file:"Armstrong_Small_Step.ogg", hash:"d/dd", by:"Neil Armstrong", title:"First step on the Moon, Apollo 11",
    when:"July 20, 1969, 10:56 p.m. EDT", note:"Mission audio · NASA" },
  { file:"First_Inauguration_of_FDR_-_Fear_Itself_Excerpt.ogg", hash:"3/35", by:"Franklin D. Roosevelt", title:"First inaugural address (excerpt)",
    when:"March 4, 1933 · Washington, D.C.", note:"Recording · public domain" },
  { file:"Apollo13-wehaveaproblem.ogg", hash:"6/6f", by:"Jim Lovell, Jack Swigert and Mission Control", title:"“Houston, we've had a problem,” Apollo 13",
    when:"April 13, 1970, 9:08 p.m. CST", note:"Mission audio · NASA" },
  { file:"Theodore_Roosevelt_%22The_liberty_of_the_people%22_speech.ogg", hash:"f/fd", by:"Theodore Roosevelt", title:"“The Liberty of the People”",
    when:"Recorded 1912", note:"Recording from his 1912 campaign · public domain" },
  { file:"Jfk_rice_university_we_choose_to_go_to_the_moon.ogg", hash:"5/50", by:"John F. Kennedy", title:"Address at Rice University on the nation's space effort",
    when:"September 12, 1962 · Houston, Texas", note:"Recording · John F. Kennedy Presidential Library and Museum", long:true },
  { file:"JFK_inaugural_address.ogg", hash:"d/d5", by:"John F. Kennedy", title:"Inaugural address",
    when:"January 20, 1961 · Washington, D.C.", note:"Recording · John F. Kennedy Presidential Library and Museum", long:true }
]
};
