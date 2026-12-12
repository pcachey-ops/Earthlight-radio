# Earthlight Radio on a cloud server

Runs Earthlight stations as 24/7 YouTube live streams from a rented Linux server, with no OBS and no home computer.

For each station the server runs:

- **Xvfb**, a virtual screen with no monitor or GPU, at 1280×720. The page scales its 1920×1080 stage to fit, so the layout is the same as in OBS.
- **Google Chrome** in kiosk mode on `https://earthlightradio.com/<station>/?stream`. Autoplay is allowed, so the Start screen and the Web Audio music start with no click.
- **PulseAudio**, its own copy per station, with one silent "null sink". Chrome's sound goes there and nowhere else.
- **ffmpeg**, which grabs the screen and that sink, encodes H.264 3000 kbps + AAC 128 kbps at 720p30 with a keyframe every 2 s, and sends it to YouTube over RTMPS.

If any part stops, systemd restarts the whole station within 5 seconds. Each station also restarts on purpose every 11 h 55 min, because YouTube only saves a replay of streams up to 12 hours long.

## Files
| File | What it does |
|---|---|
| `setup.sh` | One-time server setup on Ubuntu 24.04: packages, Chrome, the `earthlight` user and the service, plus a firewall that leaves only SSH open |
| `add-station.sh` (`earthlight-add`) | Adds a station and asks for its YouTube stream key, which you paste in hidden. Press Enter with no key to make a 2-minute test recording instead |
| `earthlight-stream.sh` | Runs one station (Xvfb + PulseAudio + Chrome + ffmpeg) |
| `earthlight@.service` | The systemd service, one copy per station (`earthlight@iss`, `earthlight@santa`, ...) |
| `status.sh` (`earthlight-status`) | Shows the stations, CPU per program and the last log lines |

## Setup (about 10 minutes, once a server is rented)
```bash
# on the new server, as root
apt-get update && apt-get install -y git
git clone https://github.com/pcachey-ops/Earthlight-radio.git /root/earthlight-radio
bash /root/earthlight-radio/cloud/setup.sh

# optional: a test recording with no stream key, to check the picture and sound first
earthlight-add iss https://earthlightradio.com/iss/?stream        # press Enter at the key prompt

# go live: run it again and paste the key from YouTube Studio > Go live > Stream > Stream key
earthlight-add iss https://earthlightradio.com/iss/?stream
earthlight-status
```
Each station needs its **own stream key**. In YouTube Studio, create one stream key per station, each with "Auto-start" and "Auto-stop" on. The key is stored only on the server, in `/etc/earthlight/<name>.env`, which only root can read. It never goes in this repo.

Day-to-day commands: `systemctl stop earthlight@iss`, `systemctl restart earthlight@iss`, `journalctl -u earthlight@iss -f`.

## The lineup (Peter, 2026-12-12)
ISS stays on Peter's MacBook (OBS). The cloud runs six 24/7 streams, three per server (2 × OVH VPS-3), with no rotation:

| Server | Slot | Page (until the merged pages ship) |
|---|---|---|
| 1 | `night` | `/night/` (Night + Aurora) |
| 1 | `abyss` | `/abyss/` |
| 1 | `weather` | `/storm/` (the combined weather station) |
| 2 | `space` | `/sun/` (Space Weather + Planets) |
| 2 | `earthwatch` | `/pulse/` (Earth Watch: earthquakes, volcanoes, wildfire, ice) |
| 2 | `sky` | `/sky/` (Launch & Sky: launches, meteor showers, eclipses; retitled during live events) |

```bash
# server 1
earthlight-add night   https://earthlightradio.com/night/?stream
earthlight-add abyss   https://earthlightradio.com/abyss/?stream
earthlight-add weather https://earthlightradio.com/storm/?stream
# server 2
earthlight-add space      https://earthlightradio.com/sun/?stream
earthlight-add earthwatch https://earthlightradio.com/pulse/?stream
earthlight-add sky        https://earthlightradio.com/sky/?stream
```
Each command asks for that stream's YouTube key (hidden). When a merged page ships under a new path, change the slot's URL in `/etc/earthlight/<slot>.env` and run `systemctl restart earthlight@<slot>`. **Calendar takeovers.** `events/lineup.json` → `"takeovers"` lets a slot show an event page during that event's window in `events/calendar.json`. For example, the sky slot shows `/christmas/` on Dec 24 (09:00–20:30 UTC) and `/newyear/` in 3 parts from Dec 31 09:30 to Jan 1 12:15 UTC, then goes back to `/sky/`. `earthlight-takeover.timer` checks every minute and restarts the slot when a window or part opens or closes. Each part becomes its own YouTube broadcast. Setup copies both JSON files to `/opt/earthlight/`, so after changing them, run `git -C /root/earthlight-radio pull && bash /root/earthlight-radio/cloud/setup.sh`. To check a slot, run `/opt/earthlight/takeover.py state sky`.

