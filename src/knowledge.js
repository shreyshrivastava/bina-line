// Hospital knowledge base (SAMPLE data for a demo district hospital: replace with the real hospital's facts).
// Answers are read back word for word; nothing here is generated, so Bina Line cannot make up a fact.
// shortcut: keyword scoring, not embeddings; upgrade to embedding search when the KB grows past ~100 entries.

export const KB = [
  { id: 'timings', keys: [/opd|hospital|aspatal|counter|parchi|registration/, /kab|kitne baje|time|timing|khul|band|open|close|samay/],
    hi: 'OPD subah 8 baje se dopahar 2 baje tak khula rehta hai, Somvar se Shanivar.', en: 'The OPD is open from 8 AM to 2 PM, Monday to Saturday.', hinglish: 'OPD morning 8 baje se afternoon 2 baje tak open hai, Monday se Saturday.' },
  { id: 'sunday', keys: [/ravivar|itwar|sunday|chhutti|holiday/, /khul|open|band|close|aana|aa sakte|chalu/],
    hi: 'Ravivar ko OPD band rehta hai. Emergency ward 24 ghante khula hai.', en: 'The OPD is closed on Sunday. The emergency ward is open 24 hours.', hinglish: 'Sunday ko OPD band hai. Emergency ward 24 hours open hai.' },
  { id: 'fee', keys: [/fees?|paisa|paise|rupay|rupees?|charge|kitna lagta|kitne lagte|free|muft|cost/, /parchi|registration|opd|token|dikhane|doctor/],
    hi: 'OPD parchi ki fees 10 rupaye hai. Ayushman card waalon ke liye muft hai.', en: 'The OPD slip costs 10 rupees. It is free for Ayushman card holders.', hinglish: 'OPD parchi ki fees 10 rupees hai. Ayushman card holders ke liye free hai.' },
  { id: 'ayushman', keys: [/ayushman|pmjay|golden card|health card|card/, /chalega|chalta|valid|accept|laana|use|kaam|milega/],
    hi: 'Haan, Ayushman card yahan chalta hai. Card aur Aadhaar saath laaiye.', en: 'Yes, the Ayushman card is accepted here. Please bring the card and your Aadhaar.', hinglish: 'Haan, Ayushman card yahan chalta hai. Card aur Aadhaar saath laaiye.' },
  { id: 'documents', keys: [/kaagaz|kagaz|document|aadhaar|aadhar|id|pehchaan|kya laana|kya lana|bring/, /laana|lana|chahiye|zaroori|need|required|bring|saath/],
    hi: 'Aadhaar card ya koi bhi pehchaan patra laaiye. Purani parchi aur reports bhi saath laaiye.', en: 'Bring an Aadhaar card or any ID. Also bring old prescriptions and reports.', hinglish: 'Aadhaar card ya koi bhi ID laaiye. Purani parchi aur reports bhi saath laaiye.' },
  { id: 'pharmacy', keys: [/dawai|dawa|dava|medicine|pharmacy|chemist|dawakhana/, /kahan|kaha|where|counter|milegi|milti|kidhar|room/],
    hi: 'Muft dawai ka counter ground floor par, gate number 2 ke paas hai.', en: 'The free medicine counter is on the ground floor, near gate 2.', hinglish: 'Free medicine counter ground floor par, gate number 2 ke paas hai.' },
  { id: 'lab', keys: [/khoon ki jaanch|blood test|test|jaanch|janch|lab|sample|report/, /kahan|kaha|where|kidhar|kab|milegi|kitne baje|room/],
    hi: 'Khoon ki jaanch ka lab pehli manzil par, kamra 12 mein hai. Sample subah 8 se 11 baje tak lete hain.', en: 'The blood test lab is on the first floor, room 12. Samples are taken from 8 to 11 AM.', hinglish: 'Blood test lab first floor par, room 12 mein hai. Sample morning 8 se 11 baje tak lete hain.' },
  { id: 'xray', keys: [/x ?ray|xray|ultrasound|sonography/, /kahan|kaha|where|kidhar|kab|room|hota/],
    hi: 'X-ray aur ultrasound ground floor par, kamra 5 mein hote hain. Doctor ki parchi saath laaiye.', en: 'X-ray and ultrasound are on the ground floor, room 5. Bring the doctor\'s slip.', hinglish: 'X-ray aur ultrasound ground floor par, room 5 mein hote hain. Doctor ki parchi saath laaiye.' },
  { id: 'emergency_where', keys: [/emergency|casualty|aapatkaal/, /kahan|kaha|where|kidhar|ward|gate/],
    hi: 'Emergency ward main gate ke bilkul saamne hai, 24 ghante khula.', en: 'The emergency ward is right opposite the main gate, open 24 hours.', hinglish: 'Emergency ward main gate ke bilkul saamne hai, 24 hours open.' },
  { id: 'water_toilet', keys: [/paani|pani|water|toilet|shauchalay|bathroom|washroom/, /kahan|kaha|where|kidhar|hai/],
    hi: 'Peene ka paani aur shauchalay har manzil par seedhiyon ke paas hain.', en: 'Drinking water and toilets are near the stairs on every floor.', hinglish: 'Drinking water aur toilet har floor par stairs ke paas hain.' },
];

// A real question, not a symptom description
export const QUESTION = /\b(kab|kahan|kaha|kidhar|kitna|kitne|kitni|kaun ?sa|kaun ?si|kaise|chalega|chalta|milega|milegi|khula|band|when|where|how much|how many|which|what time|is there|can i|do i need|allowed|can you)\b|^kya\b|\?/;

export const MIN_SCORE = 2; // every key group must match; anything less is "not in memory" -> hand off, never guess

export function retrieve(text) {
  const c = (text || '').toLowerCase();
  let best = null;
  for (const e of KB) {
    const score = e.keys.filter((k) => k.test(c)).length;
    if (score >= MIN_SCORE && (!best || score > best.score)) best = { ...e, score };
  }
  return best;
}
