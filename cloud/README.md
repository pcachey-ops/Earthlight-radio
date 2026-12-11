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

## The lineup (Peter, 2026-12-11)
Four 24/7 streams plus two rotating slots, three per server (2 × OVH VPS-3):

| Server | Slot | Page(s) |
|---|---|---|
| 1 | `iss` | `/iss/` |
| 1 | `night` | `/night/` |
| 1 | `abyss` | `/abyss/` |
| 2 | `weather` | `/storm/` (the combined weather station) |
| 2 | `rotation1` | a list of pages, one every 12 hours |
| 2 | `rotation2` | a list of pages; **events take this slot over** |

```bash
earthlight-add weather https://earthlightradio.com/storm/?stream
earthlight-add rotation1 "/wild/ /sun/ /moon/ /pulse/ /train/ /ship/"
earthlight-add rotation2 "/aurora/ /mars/ /volcano/ /satellite/ /vintage/ /motivation/"
earthlight-add event https://earthlightradio.com/sky/?stream     # paste the SAME key as rotation2
```
A rotating slot shows page number (block % pages), where block counts 12-hour UTC blocks (00:00 and 12:00). It switches at its first start in a new block (the 6 AM / 6 PM ET restarts), and a crash restart stays on the same page. Because the order is fixed, the site, the YouTube descriptions and the chat can all show the schedule. Keep the lists here the same as `events/lineup.json`; the content service warns in its review log when they differ. When the content service starts `earthlight@event`, systemd stops `rotation2` (`Conflicts=`) and starts it again when the event ends. Both use the same YouTube key, so the channel keeps one stream there.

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
