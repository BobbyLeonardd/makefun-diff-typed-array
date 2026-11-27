// The driver the harness runs: every case from /input/cases.json, its answer from ./solve.js,
// written back as /output/answers.json. MAKEFUN_INPUT_DIR and MAKEFUN_OUTPUT_DIR stand in outside
// the grader.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { setFlagsFromString } from 'node:v8';

// Off before solve.js is loaded, as the house baseline does: nothing here needs incremental marking,
// and keeping the collector out of the search is worth a little CPU.
setFlagsFromString('--no-incremental-marking');
const { diffPatch } = await import('./solve.js');

interface Case {
  id: string;
  input: { old: string; new: string };
}

const inputDir = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const cases = JSON.parse(readFileSync(join(inputDir, 'cases.json'), 'utf8')) as Case[];
const answers = cases.map((one) => diffPatch(one.input));

mkdirSync(outputDir, { recursive: true });
writeFileSync(join(outputDir, 'answers.json'), JSON.stringify(answers));