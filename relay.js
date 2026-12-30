/* Haiku on the open web: brothers join from a link and nobody signs in to anything.

   The phones talk through public message relays (MQTT brokers that anyone may use), over secure WebSockets.
   - Everything goes through all the relays at once, so one being down doesn't matter.
   - Everything is locked with a key made from the table's code, so a relay only ever carries scrambled bytes.
   - Every phone keeps the latest version of everything and says every few seconds what it has.
     Whoever hears someone is behind sends them the newer version, so a lost message heals by itself.

   This file takes the place of net.js in the web version and offers the same calls. */
(function () {
'use strict';
if (window.claude && window.claude.use) return;      // inside Claude the game uses Claude's own storage

const RELAYS = window.HAIKU_RELAYS || [
  'wss://broker.hivemq.com:8884/mqtt',
  'wss://broker.emqx.io:8084/mqtt',
  'wss://test.mosquitto.org:8081/mqtt',
  'wss://mqtt.eclipseprojects.io:443/mqtt'
];
const ABC = 'abcdefghjkmnpqrstuvwxyz23456789';       // no letters that look like others
const word = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => ABC[b % ABC.length]).join('');
const enc = new TextEncoder(), dec = new TextDecoder();
const HEARTBEAT = 7000, GONE = 20000, SILENT = 12000;
const keep = {
  get(k) { try { return JSON.parse(localStorage.getItem('haiku.' + k)); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem('haiku.' + k, JSON.stringify(v)); } catch (e) { /* full or private: carry on */ } },
  drop(k) { try { localStorage.removeItem('haiku.' + k); } catch (e) { /* same */ } }
};

/* ---------- one relay: just enough MQTT 3.1.1 to speak to any broker ---------- */

const text = s => { const b = enc.encode(s), o = new Uint8Array(b.length + 2); o[0] = b.length >> 8; o[1] = b.length & 255; o.set(b, 2); return o; };
function packet(head, ...parts) {
  let n = parts.reduce((a, p) => a + p.length, 0); const lead = [head], size = n;
  do { let d = n % 128; n = Math.floor(n / 128); if (n) d |= 128; lead.push(d); } while (n);
  const o = new Uint8Array(lead.length + size); o.set(lead); let at = lead.length;
  parts.forEach(p => { o.set(p, at); at += p.length; });
  return o;
}

function wire(url, on) {
  let ws = null, up = false, buf = new Uint8Array(0), tries = 0, timer = 0, beat = 0, quiet = 0, heard = 0, off = true, topic = '';
  const send = p => { if (ws && ws.readyState === 1) ws.send(p); };
  const subscribe = () => { if (topic) send(packet(0x82, Uint8Array.of(0, 1), text(topic), Uint8Array.of(0))); };
  function open() {
    clearTimeout(timer); if (off || ws) return;
    let me; try { me = new WebSocket(url, 'mqtt'); } catch (e) { tries++; timer = setTimeout(open, 15000); return; }
    ws = me; me.binaryType = 'arraybuffer'; buf = new Uint8Array(0);
    timer = setTimeout(() => drop(me), 10000);                       // no answer: try again later
    me.onopen = () => { if (ws === me) send(packet(0x10, text('MQTT'), Uint8Array.of(4, 2, 0, 50), text('hk' + word(18)))); };
    me.onmessage = e => { if (ws === me) feed(new Uint8Array(e.data)); };
    me.onclose = me.onerror = () => drop(me);
  }
  function drop(me) {
    if (!me || me !== ws) return;
    ws = null; clearTimeout(timer); clearInterval(beat); const was = up; up = false; quiet = 0;
    me.onclose = me.onerror = me.onmessage = null; try { me.close(); } catch (e) { /* already closed */ }
    if (was) on.change();
    if (!off) timer = setTimeout(open, Math.min(15000, 800 * Math.pow(1.7, tries++)) * (0.7 + Math.random() * 0.6));
  }
  function feed(chunk) {
    const b = new Uint8Array(buf.length + chunk.length); b.set(buf); b.set(chunk, buf.length); let at = 0;
    while (b.length - at >= 2) {                                      // a frame can hold several packets, or part of one
      let size = 0, unit = 1, k = at + 1, whole = false;
      while (k < b.length && k - at <= 4) { const d = b[k++]; size += (d & 127) * unit; unit *= 128; if (!(d & 128)) { whole = true; break; } }
      if (!whole) { if (k - at > 4) { drop(ws); return; } break; }
      if (b.length - k < size) break;
      const me = ws; take(b[at], b.subarray(k, k + size)); if (ws !== me) return;
      at = k + size;
    }
    buf = b.slice(at);
  }
  function take(head, body) {
    quiet = 0; heard = Date.now(); const kind = head >> 4;
    if (kind === 2) { if (body[1]) return drop(ws); clearTimeout(timer); subscribe(); beat = setInterval(ping, 24000); if (!topic) ready(); }
    if (kind === 9) ready();
    if (kind === 3) {
      const n = body[0] << 8 | body[1], qos = head >> 1 & 3;
      if (qos === 1) send(packet(0x40, body.slice(2 + n, 4 + n)));
      on.message(dec.decode(body.subarray(2, 2 + n)), body.slice(2 + n + (qos ? 2 : 0)));
    }
  }
  const ready = () => { tries = 0; if (!up) { up = true; on.change(); } on.ready(api); };
  const ping = () => { if (quiet) return drop(ws); quiet = 1; send(Uint8Array.of(0xC0, 0)); };
  const api = {
    url, get up() { return up && Date.now() - heard < SILENT; },
    check() { if (up && Date.now() - heard >= SILENT) { tries = 0; drop(ws); } },   // we hear our own heartbeat come back, so silence means the line is dead
    start(t) { topic = t; off = false; heard = Date.now(); if (up) subscribe(); else if (!ws) open(); },
    stop() { off = true; topic = ''; clearTimeout(timer); const me = ws; send(Uint8Array.of(0xE0, 0)); drop(me); },
    poke() { // back from sleep: is this line still alive?
      if (off) return; heard = Date.now(); if (!ws) { tries = 0; return open(); } if (!up) return;
      const me = ws; quiet = 1; send(Uint8Array.of(0xC0, 0)); setTimeout(() => { if (ws === me && quiet) { tries = 0; drop(me); } }, 4000);
    },
    publish(t, bytes, stay) { if (up) send(packet(0x30 | (stay ? 1 : 0), text(t), bytes)); }
  };
  return api;
}

/* ---------- the lock ---------- */

async function lockFor(code) {
  const S = crypto.subtle;
  if (!S) { let h = 5381; for (const c of code) h = (h * 33 ^ c.charCodeAt(0)) >>> 0; return { topic: 'open' + h, seal: async o => enc.encode(JSON.stringify(o)), unseal: async b => JSON.parse(dec.decode(b)) }; } // plain http, as on a home network
  const raw = await S.importKey('raw', enc.encode('haiku ' + code), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await S.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('haiku table, version 1'), iterations: 120000 }, raw, 384));
  const key = await S.importKey('raw', bits.slice(16), 'AES-GCM', false, ['encrypt', 'decrypt']);
  return {
    topic: Array.from(bits.slice(0, 16), b => b.toString(16).padStart(2, '0')).join(''),
    async seal(o) { const iv = crypto.getRandomValues(new Uint8Array(12)), c = new Uint8Array(await S.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(o)))), out = new Uint8Array(12 + c.length); out.set(iv); out.set(c, 12); return out; },
    async unseal(b) { return JSON.parse(dec.decode(await S.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, key, b.slice(12)))); }
  };
}

