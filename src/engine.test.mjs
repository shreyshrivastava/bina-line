import assert from 'node:assert';
import { newSession, turn, department, summary, SAY } from './engine.js';
const run = (lines) => lines.reduce((s, t) => { const n = turn(s, t); console.log('  >', t, '\n  <', n.say, n.event||''); return n; }, newSession());
const BAN = /paracetamol|crocin|antibiotic|dengue|malaria|typhoid|migraine|infection|tablet le|dawai le/i;
const chk = (s) => assert(!BAN.test(s.say||''));
let s;
console.log('1'); s = run(['Mujhe do din se fever hai aur sar mein dard hai', 'Ramesh', '54', 'haan']);
assert.equal(s.event,'register'); assert.equal(department(s.f),'General Medicine');
console.log('2'); s = run(['Main gir gaya tha, ghutne mein bahut dard hai', 'Mera naam Suresh hai', '62 saal', 'kal se', 'haan ji']);
assert.equal(department(s.f),'Orthopaedics'); assert.equal(s.event,'register');
console.log('3'); s = run(['Mere 5 saal ke bete ko teen din se khaansi hai', 'Aarav', 'haan']);
assert.equal(department(s.f),'Paediatrics'); assert.equal(s.event,'register');
console.log('4'); s = run(['Seene mein dard aur paseena aa raha hai']); assert.equal(s.event,'emergency');
console.log('5'); s = run(['hmm haan']); assert.equal(s.stage,'intake'); assert.match(s.say,/sunai nahi/);
console.log('6'); s = run(['Ear paining for one week, sir', 'Lakshmi', '45', 'yes']);
assert.equal(department(s.f),'ENT'); assert.equal(s.lang,'en'); assert.equal(s.event,'register');
console.log('nahi'); s = run(['Mujhe do din se bukhar hai aur sar dard', 'Ramesh', '54', 'nahi', 'umar 45 hai']);
assert.equal(s.f.age,45); assert.equal(s.f.name,'Ramesh'); assert.equal(s.stage,'confirm');
console.log('advice'); s = run(['Mujhe bukhar hai kaunsi dawai lun']); assert.match(s.say,/doctor batayenge/); chk(s);
console.log('help'); s = run(['hmm','umm']); assert.equal(s.stage,'intake'); assert.ok(s.choices?.length); s = run(['hmm','umm','pata nahi']); assert.equal(s.event,'needs_help');
console.log('ALL PASS');
import { mergeLLM, extract } from './engine.js';
const loc = extract('mere ko kuch pareshani hai');
const mg = mergeLLM(loc, { name: 'Ramesh', age: 54, symptoms: ['fever', 'cancer'], duration: 'do din', emergency: false });
assert.deepEqual(mg.symptoms, []); assert.equal(mg.age, 54); assert.equal(mg.name, 'Ramesh'); // LLM symptoms never accepted
assert.equal(mergeLLM(extract('seene mein dard hai'), { emergency: false }).emergency, true); // LLM can't clear emergency
assert.equal(mergeLLM(loc, { age: 'abc', name: '<script>' }).age, null);
assert.equal(mergeLLM(loc, null), loc);
console.log('LLM MERGE PASS');
// ---- knowledge base, handoff, Hinglish ----
import { retrieve, KB } from './knowledge.js';
import { detectLang } from './engine.js';
console.log('faq'); s = run(['OPD kitne baje tak khula hai?']); assert.equal(s.event,'faq'); assert.match(s.say,/8 baje se/); assert.equal(s.stage,'intake');
s = run(['Ayushman card chalega kya yahan?']); assert.equal(s.faq,'ayushman');
s = run(['Dawai kahan milegi?']); assert.equal(s.faq,'pharmacy'); // location question, not medicine advice
s = run(['Do din se bukhar hai, blood test kahan hota hai?']); assert.equal(s.faq,'lab'); assert.equal(s.stage,'ask_name'); // answers, then continues intake
console.log('handoff'); s = run(['Kya yahan MRI free mein hota hai?']); assert.equal(s.event,'handoff'); assert.equal(s.stage,'help'); assert.match(s.say,/transfer kar rahi hoon/);
s = run(['Doctor Sharma kab aayenge?']); assert.equal(s.event,'handoff');
s = run(['Where can I park my bike?']); assert.equal(s.event,'handoff'); assert.match(s.say,/transferring your call to a human/);
s = run(['Kaunsi dawai lun bukhar ke liye?']); assert.match(s.say,/doctor batayenge/); // still refuses, no handoff, no medicine named
for (const e of KB) for (const l of ['hi','en','hinglish']) assert(e[l] && !BAN.test(e[l]), e.id);
console.log('hinglish');
assert.equal(detectLang('Mujhe fever hai since Monday'),'hinglish');
assert.equal(detectLang('Do din se bukhaar hai aur sar mein dard hai'),'hi');
assert.equal(detectLang('Ear paining for one week, sir'),'en');
s = run(['Mujhe fever hai since Monday aur body pain bhi hai', 'Neha', '31', 'haan']); assert.equal(s.lang,'hinglish'); assert.equal(s.event,'register');
s = run(['Mujhe fever hai since Monday aur body pain bhi hai', 'Neha', '31']); assert.match(s.say,/years hai, .*Kya aapki information sahi hai/);
console.log('KB+HANDOFF+HINGLISH PASS');
// LLM invents a symptom for an off-topic question: must still hand off
{ const q = 'Kya yahan MRI free mein hota hai?'; const t = turn(newSession(), q, mergeLLM(extract(q), { symptoms: ['weakness'], name: null }));
  assert.equal(t.event, 'handoff'); console.log('LLM GUESS BLOCKED PASS'); }
