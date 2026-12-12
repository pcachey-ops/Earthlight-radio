#!/usr/bin/env bash
# Earthlight Radio: run ONE station as a live stream on a Linux server.
#
#   Xvfb (virtual screen) -> Google Chrome in kiosk mode on the station page
#   PulseAudio null sink   -> catches the page's Web Audio music
#   ffmpeg                 -> grabs screen + sound, encodes H.264/AAC, sends to YouTube
#
# Usage:  earthlight-stream.sh <station-name>
# Reads   /etc/earthlight/<station-name>.env  (made by add-station.sh)
# Normally started by systemd (earthlight@<station-name>.service), not by hand.
#
# Test without YouTube:  OUTPUT=/tmp/test.flv earthlight-stream.sh <name>
#   (records to a file instead; stop with Ctrl+C)
set -uo pipefail

NAME="${1:?usage: earthlight-stream.sh <station-name>}"
ENV_FILE="${ENV_FILE:-/etc/earthlight/$NAME.env}"
if [[ -z "${STATION_URL:-}" && -r "$ENV_FILE" ]]; then set -a; . "$ENV_FILE"; set +a; fi

: "${STATION_URL:?STATION_URL missing (see $ENV_FILE)}"
# Calendar takeovers (events/lineup.json "takeovers"): e.g. the sky slot shows /christmas/ on Christmas Eve.
# earthlight-takeover.timer restarts the slot when a window opens or closes.
if [[ -x /opt/earthlight/takeover.py ]]; then
  TP="$(/opt/earthlight/takeover.py page "$NAME" 2>/dev/null)"
  mkdir -p "${STATE_DIR:-/var/lib/earthlight}/$NAME" && /opt/earthlight/takeover.py state "$NAME" > "${STATE_DIR:-/var/lib/earthlight}/$NAME/takeover" 2>/dev/null
  if [[ "$TP" =~ ^/[a-z0-9-]+/$ ]]; then STATION_URL="https://earthlightradio.com${TP}?stream"; fi
fi
# Rotating slots (rotation1, rotation2): one page per 12-hour block starting 00:00 / 12:00 UTC.
# The lists live in engine/rotation.json (the on-screen schedule reads the same file), so the page
# for any block is fixed and can be announced ahead. ROTATION="/a/ /b/" in the .env overrides the list.
ROT_JSON="${ROT_JSON:-/opt/earthlight/rotation.json}"
if [[ -z "${ROTATION:-}" && -r "$ROT_JSON" ]]; then
  ROTATION="$(python3 -c 'import json,sys; s=json.load(open(sys.argv[1]))["slots"].get(sys.argv[2]); print(" ".join(s["pages"]) if s else "")' "$ROT_JSON" "$NAME" 2>/dev/null)"
  ROTATE_OFFSET="$(python3 -c 'import json,sys; s=json.load(open(sys.argv[1]))["slots"].get(sys.argv[2]) or {}; print(s.get("offset",0))' "$ROT_JSON" "$NAME" 2>/dev/null)"
fi
if [[ -n "${ROTATION:-}" ]]; then
  read -ra RLIST <<<"$ROTATION"
  BLOCK=$(( $(date +%s) / (${ROTATE_HOURS:-12} * 3600) ))
  RP="${RLIST[$(( (BLOCK + ${ROTATE_OFFSET:-0}) % ${#RLIST[@]} ))]}"
  if [[ "$RP" =~ ^/[a-z0-9-]+/$ ]]; then STATION_URL="https://earthlightradio.com${RP}?stream"; fi
  # for the content service: the page this slot opened, and the list it picked from
  mkdir -p "${STATE_DIR:-/var/lib/earthlight}/$NAME"
  echo "$BLOCK ${ROTATE_OFFSET:-0} $RP" > "${STATE_DIR:-/var/lib/earthlight}/$NAME/rotation"
  echo "$ROTATION" > "${STATE_DIR:-/var/lib/earthlight}/$NAME/pages"
