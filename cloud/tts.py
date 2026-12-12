#!/usr/bin/env python3
"""Earthlight local voice service: turns the stations' hourly update text into speech with Piper (offline, on this computer).

The station page (engine/voice.js) asks http://127.0.0.1:5005/tts?text=... at the top of each hour and plays the WAV it
gets back inside the page, so the stream's sound capture records it with the music. Listens on 127.0.0.1 only.

Voice: Piper LibriTTS (high), trained on LibriTTS, CC BY 4.0 (credited on screen while it speaks).
Run:  python3 tts.py --model /opt/earthlight/voice/en-us-libritts-high.onnx [--speaker 20] [--port 5005]
"""
import argparse, io, re, threading, wave
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs

ap = argparse.ArgumentParser()
ap.add_argument("--model", required=True)
ap.add_argument("--config", default=None)
ap.add_argument("--speaker", type=int, default=20)
ap.add_argument("--port", type=int, default=5005)
ap.add_argument("--rate", type=float, default=1.05, help="length scale: above 1 is slower")
A = ap.parse_args()

try:
    from piper import PiperVoice, SynthesisConfig
except ImportError:   # piper-tts 1.3+ renamed the package
    from piper_tts import PiperVoice, SynthesisConfig

VOICE = PiperVoice.load(A.model, config_path=A.config or A.model + ".json")
LOCK = threading.Lock()
ORIGINS = ("https://earthlightradio.com", "https://www.earthlightradio.com", "http://localhost", "http://127.0.0.1")
CACHE = {}

def synth(text):
    if text in CACHE: return CACHE[text]
    buf = io.BytesIO()
    with LOCK, wave.open(buf, "wb") as w:
        VOICE.synthesize_wav(text, w, syn_config=SynthesisConfig(speaker_id=A.speaker, length_scale=A.rate))
    data = buf.getvalue()
    if len(CACHE) > 200: CACHE.clear()
    CACHE[text] = data
    return data

class H(BaseHTTPRequestHandler):
    def cors(self):
        o = self.headers.get("Origin") or ""
        if o.startswith(ORIGINS):
            self.send_header("Access-Control-Allow-Origin", o)
            self.send_header("Access-Control-Allow-Private-Network", "true")   # Chrome's private network preflight
            self.send_header("Vary", "Origin")
    def do_OPTIONS(self):
        self.send_response(204); self.cors()
        self.send_header("Access-Control-Allow-Methods", "GET"); self.send_header("Access-Control-Allow-Headers", "*")
        self.end_headers()
    def do_GET(self):
        u = urlparse(self.path)
        if u.path == "/health":
            self.send_response(200); self.cors(); self.end_headers(); self.wfile.write(b"ok"); return
        if u.path != "/tts":
            self.send_error(404); return
        text = (parse_qs(u.query).get("text") or [""])[0]
        text = re.sub(r"\s+", " ", text).strip()[:600]
        if not text:
            self.send_error(400); return
        try: data = synth(text)
        except Exception as e:
            self.send_error(500, str(e)[:100]); return
        self.send_response(200); self.cors()
        self.send_header("Content-Type", "audio/wav"); self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store"); self.end_headers(); self.wfile.write(data)
    def log_message(self, *a): pass

ThreadingHTTPServer(("127.0.0.1", A.port), H).serve_forever()
