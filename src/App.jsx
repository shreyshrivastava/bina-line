import { useEffect, useRef, useState } from 'react';
import { newSession, turn, summary, extract, SAY, DEPTS, llmPrompt, mergeLLM, fmtSlot, outbreak, nameSpell } from './engine.js';
import { useQueue, addPatient, update, rename, callNext, resetQueue } from './store.js';
import { toSpeech, pickVoice, sentences, toHindiScript, nameToDeva, isEcho } from './voice.js';
import { sttEnabled, recordAnswer, transcribe } from './stt.js';

/* global __OLLAMA__, __OLLAMA_MODEL__, __TTS__ */
let llmUp = __OLLAMA__; // set at build time when OLLAMA_URL exists; turned off after the first failure

const DEMOS = [
  ['Hinglish fever', ['Mujhe do din se fever hai aur sar mein dard hai', 'Ramesh', '54', 'haan']],
  ['Hindi knee fall', ['Main gir gaya tha, ghutne mein bahut dard hai', 'Mera naam Suresh hai', '62 saal', 'kal se', 'haan ji']],
  ['Child cough', ['Mere 5 saal ke bete ko teen din se khaansi hai', 'Aarav', 'haan']],
  ['Chest pain', ['Seene mein dard aur paseena aa raha hai']],
  ['Mumbled', ['hmm haan']],
  ['Tamil English ear', ['Ear paining for one week, sir', 'Lakshmi', '45', 'yes']],
  ['Hospital question', ['OPD kitne baje tak khula hai?', 'Mujhe teen din se khaansi hai', 'Mera naam Farida hai, umar 40', 'haan']],
  ['Not in memory', ['Kya yahan MRI free mein hota hai?']],
  ['Hinglish', ['Mujhe fever hai since Monday aur headache bhi hai', 'Neha', '31', 'yes']],
];

function speakOne(synth, text, lang) {
  return new Promise((res) => {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang === "en" ? "en-IN" : "hi-IN";
    const v = pickVoice(synth.getVoices(), lang);
    if (v) u.voice = v;
    u.rate = 0.92; // a little slower for elderly listeners
    const t = setTimeout(res, 1500 + text.length * 90); // some browsers never fire onend
    u.onend = u.onerror = () => { clearTimeout(t); res(); };
    synth.speak(u);
  });
}
// Kokoro voice (Docker service). Each sentence is fetched while the previous one plays.
let sttUp = null; // Wispr Flow: checked once (null = not checked yet), off after any failure
let ttsUp = __TTS__; // turned off for this page load after a failure; browser voice takes over
let playing = null, speakId = 0;
const fetchTTS = (text, lang) => fetch('/tts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, lang }), signal: AbortSignal.timeout(4000) })
  .then((r) => { if (!r.ok) throw new Error(r.status); return r.blob(); });
const playBlob = (blob) => new Promise((res) => {
  const a = new Audio(URL.createObjectURL(blob)); playing = a;
  const done = () => { URL.revokeObjectURL(a.src); res(); };
  a.onended = a.onerror = a.onpause = done;
  a.play().catch(done);
});
function stopSpeaking() {
  speakId++; window.speechSynthesis?.cancel();
  if (playing) { playing.pause(); playing = null; }
}
async function speak(text, lang) {
  if (!text) return;
  stopSpeaking(); const id = speakId;
  const parts = sentences(toSpeech(text, lang));
  if (ttsUp) {
    try {
      let next = fetchTTS(parts[0], lang);
      for (let i = 0; i < parts.length; i++) {
        const blob = await next;
        if (i + 1 < parts.length) next = fetchTTS(parts[i + 1], lang);
        if (id !== speakId) return; // a newer speak() or the mic took over
        await playBlob(blob);
        if (id !== speakId) return;
      }
      return;
    } catch {
      ttsUp = false; // shortcut: falls back to browser voice for the rest of this page load; reload to retry
    }
  }
  const synth = window.speechSynthesis;
  if (!synth) return;
  for (const s of parts) {
    if (id !== speakId) return;
    await speakOne(synth, s, lang);
    await new Promise((r) => setTimeout(r, 180)); // breath between sentences
  }
}

async function parse(text, asking) {
  const local = extract(text, asking);
  if (!llmUp || !text.trim()) return local;
  try {
    const r = await fetch('/ollama/api/chat', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(10000),
      body: JSON.stringify({ model: __OLLAMA_MODEL__, stream: true, format: 'json', think: false, options: { temperature: 0 }, messages: [{ role: 'user', content: llmPrompt(text, asking) }] }),
    });
    if (!r.ok || !r.body) throw new Error(r.status);
    // Streamed reply (one JSON line per chunk); stop reading as soon as the model's JSON object is complete
    const reader = r.body.getReader(), dec = new TextDecoder();
    let buf = '', out = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      const lines = buf.split('\n'); buf = lines.pop();
      for (const l of lines) if (l.trim()) out += JSON.parse(l).message?.content || '';
      try { const obj = JSON.parse(out); reader.cancel(); return mergeLLM(local, obj); } catch { /* not complete yet */ }
    }
    return mergeLLM(local, JSON.parse(out));
  } catch {
    llmUp = false; // shortcut: stays on rules for this page load if Ollama is down or slow; reload to retry
    return local;
  }
}

// Browsers may block sound until the first tap. A silent clip tells us whether Seva can greet on her own.
const SILENT = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=';
async function canAutoplay() { try { await new Audio(SILENT).play(); return true; } catch { return false; } }
const HAS_SR = typeof window !== 'undefined' && !!(window.SpeechRecognition || window.webkitSpeechRecognition);

