# Search and share tags

`stations.json` holds each station's search text: the About page intro, its sources and a short line for the share card.

When a station is added or renamed, add it to `stations.json`, then from the repo root run:

```
python3 tools/seo/about.py . tools/seo/stations.json   # about/index.html, sitemap.xml, robots.txt, site.webmanifest
python3 tools/seo/gen.py   . tools/seo/stations.json   # <head> tags between <!-- seo:start --> and <!-- seo:end -->
node    tools/seo/img.js   "$PWD"                      # og/<id>.jpg share cards and icons
```

Also add a card for it to the static list inside `<div id="homeGrid">` on the home page, so search engines see the link before JavaScript runs.
