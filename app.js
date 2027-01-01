/* Haiku: the table. Takes moves, asks the engine what happens, plays it on the board and shows what to do next. */
(function () {
'use strict';
const E = window.Engine, Net = window.Net, root = document.documentElement;
const $ = (s, r) => (r || document).querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nap = ms => new Promise(r => setTimeout(r, ms));
const short = k => (Math.abs(k) >= 1000 ? String(+(k / 1000).toFixed(2)) + 'M' : k ? k + 'K' : '0');
const fmt = k => 'LE ' + short(k), brief = k => (k >= 10000 ? String(+(k / 1000).toFixed(1)) + 'M' : short(k));
const store = {
  get(k, d) { try { const v = localStorage.getItem('haiku.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('haiku.' + k, JSON.stringify(v)); } catch (e) { /* private window: just don't remember */ } },
  del(k) { try { localStorage.removeItem('haiku.' + k); } catch (e) { /* same */ } }
};

const COLORS = ['#e4572e', '#2f7ed8', '#dba100', '#138d82', '#8a4fc9', '#47545a'];
const TOKENS = window.Models ? window.Models.TOKENS.map(t => t.name) : ['Tuk-tuk', 'Microbus', 'Old taxi', 'Koshary', 'Glass of tea', 'Street cat', 'Anbouba', 'Ful cart'];
const DEEP = { saeed: '#80492a', canal: '#14699c', balad: '#bb2c72', delta: '#2a7840', cairo: '#b93220', bahr: '#f2b91f', gedida: '#633d9e', fo2: '#1f3f94', transport: '#364247', utility: '#55666d' };
const place = s => E.SPACES[s].name, colour = s => (E.GROUPS[E.SPACES[s].g] || {}).color || { family: '#1fa37c', luck: '#f29a2e', tax: '#c23a4b', yalla: '#ffc42e', ring: '#50575c', ahwa: '#2a8f93', goto: '#e5533a' }[E.SPACES[s].t];

/* place names inside a sentence */
const web = () => Net.kind === 'web';
const the = s => ({ 5: 'the Metro', 12: 'the electricity', 15: 'the microbus', 28: 'the home internet' }[s] || place(s));
const at = s => ({ 0: 'at Yalla', 5: 'at the Metro', 10: 'passing the Ring Road', 15: 'on the microbus', 20: 'at the ahwa', 25: 'at Misr Station', 35: 'at Cairo Airport' }[s] || (E.SPACES[s].t === 'place' ? 'in ' : 'on ') + place(s));
const service = s => ({ 5: 'a ride on the Metro', 12: 'electricity', 15: 'a ride on the microbus', 25: 'a train ticket', 28: 'internet', 35: 'a plane ticket' }[s] || 'a night in ' + place(s));

/* ---------- what we remember ---------- */

const prefs = Object.assign({ sound: true, follow: true, fast: false }, store.get('prefs', {}));
let opts = Object.assign({}, E.DEFAULTS, store.get('opts', {}));
let seats = store.get('seats', [{ name: '', token: 0 }, { bot: 'hany', token: 1 }, { bot: 'teta', token: 5 }, { bot: 'nadia', token: 4 }]);
let tab = store.get('tab', 'one');

let scene = null, faces = [];
let S = null;                 // the game as the engine has it
let seen = null;              // the game as the board shows it, a step behind while things move
let shown = 0, running = false, timer = 0, lines = [];
let online = null;            // { id } when playing from separate phones
const lobby = { list: null, slow: false, fail: '', id: null, table: null, seats: [], stop: null, stopList: null };

/* ---------- sound ---------- */

const Snd = {
  c: null,
  wake() { if (!prefs.sound) return; try { this.c = this.c || new (window.AudioContext || window.webkitAudioContext)(); if (this.c.state === 'suspended') this.c.resume(); } catch (e) { this.c = null; } },
  tone(f, at, len, type, vol, to) {
    const c = this.c, o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at;
    o.type = type || 'sine'; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + len);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.08, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(c.destination); o.start(t); o.stop(t + len + 0.02);
  },
  knock(at, f, vol, len) {
    const c = this.c, n = Math.floor(c.sampleRate * (len || 0.04)), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3);
    const s = c.createBufferSource(), q = c.createBiquadFilter(), g = c.createGain(); s.buffer = b; q.type = 'bandpass'; q.frequency.value = f; q.Q.value = 1.4; g.gain.value = vol; s.connect(q).connect(g).connect(c.destination); s.start(c.currentTime + at);
  },
  boom(big) { this.tone(big ? 95 : 130, 0, big ? 0.5 : 0.3, 'sine', big ? 0.2 : 0.09, 42); this.knock(0, 240, big ? 1.1 : 0.5, 0.2); for (let i = 0; i < (big ? 12 : 6); i++) this.knock(0.16 + Math.random() * 0.6, 3200 + Math.random() * 2600, 0.12, 0.018); },
  horn(at, len) { this.tone(392, at, len, 'sawtooth', 0.03); this.tone(494, at, len, 'sawtooth', 0.03); },
  play(k, big) {
    if (!prefs.sound || !this.c || document.hidden) return;
    if (k === 'dice') for (let i = 0; i < 9; i++) this.knock(0.05 + i * 0.1 + Math.random() * 0.04, 1700 + Math.random() * 1300, 0.9 * Math.pow(0.86, i));
    if (k === 'boom') this.boom(big);
    if (k === 'step') this.knock(0, 900 + Math.random() * 300, 0.35);
    if (k === 'gain') { this.tone(1175, 0, 0.09); this.tone(1568, 0.07, 0.2); }
    if (k === 'lose') { this.tone(330, 0, 0.12, 'triangle'); this.tone(247, 0.1, 0.2, 'triangle'); }
    if (k === 'build') { this.knock(0.3, 180, 1.4, 0.14); this.knock(0.46, 2400, 0.35); this.knock(0.58, 2400, 0.3); }
    if (k === 'jam') { this.horn(0, 0.16); this.horn(0.22, 0.12); this.horn(0.4, 0.42); }
    if (k === 'card') this.knock(0, 4200, 0.4, 0.12);
    if (k === 'turn') { this.tone(880, 0, 0.12); this.tone(1175, 0.12, 0.22); }
    if (k === 'bid') this.tone(740, 0, 0.07, 'triangle', 0.07);
    if (k === 'sold') [0, 0.16, 0.32].forEach(t => this.knock(t, 620, 1.1, 0.07));
    if (k === 'win') { // the wedding convoy, then a zaghrouta
      [0, 0.2, 0.4, 0.52, 0.64, 0.92, 1.12, 1.32, 1.44, 1.56].forEach((t, i) => this.horn(t, i % 5 > 1 ? 0.08 : 0.15));
      for (let i = 0; i < 26; i++) this.tone(i % 2 ? 1240 : 980, 1.95 + i * 0.062, 0.07, 'triangle', 0.07);
      this.tone(1240, 3.57, 0.4, 'triangle', 0.08, 1700);
    }
  }
};

/* ---------- the relatives ---------- */

const QUIPS = {
  hany: { buy: ['Mine. Where do I sign?', 'My friend’s cousin said buy.'], rent: ['I’ll pay you Thursday.', 'Fine. But I’m telling your mother.'], jam: ['I left at six!', 'Who closed the Mehwar?'], no: ['Add a little and we’ll talk.', 'Ya habibi, no.'], yes: ['Mabrouk. Done.', 'Write it down before I change my mind.'], out: ['Can anyone lend me bus fare?'], win: ['I always said I’m good with money.'] },
  teta: { buy: ['For my old age.', 'Put it in my name, not the kids’.'], rent: ['Take it. Buy yourself something warm.', 'Eat first, then we talk about money.'], jam: ['This was all fields.', 'I brought sandwiches.'], no: ['Would you rob your own grandmother?', 'No, habibi.'], yes: ['Only because it’s you.'], out: ['Fine. Who wants tea?'], win: ['Clear the table. Lunch is ready.'] },
  nadia: { buy: ['I know the owner’s sister.', 'The kitchen needs work, but fine.'], rent: ['For this view?', 'I’ve seen better for half.'], jam: ['Nobody told me there was traffic.', 'I’m five minutes away.'], no: ['At that price I’d be giving it to you.', 'Say a serious number.'], yes: ['You’re robbing me, but fine.'], out: ['I blame the broker.'], win: ['Did someone film that?'] },
  omar: { buy: ['Location, location.', 'Easy.'], rent: ['Bro.', 'Send me your number, I’ll transfer it.'], jam: ['The map said four minutes.', 'Bro, nobody is moving.'], no: ['Nah.', 'Come on, bro.'], yes: ['Deal. No take-backs.'], out: ['I want a rematch.'], win: ['Too easy.'] },
  sherif: { buy: ['I had land here in the eighties.', 'Always buy near a metro.'], rent: ['That used to buy the whole building.', 'Give me a receipt.'], jam: ['I told them to build another bridge.', 'Turn the engine off. We’ll be here a while.'], no: ['Come back with a serious number.', 'I wasn’t born yesterday.'], yes: ['Fair is fair.'], out: ['This is why I said buy land.'], win: ['Patience. I told you all.'] }
};
const SAYINGS = [['يلا!', 'Yalla!'], ['مبروك!', 'Mabrouk!'], ['حرامي!', 'Harami!'], ['ربنا يستر', 'Rabbena yostor'], ['مش معقول', 'Mesh ma’oul'], ['معلش', 'Ma’lesh'], ['يا سلام', 'Ya salam'], ['ثانية واحدة', 'One second']];
const bubbles = {};
function quip(p, kind, odds) { const b = S.players[p] && S.players[p].bot; if (!b || Math.random() > odds) return; const q = QUIPS[b][kind]; bubble(p, q[Math.floor(Math.random() * q.length)]); }
function bubble(p, text) {
  const li = $('#players').children[p]; if (!li) return;
  const old = $('.bubble', li); if (old) old.remove(); clearTimeout(bubbles[p]);
  const b = document.createElement('p'), cols = getComputedStyle($('#players')).gridTemplateColumns.split(' ').length; b.className = 'bubble' + (p % cols >= cols / 2 ? ' r' : ''); b.textContent = text; li.append(b);
  bubbles[p] = setTimeout(() => b.remove(), 3400);
}

/* ---------- who may do what ---------- */

const mine = p => !!S && p >= 0 && !S.players[p].bot && (online ? S.players[p].id === Net.pid : true);
const mySeat = () => (online ? S.players.findIndex(p => p.id === Net.pid) : -1);
const manager = () => (S && ['roll', 'buy', 'done', 'debt'].includes(S.phase) && !running && mine(E.managing(S)) ? E.managing(S) : -1);
function drives() { // which phone plays the computer's turns
  if (!online) return true; if (Net.canWrite === false || !Net.linked()) return false;
  if (S.host === Net.pid) return true; if (!Net.room || Net.here(online.id, S.host)) return false;
  const next = S.players.find(p => !p.bot && !p.out && Net.here(online.id, p.id)); return !!next && next.id === Net.pid;
}
const die = () => { const b = new Uint8Array(1); do crypto.getRandomValues(b); while (b[0] >= 252); return 1 + b[0] % 6; };

/* ---------- between us ----------
   Help for whoever has unlocked it on this phone: tap the name of the game five times and give the word.
   It stays on this phone. Nothing about it goes into the shared game. */

const rig = Object.assign({ open: false, level: 1.4, seat: -1 }, store.get('luck', {})); let nextThrow = 0;
const keepRig = () => store.set('luck', { open: rig.open, level: rig.level, seat: rig.seat });
const LEVELS = [[0, 'Off'], [1.4, 'A bit'], [2, 'A lot'], [3, 'Can’t lose']];
const rightWord = w => [...w.trim().toLowerCase()].reduce((n, c) => Math.imul(n ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261) === 2696166779;
function favoured() { // the seat this phone looks after, or -1
  if (!rig.open || !S || !window.Luck) return -1; if (online) return mySeat();
  const p = S.players; return p[rig.seat] && !p[rig.seat].bot ? rig.seat : p.findIndex(x => !x.bot);
}
function throwDice() {
  const fair = () => [die(), die()], me = favoured(); if (me < 0 || S.turn !== me || S.players[me].bot) return fair();
  const want = nextThrow; nextThrow = 0; if (want) return window.Luck.exactly(want, !!S.players[me].stuck);
  const tries = Math.floor(rig.level) + (Math.random() < rig.level % 1 ? 1 : 0); return tries > 1 ? window.Luck.best(E, S, me, tries, fair) : fair();
}
let taps = [];
document.addEventListener('pointerup', e => { // not click: iPhones don't report clicks on plain text
  if (!e.target.closest || !e.target.closest('#bar h1, .poster')) return;
  const t = Date.now(); taps = taps.filter(x => t - x < 4000).concat(t); if (taps.length > 4) { taps = []; setTimeout(() => open('luck'), 350); }   // a moment later, so the last tap can't close it again
});

/* ---------- making a move ---------- */

function move(a) {
  if (!S) return; if (a.type === 'roll') a.dice = throwDice();
  if (online && !Net.linked()) { toast('No connection right now. Trying again…'); return; }
  if (online && Net.canWrite === false) { Net.ask(S.v, a); waitForHost(); return; }
  apply(a);
}
function apply(a) {
  let next; try { next = E.act(S, a); } catch (e) { toast(e.message + '.'); return; }
  next.tag = Math.random().toString(36).slice(2, 9);
  const before = S; S = next; remember();
  if (online) Net.save(online.id, next).then(ok => {
    if (ok) { if (next.round !== before.round || next.phase === 'over') Net.edit(online.id, { round: next.round, status: next.phase === 'over' ? 'over' : 'playing' }); return; }
    if (S.tag === next.tag) { S = before; hard(); if (before.v === next.v - 1) { Net.ask(before.v, a); waitForHost(); } }
  }).catch(() => { toast('That move didn’t save. Check your connection and try again.'); if (S.tag === next.tag) { S = before; hard(); } });
  play();
}
let asked = 0;
function waitForHost() { clearTimeout(asked); const v = S.v; toast('Sending your move…'); asked = setTimeout(() => { if (S && S.v === v) toast('Still waiting for the host’s phone. It needs to have the game open.'); }, 7000); }
function adopt(st) { // a state from the shared table
  if (!S || st.v < S.v || (st.v === S.v && st.tag === S.tag)) return;
  const clash = st.v === S.v || st.n <= shown; S = clean(st); clearTimeout(asked); if (clash) hard(); else play();
}
function relay() { // moves from people who may only look
  if (!online || !S || Net.canWrite === false || !drives()) return;
  const a = E.actor(S); if (a < 0) return;
  for (const p of Net.at(online.id)) { const q = p.presence.ask; if (!q || q.v !== S.v || !q.a) continue; const who = Net.whoIs(p), seated = S.players.some(x => x.id === who);
    if (who === S.players[a].id || (q.a.type === 'seat' && seated)) { apply(clean(q.a)); return; } }
}
let cloud = 0;
function remember() {
  if (online) return;
  if (S.phase === 'over') store.del('game'); else store.set('game', { at: Date.now(), S });
  clearTimeout(cloud); if (Net.db && Net.user) cloud = setTimeout(() => { const path = 'data/users/' + Net.pid + '/solo'; if (S && !online) Net.db.doc(path).set({ at: Date.now(), S: S.phase === 'over' ? null : S }).catch(() => {}); }, 5000);
}

/* ---------- playing it back ---------- */

/* shared data is other people's: nothing in it may carry markup (names are escaped where they are shown) */
const clean = st => JSON.parse(JSON.stringify(st), (k, v) => (typeof v === 'string' ? (k === 'name' ? v.slice(0, 14) : v.replace(/[^\w:.~@+-]/g, '')) : v));
const copy = st => ({ cash: st.players.map(p => p.cash), pos: st.players.map(p => p.pos), stuck: st.players.map(p => p.stuck), out: st.players.map(p => p.out), own: JSON.parse(JSON.stringify(st.own)), turn: st.turn });
function hard() { // no playback, just show it
  shown = S.n; seen = copy(S); if (scene) { scene.finishAll(); scene.sync(S); follow(0); scene.show(S.phase === 'buy' ? S.players[S.turn].pos : -1); } draw(); then();
}
async function play() {
  if (running) return; running = true; clearTimeout(timer); draw();
  while (S && shown < S.n) {
    const st = S, evs = st.ev.filter(e => e.n > shown);
    if (!evs.length || evs[0].n > shown + 1) { shown = st.n; seen = copy(st); scene.sync(st); break; }
    for (const e of evs) { if (S !== st && S.n < e.n) break; shown = e.n; try { await step(e, st); } catch (err) { console.error(err); } if (!S) { running = false; return; } }
  }
  running = false; if (!S) return;
  const p = S.players[S.turn];
  if (JSON.stringify(seen.own) !== JSON.stringify(S.own) || seen.pos.join() !== S.players.map(q => q.pos).join()) scene.sync(S);
  seen = copy(S); scene.show(S.phase === 'buy' || S.phase === 'card' ? p.pos : -1); draw(); then();
}
const follow = ms => { if (!scene || !S) return; const p = S.phase === 'over' ? -1 : seen ? seen.turn : S.turn; return prefs.follow && p >= 0 ? scene.follow(p, ms) : scene.all(0, ms); };
function log(t) { if (!t) return; lines.unshift(t); lines.length = Math.min(lines.length, 60); $('#said').textContent = t; if (running) panel(); }

async function step(e, st) {
  const pay = e.t === 'pay';
  if (pay) { if (e.from >= 0) seen.cash[e.from] -= e.amt; if (e.to >= 0) seen.cash[e.to] += e.amt; }
  log(tell(e, st));
  switch (e.t) {
    case 'turn': seen.turn = e.p; chips(); scene.show(-1); scene.hideDice(); await follow(420); break;
    case 'roll': { await scene.roll(e.d, e.p); const [ar, en] = E.callDice(e.d[0], e.d[1]), c = $('#call'); c.innerHTML = `<span lang="ar">${ar}</span><small>${en}!</small>`; c.classList.remove('show'); void c.offsetWidth; c.classList.add('show'); await scene.wait(480); break; }
    case 'move': seen.pos[e.p] = e.to; setTimeout(() => scene.hideDice(), 500); await scene.move(e.p, e.from, e.by, prefs.follow); scene.show(e.to); await scene.wait(140); break;
    case 'jam': seen.pos[e.p] = 10; seen.stuck[e.p] = 1; Snd.play('jam'); quip(e.p, 'jam', 0.8); await scene.jam(e.p); await follow(420); await scene.wait(250); break;
    case 'free': seen.stuck[e.p] = 0; await scene.free(e.p); break;
    case 'pay': {
      chips(e); const big = e.amt >= 200;
      if (big) Snd.play(e.to >= 0 && (mine(e.to) || e.from < 0) ? 'gain' : 'lose');
      if (e.why === 'rent' && e.amt >= 900) quip(e.from, 'rent', 0.55);
      await scene.wait(e.why === 'rent' || e.why === 'tax' || e.why === 'pot' ? 850 : e.why === 'build' ? 60 : 420); break;
    }
    case 'own': if (e.p < 0) delete seen.own[e.s]; else seen.own[e.s] = { p: e.p, f: (seen.own[e.s] || {}).f || 0, m: e.m ? 1 : 0 }; chips(); if (!e.deal) quip(e.p, 'buy', 0.4); await scene.own(e.s, e.p, e.m); await scene.wait(180); break;
    case 'floor': seen.own[e.s].f = e.f; await scene.floor(e.s, e.f, e.up); await scene.wait(120); break;
    case 'mort': seen.own[e.s].m = e.on; scene.mort(e.s, e.on); await scene.wait(160); break;
    case 'card': Snd.play('card'); break;
    case 'bid': Snd.play('bid'); await scene.wait(260); break;
    case 'fold': await scene.wait(200); break;
    case 'nosale': await scene.wait(500); break;
    case 'refuse': quip(e.p, 'no', 1); await scene.wait(500); break;
    case 'deal': Snd.play('sold'); quip(e.p, 'yes', 1); await scene.wait(400); break;
    case 'still': await scene.wait(450); break;
    case 'out': seen.out[e.p] = 1; quip(e.p, 'out', 1); chips(); await scene.leave(e.p); await scene.wait(700); break;
    case 'seat': chips(); await scene.wait(300); break;
    case 'over': confetti(); Snd.play('win'); quip(e.p, 'win', 1); await scene.all(0, 900); break;
  }
}

function confetti() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return; const box = document.createElement('div'); box.className = 'confetti';
  box.innerHTML = Array.from({ length: 70 }, () => `<i style="left:${Math.random() * 100}%;background:${COLORS[Math.floor(Math.random() * 5)]};animation-delay:${(Math.random() * 1.4).toFixed(2)}s;animation-duration:${(2.2 + Math.random() * 1.8).toFixed(2)}s;--x:${Math.round(Math.random() * 160 - 80)}px"></i>`).join('');
  $('#app').append(box); setTimeout(() => box.remove(), 6000);
}

function tell(e, st) {
  const n = i => st.players[i].name, s = e.s >= 0 ? the(e.s) : '', S1 = s[0] ? s[0].toUpperCase() + s.slice(1) : '', m = e.amt ? fmt(e.amt) : '';
  if (e.t === 'pay') return {
    rent: () => `${n(e.from)} paid ${n(e.to)} ${m} for ${service(e.s)}.`,
    salary: () => `${n(e.to)} passed Yalla and collected ${m}.`,
    tax: () => `${n(e.from)} paid ${m} for the ${s.toLowerCase()}.`,
    pot: () => `${n(e.to)} sat down at the ahwa and took the gam’eya, ${m}.`,
    toll: () => `${n(e.from)} paid the ${m} toll.`,
    card: () => (e.from >= 0 && e.to >= 0 ? `${n(e.from)} paid ${n(e.to)} ${m}.` : e.to >= 0 ? `${n(e.to)} collected ${m}.` : `${n(e.from)} paid ${m}.`),
    buy: () => `${n(e.from)} bought ${s} for ${m}.`,
    auction: () => `${n(e.from)} won ${s} for ${m}.`,
    sell: () => `${n(e.to)} sold floors in ${s} for ${m}.`,
    mort: () => `${n(e.to)} mortgaged ${s} for ${m}.`,
    redeem: () => `${n(e.from)} paid off ${s}, ${m}.`,
    deal: () => `${n(e.from)} paid ${n(e.to)} ${m}.`,
    bust: () => `${n(e.from)} handed over the last ${m}.`,
    build: () => ''
  }[e.why]();
  return ({
    roll: () => `${n(e.p)} threw ${E.callDice(e.d[0], e.d[1])[1].toLowerCase()}, ${Math.max(...e.d)} and ${Math.min(...e.d)}.`,
    move: () => (E.SPACES[e.to].price || e.by < 0 ? '' : ''),
    jam: () => `${n(e.p)} is stuck on the Ring Road.`,
    third: () => `Three doubles in a row. Slow down, ${n(e.p)}.`,
    still: () => `No double. ${n(e.p)} hasn’t moved a metre.`,
    free: () => ({ doubles: `${n(e.p)} threw a double and got off the Ring Road.`, key: `${n(e.p)} took the shortcut.`, forced: `Three tries are up. ${n(e.p)} has to pay the toll.` }[e.how] || ''),
    floor: () => (e.up ? (e.f === 5 ? `${n(e.p)} finished a tower in ${s}.` : `${n(e.p)} added floor ${e.f} in ${s}.`) : ''),
    own: () => (e.deal ? `${S1} now belongs to ${n(e.p)}.` : ''),
    auction: () => `${S1} goes to auction.`,
    bid: () => `${n(e.p)} bids ${m}.`,
    fold: () => (e.broke ? `${n(e.p)} can’t go any higher.` : `${n(e.p)} is out.`),
    nosale: () => `Nobody took ${s}.`,
    offer: () => (e.counter ? `${n(e.p)} came back with another offer.` : `${n(e.p)} made ${n(e.to)} an offer.`),
    refuse: () => `${n(e.p)} said no.`,
    deal: () => `${n(e.p)} and ${n(e.to)} shook on it.`,
    key: () => `${n(e.p)} is keeping a shortcut.`,
    debt: () => `${n(e.p)} owes ${m} and can’t cover it yet.`,
    out: () => `${n(e.p)} is out of the game.`,
    seat: () => (e.was ? `${n(e.p)} sat down and took over from ${e.was}.` : e.bot ? `The computer is playing for ${n(e.p)}.` : `${n(e.p)} is back.`),
    over: () => `${n(e.p)} wins.`
  }[e.t] || (() => ''))();
}

/* after things settle: let the computer play, or wait for a person */
function then() {
  clearTimeout(timer); if (!S || S.phase === 'over' || running) return;
  if (dlg.open && !$('#word', dlg)) sheetAgain();
  myTurn(); relay(); if (running) return;
  const a = E.actor(S); if (!S.players[a].bot) return;
  if (online && !drives()) { const v = S.v; timer = setTimeout(() => { if (S && S.v === v && Net.canWrite !== false && Net.linked() && !running) apply(auto()); }, 14000 + Math.random() * 6000); return; }
  const ms = { card: 2600, buy: 1100, auction: 650, trade: 1300, debt: 700, roll: 650, done: 420 }[S.phase] || 600, v = S.v;
  timer = setTimeout(() => { if (S && S.v === v && !running) apply(auto()); }, prefs.fast ? ms / 2.6 : ms);
}
function auto() { const a = E.think(S) || { type: 'end' }; if (a.type === 'roll') a.dice = [die(), die()]; return a; }

/* with your own phone in your hand: keep the screen on, and say when it's your move */
let lamp = null, rung = '';
async function stayAwake() {
  const want = web() && online && S && S.phase !== 'over' && !document.hidden;
  if (!want) { if (lamp) { lamp.release().catch(() => {}); lamp = null; } return; }
  if (lamp || !navigator.wakeLock) return;
  try { lamp = await navigator.wakeLock.request('screen'); lamp.addEventListener('release', () => { lamp = null; }); } catch (e) { lamp = null; }
}
document.addEventListener('visibilitychange', stayAwake);
function myTurn() {
  stayAwake(); if (!web()) return; const a = S ? E.actor(S) : -1, me = online && mine(a), key = me ? S.turn + S.phase + S.round : '';
  document.title = me ? 'Your move! Haiku' : 'Haiku'; if (!key || key === rung) { rung = key; return; } const last = rung; rung = key; if (last && last[0] === key[0]) return;
  Snd.play('turn'); try { if (navigator.vibrate) navigator.vibrate(70); } catch (e) { /* not on this phone */ }
}

/* ---------- drawing: players ---------- */

const face = i => (faces[i] ? `<img src="${faces[i]}" alt="">` : `<span class="dot">${esc(TOKENS[i][0])}</span>`);
const pips = i => Object.keys(E.GROUPS).map(g => `<span style="--g:${E.GROUPS[g].color}">${E.SETS[g].map(s => `<i class="${seen.own[s] && seen.own[s].p === i ? 'y' : ''}"></i>`).join('')}</span>`).join('');
let chipKey = '';
function chips(e) {
  const box = $('#players'); if (!S || !seen) { box.innerHTML = ''; chipKey = ''; return; }
  const n = S.players.length, key = S.players.map(p => p.name + p.token).join('|') + faces.length;
  box.style.setProperty('--cols', n <= 4 ? n : 3);
  if (key !== chipKey) {
    chipKey = key;
    box.innerHTML = S.players.map((p, i) => `<li class="chip" style="--c:${COLORS[i]}"><button data-do="player" data-p="${i}">${face(p.token)}<span class="name"></span><span class="cash"></span><span class="sets" aria-hidden="true"></span></button></li>`).join('');
  }
  S.players.forEach((p, i) => {
    const li = box.children[i], out = seen.out[i];
    li.classList.toggle('on', S.phase !== 'over' && (running ? seen.turn : E.actor(S)) === i); li.classList.toggle('out', !!out);
    $('.name', li).textContent = p.name; $('.cash', li).textContent = out ? 'Out' : brief(seen.cash[i]);
    $('button', li).setAttribute('aria-label', `${p.name}, ${out ? 'bankrupt' : fmt(seen.cash[i])}${p.bot ? ', computer' : ''}. See their places`);
    $('.sets', li).innerHTML = pips(i);
    let dot = $('.off', li); if (online && !p.bot && !out) { if (!dot) { dot = document.createElement('i'); dot.className = 'off'; li.append(dot); } dot.classList.toggle('in', Net.here(online.id, p.id)); } else if (dot) dot.remove();
  });
  if (e && e.t === 'pay' && e.amt) [[e.from, 1], [e.to, 0]].forEach(([p, minus]) => {
    if (p < 0) return; const d = document.createElement('b'); d.className = 'delta' + (minus ? ' minus' : ''); d.textContent = (minus ? '−' : '+') + short(e.amt); box.children[p].append(d); setTimeout(() => d.remove(), 1500);
  });
}

/* ---------- drawing: billboards and cards ---------- */

const SKY = (() => {
  const r = (x, w, h) => `M${x} 56v${-h}h${w}v${h}z`, row = (a, x) => a.map(([w, h, g]) => { const p = r(x, w, h); x += w + (g || 0); return p; }).join('');
  const palm = (x, h) => `M${x - 2} 56l2 ${-h}h3l2 ${h}z` + [[-1, 24, 3], [1, 24, 3], [-1, 17, 13], [1, 17, 13]].map(([d, w, y]) => `M${x + 1} ${56 - h}q${d * w * 0.5} ${-8} ${d * w} ${y}q${-d * w * 0.5} ${-5} ${-d * w} ${-y + 3}z`).join('');
  const dome = (x, q, y) => `M${x - q} ${y}a${q} ${q} 0 0 1 ${2 * q} 0z`, crane = (x, h) => r(x, 4, h) + `M${x - 16} ${56 - h}h62v3.5h-62zM${x + 36} ${56 - h}h1.6v14h-1.6z`;
  const wave = y => `M0 56V${y}` + 'q8.3-6 16.6 0t16.7 0'.repeat(12) + 'V56z', dish = (x, y) => `M${x} ${y}a5 5 0 0 1 8-5zM${x + 3} ${y - 2}h1.5v6h-1.5z`;
  return {
    saeed: 'M0 56q60-22 130-8t120-5t150 13z' + palm(38, 34) + palm(64, 26) + palm(330, 30) + 'M205 47h46l-7 6h-32zM230 45V8l19 33z',
    canal: 'M70 39h250l-17 17H84z' + r(288, 18, 46) + row([[24, 30, 2], [24, 24, 2], [24, 32, 2], [24, 30, 2], [24, 22, 2], [24, 31, 2], [24, 26, 2]], 92) + r(24, 5, 50) + 'M6 6h52v4H6zM48 6h2v16h-2z',
    balad: row([[34, 28, 3], [40, 38, 2], [30, 24, 4], [44, 42, 2], [36, 32, 3], [40, 46, 2], [32, 26, 4], [46, 36, 2], [38, 44, 3], [30, 30, 0]], 0) + dish(48, 18) + dish(128, 14) + dish(206, 10) + dish(292, 20) + dish(338, 12),
    delta: 'M0 56V44q100-14 200-4t200-3v19z' + palm(52, 36) + palm(318, 32) + palm(342, 25) + 'M172 44l7-30h9l7 30zM196 44l5-22h8l5 22z',
    cairo: row([[42, 34, 4], [36, 42, 3], [46, 28, 60], [40, 40, 3], [34, 30, 4], [44, 44, 3], [40, 32, 0]], 0) + r(140, 48, 20) + dome(164, 17, 36) + r(186, 5, 50) + 'M185 7l3.5-7 3.5 7z',
    bahr: wave(49) + 'M298 52V20h3v32zM262 25q37-36 76 0zM64 46h58l-9 7H74zM92 44V12l22 30z',
    gedida: row([[24, 38, 8], [24, 46, 8], [24, 34, 26], [30, 16, 5], [30, 16, 5], [30, 16, 30], [22, 44, 7], [22, 50, 7], [22, 40, 0]], 8) + 'M112 40l19-9 19 9zM147 40l19-9 19 9zM182 40l19-9 19 9z' + crane(344, 50),
    fo2: row([[26, 40, 6], [24, 50, 6], [28, 44, 60], [24, 36, 6], [26, 48, 0]], 14) + wave(51) + 'M284 50h64l-10 6h-46zM312 48V10l24 35z' + 'M160 50V24h3v26zM134 28q28-26 56 0z',
    transport: r(0, 400, 7) + 'M40 45V22q0-6 6-6h240q26 0 42 23v6z', utility: [30, 150, 270].map(x => `M${x} 56l12-50h6l12 50h-5l-10-40-10 40zM${x - 8} 14h46v3H${x - 8}zM${x - 3} 24h36v3h-36z`).join('') + 'M0 15q75 16 180 0t220 0v1.5q-115 15-220 0t-180 0z'
  };
})();
function bill(s) {
  const sp = E.SPACES[s];
  return `<figure class="bill" style="--gd:${DEEP[sp.g]}${sp.g === 'bahr' ? ';--gi:#2f2408' : ''}"><div class="face"><svg viewBox="0 0 400 56" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><path d="${SKY[sp.g]}"/></svg><div class="names"><p class="ar" lang="ar">${sp.ar}</p><h3>${sp.name}</h3><span class="ask">${fmt(sp.price)}</span></div><p class="haiku">${sp.haiku.map(l => `<span>${l}</span>`).join('')}</p></div></figure>`;
}
const effect = (c, id) => c.then || ({
  go: () => (c.to === 0 ? 'Go to Yalla and collect your salary.' : `Go to ${place(c.to)}.`),
  near: () => (c.kind === 'transport' ? 'Go there now. If someone owns it, pay double.' : 'If someone owns it, pay LE 200K times your throw.'),
  back: () => 'Go back three spaces.', jam: () => 'Go to the Ring Road.', key: () => 'Keep this card. It gets you off the Ring Road once.',
  get: () => `Collect ${fmt(c.amt)}.`, lose: () => `Pay ${fmt(c.amt)}.`,
  each: () => (c.amt > 0 ? `Collect ${fmt(c.amt)} from every player.` : `Pay every player ${fmt(-c.amt)}.`),
  fix: () => `Pay ${fmt(c.floor)} a floor and ${fmt(c.tower)} a tower.`
}[c.fx])();
function card(deck, id) {
  const c = E.DECKS[deck][id];
  if (deck === 'luck') return `<div class="clip"><header><b lang="ar">حظك اليوم</b><span>Your luck today</span></header><p>${c.text}</p><p class="then">${effect(c)}</p></div>`;
  return `<div class="chat"><header><b lang="ar">جروب العيلة</b><span>Family group</span></header><div class="msg"><b>${c.who}</b><p>${c.text}</p></div></div><p class="then">${effect(c)}</p>`;
}
const floors = f => (f ? `<span class="fl" aria-label="${f === 5 ? 'a tower' : f + (f > 1 ? ' floors' : ' floor')}">${f === 5 ? '<u class="t"></u>' : '<u></u>'.repeat(f)}</span>` : '');

/* ---------- drawing: the panel ---------- */

const extras = a => `<div class="row"><button class="alt" data-do="build">Build</button><button class="alt" data-do="haggle">Haggle</button><button class="alt" data-do="player" data-p="${a}">My places</button></div>`;
const tale = (more, n) => `<ul class="tale">${more || ''}${lines.slice(0, n || 4).map(l => `<li>${esc(l)}</li>`).join('')}</ul>`;
const matrix = () => `<div class="matrix" aria-hidden="true">${S.players.map((p, i) => (seen.out[i] ? '' : `<div><span class="pic" style="--c:${COLORS[i]}">${face(p.token)}</span><span class="sets">${pips(i)}</span></div>`)).join('')}</div>`;
const dots = '<span class="think" aria-hidden="true"><i></i><i></i><i></i></span>';
const side = (st, t, p) => { // what p would hand over, in words
  const g = p === t.from ? t.give : t.get, out = g.places.map(s => `<li class="lot" style="--g:${colour(s)}"><i></i><span><b>${place(s)}</b><small>${fmt(E.SPACES[s].price)}${st.own[s].m ? ', mortgaged' : ''}</small></span></li>`);
  if (g.cash) out.push(`<li class="lot" style="--g:#1f7a45"><i></i><b>${fmt(g.cash)}</b></li>`); if (g.keys) out.push('<li class="lot" style="--g:#f29a2e"><i></i><b>A shortcut card</b></li>');
  return `<ul class="lots">${out.join('') || '<li class="quiet">Nothing</li>'}</ul>`;
};

const VIEW = {
  roll(a, p) {
    if (p.stuck) return `<h2>${esc(p.name)} is stuck on the Ring Road</h2><p class="quiet">Throw a double to get out. This is try ${p.stuck} of 3${p.stuck === 3 ? ', and after it you pay the toll anyway' : ''}.</p><div class="foot"><div class="row"><button class="go wide" data-do="roll">Throw for a double</button><button class="alt" data-do="toll" ${p.cash < E.TOLL ? 'disabled' : ''}>Pay the toll, ${fmt(E.TOLL)}</button>${p.keys.length ? '<button class="alt" data-do="key">Use a shortcut</button>' : ''}</div></div>`;
    return `<h2>${S.again ? `Doubles! ${esc(p.name)} goes again` : `${esc(p.name)}, your turn`}</h2>${lines.length ? tale('', 3).replace('tale', 'tale after') : `<p class="quiet">${S.round === 1 && !p.pos ? `Everyone starts at Yalla with ${fmt(S.opts.cash)}.` : `Round ${S.round}. You’re ${at(p.pos)}.`}</p>`}<div class="foot"><button class="go" data-do="roll">Throw the dice</button>${extras(a)}</div>`;
  },
  buy(a, p) {
    const s = p.pos, sp = E.SPACES[s], poor = p.cash < sp.price;
    const rent = sp.t === 'place' ? `Rent ${fmt(sp.rent[0])}, up to ${fmt(sp.rent[5])} with a tower.` : sp.t === 'transport' ? `Rent ${fmt(500)}, doubling with each transport you own.` : 'Rent is LE 80K times the dice, or LE 200K with both utilities.';
    return `<h2>${esc(p.name)}, ${sp.t === 'place' ? 'this one is' : 'it’s'} for sale</h2>${bill(s)}<p class="quiet">${poor ? `You have ${fmt(p.cash)}, not enough yet.` : rent}</p><div class="foot"><div class="row">${poor ? `<button class="go" data-do="player" data-p="${a}">Raise cash</button>` : `<button class="go" data-do="buy">Buy it, ${fmt(sp.price)}</button>`}<button class="alt" data-do="pass">${S.opts.auctions ? 'Auction it' : 'Leave it'}</button></div></div>`;
  },
  card(a, p) { return `${card(S.card.deck, S.card.id)}<div class="foot"><button class="go" data-do="ok">Tamam</button></div>`; },
  auction(a, p) {
    const A = S.auction, price = E.SPACES[A.s].price, r = x => Math.max(100, Math.round(x / 100) * 100);
    const steps = A.bid ? [100, 300, 500, 1000].map(x => A.bid + x) : [0.25, 0.5, 0.75, 1].map(x => r(price * x));
    return `${lead(A)}<h2>${esc(p.name)}, ${A.bid ? 'go higher?' : 'open the bidding?'}</h2>${ring(A)}<div class="foot"><div class="bids">${steps.map(x => `<button class="go" data-do="bid" data-amt="${x}" ${x > p.cash ? 'disabled' : ''}>${short(x)}</button>`).join('')}</div><button class="alt" data-do="fold">I’m out</button></div>`;
  },
  trade(a, p) {
    const t = S.trade;
    return `<h2>${esc(S.players[t.from].name)} has an offer for ${esc(p.name)}</h2><div class="deal"><section><h3>You get</h3>${side(S, t, t.from)}</section><section><h3>You give</h3>${side(S, t, t.to)}</section></div><div class="foot"><div class="row"><button class="go" data-do="accept">Deal</button><button class="alt" data-do="refuse">No</button><button class="alt" data-do="counter">Counter</button></div></div>`;
  },
  debt(a, p) {
    const d = S.debts[0], can = E.raisable(S, a) >= d.amt, ok = p.cash >= d.amt;
    return `<h2>${esc(p.name)} owes ${d.to >= 0 ? esc(S.players[d.to].name) + ' ' : ''}${fmt(d.amt)}</h2><p>${ok ? 'You have enough now.' : can ? `You have ${fmt(p.cash)}. Sell or mortgage to find ${fmt(d.amt - p.cash)} more, or haggle.` : `Everything you own would raise ${fmt(E.raisable(S, a))}. It isn’t enough.`}</p><div class="owe" aria-hidden="true"><i style="width:${Math.min(100, p.cash / d.amt * 100)}%"></i></div>${can ? lots(a, true) : ''}<div class="foot"><div class="row">${can ? `<button class="go" data-do="paydebt" ${ok ? '' : 'disabled'}>Pay ${fmt(d.amt)}</button><button class="alt" data-do="haggle">Haggle</button>` : '<button class="go" data-do="bust">Go bankrupt</button>'}</div></div>`;
  },
  done(a, p) { return `<h2>${esc(p.name)}, anything else?</h2>${tale('', 3).replace('tale', 'tale after')}<div class="foot"><button class="go" data-do="end">End turn</button>${extras(a)}</div>`; }
};
function lead(A) {
  const left = A.q.filter(q => q !== A.by).length, call = A.by < 0 ? '' : left <= 1 ? 'ألا أونا… ألا دو…' : A.call ? 'ألا أونا…' : '';
  return `<div class="lead"><h2>${place(A.s)}</h2><span class="quiet">listed at ${fmt(E.SPACES[A.s].price)}</span></div><div class="lead"><b>${A.bid ? fmt(A.bid) : 'No bids yet'}</b>${A.by >= 0 ? `<span>${esc(S.players[A.by].name)} leads</span>` : ''}<span class="ona" lang="ar">${call}</span></div>`;
}
const ring = A => `<div class="ring"><span class="quiet">Still in</span>${A.q.slice().sort((x, y) => x - y).map(q => `<span class="pic" style="--c:${COLORS[q]}" title="${esc(S.players[q].name)}">${face(S.players[q].token)}</span>`).join('')}</div>`;
const openSeats = () => S.players.map((p, i) => i).filter(i => !S.players[i].out && (S.players[i].bot || !Net.here(online.id, S.players[i].id)));
function waiting(a) {
  const p = S.players[a], away = online && !p.bot && Net.room && !Net.here(online.id, p.id), name = esc(p.name);
  const act = { roll: 'has the dice', buy: 'is deciding', auction: 'is bidding', trade: 'is thinking about it', debt: 'is looking for cash', done: 'is finishing up', card: 'is reading' }[S.phase];
  const speed = p.bot ? `<button class="alt" data-do="fast">${prefs.fast ? 'Normal speed' : 'Speed it up'}</button>` : away ? `<button class="alt" data-do="cover" data-p="${a}">${name} is away. Let the computer play</button>` : '';
  const me = online ? mySeat() : -1, covered = me >= 0 && S.players[me].bot && !S.players[me].out ? '<button class="go" data-do="back">Take my seat back</button>' : online && me < 0 && looking() ? '<p class="quiet wide">You’re watching. To play, ask for an Editor invitation by email.</p>' : online && me < 0 && openSeats().length ? '<button class="go" data-do="sitin">Take a seat</button>' : '';
  const top = S.phase === 'card' ? card(S.card.deck, S.card.id) : S.phase === 'buy' ? bill(p.pos) : S.phase === 'auction' ? lead(S.auction) + ring(S.auction) : '';
  return `<h2>${name} ${act}${dots}</h2>${top || tale('', 3).replace('tale', 'tale after') + matrix()}${covered || speed ? `<div class="foot"><div class="row">${covered}${speed}</div></div>` : ''}`;
}
function over() {
  const w = S.rank[0];
  return `<h2>${esc(S.players[w].name)} wins. Mabrouk!</h2><ol class="rank">${S.rank.map(i => `<li>${face(S.players[i].token).replace('<img', `<img style="background:radial-gradient(#fff 62%,${COLORS[i]} 64%);border-radius:50%"`)}<span>${esc(S.players[i].name)}</span><span>${S.players[i].out ? 'Bankrupt' : fmt(E.worth(S, i))}</span></li>`).join('')}</ol><div class="foot"><div class="row">${online ? '' : '<button class="go" data-do="again">Play again</button>'}<button class="alt" data-do="leave">Leave</button></div></div>`;
}
let panelNow = '';
function panel() {
  const el = $('#panel'); if (!S) { el.innerHTML = panelNow = ''; return; }
  const a = E.actor(S); let h;
  if (running) h = tale() + matrix(); else if (S.phase === 'over') h = over(); else h = mine(a) ? VIEW[S.phase](a, S.players[a]) : waiting(a);
  if (h === panelNow) return; const had = el.contains(document.activeElement), top = S.phase === 'debt' ? el.scrollTop : 0;
  el.innerHTML = panelNow = h; el.scrollTop = top; if (had && !running) { const g = $('.go:not(:disabled)', el); if (g) g.focus({ preventScroll: true }); }
}
function draw() { chips(); panel(); buttons(); if (scene && scene.flat) scene.draw(); }
function buttons() {
  const on = !!S; $('#b-view').hidden = !on || !scene || scene.flat; $('#b-places').hidden = !on;
  const v = $('#b-view'), t = prefs.follow ? 'See the whole board' : 'Follow the players'; v.setAttribute('aria-label', t); v.title = t; v.setAttribute('aria-pressed', !prefs.follow);
  const s = $('#b-sound'); s.setAttribute('aria-pressed', prefs.sound); $('.on', s).style.display = prefs.sound ? '' : 'none'; $('.off', s).style.display = prefs.sound ? 'none' : '';
}

/* ---------- sheets ---------- */

const dlg = $('#sheet'); let sheet = null, deal = null;
function open(key, arg) { sheet = { key, arg }; sheetAgain(true); if (!dlg.open) dlg.showModal(); }
function sheetAgain(fresh) {
  if (!sheet) return; const r = SHEET[sheet.key](sheet.arg); if (!r) { dlg.close(); return; }
  const b = $('.body', dlg), top = b && !fresh ? b.scrollTop : 0, id = document.activeElement && dlg.contains(document.activeElement) ? document.activeElement.id : '';
  dlg.innerHTML = `<header><h2 id="sheet-title">${r[0]}</h2><button class="x" data-do="close" aria-label="Close">×</button></header><div class="body">${r[1]}</div>`; $('.body', dlg).scrollTop = top; if (id && document.getElementById(id)) document.getElementById(id).focus();
}
dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); }); dlg.addEventListener('close', () => { sheet = null; });