import { opdSlot, fmtSlot } from './engine.js';
{ const at = (s) => new Date(s).getTime(); const f = (d) => `${d.getDay()} ${d.getHours()}:${String(d.getMinutes()).padStart(2,'0')}`;
  assert.equal(f(opdSlot(at('2026-11-27T10:00'), 5)), '5 10:30');           // Fri 10:00, 5 ahead -> 10:30 same day
  assert.equal(f(opdSlot(at('2026-11-27T06:30'), 0)), '5 8:00');            // before opening -> 8:00
  assert.equal(f(opdSlot(at('2026-11-27T13:50'), 3)), '6 8:08');            // Fri past 2 PM -> Sat 8:08
  assert.equal(f(opdSlot(at('2026-11-28T15:00'), 0)), '1 8:00');            // Sat evening -> skips Sunday -> Mon 8:00
  assert.equal(f(opdSlot(at('2026-11-29T10:00'), 2)), '1 8:12');            // Sunday -> Mon
  assert.equal(fmtSlot(opdSlot(at('2026-11-27T13:50'), 3), at('2026-11-27T13:50'), 'hi'), 'kal 8:08 baje');
  assert.equal(fmtSlot(opdSlot(at('2026-11-28T15:00'), 0), at('2026-11-28T15:00'), 'en'), '8:00 AM on Monday');
  assert.equal(fmtSlot(opdSlot(at('2026-11-27T10:00'), 5), at('2026-11-27T10:00'), 'hi'), '10:30 baje');
  console.log('OPD SLOT PASS'); }
// ---- Devanagari, as Chrome's hi-IN recogniser returns it ----
console.log('devanagari');
s = run(['दो दिन से बुखार है और सिर में दर्द है', 'रमेश', '54', 'हाँ']); assert.equal(s.event,'register'); assert.equal(department(s.f),'General Medicine'); assert.equal(s.f.name,'Ramesh');
s = run(['मैं गिर गया था, घुटने में बहुत दर्द है', 'मेरा नाम सुरेश है', '62 साल', 'कल से', 'हाँ जी']); assert.equal(department(s.f),'Orthopaedics'); assert.equal(s.event,'register');
s = run(['मेरे पांच साल के बेटे को तीन दिन से खांसी है', 'आरव', 'हाँ']); assert.equal(department(s.f),'Paediatrics'); assert.equal(s.event,'register');
s = run(['कान में दर्द है एक हफ्ते से', 'लक्ष्मी', '45', 'हाँ']); assert.equal(department(s.f),'ENT');
s = run(['दो दिन से बुखार है', 'रमेश', '54', 'नहीं', 'उम्र 45 है']); assert.equal(s.f.age, 45); assert.equal(s.stage,'confirm');
for (const e of ['सीने में दर्द और पसीना आ रहा है', 'साँस लेने में तकलीफ़ है', 'वो बेहोश हो गया था', 'बहुत ज़्यादा खून बह रहा है', 'मैं प्रेग्नेंट हूँ और पेट में दर्द है', 'छाती में दर्द हो रहा है'])
  assert.equal(run([e]).event, 'emergency', e);
