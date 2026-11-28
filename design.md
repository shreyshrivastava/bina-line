# Bina Line — UI design

Three screens, three users:

| Screen | Who | Where | Job |
|---|---|---|---|
| **Patient** (`/`) | Walk-in patient, often low-literacy, often elderly, sometimes with a relative | Phone or kiosk at the OPD gate | Speak the problem, get a token |
| **Staff** (`/#staff`) | Registration / triage staff | Desk computer | See the queue, call patients, fix mistakes, spot outbreaks |
| **Display** (`/#display`) | Everyone in the waiting hall | TV on the wall | "Which token is being called?" |

## What we learned from research

- **Government OPDs already use tokens on counter screens.** ABDM's *Scan & Share* (8,000+ facilities) sends the token to the patient's phone *and* shows it on screens at the counter, and cut registration queues from 30–40 min to 5–10 min. → Patients already understand "token number + screen". Bina Line keeps that model and adds a hall display. ([PIB](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2040877), [ABDM onboarding manual](https://abdm.gov.in/strapicms/uploads/ABDM_Scan_and_Share_Onboarding_Manual_18_01_2023_1_0600fe7747.pdf), [MoHFW](https://mohfw.gov.in/press-info/7476))
- **Text-only screens fail first-time low-literacy users.** Medhi et al. (90 participants incl. India): use graphical cues, voice annotations, local language, simple navigation. ([Microsoft Research](https://www.microsoft.com/en-us/research/wp-content/uploads/2016/02/ToCHI2711_Medhi.pdf))
- **A "read aloud" button on every answer** helped low-literacy health workers in an Indian chatbot study. ([George Institute](https://cdn.georgeinstitute.org/sites/default/files/2025-05/AI-designs-Community-health-workers.pdf))
- **Minimal, instructive, visual; don't paralyse with choices; light and fast on patchy networks.** ([SSIR](https://ssir.org/articles/entry/expanding_access_to_health_care_in_india_through_strong_mobile_design), [NextBillion](https://nextbillion.net/designing-digital-health-tools-for-last-mile-lessons-for-maximizing-connectivity-usability-trust))
- **Queue dashboards:** one live view across departments, priority (urgent/elderly) visible, staff act on one queue at a time. ([Qminder](https://www.qminder.com/blog/dashboard-features-for-multi-department-workflows/), [OpenMRS queues](https://openmrs.atlassian.net/wiki/x/pgubAQ))
- **Competitors** (Edesy, Caller.digital) are phone voice bots for private-hospital *appointments*; no walk-in screen, no hall display, no staff triage view. Our UI should look like a public-hospital front desk, not a call-centre product.

## Principles

1. **Voice first, screen second.** Every Seva message is spoken; every screen element is a backup for when sound fails.
2. **One thing at a time.** One question on screen, one big action. Choices only when the patient is stuck.
3. **Pictures + words, never colour alone.** Status always has a text label; choices have a pictogram.
4. **Familiar.** WhatsApp-style chat (most patients use it daily) and the government token-on-screen model.
5. **Always a way to a human.** "Staff se baat karein" is reachable by voice at any step; the UI never dead-ends.
6. **Nothing clinical.** No diagnosis, no medicine names, anywhere on any screen.

## Tokens

| Token | Value | Use |
|---|---|---|
| `brand-dark` | `#075E54` | Headers, token card, primary text on light |
| `brand` | `#25D366` | Mic button, primary action, outlines |
| `bubble-in` | `#FFFFFF` | Seva's messages |
| `bubble-out` | `#D9FDD3` | Patient's messages |
| `chat-bg` | `#EFEAE2` | Chat wallpaper |
| `danger` | `#DC2626` (red-600) | Emergency only |
| `warn` | `#F59E0B` (amber-500) | Needs help, outbreak, elderly |
| `page` | `#F0F2F5` | Staff / page background |

- White text only on `brand-dark` (contrast ≥ 7:1). Never white on `brand` for body text (2:1).
- Type: system font. Patient body 18 px min (`text-lg`), token number 88 px+. Staff body 14–16 px.
- Touch targets ≥ 44 px; mic button 56–64 px.
- Motion: only the listening pulse, wrapped in `motion-safe`.

## Patient screen

```
┌ Bina Line            [Patient][Staff][Display][Demo] ┐
│ (S) Seva · Bina Line OPD        online / sun rahi hai…│
│ [ हिंदी ][ English ][ Hinglish ]                       │
│ ● Takleef ─ ● Naam ─ ○ Umar ─ ○ Kab se ─ ○ Token      │  progress
├───────────────────────────────────────────────────────┤
│ ┌ Seva bubble ──────────────┐                          │
│ │ Aapki umar?           🔊  │  ← read-aloud button     │
│ └───────────────────────────┘                          │
│                     ┌ patient bubble ✓✓ ┐              │
│ [🤒 Bukhaar] [🤢 Pet dard] …   ← choices only if stuck  │
│ ┌ Token card (brand-dark) ──────────────┐              │
│ │ Aapka token  47   General Medicine     │              │
│ │ Aapke aage 3 log · Lagbhag 8:20 baje   │              │
│ │ Shrey Srivastava  [✏️ Naam galat?]      │              │
│ │ [🔊 Dobara suniye] [Naya patient]       │              │
│ └────────────────────────────────────────┘              │
├───────────────────────────────────────────────────────┤
│ [ Ya yahan likhiye…             ]  (🎤)                 │
└───────────────────────────────────────────────────────┘
```

- **Progress strip**: five steps, current one bold. Tells a patient how far they are without reading a sentence.
- **Read-aloud 🔊** on every Seva bubble.
- **Listening state**: mic turns red and pulses, header says "sun rahi hai…", a "Boliye…" hint shows live text.
- **Choice chips** carry a line icon (thermometer, bone, ear, eye…) so non-readers can pick. All icons are inline SVG, no emoji.
- **Token card** answers the three questions patients ask: *which number, which department, how long*: shows people ahead and time.
- Emergency: full red screen, unchanged.

## Staff screen

- **Summary row**: Waiting · Emergency · Needs help · Seen today: four numbers at a glance.
- **Outbreak banner** above everything when triggered.
- **Emergency and Needs help pinned first**, full width, red / amber border.
- **Department cards**: header with count and **Call next**; each patient row shows token (big), name, age, complaint, **waiting time** ("12 min"), and a **status chip with text** (Waiting / Called / Emergency / Needs help; plus "65+" for elderly). Actions: Done, ✏️ Name, Change dept.
- Click a row → doctor summary panel.

## Display screen (waiting-hall TV)

- Dark background, one tile per department: department name + **"Now calling"** token in huge type (last called), plus "Next: 48, 49".
- Emergency tile never shows names: privacy in a public hall. Display shows **token numbers only**.

## Not doing (prototype)

- Icon set tested with real patients; real kiosk hardware; printing slips; ABHA scan.
