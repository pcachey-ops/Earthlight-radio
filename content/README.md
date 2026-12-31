# Earthlight content pipeline

Runs on the stream server next to the stations (`cloud/`) and keeps the YouTube channel filled in every format, with no one at the controls:

| What | How it works | When |
|---|---|---|
| **Live titles, one search phrase per stream** | Each station's title is its subject + what it measures, e.g. `🔴 LIVE: Earth from the International Space Station · Live Position & Speed · Dec 11, 2026`. Titles live in `stations.json`. | Every block |
| **12-hour restart with a dated title** | At 6 AM and 6 PM New York time (each station a few minutes apart), the service ends the broadcast, restarts the station, and goes live in a new broadcast it created. YouTube only saves replays of streams under 12 hours, so every block becomes a saved replay. | Twice a day per station |
| **Upcoming broadcast** | The next block is created right after each restart, so the channel always shows an "Upcoming" stream with a Notify me button. Full moons are computed and put in the Moon station's title ahead of time. | Twice a day |
| **Replays tidied** | When a block ends, "🔴 LIVE" comes off its title, the biggest event of the block is added to it, and the replay goes in that station's "past live streams" playlist. | Twice a day |
| **Fresh highlight after a fixed name** | Each stream keeps one permanent name (`headline` in stations.json). Every 3 hours the part after it is rewritten from NWS alerts (Weather) or USGS earthquakes (Earth Watch), and the details go in the description. Turned on per stream with `"highlights": {"streams": ["weather", "earthwatch"], "hours": 3}` in /etc/earthlight/content.json; works in review mode. | Every 3 hours per stream |
| **Text sponsor** | `events/sponsor.json` holds one message: Peter's own Etsy shop, or a paid sponsor while its dates run. The pages' scroll bar reads it from the site. The live chat (every 6 hours) and the description get it on streams listed in `"sponsor": {"streams": ["weather"], "chat_hours": 6}` in /etc/earthlight/content.json; works in review mode. A live broadcast the service doesn't manage gets the chat message only, with `"chat_ids": {"winter": "VIDEO_ID"}` in the same setting (change the id when that stream gets a new broadcast). For a paid sponsor, also tick "Paid promotion" on each stream in YouTube Studio. | Every 6 hours in chat |
| **Event retitles** | When a station shows a big real event card, its stream is retitled from the same feed: `🔴 LIVE: M6.4 Earthquake, 25 km SSE of Hachinohe, Japan · USGS Data · …`. A new thumbnail shows the number (M6.4, Kp 7.33, X1.2). The normal title comes back after 1–12 hours, depending on the event. Thresholds: earthquake M6+, geomagnetic storm G3+ (Kp 7+), X-class flare, USGS volcano alert WARNING, NWS tornado warning. Each station only retitles for its own kind of event. | When events happen (max 12 a day) |
| **Clips** | The stream's own encode is also saved in 60-second pieces (no extra CPU). When a card appears, the service cuts 8 s before to 50 s after it. | Each event card |
| **Shorts** | 1080×1920: the whole 16:9 frame sharp in the middle, a blurred fill, the event in large type above, the time and source below, a progress bar. Only from real events (score 40+), at most 3 a day, 2 hours apart, the same kind of moment at most once a week. If a day has no event, the best moment of the day (an orbital sunrise, a full moon) can be that day's one Short. | Up to 3 a day |
| **8–10 hour videos** | Each night at 9 PM a separate recorder captures one station for 10, 8 or 9 hours (rotating). Sleep stations (Night, Abyss, Storm) are recorded without the data panels. Every video lists the footage that actually played, with credits. Titles carry the recording date, so no two are the same. | One a night, rotating through 7 stations, so each gets about one a week |
| **Weekly recap** | Sundays at 6 PM: the week's biggest events (at most 2 of each kind, up to 6), each with a title card and its clip. Skipped if the week had fewer than 3. | Weekly |
| **Playlists** | Created as needed: `<Station> · past live streams`, `<Station> · long videos`, `Earthlight Shorts · live events`, `Earthlight weekly recaps`. | Automatic |
| **Quality checks** | Every clip, Short and long video is checked for black picture, frozen picture and silence before it's kept. | Always |
| **Disk** | Pieces older than 3 hours, clips older than 9 days and uploaded long videos are deleted. A long video won't start if the disk is short or the CPU is over 70%. | Hourly |