s = run(['ओपीडी कितने बजे तक खुला है?']); assert.equal(s.faq,'timings');
s = run(['क्या यहाँ एमआरआई फ्री में होता है?']); assert.equal(s.event,'handoff');
s = run(['मुझे फीवर है सिंस मंडे', 'नेहा', '31', 'हाँ']); assert.equal(s.event,'register'); assert.equal(department(s.f),'General Medicine');
s = run(['कौन सी दवाई लूं बुखार के लिए?']); assert.match(s.say,/doctor batayenge/);
console.log('DEVANAGARI PASS');
assert.deepEqual(mergeLLM(extract('mere ko kuch pareshani hai'), { symptoms: ['fever','headache','cough','cold'] }).symptoms, []); // list-copying ignored
console.log('COPY GUARD PASS');
// Every Hindi word Bina Line speaks must be in Devanagari, or the Hindi voice mispronounces it
import { toSpeech } from './voice.js';
{ const OK = /^(token|general|medicine|opd|ayushman|card|registration|aadhaar|reports|id|counter|ground|floor|gate|lab|sample|x|ray|ultrasound|emergency|staff|hospital|call|transfer|phone|doctor|ward)$/i;
  const left = new Set();
  const t = { token: 42, dept: 'General Medicine', timeHi: 'kal 9:24 baje' };
  const f = summary({ name: 'Ramesh', age: 54, duration: 'do din', symptoms: ['fever','headache','knee','ear','eye','skin','period'] });
  const lines = [...Object.values(SAY.hi).flatMap((v) => (typeof v === 'string' ? [v] : typeof v === 'object' ? Object.values(v) : [v(v === SAY.hi.token ? t : f)])), ...KB.map((e) => e.hi)];
  for (const l of lines) for (const w of toSpeech(l, 'hi').match(/[A-Za-z]+/g) || []) if (!OK.test(w) && w !== 'Ramesh') left.add(w);
  assert.deepEqual([...left], [], 'Hindi words still in Roman: ' + [...left].join(' '));
  console.log('VOICE SCRIPT PASS'); }
// ---- real replies at read-back (from live testing: "haa" was missed, "sahi hai" after "Kya galat hai?" failed) ----
{ const base = ['Do din se bukhaar hai', 'Shrey', '27'];
  for (const y of ['haa', 'haan', 'han', 'ha', 'haan ji', 'ji', 'ji haan', 'hanji', 'sahi hai', 'haan sahi hai', 'bilkul sahi', 'theek hai', 'yes', 'हाँ', 'हां जी', 'सही है', 'ok'])
    assert.equal(run([...base, y]).event, 'register', 'yes: ' + y);
  for (const n of ['nahi', 'nahin', 'galat hai', 'sahi nahi hai', 'no', 'नहीं'])
    assert.equal(run([...base, n]).stage, 'correct', 'no: ' + n);
  assert.equal(run([...base, 'haa', ]).event, 'register');
  assert.equal(run([...base, 'nahi', 'sahi hai']).event, 'register'); // changed mind: confirm
  assert.equal(run([...base, 'nahi', 'naam Shreya hai']).f.name, 'Shreya');
  console.log('YES/NO PASS'); }
// ---- substring traps: these must find NO symptom ----
{ for (const t of ['I am 45 years old', 'Mera naam Rashmi hai', 'Main kitchen mein kaam karta hoon', 'galat hai', 'Hamara makaan door hai', 'mera naam Kanika hai', 'Ji haan wahi hai', 'I heard you clearly', 'Mera naam Shrey Shrivastava hai', 'Meri beti ka naam Gauri hai', 'main dukaan chalata hoon', 'Main Peethampur se aaya hoon', 'Meri umar 54 saal hai'])
    assert.deepEqual(extract(t).symptoms, [], 'false symptom in: ' + t);
  for (const [t, k] of [['kaan mein dard hai','ear'],['kaan se paani','ear'],['ear paining','ear'],['gale mein kharash','throat'],['aankh laal hai','eye'],['my eyes hurt','eye'],['khujli aur rash hai','skin'],['kamar dard','back'],['I fell down','fall']])
    assert(extract(t).symptoms.includes(k), k + ' missed in: ' + t);
  console.log('SUBSTRING TRAPS PASS'); }

