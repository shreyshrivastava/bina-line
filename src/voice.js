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
  aapke: 'आपके', swagat: 'स्वागत', poochhne: 'पूछने', shukriya: 'शुक्रिया', khayal: 'ख़याल', rakhiye: 'रखिए', deti: 'देती', madad: 'मदद', dhanyavaad: 'धन्यवाद', screen: 'स्क्रीन', to: 'तो', apna: 'अपना', dekh: 'देख', lijiye: 'लीजिए', badal: 'बदल', sakte: 'सकते', saaf: 'साफ़', isliye: 'इसलिए', guess: 'गेस', zaroor: 'ज़रूर', gala: 'गला', kaunsi: 'कौन सी', inme: 'इनमें', dijiye: 'दीजिए', dabaiye: 'दबाइए', neeche: 'नीचे', bol: 'बोल', seva: 'सेवा', tabiyat: 'तबीयत', kharab: 'ख़राब',
};

// Hindi voices read digits in English ("forty-seven"); Hindi numbers 0-99 are irregular, so they're listed.
const N = 'शून्य एक दो तीन चार पाँच छह सात आठ नौ दस ग्यारह बारह तेरह चौदह पंद्रह सोलह सत्रह अठारह उन्नीस बीस इक्कीस बाईस तेईस चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस उनतीस तीस इकतीस बत्तीस तैंतीस चौंतीस पैंतीस छत्तीस सैंतीस अड़तीस उनतालीस चालीस इकतालीस बयालीस तैंतालीस चवालीस पैंतालीस छियालीस सैंतालीस अड़तालीस उनचास पचास इक्यावन बावन तिरेपन चौवन पचपन छप्पन सत्तावन अट्ठावन उनसठ साठ इकसठ बासठ तिरेसठ चौंसठ पैंसठ छियासठ सड़सठ अड़सठ उनहत्तर सत्तर इकहत्तर बहत्तर तिहत्तर चौहत्तर पचहत्तर छिहत्तर सतहत्तर अठहत्तर उनासी अस्सी इक्यासी बयासी तिरासी चौरासी पचासी छियासी सत्तासी अट्ठासी नवासी नब्बे इक्यानवे बानवे तिरानवे चौरानवे पचानवे छियानवे सत्तानवे अट्ठानवे निन्यानवे'.split(' ');
export function hiNum(n) {
  n = +n;
  if (n < 100) return N[n];
  if (n < 1000) return `${N[Math.floor(n / 100)]} सौ${n % 100 ? ' ' + N[n % 100] : ''}`;
  return String(n); // shortcut: tokens and ages stay under 1000; larger numbers read as digits
}

export function toSpeech(text, lang) {
  if (lang === 'en') return text;
  return text
    .replace(/\b(\d{1,2}):(\d{2})( baje)?/g, (_, h, m) => (+m ? `${hiNum(h)} बजकर ${hiNum(m)} मिनट` : `${hiNum(h)} बजे`))
    .replace(/\d+/g, hiNum)
    .replace(/\bmain gate\b/gi, 'मेन गेट').replace(/[A-Za-z]+/g, (w) => D[w.toLowerCase()] || w);
}

// Prefer the most natural installed voice: network/neural voices first, then any voice for the language.
export function pickVoice(voices, lang) {
  const want = lang === 'en' ? 'en-IN' : 'hi-IN';
  const mine = voices.filter((v) => v.lang.replace('_', '-') === want);
  return mine.find((v) => /natural|neural|online|google|swara|madhur|neerja|prabhat/i.test(v.name)) || mine[0] || null;
}

// Short sentences with a pause between them sound more like a person and avoid Chrome cutting off long utterances.
export const sentences = (text) => text.split(/(?<=[.?!।])\s+/).filter(Boolean);
