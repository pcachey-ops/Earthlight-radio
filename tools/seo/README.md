# Search and share tags

`stations.json` holds each station's search text: the About page intro, its sources and a short line for the share card.

When a station is added or renamed, add it to `stations.json`, then from the repo root run:

```
python3 tools/seo/about.py . tools/seo/stations.json   # about/index.html, sitemap.xml, robots.txt, site.webmanifest
python3 tools/seo/gen.py   . tools/seo/stations.json   # <head> tags between <!-- seo:start --> and <!-- seo:end -->
node    tools/seo/img.js   "$PWD"                      # og/<id>.jpg share cards and icons
```

The home page (`index.html`) keeps its own `LINEUP` list. The station picker is `engine/stations.js`. Change both. `about.py` writes files that have since been edited by hand (the About introduction, robots.txt, the app shortcuts), so check its diff before you commit.

## Station icons

Station icons are ChatGPT-made badges in the style of the Earthlight emblem (one chat, one image per station, square, round badge on black, no text). Save each as `earthlight-gpt-NN-<id>.png` in one folder, then run:

```
python3 tools/icons/from_art.py <folder>   # brand/icons/png/<id>-512|180|128|48.png
python3 tools/icons/sheet.py               # brand/icons/preview.png
```

`gen.py` then points that station's favicon and apple-touch icon at them, and `img.js` puts the icon on its share card. The Stations menu and home page load `/brand/icons/png/<id>-128.png` by id, so nothing else needs editing.
