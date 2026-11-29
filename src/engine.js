// Bina Line conversation engine: pure functions, no browser APIs, so it is testable in node.
// extract() plays the role of the "LLM call" (transcript -> JSON). If VITE_LLM_URL is set, App uses that instead.

import { QUESTION, retrieve } from './knowledge.js';
import { toRoman } from './translit.js';

export const DEPTS =['General Medicine', 'Paediatrics', 'Orthopaedics', 'ENT', 'Gynaecology', 'Skin', 'Eye'];

// symptom key -> [regex of spelling variants, dept, hindi label, english label]
const SYMPTOMS = [
  ['fever', /bukh?aa?r|bukhar|fever|f[ei]+var|taap|tap hai|badan (bahut )?garam|sharir garam|kaa?n?p (raha|rahi)|thand (lag|se kaa?n?p)|ka?m?pa?ka?m?pa?[iy]|thand(i)? lag|jaa?da (lag|chadh)|thithur/, 'General Medicine', 'bukhaar', 'fever'],
  ['headache', /sa?r (me|mein|mai)?\s*(bhi )?dard|sir dard|headache|head pain|sar dukh|sa?r (phat|bhaari|bhari|ghoom|chakra)|maa?tha (dukh|phat|garam)/, 'General Medicine', 'sar dard', 'headache'],
  ['cough', /khaa?n?s[iy]|cough|khasi|balgam|\bkaph\b|\bkaf\b/, 'General Medicine', 'khaansi', 'cough'],
  ['cold', /zukaam|jukam|\bsardi\b|\bcold\b|naa?k (beh|bah|band)|chhee?nk|chhink|nazla/, 'General Medicine', 'zukaam', 'cold'],
  ['stomach', /pet (me|mein|mai)?\s*dard|pet dard|stomach|tummy|ulti|vomit|dast|loose motion|marod|maro?d|pet (me|mein)? ?(bahut )?(jalan|gas|ainthan)|(jee|ji) macha?l|ulti jaisa|khatti dakar|acidity|badhazmi|pet (kharaa?b|phool|phul)|qa?bz|kabz/, 'General Medicine', 'pet dard', 'stomach pain'],
  ['weakness', /kama?zori|weakness|thakan|\btired\b|badan (toot|tut|dukh)|ang ang|jaa?n (nahi|nai) (hai|reh|rah)|dum (nahi|nai)|haa?la?t (kharaa?b|jhara?jhar|patli)|jhara? ?jhar|nidhaal|chakk?a?r (aa|aa?a raha|aa rahe)/, 'General Medicine', 'kamzori', 'weakness'],
  ['knee', /ghutn|ghutan|knee/, 'Orthopaedics', 'ghutne mein dard', 'knee pain'],
  ['back', /\bkamar\b|back ?pain|\bpeeth\b|kamar (akad|lachak)/, 'Orthopaedics', 'kamar dard', 'back pain'],
  ['bone', /haddi|bone|fracture|moch|sprain|joint|\bjod\b|nas (chadh|khinch)|nase?en chadh/, 'Orthopaedics', 'haddi/jod mein dard', 'bone/joint pain'],
  ['fall', /gir ga|gir gay|\bfell\b|\bfall\b|\bfallen\b|\bslip/, 'Orthopaedics', 'girne se chot', 'injury from a fall'],
  ['ear', /\bkaa?n (me|mein|mai|se|dard)|\bkaan\b|\bears?\b|earache/, 'ENT', 'kaan mein dard', 'ear pain'],
  ['throat', /\bgala\b|\bgale\b|throat|gala (baith|kharaa?b)|nigal(ne)? (me|mein)/, 'ENT', 'gale mein dard', 'throat pain'],
  ['nose', /\bnaak\b|\bnose\b|sinus/, 'ENT', 'naak ki takleef', 'nose problem'],
  ['skin', /khujli|\bitch|\brash(es)?\b|\bdaane\b|\bdane\b|\bskin\b|chamdi|daad|chaka?tt?e|chakatt|laal (laal )?(daane|nishaan|chakatte)|phunsi|phod[ae]|chhale/, 'Skin', 'khujli/daane', 'skin rash/itching'],
  ['eye', /aankh|ankh|\beyes?\b|vision|dhundla|nazar/, 'Eye', 'aankh ki takleef', 'eye problem'],
  ['period', /period|mahwari|masik|white discharge|safed paani|mahina (nahi|ruk|late)|\bmc\b/, 'Gynaecology', 'mahwari ki takleef', 'period problem'],
  ['unwell', /taba?[iey]+y?a?t|theek nahi? lag|thik nahi? lag|achha nahi? lag|accha nahi? lag|(jee|ji|man) nahi? lag|bimaa?r|unwell|not feeling well|feeling sick|under the weather/, 'General Medicine', 'tabiyat kharab', 'feeling unwell'],
  ['pregnancy', /pregnan|garbh|pet se hai/, 'Gynaecology', 'pregnancy check', 'pregnancy check'],
];