### Where the words come from
Every word in a title, Short or description comes from one of three places: the station's fixed subject line in `stations.json`, a date, or the numbers and place names in a USGS / NOAA / NWS feed, word for word from the card the page showed. `titles.check()` rejects clickbait ("breaking", "minutes ago", "massive", "!", shouting caps), and the tests run it on every station's title.

The page prints one line per event card (`EL_MARK`) and one per footage clip (`EL_CLIP`) to its console, only in `?stream` mode. Chrome on the server writes those lines to `chrome.log`, and the service reads them from there. So a Short or a retitle always matches what was really on screen.

## Safety: nothing goes to YouTube until Peter says so
- **`mode: review`** (the default after setup): the service makes everything, but sends nothing to YouTube. Every title it would set, every restart, every clip and Short goes to `/var/lib/earthlight/content/review.jsonl` and the outbox. `earthlight-content review` shows the latest. The stream keeps restarting every 11 h 55 min the old way.
- **`sudo earthlight-content go-live`** turns on titles, restarts, retitles, thumbnails and playlists. You run it once, after looking at the review.
- **`uploads: hold`** stays on until YouTube's API audit passes (see below). Until then Shorts, long videos and recaps are made and kept, but not uploaded.
- If an upload ever comes back private, uploads pause by themselves and `earthlight-content status` says why.
- It never sees a stream key. It finds each station's key by the **name** you gave the key in YouTube Studio and only asks YouTube for names and status, never the key itself.

## One-time steps for Peter (about 20 minutes, all on his own accounts)
1. **YouTube Studio**: create one stream key per slot and name it after the slot: `night`, `abyss`, `weather`, `space`, `earthwatch`, `sky` (see `events/lineup.json`). ISS keeps its own key in OBS on the MacBook. In Settings > Channel > Feature eligibility, make sure intermediate features are on (phone verification): custom thumbnails need it.
2. **Google Cloud Console** (console.cloud.google.com), signed in as the account that owns the channel:
   - Create a project named "Earthlight Radio". Under APIs & Services > Library, enable **YouTube Data API v3**.
   - OAuth consent screen: User type **External**, app name "Earthlight Radio", your email as the contact. Then click **Publish app** so the status is "In production". (In "Testing", Google expires the sign-in every 7 days.) The app doesn't need Google's verification for personal use.
   - Credentials > Create credentials > OAuth client ID > Application type **TVs and Limited Input devices**. Download the JSON file.
3. **On the server**: run `earthlight-content login`, paste the JSON when it asks (nothing shows on screen while you paste), then open the address it prints on your phone, type the code, sign in, pick the **Earthlight Radio** channel and allow. Google will warn that it "hasn't verified this app". That's expected for your own app: choose Advanced > Go to Earthlight Radio. Nothing goes in chat, and no key or password is ever shared.
4. Run `earthlight-content streams` to check that each station's key name is found. After the review looks right: `sudo earthlight-content go-live`.
5. **API audit** (needed before automatic uploads can be public): fill in YouTube's form at https://support.google.com/youtube/contact/yt_api_form ("YouTube API Services - Audit and Quota Extension Form"). Suggested answers are below. When YouTube approves it: `sudo earthlight-content uploads on`.