fi
# On-screen live chat (earthlight-content chat-key): the page reads the chat of the broadcast this stream carries.
# The content service writes that broadcast's video id before each 12-hour restart.
if [[ -r /etc/earthlight/chat.env ]]; then set -a; . /etc/earthlight/chat.env; set +a; fi
if [[ -n "${YT_API_KEY:-}" && ( "${CHAT_STATIONS:-}" == "all" || ",${CHAT_STATIONS:-}," == *",$NAME,"* ) && -r /var/lib/earthlight/content/yt/$NAME ]]; then
  YTID="$(head -c 20 "/var/lib/earthlight/content/yt/$NAME")"
  if [[ "$YTID" =~ ^[A-Za-z0-9_-]{11}$ && "$YT_API_KEY" =~ ^[A-Za-z0-9_-]{30,60}$ ]]; then
    STATION_URL="${STATION_URL}&yt=${YTID}&key=${YT_API_KEY}&chatEvery=${CHAT_EVERY:-120}"
  fi
fi
: "${DISPLAY_NUM:=99}"            # each station needs its own number
: "${WIDTH:=1280}"                # 1280x720 = 720p (the page scales its 1920x1080 stage to fit)
: "${HEIGHT:=720}"
: "${FPS:=30}"
: "${VIDEO_KBPS:=3000}"           # YouTube suggests 2500-4000 for 720p30
: "${AUDIO_KBPS:=128}"
: "${PRESET:=veryfast}"           # x264 speed; "superfast" uses less CPU, "faster" looks better
: "${RTMP_URL:=rtmps://a.rtmps.youtube.com:443/live2}"
: "${STREAM_KEY:=}"
: "${OUTPUT:=}"                   # set to a file path to record instead of streaming
: "${CHROME:=$(command -v google-chrome || command -v google-chrome-stable || true)}"
: "${STATE_DIR:=/var/lib/earthlight}"
: "${EXTRA_CHROME_FLAGS:=}"       # more Chrome flags if needed
: "${REC_DIR=$STATE_DIR/rec}"     # rolling 60-second recording for clips and Shorts (content/); empty = off
export TZ=UTC                     # recording file names and logs in UTC

[[ -x "$CHROME" ]] || { echo "Google Chrome not found (Chromium builds often lack H.264, which the NASA footage needs)"; exit 1; }
if [[ -z "$OUTPUT" && -z "$STREAM_KEY" ]]; then echo "No STREAM_KEY in $ENV_FILE and no OUTPUT file. Run add-station.sh first."; exit 1; fi

WORK="$STATE_DIR/$NAME"; mkdir -p "$WORK/profile" "$WORK/pulse"
export XDG_RUNTIME_DIR="$WORK/pulse" PULSE_RUNTIME_PATH="$WORK/pulse" DISPLAY=":$DISPLAY_NUM"
SINK="earthlight_$NAME"
log(){ echo "[$(date '+%F %T')] [$NAME] $*"; }

PIDS=()
cleanup(){ log "stopping"; for p in "${PIDS[@]}"; do kill "$p" 2>/dev/null; done; sleep 1; for p in "${PIDS[@]}"; do kill -9 "$p" 2>/dev/null; done; }
trap cleanup EXIT
trap 'exit 0' INT TERM

# 1. Virtual screen (no GPU needed). Remove a stale lock left by a crash.
rm -f "/tmp/.X${DISPLAY_NUM}-lock" "/tmp/.X11-unix/X${DISPLAY_NUM}" 2>/dev/null
Xvfb ":$DISPLAY_NUM" -screen 0 "${WIDTH}x${HEIGHT}x24" -nolisten tcp -nocursor >/dev/null 2>&1 & PIDS+=($!)

# 2. A private PulseAudio for this station with one silent "null" sink.
#    The page's sound goes into the sink; ffmpeg records the sink's monitor.
pulseaudio -n --daemonize=no --exit-idle-time=-1 --use-pid-file=no --disallow-exit \
  --load="module-native-protocol-unix" \
  --load="module-null-sink sink_name=$SINK rate=48000 sink_properties=device.description=$SINK" \
  --load="module-always-sink" >"$WORK/pulse.log" 2>&1 & PIDS+=($!)

for i in $(seq 1 50); do
  pactl info >/dev/null 2>&1 && xdpyinfo -display ":$DISPLAY_NUM" >/dev/null 2>&1 && break
  sleep 0.2
done
pactl set-default-sink "$SINK" || { log "PulseAudio did not start (see $WORK/pulse.log)"; exit 1; }
pactl set-sink-volume "$SINK" 100%
log "screen :$DISPLAY_NUM ${WIDTH}x${HEIGHT}, audio sink $SINK ready"