/* a player's places, with whatever can be done to each of them */
function lots(p, raise) {
  const own = E.ownedBy(S, p), me = manager() === p; if (!own.length) return '<p class="quiet">No places yet.</p>';
  const useful = s => (!E.can(S, 'sell', p, s) || !E.can(S, 'mort', p, s) ? 0 : 1); if (raise) own.sort((x, y) => useful(x) - useful(y));
  return `<ul class="lots">${own.map(s => {
    const o = S.own[s], sp = E.SPACES[s], acts = [];
    if (me) {
      if (!raise && !E.can(S, 'build', p, s) && S.phase !== 'debt' && S.phase !== 'buy') acts.push(`<button data-do="b-build" data-s="${s}">${o.f === 4 ? 'Tower' : 'Floor'} −${short(E.floorCost(s))}</button>`);
      if (o.f && !E.can(S, 'sell', p, s)) acts.push(`<button data-do="b-sell" data-s="${s}">Sell floor +${short(E.floorCost(s) / 2)}</button>`);
      if (!o.m && !E.can(S, 'mort', p, s)) acts.push(`<button data-do="b-mort" data-s="${s}">Mortgage +${short(E.half(s))}</button>`);
      if (o.m && !raise) acts.push(`<button data-do="b-redeem" data-s="${s}" ${E.can(S, 'redeem', p, s) ? 'disabled' : ''}>Pay off −${short(E.redeemCost(s))}</button>`);
    }
    const rent = o.m ? 'Mortgaged, no rent' : sp.t === 'utility' ? `Rent ${fmt(E.rentOf(S, s, 1))} × dice` : `Rent ${fmt(E.rentOf(S, s, 7))}`;
    return `<li class="lot" style="--g:${colour(s)}"><i></i><span><b>${sp.name} ${floors(o.f)}</b><small>${rent}</small></span><span class="acts">${acts.join('')}</span></li>`;
  }).join('')}</ul>`;
}
const value = g => g.cash + [...g.places].reduce((t, s) => t + (S.own[s].m ? E.half(s) : E.SPACES[s].price), 0);

