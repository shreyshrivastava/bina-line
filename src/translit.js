// Chrome's hi-IN speech recogniser returns Devanagari ("दो दिन से बुखार है"); the rules read Roman Hindi.
// This turns Devanagari into the everyday Roman spelling people type ("do din se bukhaar hai").
// shortcut: rule-based, approximate spelling (schwa only dropped at word end); upgrade to IndicXlit if rules miss words.

const WORDS = {
  'में': 'mein', 'मैं': 'main', 'है': 'hai', 'हैं': 'hain', 'हूँ': 'hoon', 'हूं': 'hoon', 'और': 'aur', 'नहीं': 'nahi', 'नही': 'nahi',
  'हाँ': 'haan', 'हां': 'haan', 'हा': 'haan', 'क्या': 'kya', 'यहाँ': 'yahan', 'यहां': 'yahan', 'कहाँ': 'kahan', 'कहां': 'kahan',
  'वहाँ': 'vahan', 'मुझे': 'mujhe', 'मेरा': 'mera', 'मेरी': 'meri', 'मेरे': 'mere', 'आप': 'aap', 'जी': 'ji', 'सिर': 'sar', 'सर': 'sar',
  'दर्द': 'dard', 'बहुत': 'bahut', 'साँस': 'saans', 'सांस': 'saans', 'ख़ून': 'khoon', 'खून': 'khoon', 'कल': 'kal', 'से': 'se',
  'तकलीफ़': 'takleef', 'तकलीफ': 'takleef', 'उम्र': 'umar', 'उमर': 'umar', 'बच्चा': 'bachcha', 'बच्चे': 'bachche', 'बच्ची': 'bachchi',
  // English words the recogniser writes in Devanagari (Hinglish speech)
  'फीवर': 'fever', 'फ़ीवर': 'fever', 'पेन': 'pain', 'हेडेक': 'headache', 'हेडएक': 'headache', 'कफ': 'cough', 'कोल्ड': 'cold',
  'स्टमक': 'stomach', 'स्टोमक': 'stomach', 'बॉडी': 'body', 'चेस्ट': 'chest', 'ब्रीदिंग': 'breathing', 'प्रेग्नेंट': 'pregnant',
  'ईयर': 'ear', 'इयर': 'ear', 'नी': 'knee', 'बैक': 'back', 'स्किन': 'skin', 'रैश': 'rash', 'आईज़': 'eyes', 'आइज़': 'eyes',
  'डॉक्टर': 'doctor', 'डॉक्टर्स': 'doctors', 'टेस्ट': 'test', 'ब्लड': 'blood', 'एक्सरे': 'xray', 'एक्स-रे': 'x-ray', 'एमआरआई': 'mri',
  'ओपीडी': 'opd', 'कार्ड': 'card', 'आयुष्मान': 'ayushman', 'फ्री': 'free', 'टाइम': 'time', 'प्रॉब्लम': 'problem',
  'सिंस': 'since', 'मंडे': 'monday', 'संडे': 'sunday', 'वीक': 'week', 'डेज़': 'days', 'डेज': 'days', 'यस': 'yes', 'नो': 'no', 'ओके': 'ok',
};
const CONS = {
  'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': 'n', 'च': 'ch', 'छ': 'chh', 'ज': 'j', 'झ': 'jh', 'ञ': 'n',
  'ट': 't', 'ठ': 'th', 'ड': 'd', 'ढ': 'dh', 'ण': 'n', 'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n',
  'प': 'p', 'फ': 'f', 'ब': 'b', 'भ': 'bh', 'म': 'm', 'य': 'y', 'र': 'r', 'ल': 'l', 'व': 'v', 'श': 'sh',
  'ष': 'sh', 'स': 's', 'ह': 'h', 'क़': 'k', 'ख़': 'kh', 'ग़': 'g', 'ज़': 'z', 'ड़': 'd', 'ढ़': 'rh', 'फ़': 'f', 'य़': 'y',
};
const VOW = { 'अ': 'a', 'आ': 'aa', 'इ': 'i', 'ई': 'ee', 'उ': 'u', 'ऊ': 'oo', 'ऋ': 'ri', 'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au', 'ऑ': 'o' };
const SIGN = { 'ा': 'aa', 'ि': 'i', 'ी': 'ee', 'ु': 'u', 'ू': 'oo', 'ृ': 'ri', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ॉ': 'o' };
const HALANT = '्', NUKTA = '़';

function word(w) {
  if (WORDS[w]) return WORDS[w];
  let out = '';
  const ch = [...w.normalize('NFC')];
  for (let i = 0; i < ch.length; i++) {
    let c = ch[i];
    if (ch[i + 1] === NUKTA) { c += NUKTA; i++; }
    if (CONS[c] != null) {
      out += CONS[c];
      const nx = ch[i + 1];
      if (nx === HALANT) { i++; continue; }
      if (SIGN[nx]) { out += SIGN[nx]; i++; continue; }
      // inherent vowel: dropped at word end, and mid-word in V-C-a-C+vowel (Hindi schwa deletion: aarati -> aarti, irafaan -> irfaan)
      const prevVowel = /[aeiou]$/.test(out.slice(0, -CONS[c].length)) && out.length > CONS[c].length;
      const nextHasSign = CONS[nx] != null && (SIGN[ch[i + 2]] || (ch[i + 2] === NUKTA && SIGN[ch[i + 3]]));
      if (i + 1 < ch.length && nx !== 'ं' && nx !== 'ँ' && !(prevVowel && nextHasSign)) out += 'a';
      else if (nx === 'ं' || nx === 'ँ') out += 'a';
    } else if (VOW[c]) out += VOW[c];
    else if (c === 'ं' || c === 'ँ') out += 'n';
    else if (c === 'ः') out += 'h';
    else if (c >= '०' && c <= '९') out += String(c.charCodeAt(0) - 0x0966);
    else out += c;
  }
  return out.replace(/aa$/, "a").replace(/ee$/, "i"); // typed spelling: gaya, khaansi
}

export const hasDeva = (t) => /[ऀ-ॿ]/.test(t || '');
export function toRoman(t) {
  if (!hasDeva(t)) return t || '';
  return t.replace(/[ऀ-ॿ‌‍]+/g, (w) => (w === '।' ? '.' : word(w)));
}
