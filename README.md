# Bina Line — a voice receptionist for every hospital and clinic in India

**Seva**, Bina Line's assistant, is the front desk for walk-in patients. A patient **speaks** their problem in Hindi, English or Hinglish. Seva asks only for what is missing, checks for emergency signs, reads the details back, sends them to the right department and gives a **token and a time**. They skip the registration queue ("bina line" means "without a line"). Staff see a live queue, a doctor summary for each patient and an outbreak warning, and the waiting hall gets a token display.

> **25-second showcase:** [docs/Bina_Line_Showcase.mp4](docs/Bina_Line_Showcase.mp4): a token booked in Hindi, the red emergency screen in English, a handover to staff in Hinglish, and the staff screen. · **Pitch deck:** [docs/Bina_Line_Pitch_Deck.pdf](docs/Bina_Line_Pitch_Deck.pdf)

## Run it

```bash
docker compose up
```

Then open **http://localhost:3000** in **Chrome** (desktop or Android) and allow the microphone.

> **Use Google Chrome.** Brave, Firefox and Safari don't support the speech recognition Seva listens with, so voice input won't work there (typing still does).

- **No API keys, no accounts, no config file needed.** Everything runs in the containers.
- First run: about **3 minutes** to build and start (measured on a clean machine, 4 CPU / 8 GB Docker). The biggest download is the official Ollama image (~6 GB). The small LLM (~1 GB) finishes downloading about 45 s later; until then the app runs on its built-in rules.
- Speech-to-text uses Chrome's built-in recogniser, which needs an internet connection.

| URL | Screen |
|---|---|
| http://localhost:3000 | **Patient**: talk to Seva |
| http://localhost:3000/#staff | **Staff**: live queue, doctor summaries, outbreak warning |
| http://localhost:3000/#display | **Waiting-hall TV**: token being called per department |

**Demo without a microphone:** click **Demo** in the header and pick a scripted case (fever, child, emergency, correction, hospital question, handoff, Hinglish…). On the staff page, **Demo: fever surge** shows the outbreak warning.

### Services

| Service | What | Image |
|---|---|---|
| `web` | The app (React + Vite) on port 3000 | built from `./Dockerfile` |
| `tts` | Seva's voice: Kokoro-82M (Apache 2.0), CPU only, model built into the image | built from `./tts` |
| `ollama` | Local LLM server | `ollama/ollama` |
| `model-pull` | Downloads the LLM once, then exits | `ollama/ollama` |

## Environment variables

All optional. `docker compose up` works with none set.