const SHEET = {
  place(s) {
    const sp = E.SPACES[s]; if (!sp.price) return [`${sp.name}`, `<p class="ar say" lang="ar" style="font-size:40px;line-height:1.2">${sp.ar}</p><p>${{ yalla: `Collect ${fmt(S ? S.opts.salary : 4000)} every time you pass.`, ring: 'Nothing happens if you’re only passing. If you’re sent here, you’re stuck in traffic until you throw a double, pay the toll or use a shortcut.', ahwa: S && S.opts.pot ? `Taxes, fines and tolls go into the gam’eya. Land here and you take it all. There’s ${fmt(S.pot)} in it now.` : 'Sit down, have tea. Nothing happens here.', goto: 'The Mehwar is at a standstill. You go straight to the Ring Road, without passing Yalla.', tax: `Pay ${fmt(sp.amt || 0)}.`, luck: 'Take a card. The stars decide.', family: 'Somebody in the family has written in the group. Take a card.' }[sp.t]}</p>`];
    const o = S && S.own[s], p = o ? o.p : -1, me = manager(), g = E.GROUPS[sp.g]; let rows;
    const row = (l, v, now) => `<tr class="${now ? 'now' : ''}"><td>${l}</td><td>${v}</td></tr>`;
    if (sp.t === 'place') { const all = o && E.ownsAll(S, p, s); rows = row('Rent', fmt(sp.rent[0]), o && !o.f && !all) + row('Rent with the whole colour', fmt(sp.rent[0] * 2), all && !o.f) + [1, 2, 3, 4, 5].map(f => row(f === 5 ? 'With a tower' : f === 1 ? 'With 1 floor' : `With ${f} floors`, fmt(sp.rent[f]), o && o.f === f)).join('') + row('Each floor costs', fmt(g.floor)); }
    else if (sp.t === 'transport') { const n = o ? E.setOf(s).filter(i => E.owner(S, i) === p).length : 0; rows = [1, 2, 3, 4].map(k => row(k === 1 ? 'If you own only this one' : `If you own ${k} of them`, fmt(E.TRANSPORT_RENT[k]), n === k)).join(''); }
    else { const n = o ? E.setOf(s).filter(i => E.owner(S, i) === p).length : 0; rows = row('With one utility', 'LE 80K × dice', n === 1) + row('With both', 'LE 200K × dice', n === 2); }
    rows += row('Mortgage value', fmt(E.half(s)));
    const acts = []; if (o && me === p) { const b = (w, l) => { const why = E.can(S, w, p, s); return `<button class="alt" data-do="b-${w}" data-s="${s}" ${why || (w === 'build' && !['roll', 'done'].includes(S.phase)) ? 'disabled' : ''}>${l}</button>`; }; if (sp.t === 'place') acts.push(b('build', o.f === 4 ? `Build the tower, ${fmt(g.floor)}` : `Add a floor, ${fmt(g.floor)}`)); if (o.f) acts.push(b('sell', `Sell a floor, +${fmt(g.floor / 2)}`)); acts.push(o.m ? b('redeem', `Pay it off, ${fmt(E.redeemCost(s))}`) : b('mort', `Mortgage, +${fmt(E.half(s))}`)); } else if (o && me >= 0) acts.push(`<button class="alt" data-do="haggle" data-p="${p}" data-s="${s}">Haggle for it</button>`);
    return [sp.name, `${bill(s)}<p>${o ? `<span class="lot" style="all:unset;--c:${COLORS[p]}"><i class="own" style="display:inline-block;width:14px;height:14px;border-radius:50%;background:${COLORS[p]};vertical-align:-2px;margin-right:6px"></i></span>Belongs to ${esc(S.players[p].name)}${o.m ? ', mortgaged' : ''}.` : 'Nobody owns it yet.'}</p><table>${rows}</table>${acts.length ? `<div class="row">${acts.join('')}</div>` : ''}`];
  },
  player(p) {
    const q = S.players[p], me = manager();
    return [esc(q.name), `<p>${q.out ? 'Bankrupt, and out of the game.' : `${fmt(q.cash)} in cash, ${fmt(E.worth(S, p))} with everything counted.`}${q.keys.length ? ` Holding ${q.keys.length > 1 ? q.keys.length + ' shortcut cards' : 'a shortcut card'}.` : ''}</p>${q.out ? '' : lots(p)}${me >= 0 && me !== p && !q.out ? `<button class="go" data-do="haggle" data-p="${p}">Haggle with ${esc(q.name)}</button>` : ''}`];
  },
  build() {
    const p = manager(); if (p < 0) return ['Build', '<p>You can build on your own turn.</p>'];
    const sets = Object.keys(E.SETS).filter(g => E.GROUPS[g].floor && E.ownsAll(S, p, E.SETS[g][0]));
    if (!sets.length) { const near = Object.keys(E.SETS).filter(g => E.GROUPS[g].floor).map(g => ({ g, n: E.SETS[g].filter(s => E.owner(S, s) === p).length, of: E.SETS[g].length })).filter(x => x.n).sort((a, b) => (a.of - a.n) - (b.of - b.n)); return ['Build', `<p>You need every place of one colour before you can build there.</p>${near.length ? `<h3>Closest</h3><ul class="lots">${near.slice(0, 4).map(x => `<li class="lot" style="--g:${E.GROUPS[x.g].color}"><i></i><span><b>${E.GROUPS[x.g].name}</b><small>You have ${x.n} of ${x.of}. Missing ${E.SETS[x.g].filter(s => E.owner(S, s) !== p).map(s => `${place(s)}${E.owner(S, s) >= 0 ? ` (${esc(S.players[E.owner(S, s)].name)})` : ''}`).join(', ')}</small></span></li>`).join('')}</ul><button class="go" data-do="haggle">Haggle for one</button>` : ''}`]; }
    return ['Build', `<p>You have ${fmt(S.players[p].cash)}. Keep each colour even: no place gets a second floor until they all have one. The fifth is a tower.</p>${sets.map(g => `<h3>${E.GROUPS[g].name}, ${fmt(E.GROUPS[g].floor)} a floor</h3><ul class="lots">${E.SETS[g].map(s => { const f = S.own[s].f, why = E.can(S, 'build', p, s) || (['roll', 'done'].includes(S.phase) ? '' : 'Not right now'); return `<li class="lot" style="--g:${colour(s)}"><i></i><span><b>${place(s)} ${floors(f)}</b><small>${f === 5 ? `Rent ${fmt(E.SPACES[s].rent[5])}` : `Rent ${fmt(E.rentOf(S, s, 7))}, next ${fmt(E.SPACES[s].rent[f + 1])}`}</small></span><span class="acts"><button id="bs${s}" data-do="b-sell" data-s="${s}" aria-label="Sell a floor in ${place(s)}" ${E.can(S, 'sell', p, s) ? 'disabled' : ''}>−</button><button id="bb${s}" data-do="b-build" data-s="${s}" title="${why}" ${why ? 'disabled' : ''}>${f === 4 ? 'Tower' : 'Add'}</button></span></li>`; }).join('')}</ul>`).join('')}`];
  },
  haggle(arg) {
    const back = S.phase === 'trade' && deal && deal.counter, p = back ? S.trade.to : manager(); if (p < 0) return ['Haggle', '<p>You can haggle on your own turn.</p>'];
    const others = E.alive(S).filter(i => i !== p), q = deal.to;
    const half = (who, g, k) => {
      const own = E.ownedBy(S, who), max = S.players[who].cash;
      return `<div class="cashy"><label for="c-${k}">Cash</label><output id="o-${k}">${fmt(g.cash)}</output><input type="range" id="c-${k}" data-k="${k}" min="0" max="${Math.floor(max / 100) * 100}" step="100" value="${g.cash}"><div><button data-do="cash" data-k="${k}" data-by="-500" id="m-${k}">−500K</button><button data-do="cash" data-k="${k}" data-by="500" id="p-${k}">+500K</button></div></div>
      ${own.map(s => { const stop = E.can(S, 'trade', who, s), on = g.places.has(s); return `<button class="lot" id="l-${k}${s}" style="--g:${colour(s)}" data-do="put" data-k="${k}" data-s="${s}" aria-pressed="${on}" ${stop ? 'disabled' : ''}><i></i><span><b>${place(s)}</b><small>${stop || fmt(E.SPACES[s].price) + (S.own[s].m ? ', mortgaged' : '')}</small></span></button>`; }).join('')}
      ${S.players[who].keys.length ? `<button class="lot" id="k-${k}" style="--g:#f29a2e" data-do="put-key" data-k="${k}" aria-pressed="${!!g.keys}"><i></i><span><b>Shortcut card</b></span></button>` : ''}${own.length ? '' : '<p class="quiet">No places.</p>'}`;
    };
    const empty = !value(deal.give) && !value(deal.get) && !deal.give.keys && !deal.get.keys;
    return ['Haggle', `${others.length > 1 && !back ? `<div class="tabs" role="group" aria-label="Haggle with">${others.map(i => `<button data-do="with" data-p="${i}" aria-pressed="${i === q}">${esc(S.players[i].name)}</button>`).join('')}</div>` : `<p>With ${esc(S.players[q].name)}.</p>`}
      <div class="deal"><section><h3>${esc(S.players[p].name)} gives</h3>${half(p, deal.give, 'give')}</section><section><h3>${esc(S.players[q].name)} gives</h3>${half(q, deal.get, 'get')}</section></div>
      <p class="quiet" id="scales">${scales()}</p><button class="go" data-do="offer" ${empty ? 'disabled' : ''}>Make the offer</button>`];
  },
  places() {
    const st = S; if (!st) return null;
    return ['All places', `<div class="mini-hold">${mini()}</div>${Object.keys(E.GROUPS).map(g => `<h3>${E.GROUPS[g].name} <span lang="ar" class="quiet">${E.GROUPS[g].ar}</span></h3><ul class="lots">${E.SETS[g].map(s => { const o = st.own[s]; return `<li><button class="lot" style="--g:${E.GROUPS[g].color}" data-do="place" data-s="${s}"><i></i><span><b>${place(s)} ${o ? floors(o.f) : ''}</b><small>${o ? `<span class="own" style="--c:${COLORS[o.p]}"></span>${esc(st.players[o.p].name)}${o.m ? ', mortgaged' : ''}` : 'For sale'}</small></span><b>${short(E.SPACES[s].price)}</b></button></li>`; }).join('')}</ul>`).join('')}`];
  },
  menu() {
    const human = S && !online ? S.players.map((p, i) => (p.out ? '' : `<button class="alt" data-do="swap" data-p="${i}">${p.bot ? `Give ${esc(p.name)}’s seat to a person` : `Let the computer play for ${esc(p.name)}`}</button>`)).join('') : '';
    return ['Menu', `${S ? `<div class="row"><button class="alt" data-do="fast">${prefs.fast ? 'Normal speed' : 'Speed things up'}</button><button class="alt" data-do="log">What happened</button></div>${online ? `<h3>Say something</h3><div class="bids">${SAYINGS.map((s, i) => `<button class="alt" data-do="say" data-i="${i}"><span lang="ar">${s[0]}</span><small>${s[1]}</small></button>`).join('')}</div>` : ''}` : ''}
      ${online && web() ? inviteBox(online.id) + `<p class="quiet">Connection: ${Net.links()} lines up.</p>` : ''}<h3>How to play</h3><ul class="tale">${RULES().map(r => `<li style="font-size:16px;font-weight:400;color:inherit">${r}</li>`).join('')}</ul>
      <h3>Where the prices come from</h3><p>A place costs roughly what a 100 m² flat was asking there in 2026, going by Egyptian listing sites and market reports. Those disagree a lot, and the middle of the board is nudged up so the game stays balanced, so trust the order more than the exact figures.</p>
      ${S ? `<h3>This game</h3><div class="row" style="flex-direction:column">${human}<button class="alt" data-do="leave">${online ? 'Leave the table' : 'Save and leave'}</button>${online ? '' : '<button class="alt" data-do="stop">Finish now and count the money</button>'}</div>` : ''}`];
  },
  sitin() {
    if (!online || mySeat() >= 0) return null;
    return ['Take a seat', `<p>The game has started, but you can still get in. Take over from a relative, or pick yourself if you were already playing.</p><label class="field"><span>Your name</span><input id="nick" maxlength="14" autocomplete="off" value="${esc(nick())}"></label><ul class="lots">${openSeats().map(i => { const p = S.players[i]; return `<li class="lot" style="--g:${COLORS[i]}"><i></i><span><b>${esc(p.name)}</b><small>${fmt(p.cash)}, ${E.ownedBy(S, i).length} place${E.ownedBy(S, i).length === 1 ? '' : 's'}. ${p.id ? 'Away right now' : 'Played by the computer'}</small></span><span class="acts"><button data-do="takeseat" data-p="${i}">${p.id ? 'That’s me' : 'Take over'}</button></span></li>`; }).join('') || '<li class="quiet">Every seat is taken. You can watch.</li>'}</ul>`];
  },
  luck() {
    if (!rig.open) return ['Between us', '<label class="field"><span>What’s the word?</span><input id="word" autocomplete="off" autocapitalize="none" spellcheck="false"></label><button class="go" data-do="word">Go on</button>'];
    const me = favoured(), p = me >= 0 ? S.players[me] : null, people = S && !online ? S.players.map((q, i) => i).filter(i => !S.players[i].bot && !S.players[i].out) : [];
    const spots = p && !p.out && S.phase !== 'over' ? [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].filter(n => !p.stuck || n % 2 === 0).map(n => {
      const s = (p.pos + n) % 40, sp = E.SPACES[s], o = S.own[s], note = !sp.price ? { tax: 'Pay ' + fmt(sp.amt || 0), luck: 'A card', family: 'A card', goto: 'Sends you to the Ring Road', ahwa: S.opts.pot ? `Gam’eya, ${fmt(S.pot)}` : 'Rest', yalla: 'Salary', ring: 'Just passing' }[sp.t] : !o ? `For sale, ${fmt(sp.price)}` : o.p === me ? 'Yours' : o.m ? 'Mortgaged, free' : `Rent ${fmt(E.rentOf(S, s, n))}`;
      return `<button class="lot" id="nt${n}" style="--g:${colour(s)}" data-do="nextthrow" data-n="${n}" aria-pressed="${nextThrow === n}"><i></i><span><b>${n}: ${sp.name}</b><small>${note}</small></span></button>`; }).join('') : '';
    return ['Between us', `${people.length > 1 ? `<h3>You are</h3><div class="tabs">${people.map(i => `<button data-do="iam" data-p="${i}" aria-pressed="${i === me}">${esc(S.players[i].name)}</button>`).join('')}</div>` : ''}
      <h3>Lucky dice</h3><div class="tabs">${LEVELS.map(([v, t]) => `<button data-do="level" data-v="${v}" aria-pressed="${rig.level === v}">${t}</button>`).join('')}</div><p class="quiet">Your throws land kindly more often. They look like any others.</p>
      ${spots ? `<h3>Your next throw</h3><p class="quiet">${p.stuck ? 'You’re in traffic, so it will be a double.' : 'Pick where to land. It works once.'}</p><div class="deal picks">${spots}</div>
      <h3>Pocket money</h3><button class="alt" data-do="gift" ${S.turn === me && ['roll', 'buy', 'done', 'debt'].includes(S.phase) && !running ? '' : 'disabled'}>Collect ${fmt(2000)}</button><p class="quiet">On your turn only. Everyone sees this one arrive.</p>` : '<p class="quiet">More appears here once a game is on.</p>'}
      <button class="link" data-do="forget">Lock this again</button>`];
  },
  log() { return ['What happened', `<ul class="tale">${lines.map(l => `<li style="font-size:16px;font-weight:400">${esc(l)}</li>`).join('') || '<li>Nothing yet.</li>'}</ul>`]; }
};
const RULES = () => { const o = S ? S.opts : opts; return [
  `Everyone starts at Yalla with ${fmt(o.cash)}. Throw the dice, move, and do what the space says. Every time you pass Yalla you collect ${fmt(o.salary)}.`,
  `Land on a free place and you can buy it.${o.auctions ? ' If you don’t, it goes to auction and anyone can win it, you included.' : ''}`,
  'Land on someone’s place and you pay rent. Own a whole colour and the rent doubles, and you can start building: floors first, then a tower.',
  'Throw a double and you go again. Three doubles in a row and you’re on the Ring Road.',
  `Stuck on the Ring Road? Throw a double, pay the ${fmt(E.TOLL)} toll or use a shortcut card. After three tries you pay anyway.`,
  o.pot ? 'Taxes, fines and tolls go into the gam’eya. Whoever lands on the ahwa takes the lot.' : 'The ahwa is a rest. Nothing happens there.',
  'On your turn you can haggle with anyone, over places, cash and shortcut cards.',
  'Short of cash? Floors sell for half what they cost, and a place can be mortgaged for half its price. If that isn’t enough, you’re out.',
  o.rounds ? `The game stops after ${o.rounds} rounds and the richest player wins.` : 'The last one standing wins.'
]; };
const scales = () => { const a = value(deal.give), b = value(deal.get); return a || b ? `At list prices, that’s ${fmt(a)} for ${fmt(b)}.` : 'Tap what goes on the table.'; };

