# Earthlight Radio

A 24/7 space ambient station on one web page: real NASA footage of Earth from the International Space Station, the station's live position on a map, and slow ambient music generated live in the browser.

Live at https://earthlightradio.com (served by GitHub Pages; the `CNAME` file sets the domain). The home page (`index.html`) introduces Earthlight Radio and lists every station; the space station stream lives at `/iss/`. Old links to `/?stream` (and `?chat`, `?yt`) are sent on to `/iss/` with the same options, so OBS keeps working. Every station page has a **Stations** button that opens the same list (`engine/stations.js`), hidden in `?stream` and full screen.

## On-screen wording rule
Only factual, checkable words on screen: live position and timing calculated from orbit data, NASA's own footage titles, and space facts that each show their source. No made-up titles or slogans.

## What's on screen
- **Background:** four NASA Johnson Space Center "Earth from the ISS" reels (about 3 hours in total). The station crossfades to a new view, at a random point, every 4 to 7 minutes. The video is muted.
- **Music:** original and generated live by the page (pads, a low drone, soft bells and a quiet cabin hum). A new piece starts every 6 to 10 minutes. No outside music is used, so there is nothing to license.
- **Programs by time of day** (station time zone, default New York):
  - Morning schedule, 5 to 9 AM
  - Daytime schedule, 9 AM to 5 PM
  - Evening schedule, 5 to 9 PM
  - Night schedule, 9 PM to 5 AM (slower music, dimmed video)
