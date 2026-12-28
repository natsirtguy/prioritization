// Ranking engine. No page or Jira code here, so it can be tested on its own.
//
// The log is the only state. Entries are small arrays; t is a unique time in ms:
//   [w, l, t]    w was picked over l (issue numbers)
//   ['r', n, t]  forget earlier comparisons of n, so it gets asked again
//   ['o', n, t]  leave n out        ['i', n, t]  put n back in
//   ['u', x, t]  undo the entry whose time is x
// Replaying the log gives the ranking, so nothing else has to be stored.
(function (root) {
  'use strict';
  const K = 10, LINE = 100, DRIFT = 1.5; // anchors reset when a list reaches 15 or 150

  function effective(log) {
    const undone = new Set(log.filter(e => e[0] === 'u').map(e => e[1]));
    return log.filter(e => e[0] !== 'u' && !undone.has(e[2])).sort((a, b) => a[2] - b[2]);
  }

  function read(log) {
    const beats = new Map(), out = new Map();
    let swipes = 0;
    for (const [a, b, t] of effective(log)) {
      if (a === 'r') { beats.delete(b); for (const s of beats.values()) s.delete(b); }
      else if (a === 'o' || a === 'i') out.set(b, a === 'o');
      else { if (!beats.has(a)) beats.set(a, new Set()); beats.get(a).add(b); swipes++; }
    }
    return { beats, out, swipes };
  }

  // True if a is above b, directly or through a chain of earlier picks.
  function above(beats, a, b) {
    const seen = new Set([a]), todo = [a];
    while (todo.length) {
      for (const n of beats.get(todo.pop()) || []) {
        if (n === b) return true;
        if (!seen.has(n)) { seen.add(n); todo.push(n); }
      }
    }
    return false;
  }

  // ids: candidates in backlog order. Returns the top list so far and, unless
  // done, the next pair to ask about. Only pairs with no known answer are asked.
  //
  // Two anchors: #k, which guards the ordered top list, and #line, which guards
  // the pool that the top list refills from. An item past the line faces #line
  // first. If it has ever lost, it stays down until it is asked again ('r'). If it
  // wins, it joins the pool (`up`) and faces #k. With `line` items or fewer, the
  // second anchor is idle. later: ids to ask about last.
  //
  // An anchor stays the same item while its list grows, up to `drift` times its
  // size. Then the list is cut back and the item now at #k or #line takes over.
  function plan(ids, log, { k = K, line = LINE, drift = DRIFT, later = [] } = {}) {
    const { beats, swipes } = read(log), top = [], up = [];
    const slack = Math.max(1, Math.round(line * (drift - 1))), below = new Set(ids.slice(line)), max = Math.round(k * drift);
    let anchor = null;
    const lost = new Set(); for (const s of beats.values()) for (const n of s) lost.add(n);
    const late = new Set(later), queue = [...ids.filter(i => !late.has(i)), ...later.filter(i => ids.includes(i))];
    const ask = (stage, x, y, i) => ({ done: false, stage, pair: [x, y], top, up, left: queue.length - i, swipes });
    for (let i = 0; i < queue.length; i++) {
      const x = queue[i];
      if (below.has(x)) {
        const guard = ids[Math.max(0, line - 1 - slack * Math.floor(up.length / slack))];
        if (!above(beats, x, guard)) {
          if (lost.has(x)) continue;
          return ask('line', x, guard, i);
        }
        up.push(x);
      }
      const full = anchor !== null;
      if (full) {
        if (above(beats, anchor, x)) continue;
        if (!above(beats, x, anchor)) return ask('challenge', x, anchor, i);
      }
      let lo = 0, hi = top.length;
      for (let j = 0; j < top.length; j++) if (above(beats, top[j], x)) lo = j + 1;
      for (let j = top.length - 1; j >= lo; j--) if (above(beats, x, top[j])) hi = j;
      if (lo < hi) return ask(full ? 'place' : 'seed', x, top[(lo + hi) >> 1], i);
      top.splice(lo, 0, x);
      if (full ? top.length > max : top.length === k) { top.length = k; anchor = top[k - 1]; }
    }
    return { done: true, top, up: up.filter(i => !top.includes(i)), left: 0, swipes };
  }

  // Fewest one-at-a-time moves that put `target` first, in order.
  function moves(current, target) {
    const cur = current.slice(), ops = [];
    target.forEach((key, i) => {
      if (cur[i] === key) return;
      ops.push(i ? { key, after: target[i - 1] } : { key, before: cur[0] });
      cur.splice(cur.indexOf(key), 1);
      cur.splice(i, 0, key);
    });
    return ops;
  }

  // Join two copies of a log, for example this phone's and Jira's.
  function merge(a, b) {
    const m = new Map();
    for (const e of [...a, ...b]) m.set(JSON.stringify(e), e);
    return [...m.values()].sort((x, y) => x[2] - y[2]);
  }

  const api = { K, LINE, plan, read, moves, merge, above };
  if (typeof module !== 'undefined') module.exports = api; else root.Engine = api;
})(typeof self !== 'undefined' ? self : this);