/* the board laid flat */
function mini() {
  const pos = seen ? seen.pos : [], own = seen ? seen.own : {}, cell = i => { const s = Math.floor(i / 10), k = i % 10; return s === 0 ? [11, 11 - k] : s === 1 ? [11 - k, 1] : s === 2 ? [1, 1 + k] : [1 + k, 11]; };
  return `<div class="mini">${E.SPACES.map((sp, i) => { const [r, c] = cell(i), o = own[i], who = pos.map((x, p) => (x === i && !seen.out[p] ? p : -1)).filter(p => p >= 0); return `<button data-do="place" data-s="${i}" style="grid-area:${r}/${c};--g:${colour(i)}${i % 10 ? '' : ';background:var(--g)'}" aria-label="${sp.name}${o ? ', ' + esc(S.players[o.p].name) : ''}">${i % 10 ? '<i></i>' : ''}${o ? `<span class="o" style="--c:${COLORS[o.p]}"></span>` : ''}${o && o.f ? `<span class="f">${o.f === 5 ? 'T' : o.f}</span>` : ''}${who.length ? `<span class="t">${who.map(p => (faces[S.players[p].token] ? `<img src="${faces[S.players[p].token]}" alt="" style="--c:${COLORS[p]}">` : `<b style="--c:${COLORS[p]}"></b>`)).join('')}</span>` : ''}</button>`; }).join('')}<div class="mid"><span lang="ar">هايكو</span></div></div>`;
}
function flatScene() { // for browsers without 3D: the same game on a flat board
  const v = $('#view'), hold = document.createElement('div'); hold.className = 'hold'; v.prepend(hold); v.classList.add('flat'); $('#board').hidden = true;
  const wait = ms => nap(prefs.fast ? ms / 2.6 : ms), d = () => { hold.innerHTML = mini(); }, still = async () => {};
  return { flat: true, draw: d, wait, finishAll() {}, letterBoard() {}, stir() {}, size() {}, night() {}, pace() {}, spin() {}, set() {}, sync: () => d(), follow: still, all: still, release() {}, show() {}, hideDice() {}, mort: d, free: still, leave: still, portrait: null,
    async roll() { Snd.play('dice'); await wait(500); }, async move(p, from, by) { for (let k = 1, n = Math.abs(by); k <= n; k++) { seen.pos[p] = (from + Math.sign(by) * k + 40) % 40; Snd.play('step'); d(); await wait(110); } }, async jam() { d(); await wait(400); }, async own() { d(); await wait(200); }, async floor() { Snd.play('build'); d(); await wait(200); } };
}