- **ISS card:** the live position is computed from the station's public orbit data (CelesTrak). The card shows the past and next 45 minutes of ground track, day and night on the map, what the station is flying over, its speed and height, whether it is in sunlight, and how many people are in orbit.
- **Feature cards, every 3 minutes:** space facts, station IDs, chat prompts, the crew in orbit, and NASA EPIC's photo of the whole Earth today.
- **Below the station now:** the country or ocean the ISS is over. Countries show capital, population, area and local time from REST Countries (restcountries.com); oceans show NOAA Ocean Service facts. Each card shows its source.
- **Up next banner:** what the station crosses next ("Crossing into Brazil · in 4 min") and the next orbital sunrise or sunset.
- **Sunrise and sunset moments:** each time the station leaves or enters Earth's shadow, a soft chime (in the key of the current piece), a warm or cool glow, and a card ("Sunrise number 9 of about 16 today").
- **Live chat (optional):** YouTube live chat messages on screen. Anyone who says "hi from <city>" (or types `!city <city>`) gets a pin on the map and a shout-out card, and a flyover card when the station passes within about 1,500 km of them.
- **Credit line:** NASA footage is credited, with "not affiliated with or endorsed by NASA" (NASA's media guidelines ask for both).

## Every station (shared engine)
- **Light mode for OBS:** `?stream` (or `?lite`) drops blur and video filters, slows map redraws and caps video at 1080p. `?full` turns it off.
- **Live event takeovers:** real events get a large card and a sound cue. These include a geomagnetic storm (Kp 5+), an M or X solar flare, an M4.5+ earthquake (M6+ on Abyss), a U.S. tornado warning, an orbital sunrise or sunset, a moon phase, sunrise or sunset in a park, and a new sol on Mars.
- **Music follows the data:** each station names what its music follows, under the clock (for example "follows the K-index (Kp 2.33)").
- **Countdowns:** a "Coming up" panel lists real upcoming events, such as space station passes, moon phases, tides, solstices, Mars opposition and Public Domain Day.
- **Stills:** pictures crossfade and drift slowly.
- **Clip log:** each takeover is saved with its UTC time in the browser that runs the stream. Open any station with `?clips` in that browser to copy the list.
- **Live chat:** add `?yt=VIDEO_ID&key=API_KEY` (a YouTube Data API key and the live video's id).
  - "hi from <city>" or "!city <city>" adds a check-in card with the local time there, a pin on stations with a world map, and a "Listening from" panel.
  - City data: GeoNames (CC BY 4.0), in `engine/cities.js`.
  - `?chat=demo` previews the look with made-up messages, and never runs in `?stream`.

## Address options
- `?stream`: streaming mode. Starts on its own, no Tune in screen, no controls.
- `?program=night` (also `sunrise`, `focus` or `golden`): lock one program.
- `?tz=America/Chicago`: the time zone used for the schedule.
- `?clean`: hide all overlays.
- `?vol=0.6`: starting volume.
- `?chat=demo`: pretend chat, to preview the live chat look.
- `?yt=VIDEO_ID&key=API_KEY`: show the live chat of a YouTube live stream. The key is a YouTube Data API v3 key from Google Cloud (free; restrict it to that API). Put it only in the OBS address, never in this repo. The page checks chat every 45 seconds to stay inside YouTube's free daily quota.

Updates: every 5 minutes the page checks for a newer version. In `?stream` mode it fades the sound and reloads itself (a second or two of silence on the stream, which keeps running), so OBS picks up merges on its own within about 15 minutes. Elsewhere it shows a "tap to refresh" note instead of cutting you off.

Keys: **N** next piece, **V** next view, **I** hide info, **F** full screen, **M** or **Space** sound on/off.

## Streaming it to YouTube (later, once approved)
Set OBS (or a cloud streaming box) to a **1920×1080 Browser Source** at `https://earthlightradio.com/iss/?stream` (the old `https://earthlightradio.com/?stream` still works), and turn on "Control audio via OBS". Restart the stream about every 12 hours so YouTube saves each replay and the watch hours count.

## More stations

Each station is its own page on the same site and shares the engine in `engine/` (music, footage playlist, cards, stream mode). Add `?stream` for OBS, exactly like the main station.

| Page | Footage | Live data |
|---|---|---|
| `/night/` Earthlight Night | Night-sky, Milky Way and star-trail time-lapses from Wikimedia Commons (credited per clip), NASA Black Marble and other Earth-at-night pictures (NASA Image and Video Library, slow stills), a few ISS night time-lapses | Computed in the page: the night side of Earth with lights at the largest GeoNames cities where the Sun is down, share of cities in darkness, night/twilight at nine cities, Moon phase and next new and full moon; aurora K-index and OVATION (NOAA SWPC). Slower, darker sleep programs and fewer cards |
| `/abyss/` Earthlight Abyss | NOAA Ocean Exploration deep sea videos (`abyss/clips.js`) | Water temperature and tides (NOAA CO-OPS), M4.5+ earthquakes (USGS) |
| `/storm/` Earthlight Weather | NPS storm b-roll, GOES East/West color loops (borrowed from /satellite/), latest GOES-19 GeoColor image, snow and river maps (borrowed from /snow/ and /rivers/ via engine/combo.js) | Hybrid U.S. map with key: NEXRAD mosaic and 50-minute radar loop (Iowa Environmental Mesonet), NWS tornado/severe/flood/winter warning polygons (api.weather.gov), NHC cone and track, NWPS river gauges by flood stage; hurricane, tornado and flood cards only while active; rain sound follows airport precipitation reports |
| `/wild/` Earthlight Wild | NPS b-roll from Grand Canyon and Joshua Tree | Park weather (NWS), sunrise and sunset computed in the page |
| `/sun/` Earthlight Space | Latest NASA SDO images in ten wavelengths, SDO videos, aurora footage borrowed from /aurora/ (engine/combo.js) | Animated maps built in the page from NOAA SWPC frame lists: GOES-19 SUVI 30.4 and 19.5 nm (6 h), SOHO LASCO C2/C3 (1 day), OVATION aurora north/south (24 h), WSA-Enlil forecast; a "space weather now" view (SUVI, OVATION, NOAA R/S/G scales key); X-ray flux, solar wind, Kp, flares, sunspot number, aurora cards |
| `/aurora/` Earthlight Aurora | ISS night time-lapses (NASA, via Wikimedia Commons), OVATION maps | OVATION aurora forecast, planetary K-index (NOAA SWPC) |
| `/moon/` Earthlight Moon | NASA Apollo and lunar videos (NASA Image and Video Library), phase image drawn in the page | Phase, illumination, distance, where the Moon is overhead, next full and new moon (computed in the page) |
| `/mars/` Earthlight Mars | NASA Mars videos (NASA Image and Video Library search), latest Perseverance raw images | Time and sol at Perseverance and Curiosity (Mars24 method), Earth–Mars distance, Mars season (computed in the page) |
| `/pulse/` Earthlight Earth Watch | Earthquake, geyser, glacier and landslide clips from Wikimedia Commons (credited per clip), real NASA IceBridge and Landsat footage, Yellowstone webcams and the GOES fire loop; wildfire and ice segments. No ISS reels, whole-Earth GOES/EPIC (Space Station) or volcano footage (Volcano) | USGS earthquakes (rumble on each new M4.5+); borrows Volcano and Wildfire (engine/combo.js): their footage, maps, cards and USGS webcams, plus a "Restless Earth right now" world map with a key (quakes, FIRMS fires, volcano alert levels) |
| `/volcano/` Earthlight Volcano | Latest USGS Hawaiian Volcano Observatory webcam images (every other view), lava videos from Wikimedia Commons (same license rules, credited per clip) and NASA | USGS elevated volcanoes (alert level and color code; a change gets a takeover), the latest USGS volcano notices, earthquakes near 12 U.S. volcanoes |
| `/sunrise/` Earthlight Sunrise | Sunrise and sunset videos from Wikimedia Commons (same license rules, credited per clip) and NASA videos of sunrises and sunsets seen from orbit | Computed in the page: how many people live where the Sun is rising or setting now (GeoNames population on a 1° grid, `sunrise/popgrid.js`), the cities where the Sun is rising or setting now (GeoNames list), day and night map with twilight, share of cities in each phase of light, next sunrises and sunsets in large cities, day length by latitude; takeover at sunrise and sunset in the 15 largest cities |
| `/deepspace/` Earthlight Deep Space | Hubble and Webb images from the NASA Image and Video Library (credit as NASA lists it; ESA/Webb and ESA/Hubble material is CC BY 4.0), NASA zoom and flythrough videos, Commons clips under the same license rules | NASA Deep Space Network (DSN Now), Voyager 1, Voyager 2 and New Horizons distance and light time (computed), JPL CNEOS asteroid close approaches, NASA Exoplanet Archive count |
| `/sky/` Earthlight Launch & Sky | Meteor, night-sky and eclipse videos from Wikimedia Commons (same license rules, credited per clip) and NASA | Meteor shower peaks, ZHR, radiants and speeds (International Meteor Organization; peak times from /events/calendar.json when known), eclipse times (NASA Goddard), and computed in the page: radiant height at six cities, where the radiant is up in a dark sky, the Moon at the peak; takeovers at shower peaks and greatest eclipse |
| `/christmas/` Earthlight Christmas Eve | Christmas lights, markets, trees and snow from Wikimedia Commons (PD, CC0, CC BY, CC BY-SA, credited per clip); Christmas recordings made 101 or more years ago (1925 or earlier in 2026), public domain, from Wikimedia Commons (records mode, like /vintage/) | Computed in the page: local date in each listed city's time zone (GeoNames cities), which time zones have reached midnight on December 25, which come next, solar midnight; takeovers as midnight reaches each time zone. The sleigh on the map is a labeled animation for fun, not a position of anything (no NORAD or Google data or names) |
| `/newyear/` Earthlight New Year | New Year and fireworks video from Wikimedia Commons (PD, CC0, CC BY, CC BY-SA, credited per clip); ambient music generated in the browser | Computed in the page: which time zones have reached midnight on January 1 (GeoNames cities, browser time zone data), which come next, solar midnight, a large countdown in the last minute before each time zone's midnight; takeovers as each time zone reaches it. Streamed in three parts on Dec 31 to Jan 1 (see /events/calendar.json) |
| `/train/` Earthlight Train | Train videos from Wikimedia Commons (public domain, CC0, CC BY, CC BY-SA, HD only); creator and license shown with each clip | National Weather Service forecasts and alerts, local time, sunrise and sunset at cities on six U.S. rail routes. No train positions (no official public feed). Not affiliated with Amtrak |
| `/ship/` Earthlight Ship | Ship and sea videos from Wikimedia Commons, same license rules and on-screen credit | NOAA CO-OPS water temperature, wind and tides at 11 U.S. cruise ports; National Weather Service marine alerts (new storm and gale warnings get a takeover). No ship positions (no free feed that permits it) |
| `/motivation/` Earthlight Motivation | NASA astronaut training, launch and spacewalk videos (NASA Image and Video Library); Wikimedia Commons clips (same license rules, credited per clip); public domain sports films from 1930 or earlier. Plays real public domain speech recordings from Wikimedia Commons (Kennedy, F. D. Roosevelt, T. Roosevelt, Apollo audio) with the music ducked, and quotes copied word for word from public domain editions on Project Gutenberg (`motivation/words.js`) | The year so far; one challenge a day from CDC and Dietary Guidelines advice; Franklin's virtue of the week. Beats generated live (`motivation/beat.js`): drum and bass 5–10 AM, lo-fi 10 AM–5 PM, four on the floor 5–9 PM, no beat at night. No personal data |
| `/satellite/` (merged into `/iss/` 12/12; the page lives on at `/satellite/station.html` for Weather's combo) Earthlight Satellite | Latest GOES-19 and GOES-18 full-disk GeoColor images (NOAA NESDIS STAR) drawn whole, a time-lapse of the last 4 hours built from them, GOES-19 CONUS, NASA EPIC; GOES clips from Commons (credited) | Image capture times, NHC tropical cyclones (panel and takeover) |
| `/wildfire/` Earthlight Wildfire | Fire videos from NASA and Commons (USFS and others; PD/CC0/CC BY/BY-SA credited), latest GOES-19 Fire Temperature image | NASA FIRMS 24 h detections (VIIRS NOAA-20 U.S., MODIS global), NIFC WFIGS current incidents ≥100 acres, NWS red flag warnings, fire weather watches and fire warnings (takeover), new ≥1,000-acre fires (takeover) |
| `/rivers/` Earthlight Rivers | Waterfall and river clips from Commons (PD/CC0/CC BY/BY-SA, credited per clip) | USGS streamgage discharge and gage height at 16 sites (Water Services IV, falling back to the Water Data API latest-continuous), NWS flood warnings; soft water texture |
| `/ice/` Earthlight Ice | NASA polar videos and Commons glacier, iceberg and sea ice clips (credited per clip) | NSIDC Sea Ice Index v4 daily extent and 1981–2010 climatology, both poles: extent, difference from average, rank for the date since 1979, week change, records; chart view of this year vs. last year and the 10th–90th percentile band |
| `/snow/` Earthlight Snow | NPS winter clips (public domain) and Commons snowfall clips (credited per clip) | NWS latest observations at 40 airports (snow map, coldest), NWS winter warnings and advisories (blizzard takeover), NOAA NOHRSC daily national snow depth and SWE maps; wind follows how many airports report snow |
| `/solarsystem/` Earthlight Planets | NASA planetary images (Ken Burns) and videos from the NASA Image and Video Library | Planet positions computed from JPL Keplerian elements (Standish, 1800–2050): orrery views, distance and light time, evening/morning sky, next oppositions and greatest elongations (countdowns and takeovers), Voyager/New Horizons distances; borrows Moon, Mars and Deep Space (engine/combo.js): their footage and cards, the farthest-spacecraft map, and a "Moon this month" phase animation |
| `/air/` Earthlight Air | Commons sky and cloud clips (credited per clip), latest GOES-19 CONUS GeoColor | EPA AirNow HourlyAQObs files (no key; `?airnowkey=KEY` on the stream computer uses the AirNow API instead), highest AQI, categories, large cities, NWS air quality alerts and dense smoke advisories (takeovers), AQI over 200 takeover. Pollen: no free source that allows commercial use |
| `/launch/` Earthlight Launch | NASA launch videos (non-NASA credits filtered out) and Commons launch clips (credited per clip) | Launch Library 2 upcoming and previous launches (cached 20–30 min per browser), big countdown view, launch-site map, T-0 and launch-successful takeovers; `?event=launch-<id>` follows one launch for the event desk |
| `/floods/` Earthlight Floods | Commons flood and rain clips (credited per clip) | NOAA NWPS observed river stages (NWS map service riv_gauges layer 0: action/minor/moderate/major), NWS flood, flash flood and coastal flood alerts with warning outlines, rivers-above-flood-stage chart; takeovers for flash flood emergencies and gauges reaching major flood. Not an official warning source (said on screen) |
| `/hurricanes/` Earthlight Hurricanes | NASA hurricane-from-ISS videos, Commons clips (credited per clip), GOES-19 `taw` and GOES-18 `tpw` GeoColor sectors | NHC CurrentStorms.json, forecast cone/track/past track and 7-day outlook from the NHC_tropical_weather map service (storm bin AT1–CP5), Saffir-Simpson table, season countdowns; takeovers for new tropical storms and hurricane upgrades; `?event=hu-<storm id>-…` follows one storm. Not an official warning source |
| `/tornadoes/` Earthlight Tornadoes | Commons tornado, supercell and storm clips (credited per clip) | NWS tornado warnings (outlines), tornado watches and severe thunderstorm warning counts, SPC Day 1 categorical and tornado outlooks (NWS map service SPC_wx_outlks layers 1 and 3), SPC preliminary storm reports CSV; takeovers for tornado emergencies, PDS watches, 10+ warnings and moderate/high risk days. Not an official warning source |
| `/vintage/` Earthlight Vintage | Public domain films (1930 or earlier) from Wikimedia Commons, muted | Plays real recordings instead of generated music: Commons audio marked public domain with a recording year of 1925 or earlier (the cutoff moves forward each January 1) |

On-screen text is limited to plain labels, the source's own titles and captions, live data and facts with their source shown.

## Copyright

Copyright © 2026 Earthlight Radio. All rights reserved. The code, music engine, design and brand are proprietary; see [LICENSE](LICENSE). Footage and data stay credited to NASA, NOAA, the National Park Service and the other public sources shown on screen.

## Search (Google, Bing) and share previews
Every page has a canonical URL, a title and description, Open Graph and Twitter card tags with a share image (`og/`), and JSON-LD structured data, between `<!-- seo:start -->` and `<!-- seo:end -->` in its `<head>`. `/about/` lists what each station shows and its data sources as plain HTML. `sitemap.xml`, `robots.txt` and `site.webmanifest` are at the root. To regenerate after adding a station, see `tools/seo/README.md`.

### Live-stream extras (engine/extras.js)
Loaded on every station in `?stream` (preview in a browser with `?extras`, turn off with `?noextras`):
- **Schedule card** in the rotating data panels: Rotation 1 and 2 now and next, the 24/7 streams, and a subscribe line. Reads `engine/rotation.json`, the same file the stream servers switch from (blocks start 00:00 and 12:00 UTC).
- **Next on this stream** line under the title: the next rotation change when the page is the current rotation page, otherwise the station's next real countdown.
- **Also live on Earthlight** strip every 4 minutes: one live number from two other streams (people aboard the ISS, how many of the 20 largest cities are dark, coastal water temperature, NWS warning counts, latest solar flare, Kp, earthquakes today).
- **Picture-in-picture** for 50 s every 6 minutes where a related live image exists (GOES-19 full disk on Space Station/Abyss/Ship, aurora forecast on Night, SDO on Aurora, local radar on Wild and Train). Skipped when it would cover a card.
- **Event sounds**: a short sound per kind of takeover (earthquake, solar flare or geomagnetic storm, launch, warning) in place of the generic swell. `EL_rotation()` and `EL_sting(kind)` are exposed for other scripts.