The stream script still understands a `ROTATION` list (see `engine/rotation.json`), but no slot uses one now.

## Measured CPU use (tested 2026-12-11)
Tested on a 4-vCPU Intel Xeon at 2.3 GHz with a 1080p30 H.264 video playing under the Night station page, output 720p30:

| Chrome setting | Chrome | ffmpeg | Total per station |
|---|---|---|---|
| Default (GPU emulated by SwiftShader) | 230% | 55% | about 2.9 cores |
| `--disable-gpu` (now the default in the script) | 114% | 59% | **about 1.8 cores** |

Here 100% means one full core. With two stations at once on the 4 vCPUs, the server ran at 86% CPU and both streams kept a full 30 fps. Rule of thumb: plan for about **2 vCPUs per station at 720p30**, which leaves some room to spare. Real NASA footage at 4K, or pages with more animation, will cost more, so check `earthlight-status` during the test.

## Gotchas already handled
- **Sound:** a server has no sound card, so each station gets its own PulseAudio null sink. Chrome sends its sound there (`PULSE_SINK`) and ffmpeg records the sink's `.monitor`. A test recording here had a mean level of −32 dB, which is the ambient music.
- **Autoplay:** `--autoplay-policy=no-user-gesture-required` lets Web Audio and video start without a tap.
- **Background throttling:** Chrome slows timers in windows that nobody is looking at. Three flags turn that off.
- **H.264:** the footage is H.264 MP4, and Chromium builds often can't play it, so the setup installs Google Chrome.
- **Updates:** in `?stream` mode the page reloads itself on new deploys, so nothing needs doing on the server.
- **Memory creep:** the restart every 12 hours also clears any slow memory growth in Chrome.

## Content pipeline (titles, 12-hour restarts, clips, Shorts, long videos)
`setup.sh` also installs `earthlight-content.service`, which reads each station's Chrome log and a rolling recording that `earthlight-stream.sh` now keeps in 60-second pieces (`/var/lib/earthlight/rec/<station>/`, from the same encode, so no extra CPU; pieces older than 3 hours are deleted). It starts in **review mode** and sends nothing to YouTube until `sudo earthlight-content go-live`. Everything about it, including the one-time YouTube sign-in, is in [`content/README.md`](../content/README.md).

Long videos use a third Chrome + ffmpeg for 8–10 hours a night (about 1.8 cores at 720p30). The service skips a night if the server's load is over 70% per core or the disk is short (about 10 GB per 10-hour video, deleted after upload).

## Map block and hourly spoken update (all 7 streams)

- **Map block**: for 3 minutes of every quarter hour (:00, :15, :30, :45 UTC, which is also :00/:15/:30/:45 Eastern) each
  stream shows its own live maps full screen, with the footage and cards hidden. Built into the pages; nothing to set up.
  `?nomapblock` turns it off, `?mapblock=now` previews it.
- **Hourly update**: at the top of each hour the page reads 3 to 5 sentences written from its own live data (time, station,
  facts), with the music turned down, and shows the words on screen. The voice comes from a local service on the stream
  computer: `voice-setup.sh` (run by `setup.sh`) installs Piper and the LibriTTS voice (CC BY 4.0) as `earthlight-tts`
  on 127.0.0.1:5005, plus a Chrome policy that lets earthlightradio.com reach it. Check it: `curl -s 127.0.0.1:5005/health`.
  Change the voice: `systemctl edit earthlight-tts` and set `Environment=EARTHLIGHT_SPEAKER=<number>` (0 to 903).
  Without the service the update still shows on screen, unspoken. `?novoice` turns it off; `?voice=now` reads one at once.
- **On the Mac (Space Station in OBS)**, once, in Terminal:
  ```
  python3 -m venv ~/earthlight-voice && ~/earthlight-voice/bin/pip install "piper-tts>=1.3,<2"
  mkdir -p ~/earthlight-voice/v && curl -L https://github.com/rhasspy/piper/releases/download/v0.0.2/voice-en-us-libritts-high.tar.gz | tar -xz -C ~/earthlight-voice/v
  curl -L -o ~/earthlight-voice/tts.py https://raw.githubusercontent.com/pcachey-ops/Earthlight-radio/main/cloud/tts.py
  ~/earthlight-voice/bin/python ~/earthlight-voice/tts.py --model ~/earthlight-voice/v/en-us-libritts-high.onnx
  ```
  Leave that window open while streaming. The OBS browser source plays the voice with the music.
