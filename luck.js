/* Haiku: help with the dice. Nothing here runs unless it has been unlocked on that phone (see "between us" in app.js). */
(function (root) {
'use strict';

/* how a throw turned out for one player, in thousands of pounds */
function score(E, was, st, me) {
  if (st.phase === 'card') { try { return score(E, was, E.act(st, { type: 'ok' }), me); } catch (e) { return 0; } }
  const now = st.players[me], then = was.players[me], early = E.SPACES.filter((sp, i) => sp.price && !was.own[i]).length > 6;
  let v = E.worth(st, me) - E.worth(was, me);
  st.debts.forEach(d => { if (d.from === me) v -= d.amt * 1.3; else if (d.to === me) v += d.amt; });
  if (now.stuck && !then.stuck) v -= early ? 3000 : 400;
  if (then.stuck && !now.stuck) v += early ? 2000 : -200;             // late on, traffic is the safest place to be
  if (st.phase === 'buy' && st.turn === me) {
    const s = now.pos, price = E.SPACES[s].price, set = E.setOf(s), mine = set.filter(i => E.owner(st, i) === me).length;
    if (now.cash >= price) v += price * (mine === set.length - 1 ? 1.4 : mine ? 0.6 : 0.3);
  }
  return v;
}

const api = {
  /* throw several times in secret and keep the kindest one: every result is still an ordinary throw */
  best(E, st, me, tries, roll) {
    let top = null;
    for (let i = 0; i < tries; i++) { const d = roll(), v = score(E, st, E.act(st, { type: 'roll', dice: d }), me); if (!top || v > top.v) top = { d, v }; }
    return top.d;
  },
  /* two dice that add up to this, looking as ordinary as they can; a double if that's what it takes to get out of traffic */
  exactly(total, double) {
    const all = []; for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) if (a + b === total) all.push([a, b]);
    const want = all.filter(([a, b]) => (a === b) === !!double), list = want.length ? want : all;
    return list[Math.floor(Math.random() * list.length)];
  }
};
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Luck = api;
})(typeof window !== 'undefined' ? window : globalThis);
