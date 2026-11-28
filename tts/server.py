# Bina Line voice service, CPU only.
#   POST /tts {"text", "lang"} -> audio/wav       Seva's voice: Kokoro-82M (Apache 2.0) via ONNX
#   POST /stt {"audio", "lang"} -> {"text"}        Optional speech-to-text via Wispr Flow, only if WISPR_API_KEY is set
#   GET  /health, GET /stt/health
import base64, io, json, os, time, urllib.error, urllib.request
from functools import lru_cache
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import soundfile as sf
from kokoro_onnx import Kokoro

VOICES = {'hi': 'hf_beta', 'hinglish': 'hf_beta', 'en': 'hf_alpha'}  # picked by ear: Hindi voice 2 for Hindi; voice 1 for English (Indian accent)
LANGS = {'hi': 'hi', 'hinglish': 'hi', 'en': 'en-us'}
MAX_CHARS = 400  # one sentence; refuse anything bigger

# Wispr Flow (https://api-docs.wisprflow.ai). The key stays on this server; the browser never sees it.
WISPR_KEY = os.environ.get('WISPR_API_KEY', '').strip()
WISPR_URL = os.environ.get('WISPR_URL', 'https://platform-api.wisprflow.ai/api/v1/dash/api')
STT_LANGS = {'hi': ['hi'], 'en': ['en'], 'hinglish': ['hi', 'en'], 'name': ['hi']}
MAX_AUDIO = 3_000_000  # base64 bytes, ~60 s of 16 kHz mono; one answer is a few seconds
# Uncommon words for the recogniser: common Indian names and the words patients use here
DICTIONARY = ['Srivastava', 'Shrey', 'Sharma', 'Verma', 'Gupta', 'Yadav', 'Tiwari', 'Mishra', 'Pandey', 'Chaudhary', 'Singh', 'Kumar',
              'Jaiswal', 'Agarwal', 'Tripathi', 'Dwivedi', 'Upadhyay', 'Irfan', 'Mohammad', 'Sunita', 'Lakshmi', 'Rajesh', 'Suresh',
              'Bina Line', 'Seva', 'OPD', 'bukhaar', 'khaansi', 'zukaam', 'kamzori', 'mahwari', 'Ayushman']

kokoro = Kokoro('/models/kokoro-v1.0.int8.onnx', '/models/voices-v1.0.bin')

@lru_cache(maxsize=512)  # Bina Line repeats the same prompts; cached ones return instantly
def synth(text, lang):
    audio, sr = kokoro.create(text, voice=VOICES[lang], speed=0.95, lang=LANGS[lang])
    buf = io.BytesIO(); sf.write(buf, audio, sr, format='WAV'); return buf.getvalue()

def wispr(audio_b64, lang):
    body = json.dumps({'audio': audio_b64, 'language': STT_LANGS[lang],
                       'context': {'app': {'name': 'Bina Line', 'type': 'other'}, 'dictionary_context': DICTIONARY}}).encode()
    req = urllib.request.Request(WISPR_URL, data=body, method='POST',
                                 headers={'Authorization': f'Bearer {WISPR_KEY}', 'Content-Type': 'application/json'})
    with urllib.request.urlopen(req, timeout=15) as r:
        return json.loads(r.read()).get('text', '')

class H(BaseHTTPRequestHandler):
    def _send(self, code, body, ctype='application/json'):
        self.send_response(code); self.send_header('Content-Type', ctype); self.send_header('Content-Length', str(len(body))); self.end_headers(); self.wfile.write(body)
    def _json(self, limit):
        n = int(self.headers.get('Content-Length', 0))
        if n > limit: return None
        return json.loads(self.rfile.read(n))
    def do_GET(self):
        if self.path == '/health': return self._send(200, b'{"ok":true}')
        if self.path == '/stt/health': return self._send(200, json.dumps({'enabled': bool(WISPR_KEY), 'provider': 'wispr'}).encode())
        self._send(404, b'{}')
    def do_POST(self):
        if self.path == '/stt': return self.stt()
        if self.path != '/tts': return self._send(404, b'{}')
        try:
            req = self._json(4096)
            if req is None: return self._send(413, b'{"error":"too large"}')
            text, lang = str(req.get('text', '')).strip(), req.get('lang', 'hi')
            if not text or len(text) > MAX_CHARS or lang not in LANGS: return self._send(400, b'{"error":"bad request"}')
            t = time.time(); wav = synth(text, lang)
            print(f'tts {len(text)} chars {time.time()-t:.2f}s', flush=True)
            self._send(200, wav, 'audio/wav')
        except Exception as e:
            print('tts error', e, flush=True); self._send(500, b'{"error":"tts failed"}')
    def stt(self):
        if not WISPR_KEY: return self._send(503, b'{"error":"stt not configured"}')  # app falls back to Chrome's recogniser
        try:
            req = self._json(MAX_AUDIO)
            if req is None: return self._send(413, b'{"error":"too large"}')
            audio, lang = req.get('audio', ''), req.get('lang', 'hi')
            if not isinstance(audio, str) or not audio or lang not in STT_LANGS: return self._send(400, b'{"error":"bad request"}')
            base64.b64decode(audio[:64] + '==', validate=False)  # cheap sanity check; Wispr validates the rest
            t = time.time(); text = wispr(audio, lang)
            print(f'stt {lang} {len(audio)//1000} KB {time.time()-t:.2f}s', flush=True)  # never log the transcript: it's patient data
            self._send(200, json.dumps({'text': text}).encode())
        except urllib.error.HTTPError as e:
            print('stt upstream', e.code, flush=True); self._send(502, json.dumps({'error': f'wispr {e.code}'}).encode())
        except Exception as e:
            print('stt error', type(e).__name__, flush=True); self._send(502, b'{"error":"stt failed"}')
    def log_message(self, *a): pass

if __name__ == '__main__':
    synth('नमस्ते', 'hi')  # warm up so the first patient doesn't wait
    print(f'voice ready on :8880 (speech-to-text: {"Wispr Flow" if WISPR_KEY else "off, browser recogniser"})', flush=True)
    ThreadingHTTPServer(('0.0.0.0', 8880), H).serve_forever()
