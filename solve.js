// makefun-diff/1, a faster implementation of make.fun's own line diff.
//
// The rule is the reference's (baselines/makefun-diff/vendor/makefun-diff/index.js): a text is cut
// after every "\n"; the longest common prefix is kept, then the longest common suffix of what is
// left; between them Myers's greedy search runs from the first lines, keeping on each diagonal the
// path that reaches furthest into the old text and taking the deletion when a deletion and an
// insertion reach the same point; the first path to reach both ends is the script, and the patch is
// written with 3 kept lines of context per hunk (6 between two runs).
//
// Three changes make it faster without changing one answer:
//   - every line is interned to an integer, so the search compares numbers, not text;
//   - each diagonal's furthest x lives in two flat Int32Arrays, with SENTINEL standing for an
//     unreachable diagonal, so the inner loop carries no null checks and allocates nothing;
//   - each step records the point it moved from in one flat Int32Array, so the path is walked back
//     without path objects.

const FORMAT = 'makefun-diff/1';
const CONTEXT = 3;
const KEEP = '=';
const DELETE = '-';
const INSERT = '+';

// Larger than any x, and large enough that "SENTINEL - 1 < length" is false for both bounds.
const SENTINEL = 0x3fffffff;

let prevBuf = new Int32Array(1024);
let curBuf = new Int32Array(1024);
let traceBuf = new Int32Array(1 << 16);

function reserve(size) {
  if (prevBuf.length < size) {
    let cap = prevBuf.length;
    while (cap < size) cap *= 2;
    prevBuf = new Int32Array(cap);
    curBuf = new Int32Array(cap);
  }
}

// A text's lines: the parts of its split on "\n", and whether each ends in "\n" (the last may not).
// The empty text has no lines; "\n" holds one, an empty line.
function linesOf(text, intern) {
  const parts = text.split('\n');
  const last = parts.length - 1;
  const count = last + (parts[last] !== '' ? 1 : 0);
  const ids = new Int32Array(count);
  const map = intern.map;
  for (let i = 0; i < count; i++) {
    const part = parts[i];
    let base = map.get(part);
    if (base === undefined) {
      base = intern.n++;
      map.set(part, base);
    }
    // A line kept its "\n" unless it is the text's last and that last holds no newline.
    ids[i] = base * 2 + (i < last ? 0 : 1);
  }
  return { parts, last, count, ids };
}

// The edit script between two texts' lines, as runs of { kind, count } in order. Myers's greedy
// search, exactly as the reference runs it, in flat arrays.
function editRuns(A, B) {
  const alen = A.length;
  const blen = B.length;
  const maxEdit = alen + blen;
  if (maxEdit === 0) return [];
  const offset = maxEdit + 1;
  const size = 2 * maxEdit + 3;
  reserve(size);
  let prev = prevBuf;
  let cur = curBuf;
  prev.fill(SENTINEL, 0, size);
  cur.fill(SENTINEL, 0, size);

  let x = 0;
  while (x < alen && x < blen && A[x] === B[x]) x++;
  if (x >= alen && x >= blen) return [];
  prev[offset] = x + 1;

  let trace = traceBuf;
  let row = 0;
  let foundD = 0;
  let foundK = 0;
  let foundX = 0;

  search: for (let d = 1; d <= maxEdit; d++) {
    row += d;
    if (row + d + 1 > trace.length) {
      let cap = trace.length;
      while (cap < row + d + 1) cap *= 2;
      const grown = new Int32Array(cap);
      grown.set(trace);
      trace = grown;
      traceBuf = grown;
    }
    let i = offset - d;
    let t = row;
    for (let k = -d; k <= d; k += 2, i += 2, t++) {
      const rv = prev[i - 1];
      const av = prev[i + 1];
      const canRemove = rv - 1 < alen;
      const canAdd = av - 2 - k < blen;
      let xm;
      let del;
      if (canRemove) {
        if (!canAdd || rv >= av - 1) {
          xm = rv;
          del = 1;
        } else {
          xm = av - 1;
          del = 0;
        }
      } else if (canAdd) {
        xm = av - 1;
        del = 0;
      } else {
        cur[i] = SENTINEL;
        continue;
      }
      const xm0 = xm;
      // The snake runs while xm stays inside both texts: xm < alen and xm - k < blen.
      const limit = alen < blen + k ? alen : blen + k;
      while (xm < limit && A[xm] === B[xm - k]) xm++;
      cur[i] = xm + 1;
      trace[t] = xm0 * 2 + del;
      if (xm === alen && xm - k === blen) {
        foundD = d;
        foundK = k;
        foundX = xm;
        break search;
      }
    }
    const swap = prev;
    prev = cur;
    cur = swap;
  }
  if (foundD === 0) throw new Error('makefun-diff: the search ended without reaching both ends');

  // Walk the path back: the kept run that ends this step, then the deletion or insertion it took.
  const kindBack = [];
  const countBack = [];
  let cx = foundX;
  let ck = foundK;
  for (let d = foundD; d >= 1; d--) {
    const rec = trace[row + ((ck + d) >> 1)];
    const xm = rec >> 1;
    if (cx > xm) {
      kindBack.push(KEEP);
      countBack.push(cx - xm);
    }
    if ((rec & 1) === 1) {
      kindBack.push(DELETE);
      countBack.push(1);
      cx = xm - 1;
      ck -= 1;
    } else {
      kindBack.push(INSERT);
      countBack.push(1);
      cx = xm;
      ck += 1;
    }
    row -= d;
  }
  if (cx > 0) {
    kindBack.push(KEEP);
    countBack.push(cx);
  }
  const runs = [];
  for (let i = kindBack.length - 1; i >= 0; i--) runs.push({ kind: kindBack[i], count: countBack[i] });
  return runs;
}