/* ---------- the table ---------- */

/* a document is { k: which, n: revision, w: who wrote it, d: contents }.
   Higher n wins; on a tie the later name in the alphabet wins, so every phone settles on the same one. */
const newer = (a, b) => !b || a.n > b.n || (a.n === b.n && String(a.w) > String(b.w));
const same = (a, b) => !!b && a.n === b.n && a.w === b.w;

const Net = { kind: 'web', db: true, room: true, user: null, pid: '', nick: '', canWrite: true, peers: [], onPeers: null, onSay: null, onLink: null };
let wasUp = false, T = null, mine = {}, beat = 0, helloAt = 0, helloSoon = 0, heardIds = [];

const wires = RELAYS.map(url => wire(url, {
  change() { wasUp = Net.linked(); if (Net.onLink) Net.onLink(wasUp); },
  ready() { hello(true); if (T) Object.values(T.docs).forEach(d => offer(d.k, 300)); },     // this relay may have missed things
  message(topic, bytes) { const t = T; if (!t || !topic.startsWith(t.base) || !bytes.length) return; t.lock.unseal(bytes).then(m => { if (T === t) hear(m); }).catch(() => { /* not for us */ }); }
}));
Net.linked = () => wires.some(w => w.up);
Net.links = () => wires.filter(w => w.up).length + ' of ' + wires.length;

