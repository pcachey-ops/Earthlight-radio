#!/usr/bin/env bash
# One pass of the data mirror (called in a loop by .github/workflows/data-mirror.yml).
#   REMOTE   git address of the repository (the "data" branch is read from and published to it)
#   HOURLY   1 on the first pass of each hour: slow or rarely changing sources are only fetched then
#   DRY_RUN  set to build ./new without publishing
# Runs in a work folder that holds the repository as ./src; a source that is down keeps its last copy.
set -euo pipefail
: "${REMOTE:?}"; HOURLY="${HOURLY:-0}"
rm -rf old new; mkdir old new
# what the data branch holds now (empty on the first run)
if git ls-remote --exit-code "$REMOTE" refs/heads/data >/dev/null 2>&1; then
  git clone -q --depth 1 --branch data "$REMOTE" old
fi
fetch(){ # fetch(path, url): the new copy, or keep the old one if the source is down
  mkdir -p "new/$(dirname "$1")"
  if curl -fsSL --retry 3 --retry-delay 5 --max-time 90 -A "EarthlightRadio-data-mirror" -o "new/$1" "$2" && [ -s "new/$1" ]; then return 0; fi
  echo "::warning::could not fetch $2"
  if [ -f "old/$1" ]; then cp "old/$1" "new/$1"; else rm -f "new/$1"; fi
}
fetch nhc/CurrentStorms.json https://www.nhc.noaa.gov/CurrentStorms.json
python3 -c "import json,sys; json.load(open('new/nhc/CurrentStorms.json'))" 2>/dev/null || { echo "::warning::NHC JSON did not parse"; rm -f new/nhc/CurrentStorms.json; [ -f old/nhc/CurrentStorms.json ] && cp old/nhc/CurrentStorms.json new/nhc/ || true; }
keep(){ for f in "$@"; do [ -f "old/$f" ] && { mkdir -p "new/$(dirname "$f")"; cp "old/$f" "new/$f"; }; done; true; }
# CelesTrak asks for no more than one download every 2 hours: every third hour is plenty for an orbit
if { [ "$HOURLY" = 1 ] && [ $(( 10#$(date -u +%H) % 3 )) -eq 0 ]; } || [ ! -f old/celestrak/iss.tle ]; then
  fetch celestrak/iss.tle "https://celestrak.org/NORAD/elements/gp.php?CATNR=25544&FORMAT=TLE"
grep -q "^1 25544" new/celestrak/iss.tle 2>/dev/null || { echo "::warning::ISS TLE missing"; rm -f new/celestrak/iss.tle; [ -f old/celestrak/iss.tle ] && mkdir -p new/celestrak && cp old/celestrak/iss.tle new/celestrak/ || true; }
else keep celestrak/iss.tle; fi
N=https://noaadata.apps.nsidc.org/NOAA/G02135
if [ "$HOURLY" = 1 ] || [ ! -d old/nsidc ]; then
for p in north:N south:S; do d=${p%%:*}; k=${p##*:}
  fetch "nsidc/$d/daily/data/${k}_seaice_extent_daily_v4.0.csv" "$N/$d/daily/data/${k}_seaice_extent_daily_v4.0.csv"
  fetch "nsidc/$d/daily/data/${k}_seaice_extent_climatology_1981-2010_v4.0.csv" "$N/$d/daily/data/${k}_seaice_extent_climatology_1981-2010_v4.0.csv"
done
else cp -r old/nsidc new/nsidc; fi
# GFS temperature: once an hour (the model has 3-hourly steps), else keep the last copy
if [ "$HOURLY" = 1 ] || [ ! -f old/gfs/t2m.json ]; then
  if python3 src/tools/gfs_temp.py new; then :; else echo "::warning::GFS temperature not updated"; [ -d old/gfs ] && { rm -rf new/gfs; cp -r old/gfs new/gfs; } || true; fi
elif [ -d old/gfs ]; then cp -r old/gfs new/gfs; fi
# Weather desk extras (preview/weather): GFS 10 m wind (hourly), GOES lightning, MRMS snow, SPC outlook, Environment Canada alerts + city temperatures
PARTS="glm ptype"; if [ "$HOURLY" = 1 ] || [ ! -f old/wx/wind.json ]; then PARTS="wind $PARTS"; else keep wx/wind.bin wx/wind.json; keep wx/wind_g.bin wx/wind_g.json; fi
python3 src/tools/wx_extra.py new $PARTS || echo "::warning::weather extras failed"
for f in wx/glm.json wx/ptype.png wx/ptype.json wx/wind.bin wx/wind.json wx/wind_g.bin wx/wind_g.json; do [ -f "new/$f" ] || keep "$f"; done
fetch wx/spc_day1.geojson https://www.spc.noaa.gov/products/outlook/day1otlk_cat.nolyr.geojson
python3 src/tools/wx_canada.py new || { echo "::warning::Canada not updated"; keep wx/ca_alerts.json wx/ca_cities.json; }
# Earth Watch: weather anywhere on Earth from the GFS model (now + 3 days), once an hour
if [ "$HOURLY" = 1 ] || [ ! -f old/wx/world.json ]; then
  python3 src/tools/gfs_world.py new || { echo "::warning::world weather not updated"; keep wx/world.bin wx/world.json; }
else keep wx/world.bin wx/world.json; fi
# Earth Watch: volcanoes worldwide (Smithsonian/USGS weekly report + USGS HANS) and GDACS disaster alerts
python3 src/tools/world_hazards.py new || { echo "::warning::world hazards not updated"; keep hazards/world.json; }
# space data: hourly (api.nasa.gov limits how often it may be asked)
if [ "$HOURLY" = 1 ] || [ ! -f old/space/now.json ]; then
python3 src/tools/space_now.py new || { echo "::warning::space data not updated"; keep space/now.json; }
else keep space/now.json; fi
printf 'Mirror of public U.S. government data for earthlightradio.com. Sources: NOAA National Hurricane Center (nhc.noaa.gov), NOAA NCEP GFS via NOMADS (nomads.ncep.noaa.gov), NSIDC Sea Ice Index G02135 (nsidc.org/data/g02135); NOAA GFS / GOES GLM / MRMS on AWS Open Data, NOAA SPC; Environment and Climate Change Canada (MSC GeoMet, Open Government Licence - Canada); NOAA GFS 1 degree world weather (wx/world); Smithsonian Global Volcanism Program / USGS Weekly Volcanic Activity Report, USGS HANS, GDACS. Written by .github/workflows/data-mirror.yml on main.\n' > new/README.md
if [ -d old/.git ] && diff -rq --exclude=.git old new >/dev/null; then echo "No change"; exit 0; fi
if [ -n "${DRY_RUN:-}" ]; then echo "Dry run: not published"; exit 0; fi
cd new
git init -q -b data
git config user.name "github-actions[bot]"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
git add -A
git commit -q -m "Data mirror $(date -u +%Y-%m-%dT%H:%MZ)"
git push -q -f "$REMOTE" data:data
echo "Published"
