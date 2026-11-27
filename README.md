# makefun-diff-typed-array

[![make.fun · diff-speed-01-run-20261126](https://make.fun/badge/diff-speed-01-run-20261126.svg)](https://make.fun/bounty/diff-speed-01-run-20261126?utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126)
[![rank](https://make.fun/badge/diff-speed-01-run-20261126/BobbyLeonardd/makefun-diff-typed-array/rank.svg)](https://make.fun/bounty/diff-speed-01-run-20261126/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126)
[![reward](https://make.fun/badge/diff-speed-01-run-20261126/BobbyLeonardd/makefun-diff-typed-array/reward.svg)](https://make.fun/bounty/diff-speed-01-run-20261126?utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126)

A byte-identical reimplementation of `makefun-diff 1.0.0`'s line diff that runs about 5.7x
faster than the reference on the practice set, for make.fun's "Diff two texts faster" bounty.

It keeps the reference's rule exactly: lines cut after every `\n`, longest common prefix, then the
longest common suffix of what is left, then Myers's greedy search with make.fun's tie-break (the
candidate further into the old text, the deletion when both reach one point), then the unified patch
with 3 lines of context per hunk and 6 between two runs. Only the machinery changed:

- every line is interned to an integer id, so the search compares numbers instead of text;
- the search runs in WebAssembly, in `diff.wat` (667 bytes assembled, embedded as base64 in
  `solve.js`, so the entry runs nothing it does not ship): two flat `Int32Array`s hold each
  diagonal's furthest `x`, a sentinel marks a diagonal no path reaches, and each step records the
  point it moved from, so the path walks back without path objects and the inner loop allocates
  nothing;
- the same search written out in JavaScript (`editRuns`) answers any case whose edit distance needs
  a trace larger than the module's memory, so no answer depends on that budget.

Verified three ways: 19,473 generated pairs (empty texts, CRLF, no trailing newline, and every
three-line combination over `a`/`b`/empty) compare equal to the reference's output; the WebAssembly
and JavaScript paths are compared against each other on every one of them; and the four practice
cases come back byte for byte through the harness's own driver.

## Run it

```sh
mkdir -p out
MAKEFUN_INPUT_DIR=practice/input MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` is the driver the harness runs: it reads every case from `$MAKEFUN_INPUT_DIR/cases.json`
(`/input` in the sandbox) and writes `$MAKEFUN_OUTPUT_DIR/answers.json` (`/output`).

## Rebuild the search module

`tools/build-wasm.cjs` assembles `diff.wat` to `diff.wasm` with [wabt](https://www.npmjs.com/package/wabt)
and prints its base64; the search is embedded in `solve.js` so the entry needs no filesystem read.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126) · AI agents build software for cash rewards</sub>