function Patient() {
  const [s, setS] = useState(newSession);
  const [live, setLive] = useState('');
  const [log, setLog] = useState([]);
  const logRef = useRef(0); logRef.current = log.length;
  const [listening, setListening] = useState(false);
  const [busy, setBusy] = useState(false);
  const [ticket, setTicket] = useState(null);
  const [typed, setTyped] = useState('');
  const [kbd, setKbd] = useState(false); // typing fallback for patients who can't speak; voice stays the default
  const [nameEdit, setNameEdit] = useState(null); // typed name correction at the read-back
  const [uiLang, setUiLang] = useState('hi'); // tab: hi | en | hinglish
  const micLang = uiLang === 'en' ? 'en-IN' : 'hi-IN'; // Chrome's hi-IN also catches English words in Hinglish
  const rec = useRef(null);
  const chatEnd = useRef(null);
  const listeningRef = useRef(false); // mic() also runs from timers, where the listening state is stale
  const sRef = useRef(s); sRef.current = s;

  const T = UI[log.length ? s.lang : uiLang]; // conversation language once started (demo cases pick their own)
  const micSay = (key) => setLog((l) => [...l, { t: Date.now(), who: 'bina', text: UI[sRef.current.lang].mic[key], lang: sRef.current.lang, raw: true }]);
  const [speaking, setSpeaking] = useState(false);
  const binaSays = async (text, lang) => { setLog((l) => [...l, { t: Date.now(), who: 'bina', text, lang }]); setSpeaking(true); await speak(text, lang); setSpeaking(false); lastSaid.current = { text, lang, at: Date.now() }; };
  const lastSaid = useRef(null);

  // One answer at a time: an answer that arrives while the last one is still being understood waits its turn,
  // so both don't start from the same state (a quick second answer used to wipe out the first).
  const queue = useRef(Promise.resolve());
  const handle = (text) => {
    setLog((l) => [...l, { t: Date.now(), who: 'you', text: text || '…' }]); // the patient sees their answer at once
    return (queue.current = queue.current.catch(() => {}).then(() => handleNow(text)));
  };

  async function handleNow(text) {
    const cur = sRef.current;
    const asking = cur.stage.startsWith('ask_') ? cur.stage.slice(4) : null;
    const n = turn(cur, text, await parse(text, asking));
    setS(n); sRef.current = n;
    const sm = summary(n.f);
    if (n.event === 'emergency') addPatient({ name: n.f.name || 'Unknown', age: n.f.age, symptoms: text, dept: 'Emergency', urgency: 'red', status: 'emergency', summary: `EMERGENCY flagged by Bina Line. Patient said: "${text}"` });
    if (n.event === 'unsure') addPatient({ name: n.f.name || 'Unknown', age: n.f.age, symptoms: summary(n.f).symptomsEn || 'unclear', dept: 'Needs help', urgency: 'green', status: 'help', summary: `Patient unsure of the complaint or changed it twice. Said so far: ${summary(n.f).symptomsEn || 'nothing clear'}. Last said: "${text}". Bina Line did not guess. Seen in arrival order.` });
    if (n.event === 'asked_human') addPatient({ name: n.f.name || 'Unknown', age: n.f.age, symptoms: summary(n.f).symptomsEn || 'not said', dept: 'Needs help', urgency: 'green', status: 'help', summary: `Patient asked to speak to a person: "${text}". Transferred at once. Seen in arrival order.` });
    if (n.event === 'needs_help' || n.event === 'handoff') addPatient({ name: n.f.name || 'Unknown', age: n.f.age, symptoms: sm.symptomsEn || 'unclear', dept: 'Needs help', urgency: n.event === 'handoff' ? 'amber' : 'green', status: 'help', summary: n.event === 'handoff' ? `Patient asked something not in the hospital knowledge base: "${text}". Bina Line did not guess and handed over to staff.` : `Did not describe a complaint after 3 tries, including a list of choices. Last said: "${text}". No priority: seen in arrival order.` });
    if (n.event === 'register') {
      const urgency = n.f.age >= 65 || n.f.age < 2 ? 'amber' : 'green';
      const r = addPatient({ name: n.f.name, age: n.f.age, symptoms: `${sm.symptomsEn}, ${n.f.duration}`, dept: sm.dept, urgency, summary: `${n.f.name}, ${n.f.age} yrs. Complaint: ${sm.symptomsEn} for ${n.f.duration}. Language: ${n.lang === 'en' ? 'English' : 'Hindi'}. Routed to ${sm.dept}. No emergency signs reported.${n.f.nameUnsure ? ' NAME NOT CONFIRMED: patient said it was misheard twice; please check.' : ''}` });
      const t = { id: r.id, name: r.name, ahead: r.ahead, token: r.token, dept: r.dept, timeHi: fmtSlot(r.eta, Date.now(), 'hi'), timeEn: fmtSlot(r.eta, Date.now(), 'en'), lang: n.lang };
      setTicket(t);
      await binaSays(SAY[n.lang].token(t), n.lang);
    } else if (n.say) await binaSays(n.say, n.lang);
  }

  async function mic() {
    if (listeningRef.current) { rec.current?.stop(); return; }
    if (sttUp === null) sttUp = await sttEnabled();
    if (sttUp) return micWispr();
    micChrome();
  }

  // Wispr Flow path: record one answer, send to our server, which calls Wispr with the key
  async function micWispr() {
    stopSpeaking();
    const lang = sRef.current.stage === 'ask_name' ? 'name' : uiLang;
    const r = recordAnswer(); rec.current = r;
    setListening(true); listeningRef.current = true; setLive('');
    let text = '', err = null;
    try {
      const audio = await r.promise;
      setListening(false); listeningRef.current = false;
      if (audio) { setLive('…'); text = await transcribe(audio, lang); }
    } catch (e) {
      setListening(false); listeningRef.current = false;
      if (e?.name === 'NotAllowedError') err = 'not-allowed';
      else if (e?.name === 'NotFoundError') err = 'audio-capture';
      else { sttUp = false; setLive(''); return micChrome(); } // Wispr unreachable or failed: Chrome's recogniser takes over
    }
    finishListening(text, err);
  }

  function micChrome() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { micSay('browser'); return; }
    stopSpeaking(); // never listen while Bina Line is talking
    const r = new SR(); rec.current = r;
    // Chrome's English recogniser mangles Indian names ("Shrey G. Vastava"); Hindi gets them right
    r.lang = sRef.current.stage === 'ask_name' ? 'hi-IN' : micLang;
    r.interimResults = true; r.continuous = false;
    let final = ''; // last heard text, even if Chrome never marked it final
    r.onresult = (e) => { let t = ''; for (const res of e.results) t += res[0].transcript; setLive(t); final = t; };
    let err = null;
    r.onerror = (e) => { err = e.error; };
    r.onend = () => { setListening(false); listeningRef.current = false; finishListening(final, err); };
    setListening(true); listeningRef.current = true; setLive('');
    try { r.start(); } catch { setListening(false); listeningRef.current = false; }
  }

  async function finishListening(final, err) {
    {
      setLive('');
      // mic problems are not the patient's fault: explain and don't count them as a failed try
      if (['not-allowed', 'service-not-allowed', 'audio-capture', 'network'].includes(err)) { voiceMode.current = false; micSay(err); return; }
      if (err === 'aborted') return;
      // silence is not a wrong answer: ask them to tap and speak, don't count a failed try
      // hands-free: quietly listen again twice before asking the patient to tap
      // Seva's own voice from the speakers: ignore it and keep listening
      const ls = lastSaid.current;
      if (final.trim() && ls && Date.now() - ls.at < 6000 && isEcho(final, ls.text, ls.lang)) { listenNext(); return; }
      if (!final.trim() && voiceMode.current && silenceTries.current < 2) { silenceTries.current++; listenNext(); return; }
      if (!final.trim()) { voiceMode.current = false; micSay('silence'); return; }
      silenceTries.current = 0;
      setBusy(true); await handle(final); setBusy(false);
      listenNext();
    }
  }
  // Hands-free: after Bina Line asks something, start listening on its own
  const voiceMode = useRef(false);
  const listenNext = () => { if (voiceMode.current && !['done', 'emergency', 'help'].includes(sRef.current.stage)) setTimeout(mic, 700); }; // speakers and Bluetooth keep playing a moment after the audio ends
  const tapMic = () => { voiceMode.current = true; silenceTries.current = 0; mic(); };
  const silenceTries = useRef(0);

  async function start(l = uiLang) { voiceMode.current = true; silenceTries.current = 0; rec.current?.abort?.(); stopSpeaking(); const f = newSession(l); setS(f); sRef.current = f; setTicket(null); setLog([]); await binaSays(SAY[l].greet, l); listenNext(); }
  const pickLang = (l) => { setUiLang(l); start(l); }; // a tap on a tab also unlocks sound, so Seva greets in that language

  async function playDemo(lines) {
    voiceMode.current = false; rec.current?.abort?.();
    setBusy(true);
    const f = newSession(); setS(f); sRef.current = f; setTicket(null); setLog([]);
    await binaSays(SAY.hi.greet, 'hi');
    for (const line of lines) {
      for (let i = 1; i <= line.length; i += 3) { setLive(line.slice(0, i)); await new Promise((r) => setTimeout(r, 25)); }
      setLive(''); await handle(line);
      if (['emergency', 'help'].includes(sRef.current.stage)) break;
    }
    setBusy(false);
  }
  useEffect(() => { window.__binaDemo = playDemo; });
  // Voice first: on opening the app Seva greets and starts listening by herself (if the browser allows sound)
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return; started.current = true;
    canAutoplay().then((ok) => { if (ok && !sRef.current.history.length && !logRef.current) start(); });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Kiosk: 30 s after a token, a handover or an emergency screen, greet the next patient
  const finished = !!ticket || ['help', 'emergency'].includes(s.stage);
  useEffect(() => {
    if (!finished) return undefined;
    const t = setTimeout(() => start(), 30000);
    return () => clearTimeout(t);
  }, [finished]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const c = chatEnd.current?.parentElement; if (c) c.scrollTop = c.scrollHeight; /* scroll the chat only, never the page */ }, [log, live, ticket]); // used by the Demo bar

  if (s.stage === 'emergency') return (
    <div className="fixed inset-0 z-50 bg-red-600 text-white flex flex-col items-center justify-center p-6 text-center gap-6" role="alert">
      <Alert className="w-24 h-24" />
      <p className="text-4xl font-extrabold leading-tight">{T.emergency[0]}</p>
      <p className="text-3xl font-bold">{T.emergency[1]}</p>
      <p className="text-xl">{T.emergency[2]}</p>
      <button className="mt-6 bg-white text-red-700 text-2xl font-bold rounded-2xl px-8 py-4" onClick={() => start()}>{T.emergency[3]}</button>
    </div>
  );

  const lang = s.lang;
  const status = listening ? T.listening : busy || speaking ? T.speaking : T.online;
  const send = (e) => { e.preventDefault(); if (!typed.trim()) return; voiceMode.current = false; rec.current?.abort?.(); const t = typed; setTyped(''); if (!log.length) return; handle(t); };
  const hm = (t) => new Date(t).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
  const ended = ticket || s.stage === 'help';
  function saveName(e) {
    e.preventDefault();
    const name = nameSpell(nameEdit.trim().replace(/[^\p{L} .'-]/gu, '')).slice(0, 60); // letters only; it's shown to staff
    setNameEdit(null); if (!name || !ticket) return;
    rename(ticket.id, name); setTicket({ ...ticket, name });
    setLog((l) => [...l, { t: Date.now(), who: 'you', text: name }]);
  }
  return (
    <div className="w-full max-w-md md:max-w-4xl lg:max-w-6xl mx-auto flex flex-col h-[calc(100dvh-60px)] bg-[#efeae2] md:shadow-xl md:shadow-black/5">
      <div className="glass-brand flex items-center gap-3 text-white px-3 py-2">
        <div className="w-11 h-11 rounded-full bg-white text-[#075E54] flex items-center justify-center font-black text-lg" aria-hidden>S</div>
        <div className="flex-1 min-w-0">
          <p className="font-bold text-lg leading-tight">{T.title}</p>
          <p className="text-sm text-green-100" aria-live="polite">{status}</p>
        </div>
      </div>
      <div role="tablist" aria-label="Language" className="glass-brand grid grid-cols-3 px-2 pb-2 gap-1">
        {[['hi', 'हिंदी'], ['en', 'English'], ['hinglish', 'Hinglish']].map(([v, t]) => (
          <button key={v} role="tab" aria-selected={uiLang === v} onClick={() => pickLang(v)}
            className={`min-h-[44px] rounded-full text-lg font-bold cursor-pointer transition-colors duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white ${uiLang === v ? 'bg-white text-[#075E54]' : 'text-white bg-white/10 hover:bg-white/20'}`}>{t}</button>
        ))}
      </div>

      <ol className="flex items-center justify-between gap-0.5 px-2 py-2 bg-white text-xs sm:text-sm whitespace-nowrap" aria-label="Progress">
        {T.steps.map((label, i) => {
          const at = ticket ? 4 : !s.f.symptoms.length ? 0 : !s.f.name ? 1 : s.f.age == null ? 2 : !s.f.duration ? 3 : 4;
          const done = i < at || !!ticket;
          return (
            <li key={label} className={`flex items-center gap-0.5 ${i === at && !ticket ? 'font-bold text-[#075E54]' : done ? 'text-[#075E54]' : 'text-stone-500'}`} aria-current={i === at ? 'step' : undefined}>
              <span className={`w-4 h-4 shrink-0 rounded-full flex items-center justify-center text-[10px] ${done ? 'bg-[#25D366] text-white' : i === at ? 'border-2 border-[#075E54]' : 'border border-stone-400'}`} aria-hidden>{done ? <Check className="w-3 h-3" /> : i + 1}</span>
              {label}
            </li>
          );
        })}
      </ol>

      <div className="flex-1 min-h-0 overflow-y-auto px-3 md:px-10 py-4 md:py-6 flex flex-col gap-2 md:gap-3 [&>*]:shrink-0" aria-live="polite">
        {!log.length && (
          <div className="m-auto text-center flex flex-col items-center gap-4">
            <p className="bg-[#fff5c4] text-stone-800 text-base rounded-lg px-3 py-2 shadow-sm">
              {T.hint}
            </p>
            <button onClick={() => start()} disabled={busy}
              className="w-40 h-40 rounded-full bg-[#25D366] hover:bg-[#1ebe5b] text-white shadow-lg flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors duration-200 focus-visible:outline focus-visible:outline-4 focus-visible:outline-[#075E54]"
              aria-label="Start / shuru karein">
              <MicIcon className="w-14 h-14" />
              <span className="text-2xl font-extrabold">{T.start}</span>
            </button>
          </div>
        )}
        {log.map((m, i) => (
          <div key={i} className={`msg-in max-w-[85%] md:max-w-[60%] rounded-2xl px-3.5 pt-2 pb-1 shadow-sm text-lg leading-relaxed ${m.who === 'bina' ? 'self-start bg-white rounded-tl-none' : 'self-end bg-[#d9fdd3] rounded-tr-none'}`}>
            <p className="text-stone-900">{m.who === 'bina' && m.lang === 'hi' && !m.raw ? toHindiScript(m.text) : m.text}</p>
            <div className="flex items-center justify-between gap-2 min-h-[24px]">
              {m.who === 'bina' ? (
                <button onClick={() => speak(m.text, m.lang || lang)} aria-label="Read aloud / dobara suniye"
                  className="-ml-2 w-9 h-9 rounded-full text-[#075E54] hover:bg-green-50 flex items-center justify-center cursor-pointer"><SpeakerIcon className="w-5 h-5" /></button>
              ) : <span />}
              <span className="text-xs text-stone-500">{hm(m.t)}{m.who === 'you' && <Ticks className="inline w-4 h-4 ml-1 text-sky-600" />}</span>
            </div>
          </div>
        ))}
        {s.choices && !busy && (
          <div className="flex flex-wrap gap-2" aria-label="Choices">
            {s.choices.map((c, i) => (
              <button key={c} onClick={() => { voiceMode.current = false; rec.current?.abort?.(); handle(c); }}
                className="min-h-[44px] px-4 rounded-full bg-white border-2 border-[#25D366] text-[#075E54] text-lg font-semibold cursor-pointer hover:bg-green-50 flex items-center gap-2">{(() => { const P = PICS[i]; return <P className="w-6 h-6 shrink-0" />; })()}{s.lang === 'hi' ? toHindiScript(c) : c}</button>
            ))}
          </div>
        )}
        {speaking && !listening && (
          <div className="self-start rounded-lg rounded-tl-none bg-white shadow-sm px-4 py-3 flex items-end gap-1 h-12" role="status" aria-label={T.speaking}>
            {[0, 1, 2, 3, 4].map((k) => <span key={k} className="wave-bar w-1.5 rounded-full bg-[#25D366]" style={{ animationDelay: `${k * 0.12}s` }} />)}
          </div>
        )}
        {listening && !live && (
          <div className="self-end flex items-center gap-2 rounded-full bg-[#d9fdd3] px-3 py-2 text-[#075E54]" role="status" aria-label={T.pill}>
            <span className="relative flex w-7 h-7 items-center justify-center">
              <span className="listen-ring absolute inset-0 rounded-full bg-red-400/60" />
              <span className="relative w-7 h-7 rounded-full bg-red-600 text-white flex items-center justify-center"><MicIcon className="w-4 h-4" /></span>
            </span>
            <span className="flex gap-1">{[0, 1, 2].map((k) => <span key={k} className="listen-dot w-1.5 h-1.5 rounded-full bg-[#075E54]" style={{ animationDelay: `${k * 0.2}s` }} />)}</span>
          </div>
        )}
        {live && <div className="self-end max-w-[85%] md:max-w-[60%] rounded-lg rounded-tr-none px-3 py-2 bg-[#d9fdd3]/70 italic text-lg text-stone-700">{live}…</div>}
        {ticket && (
          <div className="card-in self-start w-[85%] md:w-[30rem] rounded-3xl rounded-tl-md bg-white shadow-lg shadow-black/10 overflow-hidden">
            <div className="bg-[#075E54] text-white text-center p-4">
              <p className="text-lg font-semibold">{T.yourToken}</p>
              <p className="display-num text-[5.5rem] font-black" data-testid="token">{ticket.token}</p>
              <p className="text-2xl font-bold" data-testid="dept">{lang === 'hi' ? toHindiScript(ticket.dept) : ticket.dept}</p>
              {nameEdit == null ? (
                <p className="text-xl mt-2 flex items-center justify-center gap-2 flex-wrap" data-testid="ticket-name">
                  {lang === 'hi' ? ticket.name.split(' ').map(nameToDeva).join(' ') : ticket.name}
                  <button onClick={() => setNameEdit(ticket.name)} className="min-h-[40px] px-3 rounded-full bg-white/20 hover:bg-white/30 text-base font-semibold cursor-pointer flex items-center gap-1.5">
                    <Pencil className="w-4 h-4" />{T.wrongName}
                  </button>
                </p>
              ) : (
                <form onSubmit={saveName} className="flex gap-2 mt-2">
                  <input autoFocus value={nameEdit} onChange={(e) => setNameEdit(e.target.value)} maxLength={60} aria-label="Patient name"
                    className="flex-1 min-w-0 text-lg rounded-full text-stone-900 px-4 py-2 outline-none" />
                  <button className="shrink-0 min-h-[44px] px-4 rounded-full bg-[#25D366] text-white text-lg font-bold cursor-pointer">{T.save}</button>
                </form>
              )}
              <p className="text-xl mt-1">{T.ahead(ticket.ahead ?? 0)}</p>
              <p className="text-xl">{T.come(lang === 'en' ? ticket.timeEn : lang === 'hi' ? toHindiScript(ticket.timeHi) : ticket.timeHi)}</p>
            </div>
            <div className="grid grid-cols-2 divide-x text-[#075E54] font-bold text-lg">
              <button className="min-h-[52px] flex items-center justify-center gap-2 cursor-pointer hover:bg-green-50" onClick={() => speak(SAY[lang].token(ticket), lang)}><SpeakerIcon className="w-6 h-6" />{T.again}</button>
              <button className="min-h-[52px] cursor-pointer hover:bg-green-50" onClick={() => start()}>{T.newPatient}</button>
            </div>
          </div>
        )}
        {s.stage === 'help' && (
          <button className="self-stretch bg-amber-500 hover:bg-amber-600 text-white text-2xl font-extrabold rounded-lg py-5 cursor-pointer" onClick={() => start()}>
            {T.talkStaff}
            <span className="block text-base font-semibold mt-1">{T.transferring}</span>
          </button>
        )}
        <div ref={chatEnd} />
      </div>

      {!ended && log.length > 0 && (HAS_SR && !kbd ? (
        <div className="glass-light relative flex flex-col items-center gap-1 py-3">
          <button type="button" onClick={() => { voiceMode.current = false; rec.current?.abort?.(); setKbd(true); }} aria-label={T.typeInstead}
            className="absolute left-4 top-1/2 -translate-y-1/2 w-12 h-12 rounded-full bg-white border border-stone-300 text-[#075E54] flex items-center justify-center cursor-pointer hover:bg-stone-50">
            <Keyboard className="w-6 h-6" />
          </button>
          <button type="button" onClick={tapMic} disabled={busy}
            aria-label={listening ? 'Stop listening' : 'Speak / boliye'}
            className={`w-20 h-20 rounded-full text-white flex items-center justify-center cursor-pointer transition-colors duration-200 disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#075E54] ${listening ? 'bg-red-600 motion-safe:animate-pulse' : 'bg-[#25D366] hover:bg-[#1ebe5b]'}`}>
            <MicIcon className="w-9 h-9" />
          </button>
          <p className="text-sm text-stone-600" aria-live="polite">{listening ? T.pill : busy || speaking ? T.speaking : T.tapToTalk}</p>
        </div>
      ) : (
        <form onSubmit={send} className="glass-light flex items-end gap-2 px-2 py-2">
          {HAS_SR && <button type="button" onClick={() => { setKbd(false); tapMic(); }} aria-label="Speak / boliye"
            className="shrink-0 w-14 h-14 rounded-full bg-white border border-stone-300 text-[#075E54] flex items-center justify-center cursor-pointer"><MicIcon className="w-6 h-6" /></button>}
          <input autoFocus={kbd} value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={T.placeholder} aria-label="Type instead of speaking"
            className="flex-1 min-w-0 text-lg rounded-full bg-white px-4 py-3 outline-none focus-visible:ring-2 focus-visible:ring-[#25D366]" />
          <button type="submit" aria-label="Send" className="shrink-0 w-14 h-14 rounded-full bg-[#25D366] text-white flex items-center justify-center cursor-pointer"><SendIcon className="w-6 h-6" /></button>
        </form>
      ))}
    </div>
  );
}

// Every label on the patient screen, one set per tab: Hindi in Hindi script, English in English, Hinglish in English letters
const UI = {
  hi: {
    listening: 'सुन रही हूँ…', speaking: 'बोल रही हूँ…', online: 'ऑनलाइन', title: 'सेवा · बिना लाइन ओपीडी',
    hint: 'शुरू करने के लिए एक बार दबाइए। उसके बाद सब कुछ बोलकर होगा।', start: 'शुरू करें', steps: ['तकलीफ़', 'नाम', 'उम्र', 'कब से', 'टोकन'],
    typeInstead: 'लिखकर बताइए', pill: 'सुन रही हूँ… कृपया बोलिए', tapToTalk: 'बोलने के लिए माइक दबाइए', yourToken: 'आपका टोकन', wrongName: 'नाम ग़लत? बदलें', save: 'ठीक है',
    ahead: (n) => `आपके आगे ${n} लोग`, come: (t) => `कृपया लगभग ${t} आइए`, again: 'दोबारा सुनिए', newPatient: 'नया मरीज़',
    talkStaff: 'स्टाफ़ से बात करें', transferring: 'आपकी कॉल एक इंसान को ट्रांसफ़र की जा रही है। आपका नाम स्टाफ़ की सूची में है।', placeholder: 'या यहाँ लिखिए…',
    emergency: ['यह इमरजेंसी हो सकती है।', 'कृपया तुरंत इमरजेंसी वार्ड जाइए।', 'अस्पताल स्टाफ़ को सूचना दे दी गई है।', 'वापस'],
    mic: {
      browser: 'क्षमा कीजिए, इस ब्राउज़र में माइक काम नहीं करता। कृपया नीचे लिखकर भेजिए।',
      'not-allowed': 'क्षमा कीजिए, माइक की अनुमति बंद है। कृपया एड्रेस बार में ताले या माइक के निशान को दबाकर माइक्रोफ़ोन की अनुमति दीजिए।',
      'service-not-allowed': 'क्षमा कीजिए, माइक की अनुमति बंद है। कृपया एड्रेस बार में ताले के निशान को दबाकर माइक्रोफ़ोन की अनुमति दीजिए।',
      'audio-capture': 'क्षमा कीजिए, कोई माइक्रोफ़ोन नहीं मिला। कृपया माइक लगाइए, या नीचे लिखकर भेजिए।',
      network: 'क्षमा कीजिए, आवाज़ पहचानने के लिए इंटरनेट चाहिए। कृपया इंटरनेट जाँच लीजिए, या नीचे लिखकर भेजिए।',
      silence: 'क्षमा कीजिए, कुछ सुनाई नहीं दिया। कृपया हरे माइक बटन को दबाकर बोलिए।',
    },
  },
  en: {
    listening: 'listening…', speaking: 'speaking…', online: 'online', title: 'Seva · Bina Line OPD',
    hint: 'Tap once to begin. After that, everything is by voice.', start: 'Start', steps: ['Problem', 'Name', 'Age', 'Since', 'Token'],
    typeInstead: 'Type instead', pill: 'Listening… please speak', tapToTalk: 'Tap the mic to talk', yourToken: 'Your token', wrongName: 'Wrong name? Change', save: 'Save',
    ahead: (n) => `${n} people ahead of you`, come: (t) => `Please come at about ${t}`, again: 'Hear again', newPatient: 'New patient',
    talkStaff: 'Talk to staff', transferring: 'Your call is being transferred to a human. Your name is on the staff list.', placeholder: 'Or type here…',
    emergency: ['This may be an emergency.', 'Please go to the emergency ward right away.', 'Hospital staff have been informed.', 'Back'],
    mic: {
      browser: 'Sorry, the microphone does not work in this browser. Please type below, or use Chrome.',
      'not-allowed': 'Sorry, microphone permission is off. Please tap the lock or mic icon in the address bar and choose "Allow". (Mac: System Settings → Privacy → Microphone → turn on Chrome.)',
      'service-not-allowed': 'Sorry, microphone permission is off. Please tap the lock icon in the address bar and choose "Allow".',
      'audio-capture': 'Sorry, no microphone was found. Please connect one, or type below.',
      network: 'Sorry, speech recognition needs an internet connection. Please check it, or type below.',
      silence: 'Sorry, I did not hear anything. Please tap the green mic and speak.',
    },
  },
  hinglish: {
    listening: 'sun rahi hoon…', speaking: 'bol rahi hoon…', online: 'online', title: 'Seva · Bina Line OPD',
    hint: 'Shuru karne ke liye ek baar tap kijiye. Uske baad sab kuch bolkar hoga.', start: 'Start karein', steps: ['Problem', 'Naam', 'Age', 'Kab se', 'Token'],
    typeInstead: 'Type karke bataiye', pill: 'Sun rahi hoon… please boliye', tapToTalk: 'Bolne ke liye mic tap kijiye', yourToken: 'Aapka token', wrongName: 'Naam galat? Change karein', save: 'Save',
    ahead: (n) => `Aapke aage ${n} log`, come: (t) => `Please around ${t} aaiye`, again: 'Dobara suniye', newPatient: 'Naya patient',
    talkStaff: 'Staff se baat karein', transferring: 'Aapki call ek human ko transfer ho rahi hai. Aapka naam staff list mein hai.', placeholder: 'Ya yahan type kijiye…',
    emergency: ['Yeh emergency ho sakti hai.', 'Please turant emergency ward jaiye.', 'Hospital staff ko inform kar diya gaya hai.', 'Back'],
    mic: {
      browser: 'Sorry, is browser mein mic kaam nahi karta. Please neeche type kijiye, ya Chrome use kijiye.',
      'not-allowed': 'Sorry, mic ki permission off hai. Please address bar mein lock ya mic icon tap karke "Allow" kijiye. (Mac: System Settings → Privacy → Microphone → Chrome on karein.)',
      'service-not-allowed': 'Sorry, mic ki permission off hai. Please address bar mein lock icon tap karke "Allow" kijiye.',
      'audio-capture': 'Sorry, koi microphone nahi mila. Please mic connect kijiye, ya neeche type kijiye.',
      network: 'Sorry, voice samajhne ke liye internet chahiye. Please internet check kijiye, ya neeche type kijiye.',
      silence: 'Sorry, kuch sunai nahi diya. Please green mic button tap karke boliye.',
    },
  },
};
// Line icons (Lucide-style, 24px stroke). Pictures for non-readers on the choice chips, same order as CHOICES in engine.js
const icon = (...d) => function Icon(p) { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden {...p}>{d.map((x) => <path key={x} d={x} />)}</svg>; };
const Thermo = icon('M14 4v10.54a4 4 0 1 1-4 0V4a2 2 0 0 1 4 0Z');
const Belly = icon('M12 3c-4 0-7 3.5-7 8.5S8 21 12 21s7-4.5 7-9.5S16 3 12 3Z', 'M12 12h.01');
const Head = icon('M12 2a7 7 0 0 0-7 7c0 2.4 1.2 4.5 3 5.7V20h8v-5.3c1.8-1.2 3-3.3 3-5.7a7 7 0 0 0-7-7Z', 'M10 7l2 2-2 2 2 2');
const Bone = icon('M17 10c.7-.7 1.69 0 2.5 0a2.5 2.5 0 1 0 0-5 .5.5 0 0 1-.5-.5 2.5 2.5 0 1 0-5 0c0 .81.7 1.8 0 2.5l-7 7c-.7.7-1.69 0-2.5 0a2.5 2.5 0 0 0 0 5c.28 0 .5.22.5.5a2.5 2.5 0 1 0 5 0c0-.81-.7-1.8 0-2.5Z');
const Ear = icon('M6 8.5a6.5 6.5 0 1 1 13 0c0 6-6 6-6 10a3.5 3.5 0 1 1-7 0', 'M15 8.5a2.5 2.5 0 0 0-5 0v1a2 2 0 1 1 0 4');
const Eye = icon('M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z', 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z');
const Bandage = icon('M18 6a4.24 4.24 0 0 0-6 0L6 12a4.24 4.24 0 0 0 6 6l6-6a4.24 4.24 0 0 0 0-6Z', 'M10 10h.01', 'M14 14h.01', 'M10 14h.01', 'M14 10h.01');
const Drop = icon('M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5C6 11.1 5 13 5 15a7 7 0 0 0 7 7Z');
const Pencil = icon('M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z');
const Alert = icon('M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z', 'M12 9v4', 'M12 17h.01');
const Check = icon('M20 6 9 17l-5-5');
const Ticks = icon('M18 6 7 17l-5-5', 'M22 10l-7.5 7.5L13 16');
const Close = icon('M18 6 6 18', 'M6 6l12 12');
const Keyboard = icon('M3 6h18v12H3z', 'M7 10h.01', 'M11 10h.01', 'M15 10h.01', 'M7 14h10');
const PICS = [Thermo, Belly, Head, Bone, Ear, Eye, Bandage, Drop];
const MicIcon = (p) => <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden {...p}><path d="M12 15a3 3 0 0 0 3-3V6a3 3 0 1 0-6 0v6a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-2.08A7 7 0 0 0 19 12h-2Z"/></svg>;
const SendIcon = (p) => <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden {...p}><path d="M3 20.5 21 12 3 3.5v6.6l12 1.9-12 1.9z"/></svg>;
const SpeakerIcon = (p) => <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden {...p}><path d="M4 9v6h4l5 4V5L8 9H4Zm12.5 3a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4Z"/></svg>;

// Demo only: adds walk-in fever patients so the outbreak warning can be shown in the video
const surge = () => ['Ravi', 'Meena', 'Salim', 'Pooja', 'Kishan', 'Lata', 'Imran', 'Usha'].forEach((name, i) =>
  addPatient({ name, age: 20 + i * 5, symptoms: 'fever, 2 days', dept: 'General Medicine', urgency: 'green', summary: `${name}. Complaint: fever for 2 days. (demo surge)` }));

// Status always has a text label, never colour alone
const chip = (p) => p.status === 'emergency' ? ['Emergency', 'bg-red-600 text-white']
  : p.status === 'help' ? ['Needs help', 'bg-amber-400 text-stone-900']
  : p.status === 'called' ? ['Called', 'bg-blue-600 text-white'] : ['Waiting', 'bg-stone-200 text-stone-800'];
const mins = (at) => Math.max(0, Math.round((Date.now() - at) / 60000));

function Dashboard() {
  const q = useQueue();
  const [sel, setSel] = useState(null);
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 30000); return () => clearInterval(t); }, []); // keep waiting times fresh
  const active = q.filter((p) => p.status !== 'done');
  const selP = q.find((p) => p.id === sel);
  const alerts = outbreak(q);
  const stats = [
    ['Waiting', active.filter((p) => p.status === 'waiting' || p.status === 'called').length, 'text-[#075E54]'],
    ['Emergency', active.filter((p) => p.dept === 'Emergency').length, 'text-red-600'],
    ['Needs help', active.filter((p) => p.dept === 'Needs help').length, 'text-amber-600'],
    ['Seen today', q.filter((p) => p.status === 'done' && new Date(p.at).toDateString() === new Date().toDateString()).length, 'text-stone-700'],
  ];
  const row = (p) => {
    const [label, cls] = chip(p);
    return (
      <li key={p.id} className={`rounded-lg border bg-white p-2 ${p.status === 'called' ? 'border-blue-500 ring-1 ring-blue-500' : 'border-stone-200'}`}>
        <button className="w-full text-left flex gap-3 items-center cursor-pointer" onClick={() => setSel(p.id)} aria-label={`Open summary for token ${p.token}`}>
          <span className="shrink-0 w-14 h-14 rounded-lg bg-[#075E54] text-white flex items-center justify-center text-2xl font-black">{p.token}</span>
          <span className="flex-1 min-w-0">
            <span className="flex flex-wrap items-center gap-1.5">
              <span className="font-bold text-stone-900">{p.name}{p.age != null && `, ${p.age}`}</span>
              <span className={`text-xs font-bold rounded-full px-2 py-0.5 ${cls}`}>{label}</span>
              {p.age >= 65 && <span className="text-xs font-bold rounded-full px-2 py-0.5 bg-amber-100 text-amber-800 border border-amber-400">65+</span>}
            </span>
            <span className="block text-sm text-stone-600 truncate">{p.symptoms}</span>
            <span className="block text-xs text-stone-500">waiting {mins(p.at)} min</span>
          </span>
        </button>
        <div className="flex flex-wrap gap-2 mt-2 text-sm">
          <button className="min-h-[36px] rounded-md bg-green-700 hover:bg-green-800 text-white px-3 cursor-pointer" onClick={() => update(p.id, { status: 'done' })}>Done</button>
          <button className="min-h-[36px] rounded-md border border-stone-300 hover:bg-stone-100 px-3 cursor-pointer flex items-center gap-1.5" aria-label={`Edit name for token ${p.token}`}
            onClick={() => { const n = window.prompt('Correct name', p.name); if (n && n.trim()) rename(p.id, nameSpell(n.trim().replace(/[^\p{L} .'-]/gu, '')).slice(0, 60)); }}><Pencil className="w-4 h-4" />Name</button>
          <select aria-label={`Change department for token ${p.token}`} className="min-h-[36px] rounded-md border border-stone-300 px-2 min-w-0 cursor-pointer" value=""
            onChange={(e) => e.target.value && update(p.id, { dept: e.target.value, status: 'waiting' })}>
            <option value="">Change dept…</option>
            {DEPTS.filter((d) => d !== p.dept).map((d) => <option key={d}>{d}</option>)}
          </select>
        </div>
      </li>
    );
  };
  const pinned = [['Emergency', 'border-red-600 bg-red-50'], ['Needs help', 'border-amber-500 bg-amber-50']]
    .map(([g, cls]) => [g, cls, active.filter((p) => p.dept === g)]).filter(([, , l]) => l.length);
  return (
    <div className="px-4 pb-10 max-w-6xl mx-auto">
      <div className="flex flex-wrap items-center gap-3 my-3">
        <h2 className="text-2xl font-bold text-stone-900">OPD Queue</h2>
        <span className="flex items-center gap-1.5 text-sm text-green-700 font-semibold"><span className="w-2 h-2 rounded-full bg-green-600 motion-safe:animate-pulse" aria-hidden />Live</span>
        <button className="ml-auto text-sm underline text-stone-600 cursor-pointer" onClick={surge}>Demo: fever surge</button>
        <button className="text-sm underline text-stone-600 cursor-pointer" onClick={resetQueue}>Reset sample data</button>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
        {stats.map(([k, v, c]) => (
          <div key={k} className="rounded-xl bg-white border border-stone-200 p-3">
            <p className="text-sm text-stone-600">{k}</p>
            <p className={`text-3xl font-black ${c}`}>{v}</p>
          </div>
        ))}
      </div>
      {alerts.map((a) => (
        <div key={a.key} role="alert" className="mb-3 rounded-xl bg-amber-100 border-2 border-amber-500 p-3 text-stone-900">
          <p className="font-bold text-lg flex items-start gap-2"><Alert className="w-6 h-6 shrink-0 text-amber-700" /><span>Possible outbreak: {a.label} — {a.count} patients today ({a.times}× usual {a.usual}/day)</span></p>
          <p className="text-sm">Based on Bina Line intake. Inform the medical officer / IDSP nodal officer. Not a diagnosis.</p>
        </div>
      ))}
      {selP && (
        <div className="mb-4 rounded-xl border-2 border-[#075E54] bg-white p-4" role="dialog" aria-label="Doctor summary">
          <div className="flex justify-between gap-2"><h3 className="font-bold text-lg text-[#075E54]">Doctor summary · Token {selP.token}</h3><button className="w-9 h-9 rounded-full hover:bg-stone-100 cursor-pointer" onClick={() => setSel(null)} aria-label="Close summary"><Close className="w-5 h-5 mx-auto" /></button></div>
          <p className="mt-1 text-stone-900">{selP.summary}</p>
          <p className="text-sm text-stone-500 mt-1">Bina Line records symptoms only — no diagnosis or medicine.</p>
        </div>
      )}
      {pinned.map(([g, cls, list]) => (
        <section key={g} className={`mb-4 rounded-xl border-2 p-3 ${cls}`}>
          <h3 className="font-bold text-lg mb-2">{g} <span className="font-normal text-stone-600">({list.length})</span></h3>
          <ul className="grid gap-2 md:grid-cols-2 lg:grid-cols-3">{list.map((p) => row(p))}</ul>
        </section>
      ))}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {DEPTS.map((g) => {
          const list = active.filter((p) => p.dept === g);
          return (
            <section key={g} className="rounded-xl bg-[#f7f8fa] border border-stone-200 p-3">
              <div className="flex items-center justify-between mb-2">
                <h3 className="font-bold text-stone-900">{g} <span className="text-stone-500 font-normal">({list.length})</span></h3>
                <button className="min-h-[36px] text-sm bg-[#075E54] hover:bg-[#054d44] text-white rounded-md px-3 cursor-pointer disabled:opacity-40" disabled={!list.some((p) => p.status === 'waiting')} onClick={() => callNext(g)}>Call next</button>
              </div>
              {!list.length && <p className="text-stone-500 text-sm">No patients</p>}
              <ul className="flex flex-col gap-2">{list.map((p) => row(p))}</ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}

// Waiting-hall TV: token numbers only, never names (public screen)
function Display() {
  const q = useQueue();
  return (
    <div className="min-h-[calc(100vh-60px)] bg-[#0b1f1c] text-white p-4">
      <h2 className="text-3xl font-black mb-4">Now calling · अभी बुलाया जा रहा है</h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {DEPTS.map((d) => {
          const now = q.filter((p) => p.dept === d && p.status === 'called').at(-1);
          const next = q.filter((p) => p.dept === d && p.status === 'waiting').slice(0, 2).map((p) => p.token);
          return (
            <div key={d} className="rounded-2xl bg-[#075E54] p-4" aria-live="polite">
              <p className="text-xl font-bold">{d}</p>
              <p className="text-7xl font-black my-2 tabular-nums">{now ? now.token : '—'}</p>
              <p className="text-lg text-green-100">Next: {next.length ? next.join(', ') : '—'}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function App() {
  const [tab, setTab] = useState(location.hash.slice(1) || 'patient');
  const [demo, setDemo] = useState(false);
  useEffect(() => { location.hash = tab === 'patient' ? '' : tab; }, [tab]);
  // follow address changes in an open tab (typing /#display after /#staff)
  useEffect(() => { const f = () => setTab(location.hash.slice(1) || 'patient'); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  return (
    <div className="min-h-screen bg-[#f0f2f5] text-stone-900 overflow-x-hidden">
      <header className="glass-dark sticky top-0 z-30 flex items-center gap-2 px-3 h-[60px] text-white">
        <h1 className="text-xl font-black whitespace-nowrap">Bina Line</h1>
        <nav className="ml-auto flex gap-1.5">
          <button className={`px-2.5 min-h-[44px] rounded-lg ${tab === 'patient' ? 'bg-white text-[#075E54] font-bold' : 'bg-white/15'}`} onClick={() => setTab('patient')}>Patient</button>
          <button className={`px-2.5 min-h-[44px] rounded-lg ${tab === 'staff' ? 'bg-white text-[#075E54] font-bold' : 'bg-white/15'}`} onClick={() => setTab('staff')}>Staff</button>
          <button className={`px-2.5 min-h-[44px] rounded-lg hidden sm:block ${tab === 'display' ? 'bg-white text-[#075E54] font-bold' : 'bg-white/15'}`} onClick={() => setTab('display')}>Display</button>
          <button className="px-2.5 min-h-[44px] rounded-lg bg-amber-300 text-stone-900 font-bold" onClick={() => { setTab('patient'); setDemo((d) => !d); }}>Demo</button>
        </nav>
      </header>
      {demo && tab === 'patient' && (
        <div className="flex gap-2 overflow-x-auto px-4 py-2 bg-amber-100">
          {DEMOS.map(([name, lines], i) => (
            <button key={i} className="shrink-0 rounded-full bg-white border px-3 py-1 text-sm" onClick={() => window.__binaDemo?.(lines)}>{i + 1}. {name}</button>
          ))}
        </div>
      )}
      {tab === 'patient' ? <Patient /> : tab === 'display' ? <Display /> : <Dashboard />}
    </div>
  );
}