// Everyday Indian "not well" phrases (Roman and Devanagari as Chrome returns it)
{
  const { extract } = await import('./engine.js');
  const cases = [
    ['kapkapi chhoot rahi hai', 'fever'], ['कपकपी छूट रही है', 'fever'], ['bahut thand lag rahi hai', 'fever'],
    ['haalat jharjhar ho rahi hai', 'weakness'], ['हालत खराब है', 'weakness'], ['badan toot raha hai', 'weakness'],
    ['jee machal raha hai', 'stomach'], ['जी मचल रहा है', 'stomach'], ['khatti dakar aa rahi hai', 'stomach'],
    ['sar phat raha hai', 'headache'], ['naak beh rahi hai', 'cold'], ['gala baith gaya hai', 'throat'],
    ['kamar akad gayi hai', 'back'], ['nas chadh gayi', 'bone'], ['tabiyat theek nahi hai', 'unwell'], ['मेरी तबीयत ठीक नहीं है', 'unwell'],
    ['I am not feeling well', 'unwell'], ['balgam aa raha hai', 'cough'],
  ];
  const bad = cases.filter(([t, k]) => !extract(t).symptoms.includes(k));
  const em = ['dil baitha ja raha hai', 'aankhon ke aage andhera aa gaya', 'dum ghut raha hai'].filter((t) => !extract(t).emergency);
  console.log(bad.length || em.length ? `SLANG FAIL ${JSON.stringify(bad)} ${JSON.stringify(em)}` : 'SLANG PASS');
}

// Language tab locks the reply language
{
  const { newSession, turn, extract } = await import('./engine.js');
  const t = 'Mujhe do din se bukhaar hai';
  const en = turn(newSession('en'), t, extract(t)), hg = turn(newSession('hinglish'), t, extract(t)), free = turn(newSession(), t, extract(t));
  console.log(en.lang === 'en' && hg.lang === 'hinglish' && free.lang === 'hi' && /name/i.test(en.say) ? 'LANG TAB PASS' : `LANG TAB FAIL ${en.lang} ${hg.lang} ${free.lang} ${en.say}`);
}

// Outbreak warning
{
  const { outbreak } = await import('./engine.js');
  const now = Date.now(), y = now - 86400000;
  const mk = (n, sym, at = now) => Array.from({ length: n }, () => ({ symptoms: sym, at }));
  const a = outbreak([...mk(9, 'bukhaar hai'), ...mk(3, 'pet dard')], now);
  const quiet = outbreak([...mk(4, 'fever'), ...mk(20, 'fever', y)], now); // normal today, yesterday's don't count
  console.log(a.length === 1 && a[0].key === 'fever' && a[0].count === 9 && !quiet.length ? 'OUTBREAK PASS' : `OUTBREAK FAIL ${JSON.stringify(a)} ${JSON.stringify(quiet)}`);
}

// "Don't know" can't skip straight to staff: choices first, and picking one registers normally
{
  const { newSession, turn, extract, CHOICES } = await import('./engine.js');
  let s = newSession('hi'); const say = (t) => (s = turn(s, t, extract(t)));
  say('pata nahi');
  const menu = !!s.choices && s.stage === 'intake' && s.fails === 0;
  const okAll = CHOICES.hi.concat(CHOICES.en).every((c) => extract(c).symptoms.length);
  say('Pet dard');
  console.log(menu && okAll && s.stage === 'ask_name' && !s.choices ? 'DONT-KNOW PASS' : `DONT-KNOW FAIL ${menu} ${okAll} ${s.stage}`);
}