function send(slot, message, stay) { const t = T; if (t) t.lock.seal(message).then(bytes => { if (T === t) wires.forEach(w => w.publish(t.base + slot, bytes, stay)); }); }
const cast = doc => send(doc.k, doc, true);

function accept(doc) {
  if (!T || !doc || !/^(table|game|seat\.[\w-]{1,40})$/.test(doc.k) || !(doc.n > 0)) return false;
  const cur = T.docs[doc.k]; if (cur && !newer(doc, cur)) { if (same(doc, cur)) calm(doc.k); return false; }
  T.docs[doc.k] = { k: doc.k, n: doc.n, w: String(doc.w), d: doc.d }; calm(doc.k); tellApp(doc.k); stash();
  return true;
}
function put(k, d, n, w) { const cur = T.docs[k], doc = { k, n: n || (cur ? cur.n + 1 : 1), w: w || Net.pid, d }; if (accept(doc)) cast(doc); else if (k === 'game') tellApp(k); }   // someone else's move got there first: show theirs

/* send what someone else is missing, unless another phone gets there first */
function offer(k, spread) { if (!T || T.due[k]) return; const t = T; t.due[k] = setTimeout(() => { delete t.due[k]; if (T === t && t.docs[k]) cast(t.docs[k]); }, 60 + Math.random() * (spread || 600)); }
function calm(k) { if (T && T.due[k]) { clearTimeout(T.due[k]); delete T.due[k]; } }

function hello(now) {
  if (!T) return; const gap = Date.now() - helloAt;
  if (!now && gap < 900) { if (!helloSoon) helloSoon = setTimeout(() => { helloSoon = 0; hello(true); }, 900 - gap); return; }
  helloAt = Date.now(); const have = {}; Object.values(T.docs).forEach(d => { have[d.k] = [d.n, d.w]; });
  send('here', { k: 'here', id: word(8), from: Net.pid, about: mine, have });
}
function hear(m) {
  if (!m || typeof m !== 'object') return;
  if (['here', 'say', 'bye'].includes(m.k)) { if (heardIds.includes(m.id) || m.from === Net.pid) return; heardIds.push(m.id); if (heardIds.length > 240) heardIds = heardIds.slice(-120); } else return void accept(m);
  if (m.k === 'say') { if (Net.onSay) Net.onSay(String(m.from), m.i | 0); return; }
  if (m.k === 'bye') { T.seen.delete(m.from); return crowd(); }
  const fresh = !T.seen.has(m.from); T.seen.set(String(m.from), { t: Date.now(), about: m.about && typeof m.about === 'object' ? m.about : {} });
  const have = m.have && typeof m.have === 'object' ? m.have : {}; let behind = false;
  Object.values(T.docs).forEach(d => { const h = have[d.k]; if (!h || newer(d, { n: h[0], w: h[1] })) offer(d.k); });
  Object.keys(have).forEach(k => { const h = have[k]; if (newer({ n: h[0], w: h[1] }, T.docs[k])) behind = true; });
  if (fresh || behind) hello(); crowd();
}
function crowd() { // who's at the table right now, in the shape the game expects
  if (!T) { Net.peers = []; return; }
  const now = Date.now(); T.seen.forEach((p, id) => { if (now - p.t > GONE) T.seen.delete(id); });
  Net.peers = [{ by: Net.pid, presence: Object.assign({ table: T.id }, mine) }].concat([...T.seen].map(([id, p]) => ({ by: id, presence: Object.assign({}, p.about, { table: T.id }) })));
  const key = Net.peers.map(p => p.by).sort().join(); const changed = key !== T.crowd; T.crowd = key; if (changed && Net.onPeers) Net.onPeers();
}

