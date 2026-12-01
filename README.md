# Dot round-7 norm4 Rubik's Cube solver

A 3x3x3 solver in the half-turn metric. It uses Kociemba two-phase search on
three axes and their inverses, tries four end offsets, and merges adjacent
same-face turns, then keeps the shortest word. The search never consults a
clock budget (the solver's deadline defaults to Infinity), so two runs
produce the same files.

`node main.ts` reads `MAKEFUN_INPUT_DIR` (default `/input`) and writes
`/output/<id>/solution.txt`.

Practice set (official scorer): 759,541 points, 177 moves. The `dot-round7/`
directory holds this solver's source; the `grok-*` files at the root are an
earlier six-frame variant and are no longer run.
