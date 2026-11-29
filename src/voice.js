// Hindi voices read Roman letters with English pronunciation ("Aapka" sounds foreign).
// Bina Line's own lines are a fixed vocabulary, so we swap each Hindi word for its Devanagari spelling before speaking.
// English words (token, OPD, General Medicine) and patient names stay in Roman; Hindi voices read those naturally.
// shortcut: word list covers Bina Line's own prompts + knowledge base; a new Hindi word in a prompt must be added here.

const D = {
  namaste: 'नमस्ते', main: 'मैं', bina: 'बिना', line: 'लाइन', hoon: 'हूँ', aapko: 'आपको', kya: 'क्या', takleef: 'तकलीफ़', hai: 'है', hain: 'हैं',
  apni: 'अपनी', bhasha: 'भाषा', mein: 'में', boliye: 'बोलिए', maaf: 'माफ़', kijiye: 'कीजिए', theek: 'ठीक', se: 'से', sunai: 'सुनाई', nahi: 'नहीं',
  diya: 'दिया', muh: 'मुँह', ke: 'के', paas: 'पास', rakh: 'रख', kar: 'कर', ek: 'एक', baar: 'बार', aur: 'और', aapka: 'आपका', naam: 'नाम',
  bachche: 'बच्चे', ka: 'का', ki: 'की', aapki: 'आपकी', umar: 'उमर', kitni: 'कितनी', kab: 'कब', dard: 'दर्द', kahan: 'कहाँ', pet: 'पेट',
  sar: 'सर', ya: 'या', kahin: 'कहीं', thoda: 'थोड़ा', bataiye: 'बताइए', bukhaar: 'बुख़ार', khaansi: 'खाँसी', kuch: 'कुछ', yeh: 'यह',
  batayenge: 'बताएँगे', sirf: 'सिर्फ़', sahi: 'सही', jagah: 'जगह', bhejti: 'भेजती', ho: 'हो', sakti: 'सकती', turant: 'तुरंत', jaiye: 'जाइए',
  ko: 'को', bata: 'बता', gaya: 'गया', galat: 'ग़लत', samajh: 'समझ', paayi: 'पाई', insaan: 'इंसान', rahi: 'रही', aapse: 'आपसे',
  baat: 'बात', karenge: 'करेंगे', iska: 'इसका', jawab: 'जवाब', mere: 'मेरे', andaaza: 'अंदाज़ा', lagaungi: 'लगाऊँगी', karungi: 'करूँगी',
  ji: 'जी', saal: 'साल', lagbhag: 'लगभग', aayiye: 'आइए', aaiye: 'आइए', subah: 'सुबह', baje: 'बजे', dopahar: 'दोपहर', tak: 'तक',
  khula: 'खुला', rehta: 'रहता', somvar: 'सोमवार', mangalvar: 'मंगलवार', budhvar: 'बुधवार', guruvar: 'गुरुवार', shukravar: 'शुक्रवार',
  shanivar: 'शनिवार', ravivar: 'रविवार', band: 'बंद', ghante: 'घंटे', parchi: 'पर्ची', fees: 'फ़ीस', rupaye: 'रुपये', waalon: 'वालों',
  liye: 'लिए', muft: 'मुफ़्त', haan: 'हाँ', yahan: 'यहाँ', chalta: 'चलता', saath: 'साथ', laaiye: 'लाइए', koi: 'कोई', bhi: 'भी',
  pehchaan: 'पहचान', patra: 'पत्र', purani: 'पुरानी', dawai: 'दवाई', par: 'पर', khoon: 'ख़ून', jaanch: 'जाँच', pehli: 'पहली',
  manzil: 'मंज़िल', kamra: 'कमरा', lete: 'लेते', hote: 'होते', bilkul: 'बिल्कुल', saamne: 'सामने', peene: 'पीने', paani: 'पानी',
  shauchalay: 'शौचालय', har: 'हर', seedhiyon: 'सीढ़ियों', kal: 'कल', din: 'दिन', hafte: 'हफ़्ते', hafta: 'हफ़्ता', mahine: 'महीने',
  do: 'दो', teen: 'तीन', chaar: 'चार', char: 'चार', paanch: 'पाँच', chhe: 'छह', saat: 'सात', aath: 'आठ', nau: 'नौ', das: 'दस',
  zukaam: 'ज़ुकाम', kamzori: 'कमज़ोरी', ghutne: 'घुटने', kamar: 'कमर', haddi: 'हड्डी', jod: 'जोड़', girne: 'गिरने', chot: 'चोट',
  kaan: 'कान', gale: 'गले', naak: 'नाक', khujli: 'खुजली', daane: 'दाने', aankh: 'आँख', mahwari: 'माहवारी', wapas: 'वापस',
  sun: 'सुन', rahe: 'रहे', raha: 'रहा', number: 'नंबर', ward: 'वार्ड', dobara: 'दोबारा', suniye: 'सुनिए',
  // Hinglish fillers
  aapke: 'आपके', badalne: 'बदलने', karne: 'करने', hoti: 'होती', kisi: 'किसी', istemal: 'इस्तेमाल', hogi: 'होगी', hum: 'हम', karte: 'करते', chahte: 'चाहते', karna: 'करना', agar: 'अगर', dheere: 'धीरे', denge: 'देंगे',
  // polite register
  sahayata: 'सहायता', kripya: 'कृपया', aap: 'आप', kshama: 'क्षमा', awaaz: 'आवाज़', di: 'दी', rakhkar: 'रखकर', phir: 'फिर', jaise: 'जैसे',
  iske: 'इसके', baare: 'बारे', vibhag: 'विभाग', pahunchane: 'पहुँचाने', karti: 'करती', soochna: 'सूचना', de: 'दे', gayi: 'गई', jaankari: 'जानकारी',
  inmein: 'इनमें', diye: 'दिए', gaye: 'गए', vikalp: 'विकल्प', daba: 'दबा', yaani: 'यानी', ve: 'वे', jald: 'जल्द', hi: 'ही', abhi: 'अभी',
  spasht: 'स्पष्ट', keval: 'केवल', dene: 'देने', dhyaan: 'ध्यान', uttar: 'उत्तर', use: 'उसे', aayi: 'आई', woh: 'वह', bahut: 'बहुत', swagat: 'स्वागत', poochhne: 'पूछने', shukriya: 'शुक्रिया', khayal: 'ख़याल', rakhiye: 'रखिए', deti: 'देती', madad: 'मदद', dhanyavaad: 'धन्यवाद', screen: 'स्क्रीन', to: 'तो', apna: 'अपना', dekh: 'देख', lijiye: 'लीजिए', badal: 'बदल', sakte: 'सकते', saaf: 'साफ़', isliye: 'इसलिए', guess: 'गेस', zaroor: 'ज़रूर', gala: 'गला', kaunsi: 'कौन सी', inme: 'इनमें', dijiye: 'दीजिए', dabaiye: 'दबाइए', neeche: 'नीचे', bol: 'बोल', seva: 'सेवा', tabiyat: 'तबीयत', kharab: 'ख़राब',
};

