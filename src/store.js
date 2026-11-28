// Patient queue in localStorage; 'storage' events keep other tabs (the staff laptop demo) live without refresh.
// shortcut: single-browser store, swap for a tiny backend (Supabase/websocket) when patient phone and staff laptop are different devices.
import { useEffect, useState } from 'react';
import { opdSlot } from './engine.js';

const KEY = 'binaline.queue.v1';

const listeners = new Set();

const SEED = [
  ['Sunita Devi', 45, 'Bukhaar aur badan dard, 3 din', 'General Medicine', 'green'],
  ['Mohd. Irfan', 38, 'Khaansi, 1 hafta', 'General Medicine', 'green'],
  ['Kamla Bai', 71, 'Kamzori aur chakkar, 2 din', 'General Medicine', 'amber'],
  ['Priya (bachchi)', 4, 'Bukhaar aur dast, 2 din', 'Paediatrics', 'amber'],
  ['Arjun (bachcha)', 9, 'Kaan mein dard, kal se', 'Paediatrics', 'green'],
  ['Rajesh Yadav', 52, 'Ghutne mein dard, 1 mahina', 'Orthopaedics', 'green'],
  ['Selvi R.', 34, 'Kamar dard, 2 hafte', 'Orthopaedics', 'green'],
  ['Bablu Kumar', 27, 'Gale mein dard, 4 din', 'ENT', 'green'],
  ['Rekha Sharma', 29, 'Mahwari ki takleef, 1 mahina', 'Gynaecology', 'green'],
  ['Anil Patil', 41, 'Khujli aur daane, 2 hafte', 'Skin', 'green'],
  ['Gopal Das', 66, 'Aankh dhundli, 3 mahine', 'Eye', 'amber'],
  ['Unknown (staff called)', null, 'Seene mein dard, paseena', 'Emergency', 'red'],
].map(([name, age, symptoms, dept, urgency], i) => ({ id: `seed${i}`, token: 20 + i, name, age, symptoms, dept, urgency, status: dept === 'Emergency' ? 'emergency' : 'waiting', at: Date.now() - (12 - i) * 60000, summary: `${name}, ${age ?? '?'} yrs. ${symptoms}. Registered by staff (seed).` }));

function load() {
  try { const v = JSON.parse(localStorage.getItem(KEY)); if (Array.isArray(v)) return v; } catch { /* fall through to seed */ }
  return SEED;
}
let queue = load();
function save(next) {
  queue = next;
  try { localStorage.setItem(KEY, JSON.stringify(queue)); } catch { /* private mode: in-memory only */ }
  listeners.forEach((l) => l(queue));
}
window.addEventListener('storage', (e) => { if (e.key === KEY) { queue = load(); listeners.forEach((l) => l(queue)); } });

export function useQueue() {
  const [q, setQ] = useState(queue);
  useEffect(() => { listeners.add(setQ); return () => listeners.delete(setQ); }, []);
  return q;
}

export function addPatient(p) {
  const token = Math.max(41, ...queue.map((x) => x.token)) + 1;
  const ahead = queue.filter((x) => x.dept === p.dept && x.status === 'waiting').length;
  const when = opdSlot(Date.now(), ahead);
  const rec = { id: `p${Date.now()}`, token, at: Date.now(), status: 'waiting', ...p, ahead, eta: when.getTime() };
  save([...queue, rec]);
  return rec;
}
// Name fixed by the patient (token card) or staff: also fix it inside the doctor summary
export const rename = (id, name) => save(queue.map((x) => (x.id === id ? { ...x, name, summary: (x.summary || '').split(x.name).join(name) } : x)));
export const update = (id, patch) => save(queue.map((x) => (x.id === id ? { ...x, ...patch } : x)));
export const callNext = (dept) => { const n = queue.find((x) => x.dept === dept && x.status === 'waiting'); if (n) update(n.id, { status: 'called' }); };
export const resetQueue = () => save(SEED);
