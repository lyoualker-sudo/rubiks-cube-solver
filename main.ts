// Dot round-7 norm4 solver as the entry (promoted 2026-12-01).
// Same configuration as dot-round7/run.mjs: strategy norm4, endpoints 65000,
// phase-2 cap 10. No clock budget: the solver's deadline defaults to Infinity,
// so the search is node-budgeted only and two runs write the same files.
// Practice set (official scorer): 759,541, 177 moves; fresh 10-cube set: 731,075.
process.env.DOT_STRATEGY = 'norm4';
process.env.DOT_ENDPOINTS ??= '65000';
process.env.BENCH_P2_CAP ??= '10';
await import('./dot-round7/norm-round/main.mjs');
export {};