/* ---------- setting the table ---------- */

const nextToken = used => TOKENS.findIndex((_, i) => !used.includes(i));
const title = (s, i) => (s.bot ? E.BOTS[s.bot].name : (s.name || '').trim() || 'Player ' + (i + 1));
function rulesForm(o) {
  const pick = (id, label, list, v) => `<label class="field"><span>${label}</span><select id="${id}">${list.map(([x, t]) => `<option value="${x}" ${x === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`;
  const tick = (id, label, note, v) => `<label class="tick"><input type="checkbox" id="${id}" ${v ? 'checked' : ''}><span><b>${label}</b><small>${note}</small></span></label>`;
  return `<details id="house"><summary>House rules</summary><div class="rules">${pick('o-rounds', 'How long', [[0, 'Until one player is left'], [15, '15 rounds, richest wins'], [25, '25 rounds, richest wins'], [40, '40 rounds, richest wins']], o.rounds)}${pick('o-cash', 'Starting cash', [[20000, 'LE 20M, tight'], [30000, 'LE 30M, normal'], [45000, 'LE 45M, generous']], o.cash)}${tick('o-pot', 'Gam’eya at the ahwa', 'Taxes, fines and tolls pile up. Land on the ahwa and take it all.', o.pot)}${tick('o-auctions', 'Auctions', 'If a player doesn’t buy, everyone can bid.', o.auctions)}${tick('o-double', 'Double on Yalla', 'Stop exactly on Yalla and collect twice.', o.double)}</div></details>`;
}
function home() {
  const el = $('#setup'), open = $('#house') && $('#house').open, saved = store.get('game', null);
  const tabs = `<div class="tabs" role="tablist"><button role="tab" data-do="tab" data-t="one" aria-selected="${tab === 'one'}">One screen</button><button role="tab" data-do="tab" data-t="phones" aria-selected="${tab === 'phones'}">Separate phones</button></div>`;
  let h;
  if (tab === 'one') {
    const g = saved && saved.S;
    h = `${g ? `<div class="saved"><b>${esc(g.players.filter(p => !p.bot).map(p => p.name).join(', '))}</b><span>Round ${g.round}, saved</span><button class="alt" data-do="resume" ${scene ? '' : 'disabled'}>Carry on</button></div>` : ''}
    <ul class="seats">${seats.map((s, i) => `<li class="seat" style="--c:${COLORS[i]}"><button class="tok" data-do="token" data-i="${i}" aria-label="${TOKENS[s.token]}. Change token" title="${TOKENS[s.token]}">${face(s.token)}</button>${s.bot ? `<select id="bot-${i}" data-i="${i}" aria-label="Which relative">${Object.keys(E.BOTS).map(b => `<option value="${b}" ${b === s.bot ? 'selected' : ''}>${E.BOTS[b].name}</option>`).join('')}</select>` : `<input id="name-${i}" data-i="${i}" maxlength="14" autocomplete="off" placeholder="Player ${i + 1}" value="${esc(s.name || '')}" aria-label="Name of player ${i + 1}">`}<button class="kind" data-do="kind" data-i="${i}" aria-label="${s.bot ? 'Played by the computer. Make it a person' : 'Played by a person. Give it to the computer'}">${s.bot ? 'Computer' : 'Person'}</button><button class="x" data-do="drop" data-i="${i}" aria-label="Remove ${esc(title(s, i))}" ${seats.length < 3 ? 'disabled' : ''}>×</button></li>`).join('')}</ul>
    <div class="row">${seats.length < 6 ? '<button class="alt" data-do="add">Add a player</button><button class="alt" data-do="addbot">Add a relative</button>' : ''}</div>${rulesForm(opts)}<div class="main"><button class="go" data-do="start" ${scene ? '' : 'disabled'}>${scene ? 'Yalla, start' : 'Setting the table…'}</button></div>`;
  } else h = phones();
  el.innerHTML = `<div style="display:grid;gap:12px">${tabs}${h}</div>`; if (open && $('#house')) $('#house').open = true;
  preview();
}
let lastLook = '';
function preview() { // the pieces waiting on Yalla
  if (!scene || S) return; const who = tab === 'one' ? seats : tableSeats(), key = who.map(s => s.token).join(); if (key === lastLook) return; lastLook = key;
  scene.set(who.map(s => ({ token: s.token })), COLORS); scene.sync({ players: who.map(() => ({ pos: 0, stuck: 0, out: 0 })), own: {} }); scene.all(0, 0); scene.spin(1);
}
function begin(st, link) {
  S = st; online = link || null; lines = []; shown = S.n; seen = copy(S); running = false; panelNow = ''; chipKey = ''; clearTimeout(timer); lastLook = '';
  $('#app').dataset.at = 'play'; if (dlg.open) dlg.close();
  chips(); fitView(); scene.spin(0); scene.pace(prefs.fast ? 2.6 : 1); scene.set(S.players, COLORS); hard(); remember();
}
function quit() { S = null; seen = null; online = null; clearTimeout(timer); running = false; scene.finishAll(); scene.hideDice(); scene.show(-1); $('#app').dataset.at = 'home'; chips(); panel(); buttons(); lastLook = ''; home(); fitView(); }

/* ---------- separate phones ---------- */

const nick = () => (store.get('nick', '') || Net.nick || '').trim();
const myToken = () => store.get('token', 0);
function tableSeats() { // people from the shared list, people announced to the room, then relatives
  const t = lobby.table; if (!t) return [{ token: myToken(), name: nick() }];
  const list = lobby.seats.map(s => ({ id: s.id, name: s.name, token: s.token, at: s.at }));
  Net.at(lobby.id).forEach(p => { const id = Net.whoIs(p), s = p.presence.seat; if (s && id && !list.some(x => x.id === id)) list.push({ id, name: String(s.name || 'Someone').slice(0, 14), token: s.token | 0, at: 9e15 }); });
  list.sort((a, b) => (b.id === t.host) - (a.id === t.host) || a.at - b.at);
  (t.bots || []).filter(b => E.BOTS[b]).forEach(b => list.push({ bot: b, name: E.BOTS[b].name, token: -1 }));
  const used = []; list.length = Math.min(list.length, 6); list.forEach(s => { if (!(s.token >= 0 && s.token < TOKENS.length) || used.includes(s.token)) s.token = nextToken(used); used.push(s.token); }); return list;
}
function phones() {
  if (!Net.pid) return `<p>Connecting${dots}</p>`;
  if (web()) return webPhones();
  if (!Net.db) return '<p>To play from your own phone, sign in to Claude and open the invitation you got by email. No invitation yet? Ask whoever sent you this link for one. Playing on one screen works without any of that.</p>';
  const me = `<h3>You</h3><div class="seat" style="grid-template-columns:48px minmax(0,1fr);--c:${COLORS[0]}"><button class="tok" data-do="mytoken" aria-label="${TOKENS[myToken()]}. Change token" title="${TOKENS[myToken()]}">${face(myToken())}</button><input id="nick" maxlength="14" autocomplete="off" placeholder="Your name" value="${esc(nick())}" aria-label="Your name"></div>`;
  if (lobby.id) {
    const t = lobby.table; if (!t) return `<p>Finding the table${dots}</p><button class="alt" data-do="stand">Back</button>`;
    const host = t.host === Net.pid, who = tableSeats(), seated = who.some(s => s.id === Net.pid);
    return `<h3>${esc(t.name)}’s table</h3><ul class="seats">${who.map((s, i) => `<li class="seat" style="grid-template-columns:48px minmax(0,1fr) auto;--c:${COLORS[i]}"><span class="tok">${face(s.token)}</span><b>${esc(s.name)}${s.id === Net.pid ? ', you' : ''}</b>${s.bot && host ? `<button class="kind" data-do="unbot" data-i="${(t.bots || []).indexOf(s.bot)}">Remove</button>` : `<span class="quiet">${s.bot ? 'Computer' : s.id === t.host ? 'Host' : ''}</span>`}</li>`).join('')}</ul>
    ${host ? `<div class="row">${who.length < 6 && (t.bots || []).length < 5 ? '<button class="alt" data-do="bot">Add a relative</button>' : ''}</div>${invite()}${rulesForm(opts)}<button class="go" data-do="deal" ${who.length < 2 ? 'disabled' : ''}>${who.length < 2 ? 'Waiting for someone to sit' : 'Yalla, start'}</button>` : seated ? `<p>Waiting for ${esc(t.name)} to start${dots}</p>` : looking() ? notYet(t.name) : who.length < 6 ? `${me}<button class="go" data-do="sitdown">Sit down</button>` : '<p>This table is full. When the game starts you can watch from here.</p>'}<button class="alt" data-do="stand">${host ? 'Close the table' : seated ? 'Get up' : 'Back'}</button>`;
  }
  const list = lobby.list && lobby.list.slice().sort((a, b) => Net.here(b.id, b.host) - Net.here(a.id, a.host)), row = t => { const open = t.status === 'open'; return `<li class="table"><b>${esc(t.name)}’s table</b><small>${open ? (!Net.room || Net.here(t.id, t.host) ? 'Waiting to start' : 'Whoever opened it isn’t here now') : t.status === 'over' ? 'Finished' : `Playing, round ${+t.round || 1}`}</small><button class="${open ? 'go' : 'alt'}" data-do="sit" data-id="${esc(t.id)}">${open ? 'Sit down' : 'Open'}</button></li>`; };
  const waiting = list && list.some(t => t.status === 'open'), start = looking() ? '' : `<button class="${waiting ? 'alt' : 'go'}" data-do="opentable">Open ${waiting ? 'another' : 'a'} table</button>`;
  return `${looking() ? notYet() : me}${waiting ? '' : start}${lobby.fail ? `<p>${lobby.fail}</p>` : list === null ? `<p>Looking for tables${dots}</p>${lobby.slow ? '<p class="quiet">This is taking longer than usual. Still trying.</p>' : ''}` : list.length ? `<h3>Tables</h3><ul class="seats">${list.map(row).join('')}</ul>` : '<p class="quiet">No tables yet. Open one, then your brothers will see it here.</p>'}${waiting ? start : ''}${looking() ? '' : invite()}`;
}
const invite = () => `<div class="table" style="background:var(--soft)"><b>Getting your brothers in</b><small>Press Share, type a brother’s email, choose Editor, then Invite. He opens the invitation, signs in to Claude and picks your table. The public link on its own only lets people watch. Sharing works in a browser or on a computer, not in the Claude phone app.</small><claude-share style="grid-area:1/2/3/3"></claude-share></div>`;
const looking = () => !web() && Net.onlyLooking();
const notYet = who => `<div class="table" style="grid-template-columns:1fr"><b>You can watch, but not play yet</b><small>This link only lets you look. Ask ${esc(who || 'whoever sent it')} to press Share, invite your email and choose Editor. Then open the invitation in your email and come back here.</small></div>`;

/* the version anyone can open: a table is a link */
const tableLink = id => location.href.split('#')[0] + '#' + id, codeText = id => (id.slice(0, 3) + ' ' + id.slice(3)).toUpperCase();
function inviteBox(id) {
  const link = tableLink(id); let qr = ''; try { const q = window.qrcode(0, 'M'); q.addData(link); q.make(); qr = q.createSvgTag({ cellSize: 4, margin: 8, scalable: true }); } catch (e) { /* the link and the code still work */ }
  return `<div class="invite"><div class="qr" role="img" aria-label="QR code for the table link">${qr}</div><div><small>Table code</small><b class="code">${codeText(id)}</b><span>Scan it, type the code, or send the link.</span></div><a class="go wa" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent('Yalla, come play Haiku with me: ' + link)}">Send on WhatsApp</a><button class="alt" data-do="copy" data-id="${id}">Copy link</button><input id="link" readonly hidden value="${esc(link)}" aria-label="Table link"></div>`;
}
const seatForm = (say, act) => `<h3>${say}</h3><div class="seat" style="grid-template-columns:48px minmax(0,1fr);--c:${COLORS[0]}"><button class="tok" data-do="mytoken" aria-label="${TOKENS[myToken()]}. Change token" title="${TOKENS[myToken()]}">${face(myToken())}</button><input id="nick" maxlength="14" autocomplete="off" placeholder="Your name" value="${esc(nick())}" aria-label="Your name"></div>${act}`;
function webPhones() {
  if (!lobby.id) return `${seatForm('You', '<button class="go" data-do="opentable">Open a table</button>')}<p class="quiet">You get a link to send to your brothers. They tap it, put in a name and sit down. Nobody needs an account.</p><h3>Got a code?</h3><div class="join"><input id="code" maxlength="8" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="K7M 2PQ" aria-label="Table code"><button class="alt" data-do="code">Join</button></div>`;
  const t = lobby.table, back = l => `<button class="alt" data-do="stand">${l}</button>`;
  if (!t) return `<p>${Net.linked() ? 'Looking for the table' : 'Connecting'}${dots}</p>${Date.now() - lobby.since > 9000 ? `<p class="quiet">No answer yet for <b>${codeText(lobby.id)}</b>. Check the code, and ask whoever opened the table to keep the game open on their phone.</p>` : ''}${back('Back')}`;
  const who = tableSeats(), host = t.host === Net.pid, seated = who.some(s => s.id === Net.pid);
  const list = `<h3>${esc(t.name)}’s table</h3><ul class="seats">${who.map((s, i) => `<li class="seat" style="grid-template-columns:48px minmax(0,1fr) auto;--c:${COLORS[i]}"><span class="tok">${face(s.token)}</span><b>${esc(s.name)}${s.id === Net.pid ? ', you' : ''}</b>${s.bot && host ? `<button class="kind" data-do="unbot" data-i="${(t.bots || []).indexOf(s.bot)}">Remove</button>` : `<span class="quiet">${s.bot ? 'Computer' : s.id === t.host ? 'Host' : Net.here(lobby.id, s.id) ? '' : 'Away'}</span>`}</li>`).join('')}</ul>`;
  if (!seated) return who.length < 6 ? list + seatForm('You', '<button class="go" data-do="sitdown">Sit down</button>') + back('Not now') : list + '<p>This table is full. When the game starts you can watch from here.</p>' + back('Back');
  if (!host) return `${list}<p>Waiting for ${esc(t.name)} to start${dots}</p>${back('Get up')}`;
  return `${inviteBox(lobby.id)}${list}<div class="row">${who.length < 6 && (t.bots || []).length < 5 ? '<button class="alt" data-do="bot">Add a relative</button>' : ''}</div>${rulesForm(opts)}<button class="go" data-do="deal" ${who.length < 2 ? 'disabled' : ''}>${who.length < 2 ? 'Waiting for someone to sit' : 'Yalla, start'}</button>${back('Close the table')}<p class="quiet" id="lines">Connection: ${Net.links()} lines up.</p>`;
}

