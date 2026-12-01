import { resolve } from 'node:path';
const [, , input, output] = process.argv;
if (!input || !output) {
  console.error('Usage: node dot-round7/run.mjs <input-directory> <output-directory>');
  process.exit(2);
}
process.env.MAKEFUN_INPUT_DIR = resolve(input);
process.env.MAKEFUN_OUTPUT_DIR = resolve(output);
process.env.BENCH_P2_CAP ??= '10';
process.env.DOT_ENDPOINTS ??= '65000';
process.env.DOT_STRATEGY = 'norm4';
await import('./norm-round/main.mjs');