| Name | Default | What |
|---|---|---|
| `OLLAMA_MODEL` | `qwen2.5:1.5b` | Ollama model to use (Apache 2.0). |
| `OLLAMA_URL` | set by compose | Where the app reaches Ollama. Leave unset with `npm run dev` to run on rules only. |
| `TTS_URL` | set by compose | Where the app reaches the voice service. Leave unset to use the browser's voice. |
| `WISPR_API_KEY` | empty | **Optional.** Turns on [Wispr Flow](https://api-docs.wisprflow.ai) speech-to-text. Empty = Chrome's built-in recogniser. Run `WISPR_API_KEY=fl-... docker compose up`. |

Nothing needs a key to run. The only key the project knows about is the optional Wispr Flow one, and it stays on the server.

## How it works

```
Patient speaks ─▶ Wispr Flow (if WISPR_API_KEY is set) or Chrome speech-to-text ─▶ Devanagari → Roman Hindi (translit.js)
   ─▶ rules (engine.js): symptoms, emergencies, name/age/duration   ◀─ small LLM (Ollama) may only fill name/age/duration
   ─▶ conversation state machine ─▶ token + queue (store.js) ─▶ staff dashboard / hall display
   ─▶ Seva's reply ─▶ Kokoro voice (tts/server.py) or browser voice as fallback
```

- **Speech-to-text: Wispr Flow, with Chrome as fallback.** With `WISPR_API_KEY` set, the browser records each answer (it stops after 1.2 s of quiet), converts it to the 16 kHz mono WAV that Wispr's API expects (`src/stt.js`), and sends it to our own voice service. That service adds the key and calls Wispr Flow's transcription API (`tts/server.py`, `POST /stt`), so the key never reaches the browser. The request includes the language from the tab (`hi`, `en`, or both for Hinglish; Hindi when asking the name) and a `dictionary_context` of common Indian names and OPD words, so names like "Srivastava" come out right. If Wispr is unreachable or returns an error, the app switches to Chrome's recogniser for the rest of the session. The transcript is never logged. *Status: built to Wispr's published API docs; not yet tested against the live API, because API access is invite-only.*
- **Understanding is rule-based on purpose.** Symptoms, departments and emergencies come only from tested rules (`extract()` in `src/engine.js`). They cover spelling variants and everyday phrases: "kapkapi chhoot rahi hai" (fever), "haalat jharjhar ho rahi hai" (weakness), "jee machal raha hai" (stomach). Qwen2.5 1.5B may only fill a missing name, age or duration, or *raise* an emergency, never clear one or add a symptom. We tested this: it invented symptoms in 5 of 9 sentences that had none.
- **Departments:** a fixed complaint → department table (General Medicine, Paediatrics, Orthopaedics, ENT, Gynaecology, Skin, Eye). Under 14 → Paediatrics. Staff can change any routing.
- **Emergencies:** chest pain, breathlessness, fainting, stroke signs, heavy bleeding, pregnancy with pain or bleeding, "dil baitha ja raha"… → full red screen and a red flag on the dashboard.
- **Never guesses. Hands over to a human when:**
  - the patient asks for a person ("insaan se baat karni hai");
  - a hospital question isn't in the knowledge base;
  - the patient is unsure ("shayad bukhaar hai, ya kuch aur") or changes the complaint twice;
  - it still can't tell what the problem is after offering a picture list of choices.

  Handed-over patients join the staff queue in arrival order, so asking for a human is never a way to jump the queue.
- **Small talk and off-topic requests:** "hi", "namaste", "aap kaise ho", "thank you", "who are you", "bye" get a short friendly reply, then Seva repeats the question she was asking. Requests outside the hospital (coding, cricket, news, jokes…) get a polite "I can only help with registration and your token". Neither counts as a failed try. Replies are fixed text, not LLM output: we tested Qwen2.5 1.5B on 8 greetings, and only 3 replies passed a safety filter, 2 of them odd.
- **Never names a diagnosis or medicine.**
- **Hospital questions** (timings, fees, Ayushman card, lab, X-ray…) are answered word for word from `src/knowledge.js` (sample data). The LLM never writes an answer.
- **Names:** Chrome's English recogniser mangles Indian names, so Seva listens for the name in Hindi mode and converts it to the usual English spelling ("सलिल श्रीवास्तव" → Salil Srivastava). Rare names can still be misheard (Chrome may turn "Shrey" into "Suresh"), so Seva repeats the name for the patient to correct by voice, the patient can fix it on the token card, and staff can fix it on the dashboard. A local or Indian-language recogniser (see Roadmap) is the real fix.
- **Voice:** Kokoro-82M through ONNX (92 MB int8 model, no PyTorch), 0.25–0.55 s per sentence, cached repeats ~2 ms. Hindi numbers and times are spoken as Hindi words. If the voice service is down, the browser's voice takes over.
- **Languages:** Hindi / English / Hinglish tabs set the mic and reply language.
- **Outbreak warning:** the dashboard warns when today's count of one complaint is at least double this OPD's usual and at least 5. The "usual" counts are sample numbers; a real hospital would use its own last 4 weeks.
- **UI:** WhatsApp-style chat, progress steps, read-aloud on every message, works at 360 px. Research and rules are in [design.md](design.md).

## Tests

```bash
npm install && npm test
```

26 test suites run in plain Node. They cover conversations, emergencies, the "nahi" correction, Devanagari input, everyday phrases, substring traps (e.g. "Rashmi" ≠ rash), the LLM guardrails, handoffs, names, outbreaks, OPD slot times and Hindi number speech.

Without Docker: `npm install && npm run dev` (rules only, browser voice).

## Limits (prototype)

- The queue lives in the browser (`localStorage`), so patient, staff and display tabs must be on the same machine. A real deployment needs a small shared backend.
- Speech-to-text needs internet (Chrome sends audio to Google). An on-device recogniser is on the roadmap.
- Hospital facts, usual outbreak counts and seeded patients are sample data.
- Tested by voice on desktop Chrome; Android Chrome not yet tested on a real phone.

## Roadmap

- **Whisper on the kiosk:** speech-to-text on the hospital's own computer, so audio stays in the building and works offline.
- **Sarvam AI:** Indian-language speech and models for better Hindi, Hinglish and names.
- **More languages:** Bhojpuri and Tamil first, then Bengali and others.
- **From home:** registration over WhatsApp voice notes and ordinary phone calls.
- **Pilot:** a free 6-week pilot at one district hospital (via NHM) and a few private clinics.

## Licences

Code: MIT (see [LICENSE](LICENSE)). Qwen2.5 1.5B: Apache 2.0. Kokoro-82M: Apache 2.0.