// Hindi voices read digits in English ("forty-seven"); Hindi numbers 0-99 are irregular, so they're listed.
const N = 'शून्य एक दो तीन चार पाँच छह सात आठ नौ दस ग्यारह बारह तेरह चौदह पंद्रह सोलह सत्रह अठारह उन्नीस बीस इक्कीस बाईस तेईस चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस उनतीस तीस इकतीस बत्तीस तैंतीस चौंतीस पैंतीस छत्तीस सैंतीस अड़तीस उनतालीस चालीस इकतालीस बयालीस तैंतालीस चवालीस पैंतालीस छियालीस सैंतालीस अड़तालीस उनचास पचास इक्यावन बावन तिरेपन चौवन पचपन छप्पन सत्तावन अट्ठावन उनसठ साठ इकसठ बासठ तिरेसठ चौंसठ पैंसठ छियासठ सड़सठ अड़सठ उनहत्तर सत्तर इकहत्तर बहत्तर तिहत्तर चौहत्तर पचहत्तर छिहत्तर सतहत्तर अठहत्तर उनासी अस्सी इक्यासी बयासी तिरासी चौरासी पचासी छियासी सत्तासी अट्ठासी नवासी नब्बे इक्यानवे बानवे तिरानवे चौरानवे पचानवे छियानवे सत्तानवे अट्ठानवे निन्यानवे'.split(' ');
export function hiNum(n) {
  n = +n;
  if (n < 100) return N[n];
  if (n < 1000) return `${N[Math.floor(n / 100)]} सौ${n % 100 ? ' ' + N[n % 100] : ''}`;
  return String(n); // shortcut: tokens and ages stay under 1000; larger numbers read as digits
}

