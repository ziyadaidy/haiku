/* Haiku: the rules. Nothing here touches the page.
   act(state, action) returns a new state; state.ev holds what happened, for the board to play back.
   Money is in thousands of pounds, so 1000 is LE 1M. */
(function (root) {
'use strict';

/* ---------- the board ---------- */

const GROUPS = {
  saeed:  { name: 'Upper Egypt',         ar: 'الصعيد',            color: '#9a6440', floor: 1000 },
  canal:  { name: 'The Canal',           ar: 'مدن القناة',        color: '#4db4e6', floor: 1000 },
  balad:  { name: 'Heart of the city',   ar: 'قلب البلد',         color: '#e96aa8', floor: 2000 },
  delta:  { name: 'The Delta',           ar: 'الدلتا',            color: '#3f9f56', floor: 2000 },
  cairo:  { name: 'Cairo, established',  ar: 'أحياء القاهرة',     color: '#dc4431', floor: 3000 },
  bahr:   { name: 'By the sea',          ar: 'على البحر',         color: '#f5bd23', floor: 3000 },
  gedida: { name: 'The new cities',      ar: 'المدن الجديدة',     color: '#7f57bd', floor: 4000 },
  fo2:    { name: 'The people upstairs', ar: 'الناس اللي فوق',    color: '#1f3f94', floor: 4000 },
  transport: { name: 'Transport',        ar: 'المواصلات',         color: '#3b4448' },
  utility:   { name: 'Utilities',        ar: 'المرافق',           color: '#7d8a8f' }
};

// price: about what a 100 m² flat was asking there in 2026, rounded and evened out so the game stays fair
const place = (g, name, ar, price, rent, haiku) => ({ t: 'place', g, name, ar, price, rent, haiku });

const SPACES = [
  { t: 'yalla', name: 'Yalla', ar: 'يلا' },
  place('saeed', 'Beni Suef', 'بني سويف', 1200, [40, 200, 600, 1800, 3200, 5000],
    ['Where the Saeed starts', 'and your phone signal gives up.', 'Good. Stay for some tea.']),
  { t: 'family', name: 'Family group', ar: 'جروب العيلة' },
  place('saeed', 'Minya', 'المنيا', 1400, [80, 400, 1200, 3600, 6400, 9000],
    ['Bride of the Saeed,', 'black honey on everything,', 'the Nile for dessert.']),
  { t: 'tax', name: 'School fees', ar: 'مصاريف المدرسة', amt: 4000 },
  { t: 'transport', g: 'transport', name: 'Metro', ar: 'المترو', price: 4000,
    haiku: ['Sadat, change trains here.', 'Everyone gets off at once.', 'You did not decide.'] },
  place('canal', 'Suez', 'السويس', 1800, [100, 500, 1500, 4400, 7200, 10000],
    ['One ship parked sideways,', 'the whole world learned to spell it.', 'Six days. Worth the fame.']),
  { t: 'luck', name: 'Your luck', ar: 'حظك اليوم' },
  place('canal', 'Ismailia', 'الإسماعيلية', 2000, [120, 600, 1800, 5400, 8000, 11000],
    ['Mango season comes.', 'Nobody answers their phone.', 'Both hands are sticky.']),
  place('canal', 'Port Said', 'بورسعيد', 2400, [160, 800, 2000, 6000, 9000, 12000],
    ['You went for the fish.', 'You came home with twelve new shirts', 'and no fish at all.']),

  { t: 'ring', name: 'Ring Road', ar: 'الدائري' },
  place('balad', 'Giza', 'الجيزة', 2600, [180, 900, 2500, 7500, 10800, 13500],
    ['Faisal Street, eight lanes.', 'Officially there are four.', 'The bus makes its own.']),
  { t: 'utility', g: 'utility', name: 'Electricity', ar: 'الكهربا', price: 3000,
    haiku: ['The lift stops halfway.', 'From the dark, the whole building:', '"Did yours go out too?"'] },
  place('balad', 'Shubra', 'شبرا', 2800, [200, 1000, 3000, 9000, 12500, 15000],
    ['Sneeze on the third floor:', 'the whole street says bless you, and', 'someone sends up soup.']),
  place('balad', 'Downtown Cairo', 'وسط البلد', 3000, [220, 1100, 3300, 9500, 13200, 16500],
    ['Paris, they tell you.', 'Look up: balconies, angels.', 'Look down: shoe shops. Shoes.']),
  { t: 'transport', g: 'transport', name: 'Microbus', ar: 'الميكروباص', price: 4000,
    haiku: ['Pass the fare forward.', 'The change comes back, hand by hand,', 'short by one pound. Fine.'] },
  place('delta', 'Damietta', 'دمياط', 3400, [260, 1300, 3800, 10500, 14500, 18500],
    ['Every bride’s bedroom', 'was carved here, gold and curly,', 'too big for the stairs.']),
  { t: 'family', name: 'Family group', ar: 'جروب العيلة' },
  place('delta', 'Tanta', 'طنطا', 3600, [280, 1400, 4000, 11000, 15000, 19000],
    ['Halfway to the beach,', 'one quick stop for some hommos.', 'The boot is now full.']),
  place('delta', 'Mansoura', 'المنصورة', 4000, [320, 1600, 4400, 12000, 16000, 20000],
    ['Half of them doctors,', 'the other half good-looking.', 'Mothers ask for both.']),

  { t: 'ahwa', name: 'Ahwa', ar: 'القهوة' },
  place('cairo', 'Nasr City', 'مدينة نصر', 4200, [340, 1700, 4700, 13000, 16800, 20500],
    ['Abbas El Akkad.', 'You went to buy one small thing.', 'That was yesterday.']),
  { t: 'luck', name: 'Your luck', ar: 'حظك اليوم' },
  place('cairo', 'Maadi', 'المعادي', 4600, [380, 1900, 5500, 14500, 18000, 21500],
    ['Streets with just numbers.', 'Turn left at the sleeping cat,', 'then ask somebody.']),
  place('cairo', 'Heliopolis', 'مصر الجديدة', 4800, [400, 2000, 6000, 15000, 18500, 22000],
    ['Its name means “the new.”', 'A hundred and twenty years', 'and still the new one.']),
  { t: 'transport', g: 'transport', name: 'Misr Station', ar: 'محطة مصر', price: 4000,
    haiku: ['Train to Alex: late.', 'The tea man is right on time.', 'That is what matters.'] },
  place('bahr', 'Sharm El Sheikh', 'شرم الشيخ', 5000, [420, 2100, 6300, 15500, 19000, 22500],
    ['All-inclusive week.', 'Nobody has seen the sea.', 'The buffet was good.']),
  place('bahr', 'Alexandria', 'إسكندرية', 5200, [440, 2200, 6600, 16000, 19500, 23000],
    ['Summer, it’s Cairo’s.', 'Winter, the sea comes back home', 'and floods the Corniche.']),
  { t: 'utility', g: 'utility', name: 'Home internet', ar: 'النت', price: 3000,
    haiku: ['Day nineteen. Quota', 'is finished. Who was watching', 'cartoons in 4K?'] },
  place('bahr', 'Hurghada', 'الغردقة', 5600, [480, 2400, 7200, 17000, 20500, 24000],
    ['The signs in Russian,', 'the waiter speaks good German,', 'the taxi, no change.']),

  { t: 'goto', name: 'Mehwar jammed', ar: 'المحور واقف' },
  place('gedida', '6th of October', '٦ أكتوبر', 5800, [500, 2500, 7500, 17500, 21200, 24800],
    ['“Ten minutes away,”', 'he told me, from the Mehwar,', 'back in Ramadan.']),
  place('gedida', 'Sheikh Zayed', 'الشيخ زايد', 6200, [540, 2800, 8400, 19000, 23000, 26800],
    ['It’s not October.', 'They will correct you each time,', 'over a flat white.']),
  { t: 'family', name: 'Family group', ar: 'جروب العيلة' },
  place('gedida', 'New Cairo', 'التجمع', 6500, [580, 3100, 9100, 20200, 24200, 28400],
    ['Turn at the café,', 'the one beside the café,', 'on Ninetieth Street.']),
  { t: 'transport', g: 'transport', name: 'Cairo Airport', ar: 'المطار', price: 4000,
    haiku: ['One passenger flies.', 'Nineteen came to say goodbye.', 'Two of them brought food.'] },
  { t: 'luck', name: 'Your luck', ar: 'حظك اليوم' },
  place('fo2', 'Zamalek', 'الزمالك', 7500, [800, 3700, 10800, 24000, 29000, 34000],
    ['Zamalek the club', 'is not in Zamalek. Guess', 'which other club is.']),
  { t: 'tax', name: 'Maintenance deposit', ar: 'وديعة الصيانة', amt: 2000 },
  place('fo2', 'Sahel', 'الساحل', 9000, [1100, 4400, 12800, 29000, 35000, 42000],
    ['Open two months. Full.', 'A coffee costs a kidney.', 'See you there Thursday.'])
];

const SETS = {};
SPACES.forEach((sp, i) => { if (sp.g) (SETS[sp.g] = SETS[sp.g] || []).push(i); });

const TRANSPORT_RENT = [0, 500, 1000, 2000, 4000];
const UTILITY_RENT = [0, 80, 200];       // times the dice
const TOLL = 1000, RING = 10, BANK = -1, POT = -2, MIN_BID = 100;

/* ---------- the cards ---------- */

const LUCK = [
  { fx: 'go', to: 0,  text: 'Your star is up early, for once. Go straight to Yalla.' },
  { fx: 'go', to: 39, text: 'The whole sky is moving to Sahel for the summer. So are you.' },
  { fx: 'go', to: 32, text: 'The Mehwar is empty. This happens once in a lifetime. Go to Sheikh Zayed.' },
  { fx: 'go', to: 11, text: 'A cousin has news he won’t say on the phone. Go to Giza.' },
  { fx: 'near', kind: 'transport', text: 'The car won’t start. Take the nearest transport.' },
  { fx: 'near', kind: 'transport', text: 'Petrol went up overnight. Leave the car and take the nearest transport.' },
  { fx: 'near', kind: 'utility', text: 'The meter man says you still owe him for March. Go to the nearest utility.' },
  { fx: 'back', text: 'You missed the exit. Reverse, like everybody else.' },
  { fx: 'jam', text: 'Accident on the Ring Road, and everyone slowed down to look.' },
  { fx: 'key', text: 'You know a shortcut.' },
  { fx: 'get', amt: 1000, text: 'You find money in last winter’s jacket.' },
  { fx: 'get', amt: 3000, text: 'Your old Fiat sells for more than you paid for it.' },
  { fx: 'lose', amt: 300, text: 'The sayes finds you a parking spot. It is outside your own building.' },
  { fx: 'each', amt: -1000, text: 'You are elected head of the owners’ union. Paying everyone off is the only way to stop the shouting.' },
  { fx: 'fix', floor: 500, tower: 2000, text: 'The lift is out in every building you own.' },
  { fx: 'lose', amt: 600, text: 'Five minutes, you said. The winch was faster.' }
];

const FAMILY = [
  { who: 'Teta', fx: 'get', amt: 2000, text: 'Your eideya is here, habibi. Don’t tell your cousins.' },
  { who: 'Khalo Hany', fx: 'get', amt: 4000, text: 'It’s your month in the gam’eya. Come take it before I spend it.' },
  { who: 'Mama', fx: 'go', to: 0, text: 'The mahshi is ready. Come now, it’s getting cold.' },
  { who: 'Khalo Hany', fx: 'jam', text: 'I’m stuck on the Ring Road. Come and get me.' },
  { who: 'Omar', fx: 'key', text: 'Trust me, take the road behind the petrol station.' },
  { who: 'Tante Nadia', fx: 'lose', amt: 1000, text: 'Mona’s wedding is Thursday. We’re all putting in.' },
  { who: 'Baba', fx: 'lose', amt: 1000, text: 'Who left the AC on with the window open?' },
  { who: 'Tante Nadia', fx: 'lose', amt: 1000, text: 'Forwarded many times: boiled lemon cures everything.', then: 'It did not. The doctor costs LE 1M.' },
  { who: 'Everyone', fx: 'each', amt: 500, text: 'Happy birthday!!!!' },
  { who: 'Amo Sherif', fx: 'get', amt: 2000, text: 'The land in the village finally sold. Your share is with me.' },
  { who: 'Dina', fx: 'get', amt: 1000, text: 'Did my transfer reach you? I think I sent it twice.', then: 'You read it. You did not reply. Keep LE 1M.' },
  { who: 'Amm Sayed, bawab', fx: 'fix', floor: 800, tower: 2300, text: 'The water pump died, ya basha.' },
  { who: 'Teta', fx: 'get', amt: 500, text: 'I sold forty boxes of kahk. You carried them. Here.' },
  { who: 'Khalo Hany', fx: 'get', amt: 200, text: 'We came second in the club tawla tournament. There were three teams.' },
  { who: 'Mama', fx: 'lose', amt: 400, text: 'Dina’s baby is a week old on Friday. Bring a gift. A real one.' },
  { who: 'Baba', fx: 'get', amt: 2000, text: 'I was saving this for your wedding. I’ve stopped waiting.' }
];
const DECKS = { luck: LUCK, family: FAMILY };

/* ---------- the relatives who play when a brother can't ---------- */

const BOTS = {
  hany:   { name: 'Khalo Hany',  greed: 1.25, care: 0.55, haggle: 0.04 },
  teta:   { name: 'Teta',        greed: 0.98, care: 1.35, haggle: 0.14 },
  nadia:  { name: 'Tante Nadia', greed: 1.08, care: 0.95, haggle: 0.24 },
  omar:   { name: 'Omar',        greed: 1.15, care: 0.75, haggle: 0.08 },
  sherif: { name: 'Amo Sherif',  greed: 1.02, care: 1.0,  haggle: 0.12 }
};

const DEFAULTS = { cash: 30000, salary: 4000, pot: true, auctions: true, double: false, rounds: 0 };

/* ---------- helpers ---------- */

const clone = x => JSON.parse(JSON.stringify(x));
const need = (ok, why) => { if (!ok) throw new Error(why); };
const emit = (st, t, data) => { st.ev.push(Object.assign({ n: ++st.n, t }, data)); };
const sum = (list, f) => list.reduce((a, x) => a + f(x), 0);
const alive = st => st.players.map((_, i) => i).filter(i => !st.players[i].out);
const sink = st => (st.opts.pot ? POT : BANK);

const setOf = s => SETS[SPACES[s].g] || [];
const owner = (st, s) => (st.own[s] ? st.own[s].p : -1);
const ownsAll = (st, p, s) => setOf(s).every(i => owner(st, i) === p);
const ownedBy = (st, p) => Object.keys(st.own).map(Number).filter(s => st.own[s].p === p);
const builtIn = (st, s) => setOf(s).some(i => st.own[i] && st.own[i].f > 0);
const floorCost = s => GROUPS[SPACES[s].g].floor || 0;
const half = s => SPACES[s].price / 2;
const redeemCost = s => Math.round(half(s) * 1.1 / 10) * 10;

function actor(st) {
  if (st.phase === 'over') return -1;
  if (st.phase === 'auction') return st.auction.q[0];
  if (st.phase === 'trade') return st.trade.to;
  if (st.phase === 'debt') return st.debts[0].from;
  return st.turn;
}

function rentOf(st, s, dice, mode) {
  const o = st.own[s], sp = SPACES[s];
  if (!o || o.m) return 0;
  const count = setOf(s).filter(i => owner(st, i) === o.p).length;
  if (sp.t === 'transport') return TRANSPORT_RENT[count] * (mode === 'double' ? 2 : 1);
  if (sp.t === 'utility') return (mode === 'ten' ? 200 : UTILITY_RENT[count]) * dice;
  if (o.f) return sp.rent[o.f];
  return sp.rent[0] * (ownsAll(st, o.p, s) ? 2 : 1);
}

const worth = (st, p) => st.players[p].cash +
  sum(ownedBy(st, p), s => (st.own[s].m ? half(s) : SPACES[s].price) + st.own[s].f * floorCost(s));
const raisable = (st, p) => st.players[p].cash +
  sum(ownedBy(st, p), s => (st.own[s].m ? 0 : half(s)) + st.own[s].f * floorCost(s) / 2);

/* what a player may do with a place, and if not, why not */
function can(st, what, p, s) {
  const o = st.own[s], sp = SPACES[s];
  if (!o || o.p !== p) return 'Not yours';
  const set = setOf(s), cash = st.players[p].cash;
  if (what === 'build') {
    if (sp.t !== 'place') return 'Nothing to build here';
    if (!ownsAll(st, p, s)) return 'You need every place in ' + GROUPS[sp.g].name;
    if (set.some(i => st.own[i].m)) return 'Something here is mortgaged';
    if (o.f >= 5) return 'Already a tower';
    if (set.some(i => st.own[i].f < o.f)) return 'Build the others up first';
    if (cash < floorCost(s)) return 'Not enough cash';
    return '';
  }
  if (what === 'sell') {
    if (!o.f) return 'No floors to sell';
    if (set.some(i => st.own[i].f > o.f)) return 'Sell from the taller one first';
    return '';
  }
  if (what === 'mort') {
    if (o.m) return 'Already mortgaged';
    if (builtIn(st, s)) return 'Sell the floors first';
    return '';
  }
  if (what === 'redeem') {
    if (!o.m) return 'Not mortgaged';
    if (cash < redeemCost(s)) return 'Not enough cash';
    return '';
  }
  if (what === 'trade') return builtIn(st, s) ? 'Sell the floors first' : '';
  return 'Unknown';
}

/* ---------- money ---------- */

function pay(st, from, to, amt, why, s) {
  if (!amt) return;
  if (from >= 0) st.players[from].cash -= amt; else if (from === POT) st.pot -= amt;
  if (to >= 0) st.players[to].cash += amt; else if (to === POT) st.pot += amt;
  emit(st, 'pay', { from, to, amt, why, s: s === undefined ? -1 : s });
}
function charge(st, from, to, amt, why, s) {
  if (!amt) return;
  if (st.players[from].cash >= amt && !st.debts.some(d => d.from === from)) return pay(st, from, to, amt, why, s);
  const d = { from, to, amt, why, s: s === undefined ? -1 : s };
  st.debts.push(d);
  emit(st, 'debt', { p: from, to, amt, why, s: d.s });
}

/* ---------- moving around ---------- */

function advance(st, steps) {
  const p = st.turn, pl = st.players[p], from = pl.pos;
  pl.pos = (from + steps + 40) % 40;
  emit(st, 'move', { p, from, to: pl.pos, by: steps });
  if (steps > 0 && from + steps >= 40)
    pay(st, BANK, p, st.opts.salary * (pl.pos === 0 && st.opts.double ? 2 : 1), 'salary');
}
function jam(st, p) {
  const pl = st.players[p], from = pl.pos;
  pl.pos = RING; pl.stuck = 1; st.again = false; st.doubles = 0;
  emit(st, 'jam', { p, from });
}
function land(st, mode) {
  const p = st.turn, s = st.players[p].pos, sp = SPACES[s];
  if (sp.price) {
    const o = st.own[s];
    if (!o) { st.phase = 'buy'; return; }
    if (o.p !== p) charge(st, p, o.p, rentOf(st, s, st.dice[0] + st.dice[1], mode), 'rent', s);
  } else if (sp.t === 'tax') charge(st, p, sink(st), sp.amt, 'tax', s);
  else if (sp.t === 'luck' || sp.t === 'family') return draw(st, sp.t);
  else if (sp.t === 'goto') jam(st, p);
  else if (sp.t === 'ahwa' && st.pot > 0) pay(st, POT, p, st.pot, 'pot', s);
  settle(st);
}
function draw(st, deck) {
  const id = st[deck].shift();
  if (DECKS[deck][id].fx !== 'key') st[deck].push(id);
  st.card = { deck, id };
  st.phase = 'card';
  emit(st, 'card', { p: st.turn, deck, id });
}
/* after anything that might leave loose ends: debts first, then a pending move, then the turn */
function settle(st) {
  if (st.phase === 'over') return;
  if (st.debts.length) { st.phase = 'debt'; return; }
  const pl = st.players[st.turn];
  if (pl.out) return nextTurn(st);
  if (st.next) { const steps = st.next; st.next = 0; advance(st, steps); return land(st); }
  st.phase = st.again && !pl.stuck ? 'roll' : 'done';
}
function nextTurn(st) {
  let i = st.turn;
  do { i = (i + 1) % st.players.length; if (i === 0) st.round++; } while (st.players[i].out);
  if (st.opts.rounds && st.round > st.opts.rounds) return finish(st);
  st.turn = i; st.again = false; st.doubles = 0; st.next = 0; st.offers = 0; st.phase = 'roll';
  emit(st, 'turn', { p: i, round: st.round });
}
function finish(st) {
  const order = st.players.map((_, i) => i).sort((a, b) => {
    const A = st.players[a].out, B = st.players[b].out;
    if (!A !== !B) return A ? 1 : -1;
    return A ? B - A : worth(st, b) - worth(st, a);
  });
  st.rank = order; st.phase = 'over'; st.card = null; st.trade = null; st.auction = null; st.debts = [];
  emit(st, 'over', { p: order[0] });
}
function giveBackKey(st, deck) { st[deck].push(DECKS[deck].findIndex(c => c.fx === 'key')); }

function bust(st, p, to) {
  const pl = st.players[p], mine = ownedBy(st, p);
  mine.forEach(s => {
    if (!st.own[s].f) return;
    const back = st.own[s].f * floorCost(s) / 2;
    st.own[s].f = 0;
    emit(st, 'floor', { s, f: 0, p });
    pay(st, BANK, p, back, 'sell', s);
  });
  if (pl.cash) pay(st, p, to, pl.cash, 'bust');
  mine.forEach(s => {
    if (to >= 0) st.own[s].p = to; else delete st.own[s];
    emit(st, 'own', { s, p: to >= 0 ? to : -1, m: to >= 0 && st.own[s].m ? 1 : 0 });
  });
  pl.keys.forEach(k => { if (to >= 0) st.players[to].keys.push(k); else giveBackKey(st, k); });
  pl.keys = []; pl.stuck = 0;
  pl.out = 1 + st.players.filter(x => x.out).length;
  st.debts = st.debts.filter(d => d.from !== p && d.to !== p);
  emit(st, 'out', { p, to });
  if (alive(st).length === 1) finish(st); else settle(st);
}

/* ---------- auctions ---------- */

function runAuction(st) {
  const a = st.auction;
  while (a.q.length && a.q[0] !== a.by && st.players[a.q[0]].cash < a.bid + MIN_BID)
    emit(st, 'fold', { p: a.q.shift(), broke: 1 });
  if (a.q.length && !(a.q.length === 1 && a.by === a.q[0])) return;
  st.auction = null;
  if (a.by >= 0) {
    pay(st, a.by, BANK, a.bid, 'auction', a.s);
    st.own[a.s] = { p: a.by, f: 0, m: 0 };
    emit(st, 'own', { s: a.s, p: a.by });
  } else emit(st, 'nosale', { s: a.s });
  settle(st);
}

/* ---------- haggling ---------- */

function checkTrade(st, t) {
  need(t.to !== t.from && st.players[t.to] && !st.players[t.to].out, 'Pick someone to haggle with');
  for (const [side, p] of [[t.give, t.from], [t.get, t.to]]) {
    need(Number.isFinite(side.cash) && side.cash >= 0 && side.cash <= st.players[p].cash, 'Not enough cash for that');
    need(side.keys >= 0 && side.keys <= st.players[p].keys.length, 'No shortcut to give');
    side.places.forEach(s => need(can(st, 'trade', p, s) === '', 'That place can’t change hands'));
  }
  const n = x => x.cash + x.keys + x.places.length;
  need(n(t.give) + n(t.get) > 0, 'Put something on the table');
}
const tidy = side => ({ cash: Math.round((side && side.cash || 0) / 10) * 10, keys: Math.floor(+(side && side.keys)) || 0,
  places: Array.from(new Set((side && side.places || []).map(Number))) });

function swap(st, t) {
  for (const [side, a, b] of [[t.give, t.from, t.to], [t.get, t.to, t.from]]) {
    if (side.cash) pay(st, a, b, side.cash, 'deal');
    side.places.forEach(s => { st.own[s].p = b; emit(st, 'own', { s, p: b, deal: 1, m: st.own[s].m ? 1 : 0 }); });
    for (let i = 0; i < side.keys; i++) st.players[b].keys.push(st.players[a].keys.shift());
  }
}

/* ---------- actions ---------- */

const managing = st => (st.phase === 'debt' ? st.debts[0].from : st.turn);
const mayManage = st => ['roll', 'buy', 'done', 'debt'].includes(st.phase);

const DO = {
  roll(st, a) {
    need(st.phase === 'roll', 'Not time to roll');
    const [x, y] = a.dice, p = st.turn, pl = st.players[p], twin = x === y;
    need([x, y].every(d => d >= 1 && d <= 6 && Number.isInteger(d)), 'Bad dice');
    st.dice = [x, y]; st.again = false;
    emit(st, 'roll', { p, d: [x, y] });
    if (pl.stuck) {
      if (twin) { pl.stuck = 0; emit(st, 'free', { p, how: 'doubles' }); advance(st, x + y); return land(st); }
      if (pl.stuck < 3) { pl.stuck++; emit(st, 'still', { p, tries: 4 - pl.stuck }); return settle(st); }
      pl.stuck = 0; st.next = x + y;
      emit(st, 'free', { p, how: 'forced' });
      charge(st, p, sink(st), TOLL, 'toll');
      return settle(st);
    }
    if (twin) {
      st.doubles++;
      if (st.doubles === 3) { emit(st, 'third', { p }); jam(st, p); return settle(st); }
      st.again = true;
    }
    advance(st, x + y);
    land(st);
  },
  toll(st) {
    const pl = st.players[st.turn];
    need(st.phase === 'roll' && pl.stuck, 'You’re not stuck');
    need(pl.cash >= TOLL, 'Not enough cash');
    pl.stuck = 0;
    pay(st, st.turn, sink(st), TOLL, 'toll');
    emit(st, 'free', { p: st.turn, how: 'toll' });
  },
  key(st) {
    const pl = st.players[st.turn];
    need(st.phase === 'roll' && pl.stuck && pl.keys.length, 'No shortcut to use');
    giveBackKey(st, pl.keys.shift());
    pl.stuck = 0;
    emit(st, 'free', { p: st.turn, how: 'key' });
  },
  buy(st) {
    const p = st.turn, s = st.players[p].pos, price = SPACES[s].price;
    need(st.phase === 'buy', 'Nothing to buy');
    need(st.players[p].cash >= price, 'Not enough cash');
    pay(st, p, BANK, price, 'buy', s);
    st.own[s] = { p, f: 0, m: 0 };
    emit(st, 'own', { s, p });
    settle(st);
  },
  pass(st) {
    need(st.phase === 'buy', 'Nothing to pass on');
    const s = st.players[st.turn].pos;
    if (!st.opts.auctions) { emit(st, 'nosale', { s }); return settle(st); }
    const n = st.players.length, q = [];
    for (let i = 1; i <= n; i++) { const p = (st.turn + i) % n; if (!st.players[p].out) q.push(p); }
    st.auction = { s, bid: 0, by: -1, q, call: 0 };
    st.phase = 'auction';
    emit(st, 'auction', { s, p: st.turn });
    runAuction(st);
  },
  bid(st, a) {
    const A = st.auction;
    need(st.phase === 'auction', 'No auction on');
    const p = A.q[0];
    need(Number.isFinite(a.amt) && a.amt >= A.bid + MIN_BID, 'Bid higher');
    need(a.amt <= st.players[p].cash, 'Not enough cash');
    A.bid = a.amt; A.by = p; A.call = 0; A.q.push(A.q.shift());
    emit(st, 'bid', { p, amt: a.amt, s: A.s });
    runAuction(st);
  },
  fold(st) {
    need(st.phase === 'auction', 'No auction on');
    st.auction.call++;
    emit(st, 'fold', { p: st.auction.q.shift() });
    runAuction(st);
  },
  ok(st) {
    need(st.phase === 'card', 'No card');
    const { deck, id } = st.card, c = DECKS[deck][id], p = st.turn, pos = st.players[p].pos;
    st.card = null;
    if (c.fx === 'go') { advance(st, (c.to - pos + 40) % 40); return land(st); }
    if (c.fx === 'near') {
      const list = SETS[c.kind], to = list.find(i => i > pos);
      advance(st, ((to === undefined ? list[0] : to) - pos + 40) % 40);
      return land(st, c.kind === 'transport' ? 'double' : 'ten');
    }
    if (c.fx === 'back') { advance(st, -3); return land(st); }
    if (c.fx === 'jam') jam(st, p);
    if (c.fx === 'key') { st.players[p].keys.push(deck); emit(st, 'key', { p }); }
    if (c.fx === 'get') pay(st, BANK, p, c.amt, 'card');
    if (c.fx === 'lose') charge(st, p, sink(st), c.amt, 'card');
    if (c.fx === 'each') alive(st).filter(q => q !== p).forEach(q =>
      c.amt > 0 ? charge(st, q, p, c.amt, 'card') : charge(st, p, q, -c.amt, 'card'));
    if (c.fx === 'fix') charge(st, p, sink(st),
      sum(ownedBy(st, p), s => (st.own[s].f === 5 ? c.tower : st.own[s].f * c.floor)), 'card');
    settle(st);
  },
  build(st, a) {
    const p = st.turn;
    need(['roll', 'done'].includes(st.phase), 'Not now');
    const why = can(st, 'build', p, a.s); need(!why, why);
    pay(st, p, BANK, floorCost(a.s), 'build', a.s);
    st.own[a.s].f++;
    emit(st, 'floor', { s: a.s, f: st.own[a.s].f, p, up: 1 });
  },
  sell(st, a) {
    const p = managing(st);
    need(mayManage(st), 'Not now');
    const why = can(st, 'sell', p, a.s); need(!why, why);
    st.own[a.s].f--;
    emit(st, 'floor', { s: a.s, f: st.own[a.s].f, p });
    pay(st, BANK, p, floorCost(a.s) / 2, 'sell', a.s);
  },
  mort(st, a) {
    const p = managing(st);
    need(mayManage(st), 'Not now');
    const why = can(st, 'mort', p, a.s); need(!why, why);
    st.own[a.s].m = 1;
    emit(st, 'mort', { s: a.s, p, on: 1 });
    pay(st, BANK, p, half(a.s), 'mort', a.s);
  },
  redeem(st, a) {
    const p = managing(st);
    need(['roll', 'buy', 'done'].includes(st.phase), 'Not now');
    const why = can(st, 'redeem', p, a.s); need(!why, why);
    pay(st, p, BANK, redeemCost(a.s), 'redeem', a.s);
    st.own[a.s].m = 0;
    emit(st, 'mort', { s: a.s, p, on: 0 });
  },
  offer(st, a) {
    need(mayManage(st), 'Not now');
    const t = { from: managing(st), to: a.to, give: tidy(a.give), get: tidy(a.get), back: st.phase };
    checkTrade(st, t);
    st.trade = t; st.phase = 'trade'; st.offers = (st.offers || 0) + 1;
    if (a.ask) st.asked[a.ask] = st.round;
    emit(st, 'offer', { p: t.from, to: t.to });
  },
  counter(st, a) {
    need(st.phase === 'trade', 'No offer on the table');
    const o = st.trade, t = { from: o.to, to: o.from, give: tidy(a.give), get: tidy(a.get), back: o.back };
    checkTrade(st, t);
    st.trade = t;
    emit(st, 'offer', { p: t.from, to: t.to, counter: 1 });
  },
  accept(st) {
    need(st.phase === 'trade', 'No offer on the table');
    const t = st.trade;
    checkTrade(st, t);
    st.trade = null; st.phase = t.back;
    emit(st, 'deal', { p: t.to, to: t.from });
    swap(st, t);
  },
  refuse(st) {
    need(st.phase === 'trade', 'No offer on the table');
    const t = st.trade;
    st.trade = null; st.phase = t.back;
    emit(st, 'refuse', { p: t.to, to: t.from });
  },
  paydebt(st) {
    need(st.phase === 'debt', 'Nothing owed');
    const d = st.debts[0];
    need(st.players[d.from].cash >= d.amt, 'Not enough cash yet');
    st.debts.shift();
    pay(st, d.from, d.to, d.amt, d.why, d.s);
    settle(st);
  },
  bust(st) {
    need(st.phase === 'debt', 'Nothing owed');
    const d = st.debts[0];
    need(raisable(st, d.from) < d.amt, 'You can still pay this');
    bust(st, d.from, d.to);
  },
  end(st) {
    need(st.phase === 'done', 'Not yet');
    nextTurn(st);
  },
  seat(st, a) { // hand a seat to the computer, take it back, or give it to someone who just arrived
    need(st.players[a.p] && (!a.bot || BOTS[a.bot]), 'No such seat');
    const pl = st.players[a.p], was = pl.name;
    pl.bot = a.bot || '';
    if (a.id) pl.id = String(a.id).slice(0, 60);
    if (a.name) pl.name = String(a.name).slice(0, 14);
    emit(st, 'seat', { p: a.p, bot: pl.bot, was: pl.name === was ? '' : was });
  },
  gift(st, a) {
    need(st.players[a.p] && !st.players[a.p].out && a.amt > 0 && a.amt <= 5000 && st.phase !== 'over', 'Not now');
    pay(st, BANK, a.p, a.amt, 'card');
  },
  stop(st) { need(st.phase !== 'over', 'Already over'); finish(st); }
};

function act(prev, a) {
  need(Object.prototype.hasOwnProperty.call(DO, a.type), 'Unknown move');
  const st = clone(prev);
  DO[a.type](st, a);
  st.v++;
  if (st.ev.length > 90) st.ev = st.ev.slice(-90);
  return st;
}

function newGame(seats, opts, rnd) {
  rnd = rnd || Math.random;
  const shuffled = n => {
    const a = Array.from({ length: n }, (_, i) => i);
    for (let i = n - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  };
  const o = Object.assign({}, DEFAULTS, opts);
  const st = {
    v: 1, n: 0, ev: [], opts: o,
    players: seats.map(s => ({ id: s.id || '', name: s.name, token: s.token, bot: s.bot || '',
      cash: o.cash, pos: 0, stuck: 0, keys: [], out: 0 })),
    own: {}, turn: 0, round: 1, phase: 'roll', again: false, doubles: 0, dice: [1, 1], next: 0, pot: 0,
    luck: shuffled(LUCK.length), family: shuffled(FAMILY.length),
    debts: [], card: null, auction: null, trade: null, offers: 0, asked: {}, rank: null
  };
  emit(st, 'turn', { p: 0, round: 1 });
  return st;
}

/* ---------- how the relatives think ---------- */

/* what a player's places are worth to them together: a full set is worth far more than its parts */
function hold(own, p) {
  let v = 0;
  for (const g in SETS) {
    const set = SETS[g], mine = set.filter(s => own[s] && own[s].p === p);
    if (!mine.length) continue;
    const base = sum(mine, s => SPACES[s].price * (own[s].m ? 0.6 : 1));
    let k = 1;
    if (g === 'transport') k = [0, 1, 1.15, 1.3, 1.5][mine.length];
    else if (g === 'utility') k = mine.length === 2 ? 1.15 : 0.9;
    else if (mine.length === set.length) k = 2.3;
    else if (mine.length === set.length - 1) k = 1.25;
    v += base * k;
  }
  return v;
}
function worthTo(st, p, s) {
  const own = Object.assign({}, st.own);
  const before = hold(own, p);
  own[s] = { p, f: 0, m: 0 };
  let v = hold(own, p) - before;
  alive(st).forEach(q => { // keeping it from someone who needs it
    if (q === p) return;
    const theirs = Object.assign({}, st.own); const b = hold(theirs, q);
    theirs[s] = { p: q, f: 0, m: 0 };
    v = Math.max(v, (hold(theirs, q) - b) * 0.7);
  });
  return v;
}
/* how much better off p is after a trade, minding what the other side gains */
function weigh(st, t, p) {
  const other = t.from === p ? t.to : t.from, own = Object.assign({}, st.own);
  t.give.places.forEach(s => { own[s] = Object.assign({}, own[s], { p: t.to }); });
  t.get.places.forEach(s => { own[s] = Object.assign({}, own[s], { p: t.from }); });
  const cash = (t.get.cash - t.give.cash) + (t.get.keys - t.give.keys) * 800;   // from t.from's side
  const side = q => hold(own, q) - hold(st.own, q) + (q === t.from ? cash : -cash);
  return side(p) - Math.max(0, side(other)) * 0.22;
}
const margin = (t, b) => b.haggle * (t.give.cash + t.get.cash + sum(t.give.places.concat(t.get.places), s => SPACES[s].price)) / 2;

const ODDS = [0, 0, 1, 2, 3, 4, 5, 6, 5, 4, 3, 2, 1];
function reserve(st, p, b) { // cash to keep back for the road ahead
  let expect = 0, worst = 0;
  for (let k = 2; k <= 12; k++) {
    const s = (st.players[p].pos + k) % 40, o = st.own[s];
    if (!o || o.p === p) continue;
    const r = rentOf(st, s, k);
    expect += r * ODDS[k] / 36; worst = Math.max(worst, r);
  }
  return Math.min(16000, (1500 + expect * 1.4 + worst * 0.22) * b.care);
}

function findDeal(st, p, b) {
  const spare = Math.max(0, st.players[p].cash - reserve(st, p, b) * 0.7);
  let best = null;
  for (const g in SETS) {
    const set = SETS[g];
    if (g === 'utility' || builtIn(st, set[0]) || !set.some(s => owner(st, s) === p)) continue;
    for (const s of set) {
      const j = owner(st, s);
      if (j < 0 || j === p) continue;
      const human = !st.players[j].bot, ask = p + ':' + s;
      if (st.asked[ask] && st.round - st.asked[ask] < (human ? 5 : 3)) continue;
      const them = human ? { haggle: 0.18 } : BOTS[st.players[j].bot];
      const swaps = [null].concat(ownedBy(st, p).filter(x => !set.includes(x) && !builtIn(st, x) && !ownsAll(st, p, x)));
      for (const x of swaps) {
        for (let c = 0; c <= Math.min(spare, 24000); c += 500) {
          const t = { from: p, to: j, give: { cash: c, keys: 0, places: x === null ? [] : [x] }, get: { cash: 0, keys: 0, places: [s] } };
          if (weigh(st, t, j) < margin(t, them)) continue;          // they'd say no, add cash
          const gain = weigh(st, t, p);
          if (gain > margin(t, b) + 300 && (!best || gain > best.gain)) best = { gain, t, ask };
          break;
        }
      }
    }
  }
  return best && { type: 'offer', to: best.t.to, give: best.t.give, get: best.t.get, ask: best.ask };
}

function manage(st, p, b, rnd) {
  const cash = st.players[p].cash, keep = reserve(st, p, b), mine = ownedBy(st, p);
  let pick = null;
  mine.forEach(s => {
    if (can(st, 'build', p, s)) return;
    const f = st.own[s].f, sp = SPACES[s], now = f ? sp.rent[f] : sp.rent[0] * 2;
    const gain = (sp.rent[f + 1] - now) / floorCost(s);
    if (cash - floorCost(s) >= keep && (!pick || gain > pick.gain)) pick = { s, gain };
  });
  if (pick) return { type: 'build', s: pick.s };
  const back = mine.filter(s => !can(st, 'redeem', p, s) && cash - redeemCost(s) > keep + 2500)
    .sort((a, c) => ownsAll(st, p, c) - ownsAll(st, p, a) || SPACES[c].price - SPACES[a].price)[0];
  if (back !== undefined) return { type: 'redeem', s: back };
  if (st.phase === 'done' && (st.offers || 0) < 2 && rnd() < 0.6) return findDeal(st, p, b);
  return null;
}

function raise(st, p) { // cheapest way to find some cash
  const mine = ownedBy(st, p);
  const mort = mine.filter(s => !can(st, 'mort', p, s))
    .sort((a, c) => ownsAll(st, p, a) - ownsAll(st, p, c) || SPACES[a].price - SPACES[c].price)[0];
  if (mort !== undefined && !ownsAll(st, p, mort)) return { type: 'mort', s: mort };
  const sell = mine.filter(s => !can(st, 'sell', p, s)).sort((a, c) => {
    const loss = s => { const r = SPACES[s].rent, f = st.own[s].f; return (r[f] - r[f - 1]) / floorCost(s); };
    return loss(a) - loss(c);
  })[0];
  if (sell !== undefined) return { type: 'sell', s: sell };
  if (mort !== undefined) return { type: 'mort', s: mort };
  return null;
}

/* the next move for whoever has to act; the caller adds the dice to a roll */
function think(st, rnd) {
  rnd = rnd || Math.random;
  const p = actor(st), pl = st.players[p], b = BOTS[pl.bot] || BOTS.sherif;
  if (st.phase === 'card') return { type: 'ok' };
  if (st.phase === 'buy') {
    const s = pl.pos, price = SPACES[s].price, v = worthTo(st, p, s) * b.greed, left = pl.cash - price;
    if (left >= reserve(st, p, b) * 0.45 && v >= price * 0.8) return { type: 'buy' };
    if (left >= 0 && v >= price * 1.7) return { type: 'buy' };
    return { type: 'pass' };
  }
  if (st.phase === 'auction') {
    const a = st.auction, price = SPACES[a.s].price;
    const top = Math.min(worthTo(st, p, a.s) * b.greed * 0.95, pl.cash - reserve(st, p, b) * 0.35);
    const step = a.bid < price * 0.5 ? 500 : a.bid < price ? 200 : 100;
    const bid = a.bid ? a.bid + step : Math.round(price * 0.3 / 100) * 100;
    if (bid <= top) return { type: 'bid', amt: bid };
    if (a.bid + MIN_BID <= top) return { type: 'bid', amt: a.bid + MIN_BID };
    return { type: 'fold' };
  }
  if (st.phase === 'trade') {
    const t = st.trade, out = t.get.cash - t.give.cash;
    if (out > 0 && pl.cash - out < reserve(st, p, b) * 0.3) return { type: 'refuse' };
    return { type: weigh(st, t, p) >= margin(t, b) ? 'accept' : 'refuse' };
  }
  if (st.phase === 'debt') {
    const d = st.debts[0];
    if (pl.cash >= d.amt) return { type: 'paydebt' };
    return (raisable(st, p) >= d.amt && raise(st, p)) || { type: 'bust' };
  }
  if (st.phase === 'roll') {
    if (pl.stuck) {
      const open = SPACES.filter((sp, i) => sp.price && !st.own[i]).length;
      if (open > 5 || pl.stuck === 3) {
        if (pl.keys.length) return { type: 'key' };
        if (pl.cash > 4000 && open > 5) return { type: 'toll' };
      }
    }
    return manage(st, p, b, rnd) || { type: 'roll' };
  }
  if (st.phase === 'done') return manage(st, p, b, rnd) || { type: 'end' };
  return null;
}

/* ---------- names for the dice, as called over a tawla board ---------- */

const N_AR = ['', 'يك', 'دو', 'سيه', 'جهار', 'بنج', 'شيش'], N_EN = ['', 'yak', 'do', 'seh', 'gohar', 'bang', 'shesh'];
const TWINS = [null, ['هب يك', 'Habb yak'], ['دوبارة', 'Dobara'], ['دوسة', 'Dosa'], ['دورجي', 'Dorgi'], ['دبش', 'Dabash'], ['دوش', 'Dosh']];
function callDice(a, b) {
  if (a === b) return TWINS[a];
  const hi = Math.max(a, b), lo = Math.min(a, b);
  if (hi === 6 && lo === 5) return ['شيش بيش', 'Shesh besh'];
  const en = N_EN[hi] + ' ' + N_EN[lo];
  return [N_AR[hi] + ' ' + N_AR[lo], en[0].toUpperCase() + en.slice(1)];
}

const api = { GROUPS, SPACES, SETS, DECKS, BOTS, DEFAULTS, TOLL, RING, BANK, POT, MIN_BID, TRANSPORT_RENT, UTILITY_RENT,
  newGame, act, actor, think, can, rentOf, worth, raisable, ownedBy, ownsAll, owner, setOf, builtIn, floorCost, half,
  redeemCost, alive, weigh, callDice, managing };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Engine = api;
})(typeof window !== 'undefined' ? window : globalThis);
