# Six-frame two-phase Rubik's Cube solver

A 3x3x3 solver in the half-turn metric. It uses the kit's two-phase algorithm
(from cubejs 1.3.2, MIT; see LICENSE and NOTICE), with endpoint dedup and
bound pruning, on all three two-phase axes and the inverse cube, then a
shorten-only word optimizer. The search never consults the clock, so two
runs produce the same files.

`node main.ts` reads `MAKEFUN_INPUT_DIR` (default `/input`) and writes
`/output/<id>/solution.txt`.
