# Bina Line voice: Kokoro-82M (Apache 2.0) via ONNX, CPU only. POST /tts {"text", "lang"} -> audio/wav
import io, json, time
from functools import lru_cache
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import soundfile as sf
from kokoro_onnx import Kokoro

VOICES = {'hi': 'hf_beta', 'hinglish': 'hf_beta', 'en': 'hf_alpha'}  # picked by ear: Hindi voice 2 for Hindi; voice 1 for English (Indian accent)
LANGS = {'hi': 'hi', 'hinglish': 'hi', 'en': 'en-us'}
MAX_CHARS = 400  # one sentence; refuse anything bigger

kokoro = Kokoro('/models/kokoro-v1.0.int8.onnx', '/models/voices-v1.0.bin')

@lru_cache(maxsize=512)  # Bina Line repeats the same prompts; cached ones return instantly
def synth(text, lang):
    audio, sr = kokoro.create(text, voice=VOICES[lang], speed=0.95, lang=LANGS[lang])
    buf = io.BytesIO(); sf.write(buf, audio, sr, format='WAV'); return buf.getvalue()

class H(BaseHTTPRequestHandler):
    def _send(self, code, body, ctype='application/json'):
        self.send_response(code); self.send_header('Content-Type', ctype); self.send_header('Content-Length', str(len(body))); self.end_headers(); self.wfile.write(body)
    def do_GET(self):
        self._send(200, b'{"ok":true}') if self.path == '/health' else self._send(404, b'{}')
    def do_POST(self):
        if self.path != '/tts': return self._send(404, b'{}')
        try:
            n = int(self.headers.get('Content-Length', 0))
            if n > 4096: return self._send(413, b'{"error":"too large"}')
            req = json.loads(self.rfile.read(n))
            text, lang = str(req.get('text', '')).strip(), req.get('lang', 'hi')
            if not text or len(text) > MAX_CHARS or lang not in LANGS: return self._send(400, b'{"error":"bad request"}')
            t = time.time(); wav = synth(text, lang)
            print(f'tts {len(text)} chars {time.time()-t:.2f}s', flush=True)
            self._send(200, wav, 'audio/wav')
        except Exception as e:
            print('tts error', e, flush=True); self._send(500, b'{"error":"tts failed"}')
    def log_message(self, *a): pass

if __name__ == '__main__':
    synth('नमस्ते', 'hi')  # warm up so the first patient doesn't wait
    print('tts ready on :8880', flush=True)
    ThreadingHTTPServer(('0.0.0.0', 8880), H).serve_forever()
