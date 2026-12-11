#!/usr/bin/env python3
"""Build spanish/words.js for the Earthlight Spanish station.

Input: spa.txt, Spanish-English sentence pairs from the Tatoeba Project (tatoeba.org), as packaged by
manythings.org/anki and mirrored by TensorFlow (download.tensorflow.org/data/spa-eng.zip). License: CC BY 2.0 FR.
Every sentence and translation shown on screen is a human-written Tatoeba pair; nothing is machine translated.

Words are ranked by how many different Spanish sentences in this set use them. Names of people (words that are
capitalized in the middle of a sentence most of the time) are left out.

  python3 tools/learn/build_spanish.py spa.txt spanish/words.js
"""
import re, sys, json, collections

src, out = sys.argv[1:3]
N_WORDS, PER_WORD, MAX_ES, MAX_EN = 1440, 3, 8, 10   # 1,440 words: one a minute for a whole day

# sentences with these words are left out (violence, sex, swearing, drugs); a short list, applied to both languages
BLOCK_EN = set("""kill killed kills killing murder murdered murderer suicide rape raped sex sexy naked nude gun guns shoot shot
shooting bomb bombs dead die died dies dying death drugs drug cocaine damn hell shit fuck fucking bitch ass bastard
whore stupid idiot hate hated drunk beer wine vodka whiskey cigarette cigarettes smoke smoking prison jail
war weapon weapons knife blood stab stabbed hang hanged""".split())
BLOCK_ES = set("""matar mató mataron muerto muerta muertos muerte morir murió suicidio violar violó sexo desnudo desnuda
pistola arma armas disparar disparó bomba droga drogas cocaína mierda joder coño puta puto cabrón gilipollas pendejo
idiota estúpido estúpida odio borracho borracha cerveza vino cigarrillo fumar cárcel prisión guerra cuchillo sangre""".split())

WORD = re.compile(r"[a-záéíóúüñ]+", re.I)
pairs, seen = [], set()
for line in open(src, encoding="utf-8"):
    p = line.rstrip("\n").split("\t")
    if len(p) < 2: continue
    en, es = p[0].strip(), p[1].strip()
    if es in seen: continue
    seen.add(es)
    ew, sw = WORD.findall(es), re.findall(r"[a-z']+", en.lower())
    if not (2 <= len(ew) <= MAX_ES) or len(sw) > MAX_EN: continue
    if any(w.lower() in BLOCK_ES for w in ew) or any(w.strip("'") in BLOCK_EN for w in sw): continue
    pairs.append((en, es, [w.lower() for w in ew], ew))

freq, caps, mid = collections.Counter(), collections.Counter(), collections.Counter()
for en, es, low, raw in pairs:
    for w in set(low): freq[w] += 1
    for w in raw[1:]:
        mid[w.lower()] += 1
        if w[0].isupper(): caps[w.lower()] += 1
names = {w for w in mid if mid[w] >= 5 and caps[w] / mid[w] > .5}

ranked = [w for w, n in freq.most_common() if w not in names and len(w) > 1 or w in ("a", "y", "o", "e", "u")][:N_WORDS]
used = collections.Counter()
rows = []
for w in ranked:
    cand = [p for p in pairs if w in p[2]]
    cand.sort(key=lambda p: (used[p[1]], len(p[2]), len(p[0])))
    pick, ens = [], set()
    for en, es, low, raw in cand:
        if en.lower() in ens: continue
        pick.append([en, es]); ens.add(en.lower()); used[es] += 1
        if len(pick) == PER_WORD: break
    rows.append([w, freq[w], pick])

head = ("/* Earthlight Spanish: the 1,440 most used words in a set of Tatoeba sentences, each with real example sentences.\n"
        "   Sentences and translations: Tatoeba Project contributors (tatoeba.org), via manythings.org/anki. CC BY 2.0 FR.\n"
        "   Built by tools/learn/build_spanish.py. Row: [word, number of sentences that use it, [[English, Spanish], ...]] */\n")
with open(out, "w", encoding="utf-8") as fh:
    fh.write(head + "window.ES_WORDS = " + json.dumps(rows, ensure_ascii=False, separators=(",", ":")) + ";\n")
print(len(pairs), "pairs kept;", len(rows), "words;", len(names), "names left out", file=sys.stderr)
