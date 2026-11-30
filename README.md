# Bina Line: speak your problem, get a token, skip the line

Built for the [Wispr Flow](https://wisprflow.ai) voice-first hackathon (Round 2, healthcare access theme).

Seva is Bina Line's voice receptionist, the front desk for walk-in patients at Indian hospitals and clinics. A patient says what's wrong in Hindi, English or Hinglish. Seva checks for emergency signs first, asks only for what's missing, reads the details back, sends the patient to the right department and gives them a token and a time. Nobody fills in a form, installs an app or stands at the counter ("bina line" means "without a line").

Demo video (3 minutes): [youtu.be/jdy2ykBI3KU](https://youtu.be/jdy2ykBI3KU) · 25-second showcase: [docs/Bina_Line_Showcase.mp4](docs/Bina_Line_Showcase.mp4) · Pitch deck: [docs/Bina_Line_Pitch_Deck.pdf](docs/Bina_Line_Pitch_Deck.pdf) · Run it with `docker compose up`, no API keys

## Who it's for

The main users are the patients today's options leave behind: older people, people who struggle to read and write, people without a smartphone or an ABHA ID, and anyone who would rather talk than fill in a form. They speak in the language they use at home.

Front-desk and triage staff get a live queue with a one-line summary for each doctor, and they only step in when Seva hands someone over.

We're starting with government OPDs, where the lines are longest. The same setup fits private hospitals, clinics and diagnostic centres, and it runs on the hospital's own computer with no per-patient fees.

## See every screen

In these clips the patient's answers are typed so the screen could be recorded; at the kiosk the patient says them out loud. Each clip is one unedited run of the real app, sped up. The names are made up.

### 1. Booking a token in Hindi

![A patient books a token in Hindi](docs/gifs/1-hindi-token.gif)

The patient says *"मुझे तीन दिन से बुखार है"* (I've had a fever for three days). Seva asks for the name and age, repeats the name so it can be corrected, and reads everything back. When the patient says *"हाँ"* (yes), she gives token 42 for General Medicine with a time to come back. The steps at the top tick off as each answer comes in.

### 2. An emergency in English

![Chest pain brings up the red emergency screen](docs/gifs/2-english-emergency.gif)

Seva checks for emergency signs before asking anything else. *"I have chest pain and I cannot breathe"* skips the questions and turns the screen red, telling the patient to go to the emergency ward and that staff have been told. The patient also shows up at the top of the staff queue as an emergency.

### 3. Asking for a person in Hinglish

![A patient asks for a person and is handed to staff](docs/gifs/3-hinglish-handover.gif)

The patient says *"Mujhe kisi insaan se baat karni hai"* (I want to talk to a person), and Seva hands over straight away. The patient joins the staff's "Needs help" list in arrival order, so asking for a human never costs them their turn. Seva does the same when she's unsure, when the complaint keeps changing, or when someone asks a hospital question that isn't in her knowledge base.

### 4. The staff dashboard in English

![Staff dashboard with doctor summary and outbreak warning](docs/gifs/4-staff-dashboard.gif)

Emergencies sit at the top in red, handovers under "Needs help", and everyone else is grouped by department. Staff press Call next to call the next token, click a patient to open the doctor summary, and can fix a name or move someone to another department. If one complaint reaches double its usual daily count, an outbreak warning appears; in the clip it's set off with the *Demo: fever surge* button.

### 5. The waiting-hall TV

![Hall display showing the token being called per department](docs/gifs/5-hall-display.gif)

The TV in the waiting hall shows the token each department is calling and the next ones in line. It shows numbers, never names.

## Install and run with Docker

Docker is the way to install Bina Line. You need [Docker Desktop](https://www.docker.com/products/docker-desktop/) (or Docker Engine with Compose) and Google Chrome. Clone the repo and start everything with one command:

```bash
git clone https://github.com/shreyshrivastava/binaline.git
cd binaline
docker compose up
```

Then open **http://localhost:3000** in Chrome (desktop or Android) and allow the microphone.

> Use Google Chrome. Brave, Firefox and Safari don't support the speech recognition Seva listens with, so voice input won't work there, though typing will.

- You don't need API keys, accounts or a config file. Everything runs in the containers.
- The first run takes about 3 minutes to build and start (measured on a clean machine with 4 CPUs and 8 GB for Docker). The biggest download is the official Ollama image (~6 GB). The small LLM (~1 GB) finishes downloading about 45 s later, and until then the app runs on its built-in rules.
- Speech-to-text uses Chrome's built-in recogniser, which needs an internet connection.

| URL | Screen |
|---|---|
| http://localhost:3000 | **Patient**: talk to Seva |
| http://localhost:3000/#staff | **Staff**: live queue, doctor summaries, outbreak warning |
| http://localhost:3000/#display | **Waiting-hall TV**: token being called per department |

No microphone? Click **Demo** in the header and pick a scripted case (fever, child, emergency, correction, hospital question, handoff, Hinglish…). On the staff page, **Demo: fever surge** shows the outbreak warning.

### Services

| Service | What | Image |
|---|---|---|
| `web` | The app (React + Vite) on port 3000 | built from `./Dockerfile` |
| `tts` | Seva's voice: Kokoro-82M (Apache 2.0), CPU only, model built into the image | built from `./tts` |
| `ollama` | Local LLM server | `ollama/ollama` |
| `model-pull` | Downloads the LLM once, then exits | `ollama/ollama` |

## Environment variables

All of these are optional; `docker compose up` works with none set and without a `.env` file. [.env.example](.env.example) lists them with placeholder values if you want to copy it to `.env`. The only key the project knows about is the optional Wispr Flow one, and it stays on the server.

| Name | Default | What |
|---|---|---|
| `OLLAMA_MODEL` | `qwen2.5:1.5b` | Ollama model to use (Apache 2.0). |
| `OLLAMA_URL` | set by compose | Where the app reaches Ollama. Leave unset with `npm run dev` to run on rules only. |
| `TTS_URL` | set by compose | Where the app reaches the voice service. Leave unset to use the browser's voice. |
| `WISPR_API_KEY` | empty | **Optional.** Turns on [Wispr Flow](https://api-docs.wisprflow.ai) speech-to-text. Empty = Chrome's built-in recogniser. Run `WISPR_API_KEY=fl-... docker compose up`. |

## How it works

```
Patient speaks ─▶ Wispr Flow (if WISPR_API_KEY is set) or Chrome speech-to-text ─▶ Devanagari → Roman Hindi (translit.js)
   ─▶ rules (engine.js): symptoms, emergencies, name/age/duration   ◀─ small LLM (Ollama) may only fill name/age/duration
   ─▶ conversation state machine ─▶ token + queue (store.js) ─▶ staff dashboard / hall display
   ─▶ Seva's reply ─▶ Kokoro voice (tts/server.py) or browser voice as fallback
```

### Speech-to-text

With `WISPR_API_KEY` set, Wispr Flow does the transcription and Chrome is the fallback. The browser records each answer (it stops after 1.2 s of quiet), converts it to the 16 kHz mono WAV that Wispr's API expects (`src/stt.js`), and sends it to our own voice service. That service adds the key and calls Wispr Flow's transcription API (`tts/server.py`, `POST /stt`), so the key never reaches the browser. Each request carries the language from the tab (`hi`, `en`, or both for Hinglish; Hindi when asking the name) and a `dictionary_context` of common Indian names and OPD words, so names like "Srivastava" come out right. If Wispr can't be reached or returns an error, the app switches to Chrome's recogniser for the rest of the session. Transcripts are never logged. We built this against Wispr's published API docs but haven't tested it against the live API yet, because API access is invite-only.

### Understanding

Symptoms, departments and emergencies come only from tested rules (`extract()` in `src/engine.js`). We chose rules because when we tested Qwen2.5 1.5B, it invented symptoms in 5 of 9 sentences that had none. The rules cover spelling variants and everyday phrases such as "kapkapi chhoot rahi hai" (fever), "haalat jharjhar ho rahi hai" (weakness) and "jee machal raha hai" (stomach). The model may fill in a missing name, age or duration, or raise an emergency. It can't clear an emergency or add a symptom.

Departments come from a fixed complaint-to-department table (General Medicine, Paediatrics, Orthopaedics, ENT, Gynaecology, Skin, Eye). Children under 14 go to Paediatrics, and staff can change any routing.

Chest pain, breathlessness, fainting, stroke signs, heavy bleeding, pregnancy with pain or bleeding, "dil baitha ja raha" and similar signs bring up the full red screen and a red flag on the dashboard.

### Handing over to a person

Seva hands the patient to staff when:

- the patient asks for a person ("insaan se baat karni hai");
- a hospital question isn't in the knowledge base;
- the patient is unsure ("shayad bukhaar hai, ya kuch aur") or changes the complaint twice;
- she still can't tell what the problem is after offering a list of pictures to choose from.

Handed-over patients join the staff queue in arrival order, so asking for a human can't be used to jump the queue.

### Everything else

- Greetings and small talk ("hi", "namaste", "aap kaise ho", "thank you", "who are you", "bye") get a short friendly reply, and then Seva repeats the question she was asking. Requests outside the hospital, like coding, cricket, news or jokes, get a polite "I can only help with registration and your token". Neither counts as a failed try. These replies are fixed text because when we tested Qwen2.5 1.5B on 8 greetings, only 3 of its replies passed a safety filter, and 2 of those were odd.
- Seva never names a diagnosis or a medicine.
- Questions about the hospital (timings, fees, Ayushman card, lab, X-ray…) are answered word for word from `src/knowledge.js`, which holds sample data. The LLM never writes an answer.
- Chrome's English recogniser mangles Indian names, so Seva listens for the name in Hindi mode and converts it to the usual English spelling ("सलिल श्रीवास्तव" → Salil Srivastava). Rare names can still be misheard (Chrome may turn "Shrey" into "Suresh"). Seva repeats the name so the patient can correct it by voice, the patient can also fix it on the token card, and staff can fix it on the dashboard. A local or Indian-language recogniser (see the roadmap) should fix this properly.
- Seva's voice is Kokoro-82M through ONNX (a 92 MB int8 model, no PyTorch). It takes 0.25 to 0.55 s per sentence, and repeated lines come from a cache in about 2 ms. Hindi numbers and times are spoken as Hindi words. If the voice service is down, the browser's voice takes over.
- The Hindi, English and Hinglish tabs set both the microphone language and the reply language.
- The dashboard shows an outbreak warning when today's count of one complaint is at least double this OPD's usual count and at least 5. The usual counts are sample numbers; a real hospital would use its own last 4 weeks.
- The patient screen is a WhatsApp-style chat with progress steps and read-aloud on every message, and it works at 360 px wide. The research and design rules are in [design.md](design.md).

## Tests

```bash
npm install && npm test
```

The 26 test suites run in plain Node. They cover conversations, emergencies, the "nahi" correction, Devanagari input, everyday phrases, substring traps (for example "Rashmi" isn't a rash), the LLM guardrails, handoffs, names, outbreaks, OPD slot times and Hindi number speech.

If you're working on the code, `npm install && npm run dev` starts a quick development server without Docker. It runs on rules only with the browser's voice, so use `docker compose up` to see the full app.

## Limits of the prototype

- The queue lives in the browser (`localStorage`), so the patient, staff and display tabs have to be on the same machine. A real deployment needs a small shared backend.
- Speech-to-text needs internet, because Chrome sends the audio to Google. An on-device recogniser is on the roadmap.
- Hospital facts, usual outbreak counts and seeded patients are sample data.
- We've tested voice on desktop Chrome, but not yet on Android Chrome on a real phone.

## Roadmap

- Run Whisper on the kiosk, so speech-to-text happens on the hospital's own computer, audio stays in the building, and it works offline.
- Use Sarvam AI's Indian-language speech and models for better Hindi, Hinglish and names.
- Add Bhojpuri and Tamil first, then Bengali and other languages.
- Let patients register from home with WhatsApp voice notes and ordinary phone calls.
- Run a free 6-week pilot at one district hospital (through NHM) and a few private clinics.

## Licences

Code: MIT (see [LICENSE](LICENSE)). Qwen2.5 1.5B: Apache 2.0. Kokoro-82M: Apache 2.0.