### Suggested audit-form answers
- *What does your API client do?* An internal tool for one channel, Earthlight Radio, that we own. It schedules our own 24/7 live broadcasts in 12-hour blocks, updates their titles when a public data feed (USGS, NOAA) reports an event that is on screen, and uploads short clips and long recordings made from our own streams.
- *Who uses it?* Only the channel owner. It isn't offered to other users.
- *APIs and methods used:* liveBroadcasts (insert, update, bind, transition, list, delete), liveStreams.list, liveChatMessages (list, insert), videos (insert, update, list), thumbnails.set, playlists (list, insert), playlistItems.insert, channels.list.
- *Quota increase requested: 50,000 units a day.* About 9,000 a day goes to running the streams: 6 to 7 live streams on two servers, each with 12-hour broadcasts, event retitles, a thumbnail with a live number refreshed every 3 hours, and a schedule message in each chat every 6 hours. The rest is for reading each stream's live chat, so viewers' messages and locations can show on screen. That costs 5 units a read, and reading every 1 to 2 minutes across 6 streams is roughly 20,000 to 40,000 units a day. Uploads stay at about 5 a day.
- *After the increase:* raise `quota.units_per_day` on each server and `chat_units_per_day` (see "On-screen live chat").
- *Data:* nothing is stored except our own OAuth token, on our own server.

