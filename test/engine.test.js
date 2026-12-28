const test = require('node:test'), assert = require('node:assert');
const { plan, read, moves, merge } = require('../app/engine.js');

const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
// value(n) = n: the bigger issue number is always preferred.
function run(ids, log = [], opt = {}) {
  let t = 1 + Math.max(0, ...log.map(e => e[2])), n = 0, p;
  while (!(p = plan(ids, log, opt)).done) { const [a, b] = p.pair; assert.notEqual(a, b); log.push([Math.max(a, b), Math.min(a, b), t++]); n++; assert(n < 5000); }
  return { ...p, n, log };
}
const best = (ids, k = 10) => ids.slice().sort((a, b) => b - a).slice(0, k);

test('finds the true top ten, whatever the starting order', () => {
  let total = 0;
  for (let r = 0; r < 300; r++) {
    const ids = shuffle([...Array(31).keys()].map(i => i + 1)), o = run(ids);
    assert.deepEqual(o.top.slice(0, 10), best(ids)); assert(o.top.length <= 15); total += o.n;
  }
  assert(total / 300 < 105, 'mean swipes ' + total / 300);
});
test('short and empty lists', () => {
  assert.deepEqual(run([]).top, []); assert.deepEqual(run([4]).top, [4]); assert.deepEqual(run([1, 3, 2]).top, [3, 2, 1]);
});
test('refill after finishing four items reuses earlier swipes', () => {
  let total = 0;
  for (let r = 0; r < 200; r++) {
    const ids = shuffle([...Array(31).keys()].map(i => i + 1)), o = run(ids), done = o.top.slice(0, 4);
    const rest = ids.filter(i => !done.includes(i)), order = [...o.top.slice(4), ...rest.filter(i => !o.top.includes(i))], p = run(order, o.log);
    assert.deepEqual(p.top.slice(0, 10), best(rest)); total += p.n;
  }
  assert(total / 200 < 15, 'mean refill ' + total / 200);
});
test('a new weak item costs one swipe', () => {
  const ids = [...Array(20).keys()].map(i => i + 2), o = run(ids);
  assert.equal(run([...o.top, ...ids.filter(i => !o.top.includes(i)), 1], o.log).n, 1);
});
test('undo, re-ask and leaving out', () => {
  const log = [[2, 1, 1]];
  assert(plan([1, 2], log).done);
  assert(!plan([1, 2], [...log, ['u', 1, 2]]).done);
  assert(!plan([1, 2], [...log, ['r', 1, 2]]).done);
  assert.equal(read([['o', 1, 1], ['i', 1, 2]]).out.get(1), false);
  assert.equal(read([['o', 1, 1], ['i', 1, 2], ['u', 2, 3]]).out.get(1), true);
});
test('moves produce the wanted order', () => {
  for (let r = 0; r < 200; r++) {
    const cur = shuffle([...'abcdefghij']), want = shuffle(cur.slice()).slice(0, 4), a = cur.slice();
    for (const o of moves(cur, want)) { a.splice(a.indexOf(o.key), 1); a.splice(o.before ? a.indexOf(o.before) : a.indexOf(o.after) + 1, 0, o.key); }
    assert.deepEqual(a.slice(0, 4), want);
    assert.deepEqual(moves(a, want), []);
  }
});
test('merge keeps every entry once', () => {
  assert.deepEqual(merge([[1, 2, 1], [3, 4, 3]], [[1, 2, 1], [5, 6, 2]]), [[1, 2, 1], [5, 6, 2], [3, 4, 3]]);
});
test('the second anchor sinks a weak newcomer in one swipe and lifts a strong one', () => {
  const opt = { k: 3, line: 8, drift: 1 }, old = shuffle([10, 20, 30, 40, 50, 60, 70, 80]), a = run(old, [], opt);
  const order = [...a.top, ...old.filter(i => !a.top.includes(i))], guard = order[7];
  const weak = run([...order, 1], a.log.slice(), opt);
  assert.equal(weak.n, 1); assert.deepEqual(weak.up, []);
  assert.equal(run([...order, 1], weak.log, opt).n, 0);
  const mid = run([...order, guard + 5], a.log.slice(), opt);
  assert.deepEqual(mid.top, a.top); assert.deepEqual(mid.up, [guard + 5]);
  assert.equal(run([...order, 99], a.log.slice(), opt).top[0], 99);
});
test('items sunk past the line are not asked about when the top refills', () => {
  const opt = { k: 3, line: 8, drift: 1 }, ids = [...Array(20).keys()].map(i => i + 1).reverse(), a = run(ids, [], opt);
  const rest = ids.filter(i => !a.top.includes(i)), sunk = new Set(rest.slice(8)), b = a.log.length, r = run(rest, a.log, opt);
  assert.deepEqual(r.top, [17, 16, 15]);
  for (const e of r.log.slice(b)) assert(!sunk.has(e[0]) && !sunk.has(e[1]));
});
test('asking later changes the question, not the line', () => {
  const ids = [1, 2, 3, 4];
  assert.deepEqual(plan(ids, []).pair, [2, 1]); assert.deepEqual(plan(ids, [], { later: [2] }).pair, [3, 1]);
});
test('the anchor holds still until the list reaches 15, then resets to #10', () => {
  const ids = [...Array(40).keys()].map(i => i + 1), log = []; let p, t = 1; const seen = [];
  while (!(p = plan(ids, log)).done) {
    if (p.stage === 'challenge' && seen[seen.length - 1] !== p.pair[1]) seen.push(p.pair[1]);
    log.push([Math.max(...p.pair), Math.min(...p.pair), t++]);
  }
  // Worst case: every newcomer wins. Six winners pass before each reset.
  assert.deepEqual(seen, [1, 7, 13, 19, 25, 31].slice(0, seen.length)); assert.deepEqual(p.top.slice(0, 10), best(ids));
});
test('the second anchor resets after half a pool of winners', () => {
  const old = [...Array(100).keys()].map(i => i + 1), fresh = [...Array(60).keys()].map(i => i + 1000), log = []; let p, t = 1; const seen = new Set();
  while (!(p = plan([...old, ...fresh], log)).done) { if (p.stage === 'line') seen.add(p.pair[1]); log.push([Math.max(...p.pair), Math.min(...p.pair), t++]); }
  assert.deepEqual([...seen], [100, 50]);
});