const EMERGENCY = [
  /seen[ae] (me|mein|mai)?\s*dard|chhaa?ti (me|mein)?\s*dard|chest pain|chest (is )?pain/,
  /saa?ns (nahi|lene|phool|fool|ph?ool|ruk|chadh|tez)|saans ki takleef|breath|breathless|can'?t breathe/,
  /dil baith|dil (ki )?dhadkan (bahut )?tez|dum ghut|saans ghut|seene (me|mein) (jakdan|bhaari|dabav)|aankhon ke aage andhera|behosh|faint|unconscious|chakkar (aa ?kar|kha ?kar) gir/,
  /lakwa|laqwa|stroke|muh tedha|face (is )?droop|slurred|\bsunn\b|sunn? pad|bolne (me|mein) (dikkat|takleef|pareshani)|zubaan (ladkhada|lad)|(haath|pair|haath pair) (sunn|kaam nahi)|ek taraf (ka )?(haath|hissa) (kaam nahi|sunn)/,
  /bahut (zyaa?da )?khoon|khoon bah|khoon (ruk nahi|band nahi)|heavy bleeding|bleeding (a lot|heavily|won'?t stop)/,
  /(pregnan|garbh|pet se).*(dard|khoon|pain|bleed)|(dard|khoon|pain|bleed).*(pregnan|garbh)/,
];

const ADVICE = /dawai|dawa |dava|medicine|tablet|goli|kaun ?si bimari|kya bimari|what disease|diagnos|kya hua hai mujhe|ilaaj|treatment/;

const NUM = { ek: 1, one: 1, do: 2, two: 2, teen: 3, three: 3, char: 4, chaar: 4, four: 4, paanch: 5, panch: 5, five: 5, chhe: 6, six: 6, saat: 7, seven: 7, aath: 8, eight: 8, nau: 9, nine: 9, das: 10, ten: 10, a: 1 };
const NUMW = '(\\d+|ek|one|do|two|teen|three|chaa?r|four|paa?nch|five|chhe|six|saat|seven|aath|eight|nau|nine|das|ten|a)';
const toNum = (w) => (/^\d+$/.test(w) ? +w : NUM[w]);

const YES = /^(ha+n?|haan? ?ji|hanji|ji+( ha+n?)?|sahi|theek|thik|bilkul|yes|yeah|yep|correct|right|ok|okay)\b|\b(sahi hai|theek hai|thik hai|bilkul sahi|sab sahi|that'?s right|is correct)\b/;
// Patient asks for a person: always honoured at once, at any step (safety valve; no priority in the queue)
const HUMAN = /^staff( ji)?$|\b(insaa?n|human|real person|actual person|kisi (aadmi|insaan|staff)|staff se|aadmi se|operator|receptionist|counter (par|pe) (jaana|baat)|kisi se baat|person se baat|talk to (a |the )?(person|someone|staff)|speak to (a |the )?(person|someone|staff))\b/;
// Patient isn't sure what the problem is ("shayad bukhaar hai, ya kuch aur") -> a human decides, not the rules
const UNSURE = /\b(shayad|shaayad|maybe|perhaps|pakka nahi|sure nahi|not sure|ya (phir )?kuch aur|or something( else)?|samajh nahi aa raha|confuse)\b/;
const SWITCH = /\b(actually|asal (me|mein)|darasal|matlab|nahi nahi|no no|not (fever|that))\b/;
// Small talk: whole-utterance matches only, so "hello, mujhe bukhaar hai" still goes to intake
const SMALL = {
  greet: /^(hi+|hello+|hey+|helo|hii+|namaste|namaskar|pranam|ram ram|salaam|salam|assalamualaikum|sat sri akal|good (morning|afternoon|evening))( (ji|seva|didi|madam|maam|sir|there|bina line))*$/,
  how: /^((aap |tum )?(kaise|kaisi) (ho|hain|hai)( aap| ji)?|how are you( doing)?|kya haal (hai|chaal)|sab theek( hai)?|what'?s up)$/,
  thanks: /^(thank( you| u)?|thanks|thanku|shukriya|dhanyavaad|dhanyawad|bahut (bahut )?shukriya)( (ji|seva|didi|so much|a lot))*$/,
  who: /^((aap|tum) kaun (ho|hain|hai)|aapka naam kya hai|tumhara naam kya hai|who are you|what('?s| is) your name|are you (a )?(robot|human|real|ai)|kya aap (robot|insaan) (ho|hain)|what can you do|aap kya (kar sakti|karti) (ho|hain))$/,
  bye: /^(bye|bye bye|good ?bye|alvida|chalo bye|ok bye|see you)$/,
};
// Not a hospital topic: never answered, by rules or by the LLM
const OFFTOPIC = /\b(code|coding|program(ming)?|python|javascript|java|html|sql|website|app bana|homework|essay|poem|kavita|joke|chutkula|gaana|song|movie|film|cricket|match|score|politics|election|modi|rahul gandhi|stock|share market|bitcoin|crypto|weather|mausam|recipe|news|translate|math|calculate|capital of|president|prime minister)\b/;
const DONT_KNOW = /\b(pata nahi|nahi pata|pata nai|maloom nahi|nahi maloom|malum nahi|don'?t know|do not know|no idea|not sure|samajh nahi)\b/;
const NO = /\b(nahi|nahin|nai|na|galat|no|wrong|not correct)\b/;

export const clean = (t) => toRoman(t || '').toLowerCase().replace(/[.,!?।]/g, ' ').replace(/\s+/g, ' ').trim();
export const wordCount = (t) => (clean(t) ? clean(t).split(' ').length : 0);

export function detectLang(t) {
  const c = clean(t);
  if (/[ऀ-ॿ]/.test(t)) return 'hi';
  const hiWords = (c.match(/\b(hai|hain|mein|mai|se|mujhe|mera|meri|aur|ko|ka|ki|nahi|dard|bukhaar|bukhar|saal|din|kal|bahut|haan|ji|kya|yahan|kahan|hota|tak|liye|bhi|lun|chalega|milegi|kitne|baje|kab|aayenge|milenge)\b/g) || []).length;
  const enWords = (c.match(/\b(i|my|is|am|the|for|since|have|pain|paining|sir|madam|and|days?|week|years?|old|with|fever|headache|cough|cold|stomach|body|problem|doctor|test|monday|tuesday|wednesday|thursday|friday|saturday|sunday|feel|feeling|card|time|free)\b/g) || []).length;
  if (hiWords >= 2 && enWords >= 1) return 'hinglish'; // mixed speech gets a mixed reply
  return hiWords >= enWords ? 'hi' : 'en';
}

function capital(s) { return s.replace(/\b\w/g, (m) => m.toUpperCase()); }

// Names from Hindi speech come out letter-by-letter ("shreevaastav", "raajesh kumaar"). Indians write them the short way:
// drop doubled vowels, and fix common names/surnames whose usual English spelling differs from the sound.
// shortcut: covers common North Indian names; add more as real patients show up.
const NAMES = {
  shrivastav: 'Srivastava', shreevastav: 'Srivastava', srivastav: 'Srivastava', shrivastava: 'Srivastava', shreevastava: 'Srivastava',
  irafan: 'Irfan', mohammad: 'Mohammad', mohammed: 'Mohammad', mohamad: 'Mohammad', varma: 'Verma', tivari: 'Tiwari', tiwari: 'Tiwari',
  chaudhari: 'Chaudhary', chaudhri: 'Chaudhary', dvivedi: 'Dwivedi', upadhyay: 'Upadhyay', agraval: 'Agarwal', agaraval: 'Agarwal', agrawal: 'Agarwal',
  jaisval: 'Jaiswal', jayasval: 'Jaiswal', jaysval: 'Jaiswal', sinh: 'Singh', sing: 'Singh', khan: 'Khan', suneeta: 'Sunita', aneeta: 'Anita', vineeta: 'Vinita', poonam: 'Poonam',
  pooja: 'Pooja', dilip: 'Dilip', anil: 'Anil', sanjay: 'Sanjay', vijay: 'Vijay', shree: 'Shri', shri: 'Shri', laxmi: 'Lakshmi',
  kaushal: 'Kaushal', rahul: 'Rahul', amit: 'Amit', ramesh: 'Ramesh', suresh: 'Suresh', mahesh: 'Mahesh', dinesh: 'Dinesh', ganesh: 'Ganesh',
  bhupendr: 'Bhupendra', narendr: 'Narendra', surendr: 'Surendra', jitendr: 'Jitendra', rajendr: 'Rajendra', devendr: 'Devendra', mahendr: 'Mahendra',
};
export function nameSpell(n) {
  return n.split(' ').filter(Boolean).map((w) => {
    const k = w.toLowerCase().replace(/aa/g, 'a');
    return NAMES[k] || capital(k);
  }).join(' ');
}

// The "LLM": transcript -> structured JSON
export function extract(text, asking = null) {
  const c = clean(text);
  const out = { name: null, age: null, symptoms: [], duration: null, language: detectLang(text), emergency: false, department: null, confidence: 0, child: false, advice: ADVICE.test(c) };
  out.emergency = EMERGENCY.some((r) => r.test(c));

  for (const [key, re] of SYMPTOMS) if (re.test(c)) out.symptoms.push(key);
  // "ghutne mein dard ... gir gaya" -> keep knee, fall is context
  if (out.symptoms.length) out.department = SYMPTOMS.find((s) => s[0] === out.symptoms[0])[2];

  let m = c.match(/(?:mera naam|meri naam|naam|my name is|name is|i am|main)\s+([a-z]+(?: [a-z]+){0,2}?)\s*(?:hai|hoon|hun|ho|$|,|\d|aur|and|age|umar)/);
  if (m && !/^(bahut|bimar|theek|thik|pareshan|sick|not|fine)/.test(m[1])) out.name = nameSpell(m[1].replace(/ (hai|hoon|aur|and)$/, ''));
  if (!out.name && asking === 'name' && wordCount(c) <= 3 && !NO.test(c)) out.name = nameSpell(c.replace(/\b(ji|hai|mera|naam|my|name|is)\b/g, '').trim()) || null;

  m = c.match(new RegExp(`${NUMW}\\s*(saal|sal|varsh|years?|yrs?)\\s*(ka|ki|ke|ka hai|old|hai|hoon|ki hoon)?`)) || c.match(/(?:umar|umr|age|aayu)\s*(?:hai|is)?\s*(\d+)/);
  // "do saal se" is a duration, not an age
  if (m && !new RegExp(`${NUMW}\\s*(saal|years?)\\s*(se|from|since)`).test(c)) out.age = toNum(m[1]);
  if (out.age == null && asking === 'age') { const n = c.match(/\d+/) || c.match(new RegExp(`\\b${NUMW}\\b`)); if (n) out.age = toNum(n[1] || n[0]); }

  m = c.match(new RegExp(`${NUMW}\\s*(din|dino|days?|hafte?|hafta|haftey|weeks?|mahine|mahina|months?|ghante|hours?)`)) ;
  if (m) out.duration = `${m[1]} ${m[2]}`;
  else if ((m = c.match(/since (\w+)|(\w+) se\b|kal se|aaj se|subah se|raat se|parso(n)? se/))) {
    const w = m[1] || m[2];
    if (m[0].includes('kal') || m[0].includes('aaj') || m[0].includes('subah') || m[0].includes('raat') || m[0].includes('parso')) out.duration = m[0].replace(' se', '');
    else if (m[1]) out.duration = `since ${w}`;
    else if (/monday|tuesday|wednesday|thursday|friday|saturday|sunday|somvar|mangal|budh|guru|shukra|shani|ravi|itwar/.test(w)) out.duration = `${w} se`;
  }
  if (!out.duration && asking === 'duration' && wordCount(c) >= 1 && !NO.test(c)) out.duration = c.replace(/\b(se|hai|ji)\b/g, '').trim();

  // child cues: "mere bete/beti/bachche ko", "my son/daughter", "5 saal ka"
  out.child = /bet[ae]|beti|bachch|bachi|baby|my (son|daughter|child|kid)|mere ladke/.test(c) || (out.age != null && out.age < 14);

  out.confidence = out.symptoms.length ? 0.9 : /dard|pain|takleef|problem|paining/.test(c) ? 0.4 : out.emergency ? 0.95 : 0.2;
  return out;
}

// "do din" -> "do din se", "since monday" stays as is
const durSe = (d) => (/^since |se$/.test(d) ? d : `${d} se`);

// ---- prompts (Hindi / English / Hinglish) ----
export const SAY = {
  hi: {
    greet: 'Namaste, main Seva hoon, Bina Line se, aapki sahayata ke liye. Aapki awaaz ko text mein badalne ke liye Google ki seva ka istemal hota hai, aur yeh sirf registration ke liye hai. Agar aap kisi insaan se baat karna chahte hain, to staff boliye. Kripya bataiye, aapko kya takleef hai?',
    noise: 'Kshama kijiye, aapki awaaz theek se sunai nahi di. Kripya phone ko muh ke paas rakhkar ek baar phir boliye.',
    name: 'Kripya apna naam bataiye.', childName: 'Kripya bachche ka naam bataiye.',
    age: 'Kripya apni umar bataiye.', childAge: 'Kripya bachche ki umar bataiye.',
    duration: 'Yeh takleef aapko kab se hai?',
    where: 'Kripya bataiye, dard kahan ho raha hai? Pet mein, sar mein, ya kahin aur?',
    what: 'Kripya thoda aur bataiye, aapko kya takleef hai? Jaise bukhaar, dard, khaansi, ya kuch aur?',
    advice: 'Iske baare mein aapko doctor batayenge. Main aapko sahi vibhag tak pahunchane mein madad karti hoon.',
    emergency: 'Yeh emergency ho sakti hai. Kripya turant emergency ward jaiye. Hospital staff ko soochna de di gayi hai.',
    whatWrong: 'Kripya bataiye, kaunsi jaankari sahi nahi hai?',
    menu: 'Koi baat nahi. Kripya bataiye, inmein se kaunsi takleef hai? Bukhaar, pet dard, sar dard, haddi ya jod, kaan naak gala, aankh, khujli, ya mahwari. Aap bol sakte hain, ya neeche diye gaye vikalp ko daba sakte hain.',
    human: 'Ji zaroor. Main aapki call ek insaan, yaani hospital staff, ko transfer kar rahi hoon. Ve jald hi aapse baat karenge.',
    unsure: 'Ji, aapki takleef abhi spasht nahi hai, isliye main koi andaaza nahi lagaungi. Main aapki call ek insaan ko transfer kar rahi hoon. Hospital staff jald hi aapse baat karenge.',
    whatShort: 'Kripya bataiye, aapko kya takleef hai?',
    offtopic: 'Kshama kijiye, main keval hospital registration aur token mein aapki sahayata kar sakti hoon.',
    chat: { greet: 'Namaste ji, aapka swagat hai.', how: 'Main theek hoon, poochhne ke liye dhanyavaad.', thanks: 'Aapka swagat hai, ji.', who: 'Main Seva hoon, Bina Line se. Main aapko sahi doctor tak pahunchane aur token dene mein madad karti hoon.', bye: 'Dhanyavaad. Kripya apna dhyaan rakhiye.' },
    nameEcho: (n) => `${n} ji, dhanyavaad. Agar naam galat hai, to nahi boliye.`, nameAgain: 'Kshama kijiye. Kripya apna naam ek baar phir, dheere se boliye.', nameStaff: 'Koi baat nahi, staff aapka naam theek kar denge.',
    help: 'Kshama kijiye, main aapki baat theek se samajh nahi paayi. Main aapki call ek insaan ko transfer kar rahi hoon. Hospital staff jald hi aapse baat karenge.',
    handoff: 'Kshama kijiye, iska sahi uttar mere paas nahi hai, aur main andaaza nahi lagaungi. Main aapki call ek insaan ko transfer kar rahi hoon. Hospital staff jald hi aapse baat karenge.',
    readback: (f) => `${f.name} ji, aapki umar ${f.age} saal hai, aur aapko ${durSe(f.duration)} ${f.symptomsHi} hai. Kya yeh jaankari sahi hai?`,
    token: (t) => `Aapka token number ${t.token} hai, ${t.dept} vibhag mein. Kripya lagbhag ${t.timeHi} aaiye. Kripya screen par apna naam jaanch lijiye. Galat ho to aap use badal sakte hain.`,
  },
  en: {
    greet: 'Namaste, I am Seva from Bina Line, here to help you. Your voice is sent to a Google speech service to turn it into text, and it is used only for registration. If you would rather talk to a person, just say staff. Could you please tell me what is troubling you?',
    noise: "I'm sorry, I couldn't hear you clearly. Could you please hold the phone a little closer and say that again?",
    name: 'May I have your name, please?', childName: "May I have the child's name, please?",
    age: 'May I know your age, please?', childAge: "May I know the child's age, please?",
    duration: 'Since when have you had this problem?',
    where: 'Could you please tell me where the pain is? In the stomach, the head, or somewhere else?',
    what: 'Could you please tell me a little more? For example, fever, pain, cough, or something else?',
    advice: 'Your doctor will be the right person to advise you on that. I can help you reach the right department.',
    emergency: 'This may be an emergency. Please go to the emergency ward right away. Hospital staff have been informed.',
    whatWrong: 'Could you please tell me which detail is not correct?',
    menu: 'That is all right. Which of these is closest to your problem? Fever, stomach pain, headache, joint pain, ear nose or throat, eye, skin rash, or a period problem. You may say it, or tap an option below.',
    human: 'Certainly. I am transferring your call to a human, a member of the hospital staff. They will speak with you shortly.',
    unsure: "Thank you. Your problem isn't clear to me yet, so I won't guess. I am transferring your call to a human. A member of the hospital staff will speak with you shortly.",
    whatShort: 'Could you please tell me what is troubling you?',
    offtopic: "I'm sorry, I can only help with hospital registration and your token.",
    chat: { greet: 'Hello, and welcome.', how: "I'm well, thank you for asking.", thanks: "You're most welcome.", who: 'I am Seva from Bina Line. I help you reach the right doctor and get your token.', bye: 'Thank you. Please take care.' },
    nameEcho: (n) => `Thank you, ${n}. If I got your name wrong, just say no.`, nameAgain: 'Sorry about that. Could you please say your name once more, slowly?', nameStaff: 'No problem, the staff will correct your name.',
    help: "I'm sorry, I couldn't understand that. I am transferring your call to a human. A member of the hospital staff will speak with you shortly.",
    handoff: "I'm sorry, I don't have a reliable answer to that, and I won't guess. I am transferring your call to a human. A member of the hospital staff will speak with you shortly.",
    readback: (f) => `${f.name}, ${f.age} years old, with ${f.symptomsEn} for ${f.duration}. Is this information correct?`,
    token: (t) => `Your token number is ${t.token}, for ${t.dept}. Please come at about ${t.timeEn}. Kindly check your name on the screen. If it is wrong, you can change it.`,
  },
  hinglish: {
    greet: 'Namaste, main Seva hoon, Bina Line se, aapki help ke liye. Aapki voice ko text mein convert karne ke liye Google ki service istemal hoti hai, aur yeh sirf registration ke liye hai. Agar aap kisi human se baat karna chahte hain, to staff boliye. Please bataiye, aapko kya problem hai? Aap apni language mein bol sakte hain.',
    noise: 'Sorry, aapki awaaz clear nahi aayi. Please phone ko muh ke paas rakhkar ek baar phir boliye.',
    name: 'Please apna naam bataiye.', childName: 'Please bachche ka naam bataiye.',
    age: 'Please apni age bataiye.', childAge: 'Please bachche ki age bataiye.',
    duration: 'Yeh problem aapko kab se hai?',
    where: 'Please bataiye, pain kahan ho raha hai? Stomach mein, head mein, ya kahin aur?',
    what: 'Please thoda aur bataiye, aapko kya problem hai? Jaise fever, pain, cough, ya kuch aur?',
    advice: 'Iske baare mein aapko doctor batayenge. Main aapko sahi department tak pahunchane mein help karti hoon.',
    emergency: 'Yeh emergency ho sakti hai. Please turant emergency ward jaiye. Hospital staff ko inform kar diya gaya hai.',
    whatWrong: 'Please bataiye, kaunsi information sahi nahi hai?',
    menu: 'Koi baat nahi. Please bataiye, inmein se kaunsi problem hai? Fever, pet dard, sar dard, joint pain, kaan naak gala, aankh, skin, ya periods. Aap bol sakte hain, ya neeche option tap kar sakte hain.',
    human: 'Ji zaroor. Main aapki call ek human, yaani hospital staff, ko transfer kar rahi hoon. Woh jald hi aapse baat karenge.',
    unsure: 'Ji, aapki problem abhi clear nahi hai, isliye main guess nahi karungi. Main aapki call ek human ko transfer kar rahi hoon. Hospital staff jald hi aapse baat karenge.',
    whatShort: 'Please bataiye, aapko kya problem hai?',
    offtopic: 'Sorry, main sirf hospital registration aur token mein aapki help kar sakti hoon.',
    chat: { greet: 'Hello ji, aapka welcome hai.', how: 'Main theek hoon, poochhne ke liye thank you.', thanks: 'Aapka bahut welcome hai, ji.', who: 'Main Seva hoon, Bina Line se. Main aapko sahi doctor tak pahunchane aur token dene mein help karti hoon.', bye: 'Thank you. Please apna dhyaan rakhiye.' },
    nameEcho: (n) => `${n} ji, thank you. Agar naam galat hai, to nahi boliye.`, nameAgain: 'Sorry. Please apna naam ek baar phir, dheere se boliye.', nameStaff: 'Koi baat nahi, staff aapka naam correct kar denge.',
    help: 'Sorry, main aapki baat theek se samajh nahi paayi. Main aapki call ek human ko transfer kar rahi hoon. Hospital staff jald hi aapse baat karenge.',
    handoff: 'Sorry, iska sahi answer mere paas nahi hai, aur main guess nahi karungi. Main aapki call ek human ko transfer kar rahi hoon. Hospital staff jald hi aapse baat karenge.',
    readback: (f) => `${f.name} ji, aapki age ${f.age} years hai, aur aapko ${durSe(f.duration)} ${f.symptomsMix} hai. Kya aapki information sahi hai?`,
    token: (t) => `Aapka token number ${t.token} hai, ${t.dept} department mein. Please around ${t.timeHi} aaiye. Please screen par apna naam check kar lijiye. Galat ho to aap change kar sakte hain.`,
  },
};

const label = (keys, i) => keys.map((k) => SYMPTOMS.find((s) => s[0] === k)[i]).join(' aur ').replace(/ aur /g, i === 4 ? ' and ' : ' aur ');

// lang picked from the tab is locked; without it the reply language follows how the patient speaks
export function newSession(lang) {
  return { stage: 'intake', lang: lang || 'hi', lock: !!lang, f: { name: null, age: null, symptoms: [], duration: null, child: false }, fails: 0, history: [] };
}

// What Seva was asking before the small talk, so the conversation picks up where it left off
const QUESTION_HOSPITAL = /opd|hospital|doctor|token|ward|lab|x-?ray|fee|ayushman|card|dawai|medicine/;
function repromptFor(s) {
  const L = SAY[s.lang];
  if (s.stage === 'confirm') return L.readback(summary(s.f));
  if (s.stage === 'correct') return L.whatWrong;
  if (s.stage === 'intake' && !s.f.symptoms.length) return L.whatShort;
  return ask(s, nextMissing(s.f)).say;
}

function nextMissing(f) {
  if (!f.symptoms.length) return 'what';
  if (!f.name) return 'name';
  if (f.age == null) return 'age';
  if (!f.duration) return 'duration';
  return 'confirm';
}

export function department(f) {
  if ((f.age != null && f.age < 14)) return 'Paediatrics';
  const s = SYMPTOMS.find((x) => x[0] === f.symptoms[0]);
  return s ? s[2] : 'General Medicine';
}

export function summary(f) {
  return { ...f, symptomsHi: label(f.symptoms, 3), symptomsEn: label(f.symptoms, 4), symptomsMix: label(f.symptoms, 4).replace(/ and /g, ' aur '), dept: department(f) };
}

function ask(s, key) {
  const L = SAY[s.lang];
  const prompt = { what: L.what, name: s.f.child ? L.childName : L.name, age: s.f.child ? L.childAge : L.age, duration: L.duration }[key];
  if (key === 'confirm') return { ...s, stage: 'confirm', say: L.readback(summary(s.f)) };
  return { ...s, stage: key === 'what' ? 'intake' : `ask_${key}`, say: prompt };
}

// Before handing over, a patient who can't describe the problem gets a short list to pick from (spoken + tap chips).
export const CHOICES = {
  hi: ['Bukhaar', 'Pet dard', 'Sar dard', 'Haddi ya jod mein dard', 'Kaan, naak ya gala', 'Aankh', 'Khujli ya daane', 'Mahwari ki takleef'],
  en: ['Fever', 'Stomach pain', 'Headache', 'Joint pain', 'Ear, nose or throat', 'Eye problem', 'Skin rash', 'Period problem'],
};
CHOICES.hinglish = CHOICES.hi;

function fail(s, msg) {
  const fails = s.fails + 1;
  if (fails >= 2 && s.stage === 'intake' && !s.f.symptoms.length && !s.menu) return { ...s, fails: 1, menu: true, say: SAY[s.lang].menu, choices: CHOICES[s.lang] };
  if (fails >= 2) return { ...s, fails, stage: 'help', say: SAY[s.lang].help, event: 'needs_help' };
  return { ...s, fails, say: msg };
}

// Fill only empty fields (never overwrite what the patient already said); returns true if anything new arrived
function absorb(s, x) {
  const got = (x.name && !s.f.name) || (x.age != null && s.f.age == null) || (x.duration && !s.f.duration) || (x.symptoms.length && !s.f.symptoms.length);
  if (x.name && !s.f.name) s.f.name = x.name;
  if (x.age != null && s.f.age == null) s.f.age = x.age;
  if (x.duration && !s.f.duration) s.f.duration = x.duration;
  for (const k of x.symptoms) if (!s.f.symptoms.includes(k)) s.f.symptoms.push(k);
  s.f.child = s.f.child || x.child;
  return !!got;
}

// One conversational turn. Returns new session with .say (what Bina Line speaks) and optional .event
export function turn(prev, text, parsed = null) {
  const s = { ...prev, say: null, event: null, choices: null, nameJust: false, f: { ...prev.f, symptoms: [...prev.f.symptoms] } };
  if (['done', 'emergency', 'help'].includes(s.stage)) return s;
  const asking = s.stage.startsWith('ask_') ? s.stage.slice(4) : null;
  const x = parsed || extract(text, asking);
  const c = clean(text);
  if (!s.lock && s.stage === 'intake' && !s.f.symptoms.length) s.lang = x.language;

  if (x.emergency) return { ...s, stage: 'emergency', say: SAY[s.lang].emergency, event: 'emergency', f: { ...s.f, symptoms: s.f.symptoms.length ? s.f.symptoms : [], raw: text } };

  if (!c) return fail(s, SAY[s.lang].noise);
  if (HUMAN.test(c)) return { ...s, stage: 'help', say: SAY[s.lang].human, event: 'asked_human' };
  if (!x.symptoms.length && !x.emergency) {
    const kind = Object.keys(SMALL).find((k) => SMALL[k].test(c));
    const off = !kind && OFFTOPIC.test(c) && !QUESTION_HOSPITAL.test(c);
    if (kind || off) {
      const L = SAY[s.lang], reprompt = repromptFor(s);
      const reply = off ? L.offtopic : L.chat[kind];
      return { ...s, say: `${reply} ${reprompt}`, chat: reply, reprompt, event: off ? 'offtopic' : 'chat', chatKind: kind || 'offtopic' }; // no failed try
    }
  }
  // Name correction by voice only: right after Seva repeats the name, "nahi" means the name was misheard.
  // Two re-tries at most, then keep the last name and let staff fix it (never loops).
  if (prev.nameJust && NO.test(c) && !DONT_KNOW.test(c) && x.age == null && !x.duration && !x.symptoms.length && wordCount(c) <= 6) {
    const L = SAY[s.lang], tries = (s.nameTries || 0) + 1;
    if (x.name) return { ...ask({ ...s, nameTries: tries, f: { ...s.f, name: x.name } }, nextMissing({ ...s.f, name: x.name })), say: `${L.nameEcho(x.name)} ${ask({ ...s, f: { ...s.f, name: x.name } }, nextMissing({ ...s.f, name: x.name })).say}`, nameJust: tries < 2 };
    if (tries > 2) { const nx = ask({ ...s, f: { ...s.f, nameUnsure: true } }, nextMissing(s.f)); return { ...nx, say: `${L.nameStaff} ${nx.say}` }; }
    return { ...s, nameTries: tries, prevName: s.f.name, stage: 'ask_name', f: { ...s.f, name: null }, say: L.nameAgain };
  }
  if (x.symptoms.length && UNSURE.test(c)) return { ...s, stage: 'help', say: SAY[s.lang].unsure, event: 'unsure' };
  // Complaint changed: one correction is fine; a second change means the patient is unsure -> human
  const changes = x.symptoms.length && s.f.symptoms.length && x.symptoms.some((k) => !s.f.symptoms.includes(k)) && (s.stage === 'correct' || s.stage === 'confirm' || SWITCH.test(c) || NO.test(c));
  if (changes) {
    if (s.switches) return { ...s, stage: 'help', say: SAY[s.lang].unsure, event: 'unsure' };
    s.switches = 1;
    if (s.stage !== 'correct' && s.stage !== 'confirm') { s.f.symptoms = [...x.symptoms]; return ask(s, nextMissing(s.f)); }
  }

  // Questions about the hospital: answer only from the knowledge base, word for word. Not found -> hand off, never guess.
  if (QUESTION.test(toRoman(text).toLowerCase().trim()) && wordCount(c) >= 3 && !s.stage.startsWith('ask_')) {
    const hit = retrieve(c);
    if (hit && s.stage === 'intake') absorb(s, x); // "do din se bukhar hai, test kahan hota hai?" keeps the symptom
    if (hit) { const nx = ask(s, nextMissing(s.f)); return { ...nx, say: `${hit[s.lang]} ${nx.say}`, event: 'faq', faq: hit.id }; }
    if (!(x.ruleSymptoms ?? x.symptoms).length && !x.advice) return { ...s, stage: 'help', say: SAY[s.lang].handoff, event: 'handoff' }; // LLM-only symptoms don't count: no guessing
  }
  if (x.advice && s.stage === 'intake') absorb(s, x);
  if (x.advice) return { ...s, say: `${SAY[s.lang].advice} ${ask(s, nextMissing(s.f)).say}` };

  if (s.stage === 'confirm') {
    if (NO.test(c) && !x.name && x.age == null && !x.duration && !x.symptoms.length) return { ...s, stage: 'correct', say: SAY[s.lang].whatWrong };
    if (YES.test(c)) return { ...s, stage: 'done', fails: 0, event: 'register' };
    // "nahi, umar 45 hai" in one breath: fall through to correction
    s.stage = 'correct';
  }

  if (s.stage === 'correct') {
    // "sahi hai" after "Kya galat hai?": the patient confirms after all
    if (YES.test(c) && !NO.test(c) && !x.name && x.age == null && !x.duration && !x.symptoms.length) return { ...s, stage: 'done', fails: 0, event: 'register' };
    // update only the fields the patient mentions
    const before = JSON.stringify(s.f);
    if (x.name) s.f.name = x.name;
    if (x.age != null) s.f.age = x.age;
    if (x.duration) s.f.duration = x.duration;
    if (x.symptoms.length) s.f.symptoms = x.symptoms;
    if (!x.name && x.age == null && /naam|name/.test(c)) { const n = c.replace(/.*(naam|name)\s*(hai|is)?\s*/, '').replace(/\b(hai|ji)\b/g, '').trim(); if (n) s.f.name = nameSpell(n); }
    if (JSON.stringify(s.f) === before) return fail({ ...s, stage: 'correct' }, SAY[s.lang].whatWrong);
    return { ...ask(s, 'confirm'), fails: 0 };
  }

  // "pata nahi" / "don't know" is an answer, not noise: offer the list straight away
  if (s.stage === 'intake' && !s.f.symptoms.length && !x.symptoms.length && !s.menu && DONT_KNOW.test(c)) return { ...s, menu: true, say: SAY[s.lang].menu, choices: CHOICES[s.lang] };
  // intake / ask_* stages: noise check only where a full sentence is expected
  if (s.stage === 'intake' && wordCount(c) < 3 && !x.symptoms.length) return fail(s, SAY[s.lang].noise);

  const hadName = !!s.f.name;
  const got = absorb(s, x);

  if (!got) {
    if (s.stage === 'intake') return fail(s, x.confidence >= 0.4 ? SAY[s.lang].where : SAY[s.lang].what);
    return fail(s, `${SAY[s.lang].noise}`);
  }
  const nx = ask({ ...s, fails: 0 }, nextMissing(s.f));
  if (!hadName && s.f.name && nx.stage !== 'confirm') {
    if ((s.nameTries || 0) >= 2) return { ...nx, nameJust: false, say: `${SAY[s.lang].nameStaff} ${nx.say}`, f: { ...nx.f, nameUnsure: true } }; // second re-try: keep it, staff will check
    return { ...nx, say: `${SAY[s.lang].nameEcho(s.f.name)} ${nx.say}`, nameJust: true };
  }
  return nx;
}

// ---- LLM (Ollama) ----
export const SYMPTOM_KEYS = SYMPTOMS.map((s) => s[0]);
export function llmPrompt(text, asking) {
  return `You are the intake clerk at an Indian government hospital OPD. Extract details from what the patient said. They may speak Hindi, English or Hinglish (both mixed in one sentence), possibly misspelt.
Patient said: "${text}"
${asking ? `We had just asked for their ${asking}.` : ''}
Reply ONLY with JSON: {"name": string|null, "age": number|null, "symptoms": [ONLY the 1 or 2 keys the patient clearly described, from ${JSON.stringify(SYMPTOM_KEYS)}; [] if none or unsure. Do NOT copy the list.], "duration": string|null (as the patient said it, e.g. "do din"), "language": "hi"|"en"|"hinglish" (hinglish = Hindi and English mixed, e.g. "mujhe fever hai since Monday"), "emergency": boolean (chest pain, breathing trouble, fainting, stroke signs, heavy bleeding, pregnancy with pain or bleeding), "confidence": number 0-1}
Never diagnose. Use null when not said.`;
}

// Rules always run; the LLM only fills gaps. It may raise an emergency, never clear one.
export function mergeLLM(local, llm) {
  if (!llm || typeof llm !== 'object') return local;
  const m = { ...local, symptoms: [...local.symptoms], ruleSymptoms: local.symptoms };
  if (!m.name && typeof llm.name === 'string' && /^[\p{L} .]{2,40}$/u.test(llm.name)) m.name = llm.name.trim();
  const age = Number(llm.age);
  if (m.age == null && Number.isInteger(age) && age > 0 && age < 120) m.age = age;
  if (!m.duration && typeof llm.duration === 'string' && llm.duration.trim()) m.duration = llm.duration.trim().slice(0, 40);
  // Symptoms come from rules only: in testing Qwen2.5 1.5B invented symptoms (e.g. "fever" for a sentence with none), which would mis-route patients.
  if (llm.emergency === true) m.emergency = true;
  if (m.symptoms.length && m.confidence < 0.6) m.confidence = 0.8;
  if (m.age != null && m.age < 14) m.child = true;
  return m;
}

// ---- OPD slot: 8 AM-2 PM, Mon-Sat (same as the knowledge base). Overflow goes to the next OPD morning. ----
export const OPD = { open: 8, close: 14, minPerPatient: 6 };
const isOpenDay = (d) => d.getDay() !== 0; // Sunday closed
function nextOpening(d) {
  const n = new Date(d);
  if (n.getHours() >= OPD.close || !isOpenDay(n)) n.setDate(n.getDate() + 1);
  while (!isOpenDay(n)) n.setDate(n.getDate() + 1);
  if (n.toDateString() !== d.toDateString() || n.getHours() < OPD.open) n.setHours(OPD.open, 0, 0, 0);
  return n;
}
export function opdSlot(now, ahead) {
  let t = nextOpening(new Date(now));
  let mins = ahead * OPD.minPerPatient;
  for (;;) {
    const left = (OPD.close * 60) - (t.getHours() * 60 + t.getMinutes());
    if (mins < left) return new Date(t.getTime() + mins * 60000);
    mins -= left;
    const nx = new Date(t); nx.setHours(OPD.close, 0, 0, 0); t = nextOpening(nx);
  }
}
const DAYS = { hi: ['Ravivar', 'Somvar', 'Mangalvar', 'Budhvar', 'Guruvar', 'Shukravar', 'Shanivar'], en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] };
export function fmtSlot(ms, now, lang) {
  const d = new Date(ms), n = new Date(now);
  const h = d.getHours() % 12 || 12, m = String(d.getMinutes()).padStart(2, '0');
  const days = Math.round((new Date(d.toDateString()) - new Date(n.toDateString())) / 864e5);
  if (lang === 'en') return `${h}:${m} ${d.getHours() < 12 ? 'AM' : 'PM'}${days === 1 ? ' tomorrow' : days > 1 ? ` on ${DAYS.en[d.getDay()]}` : ''}`;
  return `${days === 1 ? 'kal ' : days > 1 ? `${DAYS.hi[d.getDay()]} ko ` : ''}${h}:${m} baje`;
}

// Outbreak early warning: compare today's complaints with this OPD's usual daily count.
// shortcut: USUAL is sample data; a real hospital would compute it from its own last 4 weeks of intake.
export const USUAL = { fever: 4, stomach: 3, cough: 3, skin: 1, eye: 1 };
export function outbreak(patients, now = Date.now()) {
  const day = new Date(now).toDateString(), count = {};
  for (const p of patients) {
    if (new Date(p.at).toDateString() !== day) continue;
    for (const k of new Set(extract(p.symptoms || '').symptoms)) count[k] = (count[k] || 0) + 1;
  }
  return Object.entries(USUAL)
    .filter(([k, u]) => (count[k] || 0) >= Math.max(5, 2 * u)) // at least double the usual, and not a tiny number
    .map(([k, u]) => ({ key: k, label: SYMPTOMS.find((x) => x[0] === k)[4], count: count[k], usual: u, times: Math.round((count[k] / u) * 10) / 10 }));
}

