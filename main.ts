import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { solveNonogram } from './nonogram.mjs';

const input = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const output = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const parseClue = (text) => text === '0' ? [] : text.split(' ').map(Number);
for (const id of readdirSync(input).sort()) {
  const lines = readFileSync(join(input, id, 'puzzle.txt'), 'utf8').trim().split(/\r?\n/);
  const [width, height] = lines[0].split(' ').map(Number);
  const rows = lines.slice(1, 1 + height).map(parseClue);
  const columns = lines.slice(1 + height).map(parseClue);
  const area = width * height;
  // Fixed search allowances bound a whole batch independently of wall time.
  // A large puzzle gets one attempt instead of repeatedly restarting search.
  const attempts = area <= 900
    ? [{ workLimit: 26000, useWeights: false }]
    : area <= 2800
      ? [{ workLimit: 12000, useWeights: false }, { workLimit: 35000 }]
      : [{ workLimit: 110000, seed: 191, step: 10, noise: 1.5, probeCount: 12 }];
  let grid = null;
  for (const options of attempts) {
    grid = solveNonogram(rows, columns, options);
    if (grid) break;
  }
  const solution = grid?.map(row => row.map(cell => cell ? '#' : '.').join(''))
    ?? Array.from({ length: height }, () => '.'.repeat(width));
  mkdirSync(join(output, id), { recursive: true });
  writeFileSync(join(output, id, 'solution.txt'), solution.join('\n') + '\n');
}
