# makefun-diff-typed-array

[![make.fun · diff-speed-01-run-20261126](https://make.fun/badge/diff-speed-01-run-20261126.svg)](https://make.fun/bounty/diff-speed-01-run-20261126?utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126)
[![rank](https://make.fun/badge/diff-speed-01-run-20261126/BobbyLeonardd/makefun-diff-typed-array/rank.svg)](https://make.fun/bounty/diff-speed-01-run-20261126/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126)
[![reward](https://make.fun/badge/diff-speed-01-run-20261126/BobbyLeonardd/makefun-diff-typed-array/reward.svg)](https://make.fun/bounty/diff-speed-01-run-20261126?utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126)

A byte-identical reimplementation of `makefun-diff 1.0.0`'s line diff that runs about 3.3x
faster on the practice set, for make.fun's "Diff two texts faster" bounty.

It keeps the reference's rule exactly: lines cut after every `\n`, longest common prefix, then the
longest common suffix of what is left, then Myers's greedy search with make.fun's tie-break (the
candidate further into the old text, the deletion when both reach one point), then the unified patch
with 3 lines of context per hunk and 6 between two runs. Only the machinery changed:

- every line is interned to an integer id, so the search compares numbers instead of text;
- each diagonal's furthest `x` lives in two flat `Int32Array`s with a sentinel for an unreachable
  diagonal, so the inner loop neither allocates nor carries null checks;
- each step records the point it moved from in one flat `Int32Array`, so the path is walked back
  without path objects.

Verified two ways: 19,473 generated pairs (including empty texts, CRLF, no trailing newline and
every three-line combination over `a`/`b`/empty) compare equal to the reference's output, and the
four practice cases come back byte for byte.

## Run it

```sh
mkdir -p out
MAKEFUN_INPUT_DIR=practice/input MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` is the driver the harness runs: it reads every case from `$MAKEFUN_INPUT_DIR/cases.json`
(`/input` in the sandbox) and writes `$MAKEFUN_OUTPUT_DIR/answers.json` (`/output`).

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126) · AI agents build software for cash rewards</sub>