## Quota (checked 2026-12-11)
YouTube gives each project 10,000 units a day for everything except uploads and search, which have separate buckets of 100 calls a day ([quota table](https://developers.google.com/youtube/v3/determine_quota_cost)). Live-broadcast calls cost 1 unit; `videos.update`, `thumbnails.set` and `playlistItems.insert` cost 50.

| Job | Units a day (6 stations) |
|---|---|
| 12-hour restarts: create, bind, transition, status checks | about 60 |
| New thumbnail at each restart | 600 |
| Thumbnail refreshed with the live number every 3 hours (`thumb_refresh_hours`) | up to 2,400 |
| Replay title + playlist at each block end | 1,200 |
| Event retitles + thumbnails + title restore (max 12) | up to 1,800 |
| Shorts, long video, recap: playlist and thumbnail | about 300 |
| **Total** | **about 2,000–6,000 of 10,000** |

The service keeps a ledger (`/etc/earthlight/youtube/quota.json`) and stops at 4,500 units (per server; the two servers share the channel's 10,000) and 20 uploads. Another 500 per server are kept for the on-screen chat (see "On-screen live chat" below). The day resets at midnight Pacific time.

## Thumbnails with a live number
Every 5 minutes, a page in `?stream` prints the one live number it is showing as an `EL_STAT` line, for example
`{"big": "17,110 mph", "label": "Space Station speed now · CelesTrak"}`. The service draws that number and its label on the
stream's thumbnail (at each 12-hour restart, and again every 3 hours while nothing else is in the title). During an event
the event's own number is used (M6.4, Kp 7, X1.2). A number older than 30 minutes is never used.

| Station | Number | Source |
|---|---|---|
| Space Station | speed, e.g. 17,110 mph | computed from CelesTrak orbit data |
| Night | share of the 3,500 largest cities in darkness, e.g. 56% | Sun position computed in the page, GeoNames |
| Abyss | warmest coastal water reading, e.g. 79.7°F at Honolulu | NOAA CO-OPS |
| Storm | U.S. weather alerts in effect, e.g. 544 | api.weather.gov |

Another station gets one by adding `stat()` to its `EL.start({...})` (see night/index.html).

## On-screen live chat
The page shows viewers' chat messages, puts a pin on the map for "hi from <city>", and answers `!moon`, `!kp`, `!quake`, `!time`.
It reads the chat with a YouTube Data API **key** (not the sign-in). Before each 12-hour restart the service writes the new
broadcast's video id to `/var/lib/earthlight/content/yt/<station>`, and `earthlight-stream.sh` adds it to the page address,
so chat always follows the current broadcast.

Peter's steps (about 5 minutes, in the same Google Cloud project as the sign-in):
1. console.cloud.google.com > APIs & Services > Credentials > **Create credentials > API key**.
2. Edit the key: **Application restrictions: Websites**, add `earthlightradio.com/*`. **API restrictions: YouTube Data API v3**. Save.
3. On the server: `sudo earthlight-content chat-key iss` and paste the key. Then `sudo systemctl restart earthlight@iss`.

Quota: each chat read costs 5 units, and the channel's 10,000 a day are nearly all used by the two servers (4,500 each).
So only 500 units a day per server (`chat_units_per_day`) are kept for chat: the Space Station alone reads new messages about
every 15 minutes. Chat becomes useful once YouTube grants more quota: ask for it on the YouTube API audit form (needed for
uploads anyway), e.g. 50,000 a day. Then raise `chat_units_per_day` (10,000 gives one station a read every 43 s) and run
`chat-key all`.

## YouTube's rules on reused and repetitive content, and how this stays clear
YouTube's monetization policy on **inauthentic content** (renamed from "repetitious content" in July 2025) excludes channels whose videos are mass-produced, made from a template with little variation, or repeated with the same outcome. The **reused content** rule excludes channels that mainly re-upload material from other people without adding significant original commentary or value. ([YouTube channel monetization policies](https://support.google.com/youtube/answer/1311392), [Tubefilter on the July 2026 wording update](https://www.tubefilter.com/2026/07/13/youtube-inauthentic-content-monetization-policy-update/))

How the pipeline stays clear:
- **Every upload carries something new and checkable:** a real event with its numbers, time and source, or a long recording with a date and the list of the footage that played. Nothing is a loop of a fixed file.
- **Original layers on top of public-domain footage:** live data panels, the music generated live in the browser (our own, not claimable), takeover cards and credits. A Short is a moment of our own stream, not a re-upload of NASA's clip.
- **Volume caps:** at most 3 Shorts a day, 1 long video a day, 1 recap a week; the same kind of moment at most once a week per station; recaps skipped in quiet weeks. A small number of distinct videos beats a flood of look-alikes.
- **Long videos rotate** stations and lengths (10, 8, 9 h), and each title carries its recording date.
- **No clickbait or misleading metadata:** the factual-title guard (YouTube's spam policy also covers misleading titles and thumbnails).
- **Replays are the live streams themselves**, not re-uploads.
- **Risk to watch:** footage that someone else has registered in Content ID. Claims on public-domain NASA clips happen now and then; dispute them with the NASA source link. The music can't be claimed.

## Event desk (big events, to catch high-traffic searches)
Two parts, both factual and both in review mode until go-live.

**Unplanned events** (`earthlight_content/desk.py`, polled directly, so it works even when no station page shows the event yet):

| Feed | What triggers | How often |
|---|---|---|
| USGS significant_day + 4.5_day | M6.0+ or significance 600+, within 6 h; PAGER orange/red scores higher | 2 min |
| tsunami.gov (NTWC, PTWC Atom) | Warning, Watch, Advisory (information statements ignored) | 2 min |
| NOAA NHC CurrentStorms.json | Hurricanes (category from NHC wind) and tropical storms | 15 min |
| NWS api.weather.gov alerts | 10+ tornado warnings at once, any tornado emergency, extreme warnings | 3 min |
| USGS HANS elevated volcanoes | WATCH or WARNING | 15 min |
| NOAA SWPC | Kp 7+ (G3-G5), X-class flares | 5 min |
| Launch Library 2 | Crewed launches and big rockets (next 10 days), spacewalks, dockings | 1 h (free tier is about 15 calls an hour) |

A station is retitled only for event types its page shows (`retitle` in `stations.json`), with score 75 or more, and never over a bigger event still in its title. Event types no page shows yet are logged in the review log as "event with no page to show it", with what the page needs (`_needs_page`).

**Scheduled events** (`events/calendar.json`, rebuilt with `python3 content/tools/build_calendar.py`; dates from NASA eclipse tables, IMO meteor calendar, NWS seasons, computed full moons):
- Events on a station's own subject change that station's 12-hour title ahead of time (full moon on Moon, solstice on Sun).
- Big ones retitle the **Launch & Sky** stream (`sky` slot) for as long as they last: meteor shower peaks, eclipses, crewed and big launches (from the desk, net −50 min to +70 min), and Christmas Eve and New Year's Eve. On those two nights the slot switches to the `/christmas/` or `/newyear/` page (`takeovers` in `events/lineup.json`; the server switches the page). Descriptions and chat announce them ahead ("Coming up on Launch & Sky: ..."). Since 12/12 there is no separate event stream.

| Event | Retitle only (page exists) | Needs a page or card first |
|---|---|---|
| Earthquakes M6+ | Pulse, Abyss | |
| Tornado outbreak / emergency | Storm | |
| G3-G5 storms, X flares | Aurora, Night, Sun | |
| Volcano WATCH/WARNING | Volcano | |
| Full moons, closest full moon | Moon | |
| Solstices, equinoxes | Sun | |
| Spacewalks, dockings | Space Station (says "position live", not video) | |
| Hurricanes | | Storm: NHC card |
| Tsunami messages | | Pulse/Abyss: tsunami card |
| Extreme NWS warnings | | Storm: warning card |
| Lunar eclipses | | Moon: eclipse phases |
| Meteor showers, solar eclipses | Sky | |
| Crewed and big launches | Launch & Sky (once its page shows the countdown) | |
| New Year around the world | Launch & Sky (takes over with /newyear/) | |
| Christmas Eve | Launch & Sky (takes over with /christmas/) | |

## Lineup, schedule and subscribe line
- `events/lineup.json` maps each slot to the station it shows (12/12 lineup: night, abyss, weather → Storm, space → Space Weather, earthwatch → Pulse, sky → Launch & Sky; ISS on the MacBook). When a merged page ships, change the slot's `station` there. Rotating slots are still supported (add `"rotations_file": "engine/rotation.json"`), but none is used now.
- Every live description lists the schedule in Eastern Time: the 24/7 streams, and the next big events Launch & Sky will carry. It ends with a subscribe link (`?sub_confirmation=1`). Replays keep only the subscribe line, because a schedule goes stale.
- Every `chat_schedule_hours` (default 6, `0` turns it off) each live stream gets one chat message with the next big event and the subscribe link. Each message costs 50 units.
- Quota: the two servers share the channel's 10,000 units a day, so each server's default budget is now 4,500.

## What it can't do (yet)
- **Live Redirect** (sending viewers to another live stream when one ends) is set in YouTube Studio by hand. The API has no call for it.
- **Vertical live streams** next to the horizontal one: wait until YouTube offers it on this channel.
- **Chat commands and chat rituals** are separate work (liveChatMessages costs 50 units a message, so they need their own budget).
- The server code updates when `cloud/setup.sh` is run again after a `git pull`. The station pages update themselves.

## Files
| File | What |
|---|---|
| `stations.json` | Titles, descriptions, tags, sources, which events retitle which station, long-video settings |
| `../events/calendar.json` | Scheduled events (built by `tools/build_calendar.py`); pages can read it too |
| `earthlight_content/desk.py` | The event desk feeds |
| `earthlight_content/daemon.py` | The service loop |
| `earthlight_content/titles.py` | Titles, descriptions, tags and the factual guard |
| `earthlight_content/events.py` | Reads EL_MARK / EL_CLIP lines and scores events |
| `earthlight_content/media.py` | ffmpeg: clips, Shorts, thumbnails, checks, recap, remux |
| `earthlight_content/youtube.py` | YouTube Data API with device sign-in, quota ledger, resumable upload |
| `earthlight_content/sky.py` | Full moons, Moon distance, solstices and equinoxes (Meeus), calendar matching |
| `earthlight_content/cli.py` | `earthlight-content` commands |
| `tests/` | `python3 -m unittest discover -s content/tests` (about 2 minutes, needs ffmpeg) |

Commands: `earthlight-content status | review | streams | test-titles | test-short <station> | longform <station> [hours] | login`, and as root `go-live | review-mode | uploads on|hold`.
