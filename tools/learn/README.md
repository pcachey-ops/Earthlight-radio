# Learning station data

The Atlas and Spanish stations read data files built by these scripts. Rebuild them only when the sources change.

Atlas (`atlas/countries.js`): countries, capitals, the capital's coordinates and time zone.

```
npm pack countries-list i18n-iso-countries cities-with-1000 world-atlas   # untar each into its own folder
python3 tools/learn/build_atlas.py <countries-list>/package <i18n-iso-countries>/package <cities-with-1000>/package <world-atlas>/package atlas/countries.js
```

Spanish (`spanish/words.js`): the 1,440 words used in the most sentences of the Tatoeba Spanish-English set, each with three real sentence pairs.

```
curl -LO https://storage.googleapis.com/download.tensorflow.org/data/spa-eng.zip && unzip spa-eng.zip
python3 tools/learn/build_spanish.py spa-eng/spa.txt spanish/words.js
```

Licenses: countries-list and i18n-iso-countries MIT; GeoNames CC BY 4.0; Natural Earth public domain; Tatoeba sentences CC BY 2.0 FR (credited on screen).
Israel, Palestine and Western Sahara are on the map but not in the quiz: GeoNames marks no capital for them, and their capitals are disputed.