function watchList() {
  if (web() || lobby.stopList || !Net.db) return; const slow = setTimeout(() => { lobby.slow = true; if (!S && tab === 'phones') home(); }, 10000);
  lobby.stopList = Net.tables((list, cached) => { if (cached && !list.length) return; clearTimeout(slow); lobby.slow = false; const day = Date.now() - 6048e5; lobby.list = list.filter(t => t.at > day && t.status !== 'over'); if (!S && tab === 'phones' && !lobby.id) soft(); }, () => { clearTimeout(slow); lobby.fail = 'Tables can’t be reached right now. Playing on one screen still works.'; lobby.stopList = null; soft(); });
}
function soft() { // redraw the lobby without stealing the keyboard
  if (S || tab !== 'phones') return; const a = document.activeElement; if (a && (a.id === 'nick' || a.id === 'code' || /^o-/.test(a.id))) { a.addEventListener('blur', () => setTimeout(home, 120), { once: true }); return; } home();
}
function joinTable(id) {
  lobby.id = id; lobby.table = null; lobby.seats = []; if (lobby.stop) lobby.stop();
  if (web()) { lobby.since = Date.now(); history.replaceState(null, '', '#' + id); setTimeout(() => { if (lobby.id === id && !lobby.table) soft(); }, 9200); }
  lobby.stop = Net.watch(id, {
    table(t) { if (!t) { if (lobby.table) { lobby.id = null; lobby.table = null; toast('That table was closed.'); soft(); } return; } lobby.table = t; soft(); },
    seats(s) { if (web() && !S && lobby.table && s.length > lobby.seats.length) Snd.play('bid'); lobby.seats = s; soft(); },
    state(st) { if (online && S && online.id === id) adopt(st); else if (lobby.id === id) begin(clean(st), { id }); }
  }, () => toast('Lost the connection to the table. Reopen the page to carry on.'));
  store.set('table', id); home();
}
const noHash = () => { if (web()) history.replaceState(null, '', location.pathname + location.search); };
async function leaveTable() { noHash(); const id = lobby.id, host = lobby.table && lobby.table.host === Net.pid && lobby.table.status === 'open'; if (lobby.stop) lobby.stop(); Object.assign(lobby, { stop: null, id: null, table: null, seats: [] }); store.del('table'); if (id) { if (web() && host) await Net.close(id); await Net.stand(id); if (!web() && host) await Net.close(id); } }