// A line as the patch writes it: its op, the line, its newline, and "%" on a line of its own when
// the line ends its text without one.
function written(op, parts, last, i) {
  const part = parts[i];
  return i < last ? `${op}${part}\n` : `${op}${part}\n%\n`;
}

export function diffPatch(input) {
  if (input === null || typeof input !== 'object' || typeof input.old !== 'string' || typeof input.new !== 'string') {
    throw new TypeError('makefun-diff: the input is { old, new }, two strings');
  }
  const intern = { map: new Map(), n: 0 };
  const a = linesOf(input.old, intern);
  const b = linesOf(input.new, intern);
  const n = a.count;
  const m = b.count;
  const A = a.ids;
  const B = b.ids;

  let prefix = 0;
  while (prefix < n && prefix < m && A[prefix] === B[prefix]) prefix++;
  let suffix = 0;
  while (suffix < n - prefix && suffix < m - prefix && A[n - 1 - suffix] === B[m - 1 - suffix]) suffix++;

  const runs = [];
  if (prefix > 0) runs.push({ kind: KEEP, count: prefix });
  for (const r of editRuns(A.subarray(prefix, n - suffix), B.subarray(prefix, m - suffix))) runs.push(r);
  if (suffix > 0) runs.push({ kind: KEEP, count: suffix });

  // The change runs: each a stretch of deletions and insertions between two kept lines.
  const changes = [];
  let o = 0;
  let p = 0;
  let deleted = 0;
  let inserted = 0;
  for (const r of runs) {
    if (r.kind === KEEP) {
      o += r.count;
      p += r.count;
      continue;
    }
    let c = changes.length > 0 ? changes[changes.length - 1] : undefined;
    if (c === undefined || c.o + c.dels !== o || c.p + c.ins !== p) {
      c = { o, p, dels: 0, ins: 0 };
      changes.push(c);
    }
    if (r.kind === DELETE) {
      c.dels += r.count;
      o += r.count;
      deleted += r.count;
    } else {
      c.ins += r.count;
      p += r.count;
      inserted += r.count;
    }
  }

  // The hunks: change runs at most 2 * CONTEXT kept lines apart share one.
  const hunks = [];
  for (const c of changes) {
    const h = hunks.length > 0 ? hunks[hunks.length - 1] : undefined;
    const previous = h !== undefined ? h[h.length - 1] : undefined;
    if (previous !== undefined && c.o - (previous.o + previous.dels) <= 2 * CONTEXT) h.push(c);
    else hunks.push([c]);
  }

  const out = [`${FORMAT} old=${n} new=${m} hunks=${hunks.length} deleted=${deleted} inserted=${inserted}\n`];
  for (const h of hunks) {
    const first = h[0];
    const last = h[h.length - 1];
    const oldStart = Math.max(0, first.o - CONTEXT);
    const newStart = first.p - (first.o - oldStart);
    const after = Math.min(CONTEXT, n - (last.o + last.dels));
    const oldEnd = last.o + last.dels + after;
    const newEnd = last.p + last.ins + after;
    out.push(`@ ${oldStart + 1} ${oldEnd - oldStart} ${newStart + 1} ${newEnd - newStart}\n`);
    let at = oldStart;
    for (const c of h) {
      for (; at < c.o; at++) out.push(written(KEEP, a.parts, a.last, at));
      for (let i = 0; i < c.dels; i++) out.push(written(DELETE, a.parts, a.last, c.o + i));
      for (let i = 0; i < c.ins; i++) out.push(written(INSERT, b.parts, b.last, c.p + i));
      at = c.o + c.dels;
    }
    for (; at < oldEnd; at++) out.push(written(KEEP, a.parts, a.last, at));
  }
  return out.join('');
}