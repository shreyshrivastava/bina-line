// Wispr Flow speech-to-text (optional). The browser records one answer, converts it to the 16 kHz mono WAV
// Wispr expects, and posts it to our own voice server (/stt), which adds the API key. Without a key the
// server says "disabled" and the app keeps using Chrome's built-in recogniser.

const RATE = 16000;

// 16-bit PCM mono WAV. Pure function, tested in node.
export function encodeWav(samples, rate = RATE) {
  const buf = new ArrayBuffer(44 + samples.length * 2), v = new DataView(buf);
  const str = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF'); v.setUint32(4, 36 + samples.length * 2, true); str(8, 'WAVE');
  str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  str(36, 'data'); v.setUint32(40, samples.length * 2, true);
  samples.forEach((x, i) => v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x)) * 0x7fff, true));
  return new Uint8Array(buf);
}

export function toBase64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

export async function sttEnabled() {
  try { const r = await fetch('/stt/health', { signal: AbortSignal.timeout(3000) }); return r.ok && (await r.json()).enabled === true; }
  catch { return false; }
}

// Record until the patient stops talking (1.2 s of quiet after speech), 15 s max, or stop() is called.
// Returns { promise, stop, abort }; promise resolves to base64 WAV, or '' if nothing was said.
export function recordAnswer(onLevel) {
  let stopNow, aborted = false;
  const promise = (async () => {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
    const ctx = new AudioContext(), src = ctx.createMediaStreamSource(stream), an = ctx.createAnalyser();
    an.fftSize = 1024; src.connect(an);
    const chunks = [], rec = new MediaRecorder(stream);
    rec.ondataavailable = (e) => chunks.push(e.data);
    const done = new Promise((r) => { rec.onstop = r; });
    rec.start();
    const data = new Float32Array(an.fftSize), t0 = Date.now();
    let spoke = false, quietSince = Date.now();
    await new Promise((resolve) => {
      stopNow = resolve;
      const tick = () => {
        an.getFloatTimeDomainData(data);
        const rms = Math.sqrt(data.reduce((a, x) => a + x * x, 0) / data.length);
        onLevel?.(rms);
        if (rms > 0.02) { spoke = true; quietSince = Date.now(); }
        const t = Date.now() - t0;
        if ((spoke && Date.now() - quietSince > 1200) || t > 15000 || (!spoke && t > 7000)) return resolve();
        requestAnimationFrame(tick);
      };
      tick();
    });
    rec.stop(); await done;
    stream.getTracks().forEach((tr) => tr.stop());
    if (aborted || !spoke) { ctx.close(); return ''; }
    const decoded = await ctx.decodeAudioData(await new Blob(chunks).arrayBuffer());
    ctx.close();
    const off = new OfflineAudioContext(1, Math.ceil(decoded.duration * RATE), RATE); // resample to 16 kHz mono
    const s = off.createBufferSource(); s.buffer = decoded; s.connect(off.destination); s.start();
    return toBase64(encodeWav((await off.startRendering()).getChannelData(0)));
  })();
  return { promise, stop: () => stopNow?.(), abort: () => { aborted = true; stopNow?.(); } };
}

export async function transcribe(audio, lang) {
  const r = await fetch('/stt', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ audio, lang }), signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`stt ${r.status}`);
  return (await r.json()).text || '';
}