Net.onPeers = () => {
  if (online && S) {
    Net.at(online.id).forEach(p => { const s = p.presence.say, id = Net.whoIs(p); if (s && s.t > (heard[id] || 0) && Date.now() - s.t < 15000) { heard[id] = s.t; const i = S.players.findIndex(q => q.id === id), x = SAYINGS[s.i | 0]; if (i >= 0 && x) bubble(i, x[0] + ' ' + x[1]); } });
    if (!running) relay(); chips(); if (!running) panel();
  } else soft();
};
const heard = {};
Net.onSay = (from, i) => { const p = S ? S.players.findIndex(q => q.id === from) : -1, x = SAYINGS[i]; if (p >= 0 && x) bubble(p, x[0] + ' ' + x[1]); };
let cut = 0;
Net.onLink = up => { // say so when the line drops, but not for a blink
  clearTimeout(cut); const l = $('#lines'); if (l) l.textContent = `Connection: ${Net.links()} lines up.`; if (up) { $('#wire').hidden = true; if (!S) soft(); else if (!running) then(); return; }
  cut = setTimeout(() => { if (!Net.linked() && (online || lobby.id)) $('#wire').hidden = false; }, 2500);
};

/* ---------- everything you can press ---------- */

function toast(t) { const el = $('#toast'); el.textContent = t; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { el.hidden = true; }, 3800); }
function newDeal(to, want) { deal = { to, give: { cash: 0, keys: 0, places: new Set() }, get: { cash: 0, keys: 0, places: new Set(want === undefined ? [] : [want]) } }; }
const plain = g => ({ cash: g.cash, keys: g.keys, places: [...g.places] });
const simple = t => () => { if (!running && mine(E.actor(S))) move({ type: t }); };
const onPlace = t => d => { if (manager() >= 0) move({ type: t, s: +d.s }); };