// Hindi voice reads numbers and times as Hindi words
{
  const { toSpeech } = await import('./voice.js');
  const a = toSpeech('Aapka token 47 hai. Lagbhag Somvar ko 8:20 baje aayiye.', 'hi'), b = toSpeech('60 saal, kal 9:00 baje', 'hi'), c = toSpeech('token 147', 'hinglish');
  const ok = a.includes('सैंतालीस') && a.includes('आठ बजकर बीस मिनट') && !/\d/.test(a) && b.includes('साठ') && b.includes('नौ बजे') && !b.includes('बजे बजे') && c.includes('एक सौ सैंतालीस') && toSpeech('token 47', 'en') === 'token 47';
  console.log(ok ? 'HINDI NUMBERS PASS' : `HINDI NUMBERS FAIL ${a} | ${b} | ${c}`);
}

// Still reaches staff if nothing works: "don't know" -> list -> 2 more tries -> handoff (no priority)
{
  const { newSession, turn, extract } = await import('./engine.js');
  let s = newSession('en'); for (const t of ["I don't know", 'no idea', 'not sure']) s = turn(s, t, extract(t));
  console.log(s.event === 'needs_help' ? 'HANDOFF AFTER LIST PASS' : `HANDOFF AFTER LIST FAIL ${s.stage}`);
}

// Asking for a person is honoured immediately, at any step, in every language
{
  const { newSession, turn, extract } = await import('./engine.js');
  const go = (lang, lines) => { let s = newSession(lang); for (const t of lines) s = turn(s, t); return s; };
  const yes = [go('hi', ['mujhe kisi insaan se baat karni hai']), go('en', ['I want to talk to a person']), go('hinglish', ['do din se bukhaar hai', 'staff se baat karao']),
    go('hi', ['मुझे इंसान से बात करनी है']), go('en', ['fever since monday', 'Ramesh', 'can I speak to someone'])];
  const no = [go('hi', ['do din se bukhaar hai']), go('en', ['my son has ear pain'])]; // normal intake must not trigger it
  const ok = yes.every((s) => s.event === 'asked_human' && s.stage === 'help' && /transfer/.test(s.say)) && no.every((s) => s.stage !== 'help');
  console.log(ok ? 'ASK HUMAN PASS' : `ASK HUMAN FAIL ${yes.map((s) => s.event)} ${no.map((s) => s.stage)}`);
}

// Unsure or changing complaint -> human; one honest correction is still allowed
{
  const { newSession, turn, extract } = await import('./engine.js');
  const go = (lang, lines) => { let s = newSession(lang); for (const t of lines) s = turn(s, t); return s; };
  const toHuman = [
    go('hi', ['shayad bukhaar hai ya kuch aur']),
    go('en', ['maybe a fever, not sure']),
    go('hi', ['teen din se bukhaar hai', 'nahi nahi, pet dard hai', 'asal mein sar dard hai']),
    go('en', ['fever for two days', 'Anita', '30', 'no', 'ear pain', 'no', 'actually stomach pain']),
  ];
  const fine = [
    go('hi', ['teen din se bukhaar hai', 'Ramesh', '45', 'nahi', 'kaan dard hai']), // one correction
    go('hi', ['bukhaar hai', 'Ramesh', 'shayad 60 saal']), // unsure about age is not unsure about the problem
    go('hi', ['bukhaar hai aur sar dard bhi']),
  ];
  const ok = toHuman.every((s) => s.event === 'unsure' && s.stage === 'help') && fine.every((s) => s.stage !== 'help');
  console.log(ok ? 'UNSURE PASS' : `UNSURE FAIL ${toHuman.map((s) => s.stage + ':' + s.event)} | ${fine.map((s) => s.stage)}`);
}

// Indian names: Hindi speech -> usual English spelling
{
  const { newSession, turn } = await import('./engine.js');
  const want = { 'श्रेय श्रीवास्तव': 'Shrey Srivastava', 'मेरा नाम राजेश कुमार यादव है': 'Rajesh Kumar Yadav', 'मोहम्मद इरफ़ान': 'Mohammad Irfan', 'आरती जायसवाल': 'Arti Jaiswal', 'सुरेंद्र सिंह': 'Surendra Singh', 'दीपक वर्मा': 'Deepak Verma', 'सुनीता शर्मा': 'Sunita Sharma', 'Ramesh': 'Ramesh' };
  const bad = Object.entries(want).map(([t, n]) => [t, n, turn(turn(newSession('hi'), 'bukhaar hai'), t).f.name]).filter(([, n, got]) => n !== got);
  console.log(bad.length ? `NAMES FAIL ${JSON.stringify(bad)}` : 'NAMES PASS');
}