function tellApp(k) {
  if (!T || !T.on) return; const doc = T.docs[k];
  if (k === 'table') T.on.table(doc.d ? Object.assign({ id: T.id }, doc.d) : null);
  else if (k === 'game') T.on.state(doc.d);
  else if (k.startsWith('seat.')) T.on.seats(Object.values(T.docs).filter(d => d.k.startsWith('seat.') && d.d).map(d => Object.assign({ id: d.k.slice(5) }, d.d)));
}
let stashing = 0;
function stash() { // so a reload, or relays that forget, lose nothing
  clearTimeout(stashing); const t = T; stashing = setTimeout(() => {
    const list = (keep.get('tables') || []).filter(x => x !== t.id); list.push(t.id); while (list.length > 3) keep.drop('t.' + list.shift());
    keep.set('tables', list); keep.set('t.' + t.id, { at: Date.now(), docs: Object.values(t.docs) });
  }, 400);
}

async function enter(id) {
  if (T && T.id === id) return; if (T) leave();
  const lock = await lockFor(id); if (T && T.id === id) return;
  T = { id, lock, base: 'haiku1/' + lock.topic + '/', docs: {}, due: {}, seen: new Map(), on: null, crowd: '' };
  const old = keep.get('t.' + id); if (old && Date.now() - old.at < 4 * 864e5) (old.docs || []).forEach(accept);
  wires.forEach(w => w.start(T.base + '#')); clearInterval(beat); beat = setInterval(() => { wires.forEach(w => w.check()); hello(true); crowd(); const up = Net.linked(); if (up !== wasUp) { wasUp = up; if (Net.onLink) Net.onLink(up); } }, HEARTBEAT); crowd();
}
function leave() {
  if (!T) return; const t = T; send('here', { k: 'bye', id: word(8), from: Net.pid }); clearInterval(beat); clearTimeout(helloSoon); helloSoon = 0; Object.values(t.due).forEach(clearTimeout); mine = {};
  t.on = null; setTimeout(() => { if (T === t) { T = null; Net.peers = []; wires.forEach(w => w.stop()); } }, 500);   // let the last words out
}

/* ---------- the same calls net.js offers ---------- */

Net.start = async () => { Net.pid = keep.get('pid.web') || 'p' + word(11); keep.set('pid.web', Net.pid); return Net; };
Net.tell = patch => { Object.assign(mine, patch); Object.keys(mine).forEach(k => { if (mine[k] === null) delete mine[k]; }); hello(); };
Net.whoIs = p => p.by;
Net.at = id => (T && T.id === id ? Net.peers : []);
Net.here = (id, pid) => pid === Net.pid || (!!T && T.id === id && T.seen.has(pid));
Net.say = i => send('here', { k: 'say', id: word(8), from: Net.pid, i });
Net.open = async seat => { const id = word(6); await enter(id); put('table', { at: Date.now(), host: Net.pid, name: seat.name, status: 'open', round: 0, bots: [] }); await Net.sit(id, seat); return id; };
Net.sit = async (id, seat) => { await enter(id); put('seat.' + Net.pid, { at: Date.now(), name: seat.name, token: seat.token }); };
Net.stand = async id => { if (T && T.id === id) { if (T.docs['seat.' + Net.pid]) put('seat.' + Net.pid, null); keep.drop('t.' + id); clearTimeout(stashing); leave(); } };
Net.edit = async (id, patch) => { if (T && T.id === id && T.docs.table && T.docs.table.d) put('table', Object.assign({}, T.docs.table.d, patch)); };
Net.close = async id => { if (T && T.id === id) put('table', null); };
Net.watch = (id, on, fail) => { let live = true; enter(id).then(() => { if (!live || !T || T.id !== id) return; T.on = on; Object.keys(T.docs).forEach(tellApp); hello(true); }).catch(fail); return () => { live = false; if (T && T.id === id && T.on === on) T.on = null; }; };
Net.save = async (id, state) => { if (T && T.id === id) put('game', state, state.v, state.tag); return true; };
Net.wipe = id => { if (T && T.id === id) Object.keys(T.docs).forEach(k => wires.forEach(w => w.publish(T.base + k, new Uint8Array(0), true))); };   // leave nothing behind on the relays
Net.ask = () => {};
Net.tables = () => () => {};
Net.leave = leave;

document.addEventListener('visibilitychange', () => { if (!document.hidden && T) { wires.forEach(w => w.poke()); hello(true); } });
addEventListener('pageshow', e => { if (e.persisted && T) { wires.forEach(w => w.poke()); hello(true); } });
addEventListener('online', () => { if (T) wires.forEach(w => w.poke()); });
addEventListener('pagehide', () => { if (T) send('here', { k: 'bye', id: word(8), from: Net.pid }); });

window.Net = Net;
})();