const DO = {
  roll: simple('roll'), toll: simple('toll'), key: simple('key'), buy: simple('buy'), pass: simple('pass'), fold: simple('fold'), ok: simple('ok'), end: simple('end'),
  accept: simple('accept'), refuse: simple('refuse'), paydebt: simple('paydebt'), bust: simple('bust'),
  bid(d) { if (!running && mine(E.actor(S))) move({ type: 'bid', amt: +d.amt }); },
  'b-build': onPlace('build'), 'b-sell': onPlace('sell'), 'b-mort': onPlace('mort'), 'b-redeem': onPlace('redeem'),
  build() { open('build'); }, player(d) { if (S) open('player', +d.p); }, places() { open('places'); }, place(d) { open('place', +d.s); }, menu() { open('menu'); }, log() { open('log'); }, close() { dlg.close(); },
  haggle(d) { const p = manager(); if (p < 0) return; const others = E.alive(S).filter(i => i !== p); newDeal(d.p !== undefined && +d.p !== p ? +d.p : others[0], d.s === undefined ? undefined : +d.s); open('haggle'); },
  counter() { const t = S.trade; deal = { counter: true, to: t.from, give: { cash: t.get.cash, keys: t.get.keys, places: new Set(t.get.places) }, get: { cash: t.give.cash, keys: t.give.keys, places: new Set(t.give.places) } }; open('haggle'); },
  with(d) { const g = deal.give; newDeal(+d.p); deal.give = g; sheetAgain(); },
  put(d) { const set = deal[d.k].places, s = +d.s; if (set.has(s)) set.delete(s); else set.add(s); sheetAgain(); },
  'put-key'(d) { deal[d.k].keys = deal[d.k].keys ? 0 : 1; sheetAgain(); },
  cash(d) { const el = $('#c-' + d.k); deal[d.k].cash = Math.max(0, Math.min(+el.max, deal[d.k].cash + +d.by)); sheetAgain(); },
  offer() { const a = { type: deal.counter ? 'counter' : 'offer', to: deal.to, give: plain(deal.give), get: plain(deal.get) }; dlg.close(); move(a); },
  view() { prefs.follow = !prefs.follow; keep(); scene.release(); follow(700); buttons(); },
  sound() { prefs.sound = !prefs.sound; keep(); Snd.wake(); buttons(); },
  fast() { prefs.fast = !prefs.fast; keep(); scene.pace(prefs.fast ? 2.6 : 1); panel(); if (dlg.open) sheetAgain(); if (!running) then(); },
  swap(d) { const p = +d.p, b = S.players[p].bot; dlg.close(); if (!running) apply({ type: 'seat', p, bot: b ? '' : 'sherif' }); },
  cover(d) { if (!running) move({ type: 'seat', p: +d.p, bot: 'sherif' }); }, back() { if (!running) move({ type: 'seat', p: mySeat(), bot: '' }); },
  say(d) { Net.say(+d.i); const me = mySeat(), s = SAYINGS[+d.i]; if (me >= 0) bubble(me, s[0] + ' ' + s[1]); dlg.close(); },
  stop() { dlg.close(); if (!running) apply({ type: 'stop' }); },
  leave() {
    dlg.close(); const me = mySeat(), id = online && online.id, over = S.phase === 'over';
    if (online && !over && me >= 0 && !S.players[me].bot && Net.linked() && Net.canWrite !== false) apply({ type: 'seat', p: me, bot: 'sherif' });   // don't hold the others up
    if (web() && id && over && S.host === Net.pid && Net.wipe) Net.wipe(id);
    if (online) leaveSeat(); quit();
  },
  sitin() { open('sitin'); },
  word() { const ok = rightWord($('#word').value); if (ok) { rig.open = true; keepRig(); sheetAgain(true); } else dlg.close(); },
  level(d) { rig.level = +d.v; keepRig(); sheetAgain(); }, iam(d) { rig.seat = +d.p; nextThrow = 0; keepRig(); sheetAgain(); },
  nextthrow(d) { nextThrow = nextThrow === +d.n ? 0 : +d.n; sheetAgain(); },
  gift() { const me = favoured(); if (me >= 0 && S.turn === me && !running) { dlg.close(); move({ type: 'gift', p: me, amt: 2000 }); } },
  forget() { rig.open = false; rig.level = 1.4; nextThrow = 0; keepRig(); dlg.close(); },
  takeseat(d) { const i = +d.p, p = S.players[i]; if (!p.id && !named()) return; dlg.close(); if (!running) move({ type: 'seat', p: i, bot: '', id: Net.pid, name: p.id ? '' : nick() }); },
  code() { const c = ($('#code').value || '').toLowerCase().replace(/[^a-z0-9]/g, ''); if (c.length !== 6) { toast('A table code has six letters and numbers.'); $('#code').focus(); return; } joinTable(c); },
  async sitdown(d, btn) { const n = named(); if (!n) return; btn.disabled = true; await Net.sit(lobby.id, { name: n, token: myToken() }); if (!web() && Net.canWrite === false) await Net.settled(); home(); },
  async copy(d) { const l = tableLink(d.id); try { await navigator.clipboard.writeText(l); toast('Link copied. Paste it to your brothers.'); } catch (e) { const f = $('#link'); if (f) { f.hidden = false; f.focus(); f.select(); } toast('Copy the link from the box.'); } },
  again() { const st = E.newGame(S.players.map(p => ({ name: p.name, token: p.token, bot: p.bot })), S.opts); begin(st); },
  tab(d) { tab = d.t; store.set('tab', tab); lastLook = ''; home(); if (tab === 'phones') Net.start().then(() => { watchList(); soft(); }); },
  token(d) { const i = +d.i, used = seats.map(s => s.token); let t = seats[i].token; do t = (t + 1) % TOKENS.length; while (used.includes(t)); seats[i].token = t; keepSeats(); home(); },
  kind(d) { const s = seats[+d.i]; if (s.bot) delete s.bot; else s.bot = freeBot(); keepSeats(); home(); },
  drop(d) { if (seats.length > 2) { seats.splice(+d.i, 1); keepSeats(); home(); } },
  add() { seats.push({ name: '', token: nextToken(seats.map(s => s.token)) }); keepSeats(); home(); const f = $('#name-' + (seats.length - 1)); if (f) f.focus(); },
  addbot() { seats.push({ bot: freeBot(), token: nextToken(seats.map(s => s.token)) }); keepSeats(); home(); },
  start() { begin(E.newGame(seats.map((s, i) => ({ name: title(s, i), token: s.token, bot: s.bot || '' })), opts)); },
  resume() { const g = store.get('game', null); if (g && g.S) begin(g.S); else home(); },
  mytoken() { store.set('token', (myToken() + 1) % TOKENS.length); lastLook = ''; home(); },
  async opentable(d, btn) { const n = named(); if (!n) return; btn.disabled = true; const old = web() ? [] : (lobby.list || []).filter(t => t.host === Net.pid && t.status === 'open'); try { const id = await Net.open({ name: n, token: myToken() }); if (id) { joinTable(id); old.forEach(t => Net.close(t.id)); } else if (await Net.settled(), looking()) home(); else { toast('You can sit at a table here, but not open one. Ask whoever shared this to make you an Editor.'); btn.disabled = false; } } catch (e) { toast('The table didn’t open. Try again in a moment.'); btn.disabled = false; } },
  async sit(d, btn) { const n = named(); if (!n) return; btn.disabled = true; const t = (lobby.list || []).find(x => x.id === d.id); try { if (t && t.status === 'open') { await Net.sit(d.id, { name: n, token: myToken() }); if (Net.canWrite === false) await Net.settled(); } else Net.tell({ table: d.id }); joinTable(d.id); } catch (e) { toast('Couldn’t sit down. Try again in a moment.'); btn.disabled = false; } },
  async stand() { await leaveTable(); home(); },
  bot() { const t = lobby.table, b = Object.keys(E.BOTS).find(x => !(t.bots || []).includes(x)); if (b) Net.edit(t.id, { bots: (t.bots || []).concat(b) }); },
  unbot(d) { const t = lobby.table; Net.edit(t.id, { bots: t.bots.filter((_, i) => i !== +d.i) }); },
  async deal(d, btn) { btn.disabled = true; const id = lobby.id, st = E.newGame(tableSeats().map(s => ({ id: s.id || '', name: s.name, token: s.token, bot: s.bot || '' })), opts); st.host = Net.pid; st.tag = 'start'; try { await Net.save(id, st); Net.edit(id, { status: 'playing', round: 1 }); } catch (e) { toast('The game didn’t start. Try again in a moment.'); btn.disabled = false; } }
};
const keep = () => store.set('prefs', prefs), keepSeats = () => store.set('seats', seats);
const freeBot = () => { const used = seats.map(s => s.bot); return Object.keys(E.BOTS).find(b => !used.includes(b)) || 'hany'; };
const named = () => { const n = nick() || ''; if (!n) { toast('Put your name in first.'); const f = $('#nick'); if (f) f.focus(); } return n; };
function leaveSeat() { noHash(); if (web()) Net.leave(); if (lobby.stop) lobby.stop(); Object.assign(lobby, { stop: null, id: null, table: null, seats: [] }); store.del('table'); Net.tell({ table: null, seat: null, ask: null }); }

document.addEventListener('click', e => { const b = e.target.closest('[data-do]'); Snd.wake(); if (!b || b.disabled) return; const f = DO[b.dataset.do]; if (f) f(b.dataset, b); });
document.addEventListener('input', e => {
  const t = e.target, d = t.dataset;
  if (/^name-/.test(t.id)) { seats[+d.i].name = t.value; keepSeats(); }
  if (t.id === 'nick') store.set('nick', t.value);
  if (/^c-/.test(t.id)) { deal[d.k].cash = +t.value; $('#o-' + d.k).textContent = fmt(+t.value); $('#scales').textContent = scales(); const go = $('[data-do=offer]', dlg); go.disabled = !(value(deal.give) || value(deal.get) || deal.give.keys || deal.get.keys); }
});
document.addEventListener('change', e => {
  const t = e.target; if (/^bot-/.test(t.id)) { seats[+t.dataset.i].bot = t.value; keepSeats(); }
  const m = { 'o-rounds': 'rounds', 'o-cash': 'cash' }[t.id], c = { 'o-pot': 'pot', 'o-auctions': 'auctions', 'o-double': 'double' }[t.id]; if (m) opts[m] = +t.value; if (c) opts[c] = t.checked; if (m || c) store.set('opts', opts);
});
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'word') { e.preventDefault(); DO.word(); return; } if ((e.key === ' ' || e.key === 'Enter') && document.activeElement === document.body && S && !dlg.open) { const g = $('#panel .go:not(:disabled)'); if (g) { e.preventDefault(); g.click(); } } });

/* ---------- opening up ---------- */

/* New Year: fireworks over the map from 31 December to 2 January, by the clock on each phone.
   The big show plays at midnight, and when you open the game in the first two days of the year. */
const season = d => (d.getMonth() === 11 && d.getDate() === 31) || (d.getMonth() === 0 && d.getDate() <= 2);
let wished = 0;
function party(opening) {
  if (!scene.party) return; const d = new Date(), next = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1); scene.party(season(d));
  clearTimeout(party.t); party.t = setTimeout(() => { party(); if (next.getMonth() === 0 && next.getDate() === 1 && !document.hidden && Date.now() - next < 3e5) wish(next.getFullYear()); }, next - d + 60);
  if (opening && season(d) && !d.getMonth() && (!S || Date.now() - store.get('wished', 0) > 108e5)) setTimeout(() => wish(d.getFullYear()), 1100);
}
function wish(year) {
  if (Date.now() - wished < 6e4) return; wished = Date.now(); store.set('wished', wished);
  const w = $('#wish'); w.innerHTML = `<span lang="ar">كل سنة وانتم طيبين</span><small>Happy New Year ${year}!</small>`; w.classList.remove('show'); void w.offsetWidth; w.classList.add('show');
  $('#said').textContent = `Happy New Year ${year}!`; scene.newYear(year);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && scene) party(); });

function fitView() { if (!scene || scene.flat) return; const r = $('#view').getBoundingClientRect(), c = $('#board'); if (r.width > 10 && r.height > 10) scene.size(c.clientWidth || innerWidth, c.clientHeight || innerHeight, { x: r.left, y: r.top, w: r.width, h: r.height }); }
const dark = window.matchMedia ? matchMedia('(prefers-color-scheme: dark)') : { matches: false };
function dress() { const t = root.dataset.theme, n = t ? t === 'dark' : dark.matches; root.classList.toggle('night', n); if (scene) scene.night(n); }
new MutationObserver(dress).observe(root, { attributes: true, attributeFilter: ['data-theme'] }); if (dark.addEventListener) dark.addEventListener('change', dress);

async function start(data) {
  dress(); buttons(); home();
  const letters = document.fonts && document.fonts.load ? Promise.all(['900 40px Cairo', '700 40px Cairo', '600 40px Cairo', '400 40px Rakkas'].map(f => document.fonts.load(f, 'يلا Aa'))).then(() => true, () => false) : Promise.resolve(false);
  const early = await Promise.race([letters, nap(2500).then(() => false)]);
  await new Promise(r => setTimeout(r, 30));
  scene = (window.makeScene && !window.__flat && window.makeScene($('#board'), { sound: (k, big) => Snd.play(k, big), pick: i => { if (S) open('place', i); } })) || flatScene();
  if (!early) letters.then(() => scene.letterBoard());
  if (scene.portrait) faces = TOKENS.map((_, i) => scene.portrait(i));
  dress(); fitView(); new ResizeObserver(fitView).observe($('#view')); addEventListener('resize', fitView);
  buttons(); home();
  if (data && data.S && !data.table) begin(data.S);
  party(true);
  const net = Net.start(); if (tab === 'phones') net.then(() => { watchList(); soft(); });
  net.then(async () => {
    const asked = web() && (location.hash.match(/^#([a-z0-9]{6})$/i) || [])[1], id = asked ? asked.toLowerCase() : (data && data.table) || store.get('table', null);
    if (id && Net.db && !S) { tab = 'phones'; watchList(); if (!web()) Net.tell({ table: id }); joinTable(id); return; }
    if (!web() && Net.db && Net.user && !S && store.get('tab', null) === null && document.activeElement === document.body && !(await Net.user.isOwner())) { tab = 'phones'; lastLook = ''; watchList(); home(); return; } // someone you sent it to
    if (!Net.db || !Net.user || S || store.get('game', null)) return; // a game left on another device
    try { const d = await Net.db.doc('data/users/' + Net.pid + '/solo').get(), g = d.exists && d.data(); if (g && g.S && !S) { store.set('game', { at: g.at, S: g.S }); if (tab === 'one') home(); } } catch (e) { /* nothing saved elsewhere */ }
  });
}
addEventListener('hashchange', () => { const c = web() && (location.hash.match(/^#([a-z0-9]{6})$/i) || [])[1]; if (c && c.toLowerCase() !== lobby.id) location.reload(); });
const hot = window.claude && window.claude.hot;
if (hot && hot.snapshot) hot.snapshot(() => ({ S: online ? null : S, table: online ? online.id : null }));
if (hot && hot.ready) hot.ready(start); else start((hot && hot.data) || {});
window.Haiku = { get state() { return S; }, get running() { return running; }, begin };
})();