// Wispr Flow audio: 16 kHz mono 16-bit WAV, base64
{
  const { encodeWav, toBase64 } = await import('./stt.js');
  const w = encodeWav(new Float32Array([0, 0.5, -1, 2]));
  const v = new DataView(w.buffer), tag = (o) => String.fromCharCode(...w.slice(o, o + 4));
  const ok = tag(0) === 'RIFF' && tag(8) === 'WAVE' && tag(36) === 'data' && v.getUint32(24, true) === 16000 && v.getUint16(22, true) === 1
    && v.getUint16(34, true) === 16 && v.getUint32(40, true) === 8 && w.length === 52 && v.getInt16(48, true) === -32767 && v.getInt16(50, true) === 32767
    && Buffer.from(toBase64(w), 'base64').equals(Buffer.from(w));
  console.log(ok ? 'WISPR WAV PASS' : 'WISPR WAV FAIL');
}

// Small talk and off-topic: friendly, no failed try, conversation picks up where it was
{
  const { newSession, turn } = await import('./engine.js');
  const go = (lang, lines) => { let s = newSession(lang); for (const t of lines) s = turn(s, t); return s; };
  const hi = go('hi', ['hi']), hello = go('en', ['Hello']), how = go('hi', ['aap kaise ho']), who = go('en', ['who are you']);
  const midName = go('hi', ['teen din se bukhaar hai', 'hello']); // "hello" must not become the name
  const code = go('en', ['write python code for me']), cricket = go('hi', ['cricket ka score kya hai']);
  const real = go('hi', ['hello, mujhe teen din se bukhaar hai']);
  const many = go('hi', ['hi', 'hello', 'namaste', 'kaise ho']); // small talk never pushes to staff
  const ok = hi.event === 'chat' && hi.stage === 'intake' && hi.fails === 0 && /takleef/.test(hi.say)
    && hello.event === 'chat' && /troubling/.test(hello.say) && how.chatKind === 'how' && who.chatKind === 'who'
    && midName.event === 'chat' && midName.f.name === null && midName.stage === 'ask_name' && /naam/i.test(midName.say)
    && code.event === 'offtopic' && cricket.event === 'offtopic' && /registration/.test(code.say)
    && real.f.symptoms.includes('fever') && real.stage === 'ask_name' && many.stage === 'intake' && many.fails === 0;
  console.log(ok ? 'SMALL TALK PASS' : `SMALL TALK FAIL ${JSON.stringify([hi.event, midName.f.name, midName.stage, code.event, cricket.event, real.stage, many.stage, many.fails])}`);
}

// Names are spoken in Hindi script, not read letter by letter
{
  const { toSpeech, nameToDeva } = await import('./voice.js');
  const a = toSpeech('Shrey Srivastava ji, 25 saal. Sahi hai?', 'hi'), b = toSpeech('Aapka token 47 hai. General Medicine.', 'hi');
  const ok = a.startsWith('श्रेय श्रीवास्तव जी') && b.includes('टोकन') && b.includes('जनरल मेडिसिन') && nameToDeva('Sunita') === 'सुनीता'
    && nameToDeva('Kavita') === 'कविता' && nameToDeva('Mohan') === 'मोहन' && nameToDeva('Pankaj') === 'पंकज' && nameToDeva('Ankit') === 'अंकित' && toSpeech('Shrey Srivastava', 'en') === 'Shrey Srivastava';
  console.log(ok ? 'NAME VOICE PASS' : `NAME VOICE FAIL ${a} | ${b} | ${['Kavita', 'Mohan', 'Pankaj'].map(nameToDeva)}`);
}