// Patient names come in English letters ("Shrey Srivastava"); a Hindi voice reads those letter by letter.
// Common names are listed; anything else is spelt into Devanagari by sound.
const NAME_D = {
  shrey: 'श्रेय', shri: 'श्री', srivastava: 'श्रीवास्तव', sharma: 'शर्मा', verma: 'वर्मा', gupta: 'गुप्ता', yadav: 'यादव', tiwari: 'तिवारी',
  mishra: 'मिश्रा', pandey: 'पांडेय', chaudhary: 'चौधरी', singh: 'सिंह', kumar: 'कुमार', kumari: 'कुमारी', devi: 'देवी', jaiswal: 'जायसवाल',
  agarwal: 'अग्रवाल', tripathi: 'त्रिपाठी', dwivedi: 'द्विवेदी', upadhyay: 'उपाध्याय', mohammad: 'मोहम्मद', irfan: 'इरफ़ान', khan: 'ख़ान',
  sunita: 'सुनीता', anita: 'अनीता', geeta: 'गीता', gita: 'गीता', lakshmi: 'लक्ष्मी', priya: 'प्रिया', pooja: 'पूजा', rekha: 'रेखा',
  deepak: 'दीपक', rajesh: 'राजेश', ramesh: 'रमेश', suresh: 'सुरेश', mahesh: 'महेश', dinesh: 'दिनेश', surendra: 'सुरेंद्र', anil: 'अनिल',
  amit: 'अमित', rahul: 'राहुल', neeraj: 'नीरज', arti: 'आरती', aarti: 'आरती', ravi: 'रवि', vijay: 'विजय', sanjay: 'संजय', anjali: 'अंजलि',
};
const CONS_D = [['chh', 'छ'], ['shr', 'श्र'], ['kh', 'ख'], ['gh', 'घ'], ['ch', 'च'], ['jh', 'झ'], ['th', 'थ'], ['dh', 'ध'], ['ph', 'फ'], ['bh', 'भ'], ['sh', 'श'],
  ['k', 'क'], ['g', 'ग'], ['j', 'ज'], ['t', 'त'], ['d', 'द'], ['n', 'न'], ['p', 'प'], ['b', 'ब'], ['m', 'म'], ['y', 'य'], ['r', 'र'], ['l', 'ल'],
  ['v', 'व'], ['w', 'व'], ['s', 'स'], ['h', 'ह'], ['f', 'फ़'], ['z', 'ज़'], ['q', 'क़'], ['c', 'क'], ['x', 'क्स']];
const VOW_D = [['aa', 'आ', 'ा'], ['ai', 'ऐ', 'ै'], ['au', 'औ', 'ौ'], ['ee', 'ई', 'ी'], ['ii', 'ई', 'ी'], ['oo', 'ऊ', 'ू'], ['a', 'अ', ''], ['i', 'इ', 'ि'],
  ['u', 'उ', 'ु'], ['e', 'ए', 'े'], ['o', 'ओ', 'ो']];