# 3. Chrome, full screen on the station page.
#    --autoplay-policy lets Web Audio and video start with no click (the "Start" gate).
#    The throttling flags stop Chrome from slowing timers or video in a window nobody looks at.
#    --disable-gpu: a server has no GPU, and Chrome's emulated one (SwiftShader) costs about
#    twice the CPU of plain software drawing (tested: 230% -> 114% of a core, same picture).
#    --enable-logging keeps the page's console in chrome.log: in ?stream the page prints one EL_MARK line
#    per live-event card and one EL_CLIP line per footage clip, which the content service reads.
rm -f "$WORK/profile/SingletonLock"
PULSE_SINK="$SINK" "$CHROME" \
  --kiosk --start-fullscreen --window-position=0,0 --window-size="$WIDTH,$HEIGHT" \
  --user-data-dir="$WORK/profile" --no-first-run --no-default-browser-check \
  --autoplay-policy=no-user-gesture-required \
  --disable-background-timer-throttling --disable-renderer-backgrounding \
  --disable-backgrounding-occluded-windows --disable-features=Translate,MediaRouter,CalculateNativeWinOcclusion \
  --disable-session-crashed-bubble --noerrdialogs --disable-infobars --hide-scrollbars \
  --password-store=basic --use-fake-ui-for-media-stream \
  --disable-dev-shm-usage --disable-gpu \
  --enable-logging=stderr --log-level=0 \
  $EXTRA_CHROME_FLAGS "$STATION_URL" >"$WORK/chrome.log" 2>&1 & PIDS+=($!)
log "chrome started on ${STATION_URL%%&key=*}"   # never the API key
sleep "${WARMUP_SECS:-12}"   # let the page load and fade in before going live

# 4. ffmpeg: grab screen + sound, encode, send.
GOP=$((FPS * 2))   # keyframe every 2 s (YouTube asks for 2-4 s)
FMT=(-f flv)
if [[ -n "$OUTPUT" ]]; then DEST=("$OUTPUT"); log "recording to $OUTPUT";
elif [[ -n "$REC_DIR" ]]; then
  # Stream AND keep a rolling recording in 60-second pieces (UTC-named), from the same encode: no extra CPU.
  # If the recording can't be written, the stream carries on (onfail=ignore). The content service deletes old pieces.
  mkdir -p "$REC_DIR/$NAME"
  FMT=(-flags +global_header -f tee)
  DEST=("[f=flv:onfail=abort]$RTMP_URL/$STREAM_KEY|[f=segment:segment_time=60:segment_format=mpegts:strftime=1:reset_timestamps=1:onfail=ignore:bsfs/v=dump_extra]$REC_DIR/$NAME/%Y%m%d-%H%M%S.ts")
  log "streaming to ${RTMP_URL} (key hidden), recording pieces to $REC_DIR/$NAME"
else DEST=("$RTMP_URL/$STREAM_KEY"); log "streaming to ${RTMP_URL} (key hidden)"; fi
ffmpeg -y -hide_banner -loglevel warning -stats_period 60 -nostdin \
  -thread_queue_size 1024 -f x11grab -draw_mouse 0 -framerate "$FPS" -video_size "${WIDTH}x${HEIGHT}" -i ":$DISPLAY_NUM.0+0,0" \
  -thread_queue_size 1024 -f pulse -sample_rate 48000 -channels 2 -i "$SINK.monitor" \
  -c:v libx264 -preset "$PRESET" -pix_fmt yuv420p -r "$FPS" -g "$GOP" -keyint_min "$GOP" -sc_threshold 0 \
  -b:v "${VIDEO_KBPS}k" -maxrate "${VIDEO_KBPS}k" -bufsize "$((VIDEO_KBPS * 2))k" \
  -c:a aac -b:a "${AUDIO_KBPS}k" -ar 48000 -ac 2 \
  -map 0:v -map 1:a "${FMT[@]}" "${DEST[@]}" 2>&1 | sed -u "s/${STREAM_KEY:-NO_KEY_SET}/****/g" & PIDS+=($!)

# 5. If anything dies, exit; systemd restarts the whole station in a few seconds.
wait -n
log "a part of the station stopped; exiting so systemd restarts it"
exit 1