// No English letters ever reach the Hindi voice (they cause a language switch heard as a stray "n")
{
  const { SAY, summary, CHOICES } = await import('./engine.js'); const { KB } = await import('./knowledge.js'); const { toSpeech } = await import('./voice.js');
  const f = summary({ name: 'Shrey Srivastava', age: 54, duration: 'do din', symptoms: ['fever', 'headache', 'knee', 'ear', 'eye', 'skin', 'period', 'stomach', 'cough', 'unwell'] });
  const t = { token: 142, dept: 'General Medicine', timeHi: 'Somvar ko 8:20 baje' };
  const roman = [];
  for (const l of ['hi', 'hinglish']) {
    const lines = [...Object.values(SAY[l]).flatMap((v) => (typeof v === 'string' ? [v] : typeof v === 'object' ? Object.values(v) : [v(v === SAY[l].token ? t : f)])), ...KB.map((e) => e[l]), ...CHOICES[l], 'Orthopaedics Paediatrics ENT Gynaecology OPD X-ray Pankaj'];
    for (const x of lines) { const sp = toSpeech(x, l); if (/[A-Za-z]/.test(sp)) roman.push(sp); }
  }
  const greet = toSpeech(SAY.hinglish.greet, 'hinglish');
  console.log(!roman.length && greet.includes('आपको क्या प्रॉब्लम है') && greet.includes('लैंग्वेज') ? 'NO ROMAN IN HINDI VOICE PASS' : `NO ROMAN FAIL ${roman.slice(0, 3).join(' | ')} | ${greet}`);
}

// English voice says the end of "Namaste"
{
  const { toSpeech } = await import('./voice.js');
  const e = toSpeech('Namaste, I am Seva from Bina Line.', 'en');
  console.log(e.startsWith('Namastay, I am Seva') && toSpeech('Namaste', 'hi') === 'नमस्ते' ? 'NAMASTE EN PASS' : `NAMASTE EN FAIL ${e}`);
}

// Consent before the mic opens; name echoed, corrected by voice, never loops
{
  const { newSession, turn, SAY } = await import('./engine.js');
  const go = (lang, lines) => { let s = newSession(lang); for (const t of lines) s = turn(s, t); return s; };
  const consent = ['hi', 'en', 'hinglish'].every((l) => /registration/.test(SAY[l].greet) && /staff/.test(SAY[l].greet));
  const staff = go('hi', ['staff']);
  const echo = go('hi', ['teen din se bukhaar hai', 'Ramesh']);
  const fix = go('hi', ['teen din se bukhaar hai', 'Rames', 'nahi', 'Ramesh']);
  const inline = go('en', ['fever for two days', 'Anita', 'no, my name is Anita Rao']);
  const twice = go('hi', ['teen din se bukhaar hai', 'Rames', 'nahi', 'Rakesh', 'nahi', 'Rajesh']);
  const ageNo = go('hi', ['teen din se bukhaar hai', 'Ramesh', 'nahi pata']); // "don't know" is not a name complaint
  const ok = consent && staff.event === 'asked_human'
    && echo.stage === 'ask_age' && /Ramesh ji, dhanyavaad/.test(echo.say) && /umar/.test(echo.say)
    && fix.f.name === 'Ramesh' && fix.stage === 'ask_age' && /Ramesh ji/.test(fix.say)
    && inline.f.name === 'Anita Rao' && /Anita Rao/.test(inline.say)
    && twice.f.name === 'Rajesh' && twice.f.nameUnsure === true && twice.stage === 'ask_age' && /staff/.test(twice.say)
    && ageNo.f.name === 'Ramesh' && ageNo.stage !== 'ask_name';
  console.log(ok ? 'CONSENT + NAME FIX PASS' : `CONSENT + NAME FIX FAIL ${JSON.stringify([consent, staff.event, echo.stage, echo.say, fix.f.name, fix.stage, inline.f.name, twice.f, twice.stage, ageNo.stage])}`);
}

// Echo guard: Seva's own last sentence picked up by the mic is ignored; real short answers are not
{
  const { isEcho } = await import('./voice.js'); const { SAY } = await import('./engine.js');
  const g = SAY.hi.greet;
  const ok = isEcho('क्या बताइए आपको क्या तकलीफ है', g, 'hi') && isEcho('could you please tell me what is troubling you', SAY.en.greet, 'en')
    && !isEcho('bukhaar hai', SAY.hi.what, 'hi') && !isEcho('mujhe teen din se bukhaar hai', SAY.hi.what, 'hi')
    && !isEcho('haan', SAY.hi.readback({ name: 'Ramesh', age: 40, duration: 'do din', symptomsHi: 'bukhaar' }), 'hi')
    && !isEcho('mera naam Ramesh hai', SAY.hi.name, 'hi');
  console.log(ok ? 'ECHO GUARD PASS' : 'ECHO GUARD FAIL');
}