export function nameToDeva(word) {
  const w = word.toLowerCase();
  if (NAME_D[w]) return NAME_D[w];
  let out = '', i = 0, afterCons = false;
  while (i < w.length) {
    const v = VOW_D.find(([r]) => w.startsWith(r, i));
    if (v) {
      const last = i + v[0].length === w.length;
      out += afterCons ? (v[0] === 'a' && last ? 'ा' : v[2]) : v[1]; // names ending in "a" are usually long: Sunita, Rekha
      i += v[0].length; afterCons = false; continue;
    }
    const c = CONS_D.find(([r]) => w.startsWith(r, i));
    if (!c) { i++; continue; }
    const next = w[i + c[0].length];
    if (c[0] === 'n' && !afterCons && next && !VOW_D.some(([r]) => r[0] === next)) { out += 'ं'; i++; continue; } // nasal before a consonant: Pankaj -> पंकज
    if (afterCons) out += '्'; // consonant cluster
    out += c[1]; i += c[0].length; afterCons = true;
  }
  return out;
}
// English words Seva says in Hindi/Hinglish. Any English letters sent to the Hindi voice make it switch language
// mid-sentence, which leaks out as a stray "n" sound ("aapko n kya problem"), so every word is sent in Devanagari.
const EN_D = {
  aadhaar: 'आधार', ayushman: 'आयुष्मान', doctor: 'डॉक्टर', emergency: 'इमरजेंसी', eye: 'आई', general: 'जनरल', gynaecology: 'गाइनकॉलजी',
  hospital: 'हॉस्पिटल', medicine: 'मेडिसिन', orthopaedics: 'ऑर्थोपेडिक्स', paediatrics: 'पीडियाट्रिक्स', skin: 'स्किन', staff: 'स्टाफ़',
  afternoon: 'आफ़्टरनून', age: 'एज', answer: 'आंसर', call: 'कॉल', card: 'कार्ड', change: 'चेंज', check: 'चेक', clear: 'क्लियर', cough: 'कफ़',
  counter: 'काउंटर', ear: 'ईयर', feeling: 'फ़ीलिंग', fever: 'फ़ीवर', first: 'फ़र्स्ट', floor: 'फ़्लोर', free: 'फ़्री', gate: 'गेट', ground: 'ग्राउंड',
  head: 'हेड', headache: 'हेडेक', help: 'हेल्प', holders: 'होल्डर्स', hours: 'आवर्स', human: 'ह्यूमन', inform: 'इन्फ़ॉर्म', itching: 'इचिंग',
  joint: 'जॉइंट', knee: 'नी', lab: 'लैब', language: 'लैंग्वेज', morning: 'मॉर्निंग', open: 'ओपन', pain: 'पेन', period: 'पीरियड', periods: 'पीरियड्स',
  problem: 'प्रॉब्लम', rash: 'रैश', ray: 'रे', registration: 'रजिस्ट्रेशन', reports: 'रिपोर्ट्स', room: 'रूम', rupees: 'रुपीज़', stairs: 'स्टेयर्स',
  stomach: 'स्टमक', tap: 'टैप', test: 'टेस्ट', thank: 'थैंक', toilet: 'टॉयलेट', token: 'टोकन', transfer: 'ट्रांसफ़र', ultrasound: 'अल्ट्रासाउंड',
  unwell: 'अनवेल', water: 'वॉटर', years: 'ईयर्स', you: 'यू', welcome: 'वेलकम', sorry: 'सॉरी', guess: 'गेस', screen: 'स्क्रीन', around: 'अराउंड',
  hello: 'हेलो', text: 'टेक्स्ट', google: 'गूगल', convert: 'कन्वर्ट', service: 'सर्विस', record: 'रिकॉर्ड', voice: 'वॉइस', correct: 'करेक्ट', please: 'प्लीज़', department: 'डिपार्टमेंट', information: 'इन्फ़ॉर्मेशन', option: 'ऑप्शन', monday: 'मंडे', saturday: 'सैटरडे',
  sunday: 'संडे', blood: 'ब्लड', drinking: 'ड्रिंकिंग', x: 'एक्स', line: 'लाइन', needs: 'नीड्स', number: 'नंबर', ward: 'वार्ड', sample: 'सैंपल', phone: 'फ़ोन', main: 'मेन',
};
const LETTER_D = { A: 'ए', B: 'बी', C: 'सी', D: 'डी', E: 'ई', F: 'एफ़', G: 'जी', H: 'एच', I: 'आई', J: 'जे', K: 'के', L: 'एल', M: 'एम', N: 'एन', O: 'ओ', P: 'पी', Q: 'क्यू', R: 'आर', S: 'एस', T: 'टी', U: 'यू', V: 'वी', W: 'डब्ल्यू', X: 'एक्स', Y: 'वाई', Z: 'ज़ेड' };
const devaWord = (w) => D[w.toLowerCase()] || EN_D[w.toLowerCase()]
  || (/^[A-Z]{2,4}$/.test(w) || w === 'X' ? [...w].map((c) => LETTER_D[c]).join('') : nameToDeva(w)); // OPD, ENT, ID, X-ray; else spell by sound

export function toSpeech(text, lang) {
  if (lang === 'en') return text.replace(/\bnamaste\b/gi, 'Namastay'); // English voice drops a final "e": "Namaste" came out as "namast"
  return toDeva(text
    .replace(/\b(\d{1,2}):(\d{2})( baje)?/g, (_, h, m) => (+m ? `${hiNum(h)} बजकर ${hiNum(m)} मिनट` : `${hiNum(h)} बजे`))
    .replace(/\d+/g, hiNum));
}

const toDeva = (text) => text.replace(/\bmain gate\b/gi, 'मेन गेट').replace(/[A-Za-z]+/g, devaWord);
// What the Hindi tab shows: the same Hindi script the voice gets, but numbers stay as digits and sentences end with "।"
export const toHindiScript = (text) => toDeva(text).replace(/\.(\s|$)/g, '।$1');

// Prefer the most natural installed voice: network/neural voices first, then any voice for the language.
export function pickVoice(voices, lang) {
  const want = lang === 'en' ? 'en-IN' : 'hi-IN';
  const mine = voices.filter((v) => v.lang.replace('_', '-') === want);
  return mine.find((v) => /natural|neural|online|google|swara|madhur|neerja|prabhat/i.test(v.name)) || mine[0] || null;
}

// Short sentences with a pause between them sound more like a person and avoid Chrome cutting off long utterances.
export const sentences = (text) => text.split(/(?<=[.?!।])\s+/).filter(Boolean);

// Echo guard: the mic can pick up the end of Seva's own sentence from the speakers.
// If most of what was heard (3+ words) is words Seva just said, it is her echo, not the patient.
const words = (t) => (t || '').toLowerCase().replace(/\u093c/g, '').replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean);
export function isEcho(heard, said, lang) {
  const h = words(heard);
  if (h.length < 3 || !said) return false;
  const s = new Set([...words(said), ...words(toSpeech(said, lang))]);
  return h.filter((w) => s.has(w)).length / h.length >= 0.75;
}
