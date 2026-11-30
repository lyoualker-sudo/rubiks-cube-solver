# Multi-view two-phase Rubik's Cube solver

A 3x3x3 solver in the half-turn metric. It uses the kit's two-phase 1.0.0
implementation of Kociemba's algorithm (from cubejs 1.3.2, MIT; see
LICENSE and NOTICE) on all 24 rotations of the cube and on the inverse
position, then spends a fixed node budget looking for a shorter solution.
The search never consults the clock, so two runs produce the same files.

`node main.ts` reads `MAKEFUN_INPUT_DIR` (default `/input`) and writes
`/output/<id>/solution.txt`.
