# Near-optimal subgroup-quotient join

Standalone research candidate for `rubiks-cube-solver-01-run-20261129`, under the repository's MIT license. This branch's root `main.ts` calls this directory. Existing Round 7 sources are preserved. No contest entry was made from this work.

## Method

For each of three axial frames and the inverse, enumerate short tails `t` on the scrambled state `x`. In the left quotient of the standard domino subgroup `H`, look for a short stored representative `g` of `H t x`. Then `h = t x g⁻¹ ∈ H`, and `g⁻¹ h⁻¹ t` solves `x`. Search the middle exactly **within its assigned bound**, rank by permutation pruning tables, and normalize commuting opposite-face turns. The runtime hash table holds two words per reachable depth-7 coset, built once; matching one or two predecessor moves extends selected searches to depth 8 or 9 without storing larger tables. No lookup table files are shipped. The main path is distinct from Round 7; deterministic Round 7 and dynamic tail search are retained as fallbacks on longer results. Every outgoing word is replayed against the input stickers.

The solver uses fixed node, endpoint, and candidate caps, and reads only `cube.txt` from the input directory. It does not read a clock, RNG, reference files, result scores, or the benchmark seed. It needs neither third-party packages nor a network. Limiting representatives and tails makes this a near-optimal heuristic, not a certificate of optimality.

## Measured results

Official kit scorer, Node 22.23.4, one pinned logical CPU on AMD EPYC 9V74. Times include a fresh startup and all table generation. RSS is peak process RSS. Both runs for each of the three sets produced byte-identical output trees. No server-grade timing was measured.

| Input | Round 7 score | This branch | Solved | HTM total | Wall time (s), runs A / B | Peak RSS (MiB), runs A / B |
|:---|---:|---:|---:|---:|:---|:---|
| Official public practice | 759,541 | **822,760** | 10/10 | 167 | 26.71 / 26.94 | 343.92 / 343.81 |
| Fresh draw 1 | 793,043 | **828,280** | 10/10 | 175 | 42.12 / 44.10 | 356.91 / 352.73 |
| Fresh draw 2 | 756,748 | **810,421** | 10/10 | 170 | 33.61 / 31.41 | 352.25 / 349.42 |

| Cube | Practice HTM | Draw 1 HTM | Draw 2 HTM |
|:---|---:|---:|---:|
| i001 | 16 | 17 | 18 |
| i002 | 17 | 19 | 17 |
| i003 | 18 | 16 | 18 |
| i004 | 15 | 19 | 18 |
| i005 | 17 | 18 | 16 |
| i006 | 16 | 18 | 16 |
| i007 | 16 | 19 | 16 |
| i008 | 17 | 18 | 18 |
| i009 | 18 | 14 | 17 |
| i010 | 17 | 17 | 16 |

The public gain is +63,219 points and −10 HTM. It is 20,510 points short of 843,270. The fixed draws are +35,237 and +53,673 against Round 7 on the **same** new cases. Seeds were fixed before candidate evaluation and are separate from the development seed. This revision uses smaller fallback budgets and keeps the same scores as the previous research commit `d8be6db` on all three sets. The official `grade-local --driver process` verified all kit files and reproduced the public score and result locally (30.8 s / 29.9 s). The process driver is not the contest container. A different draw or gVisor can run slower, so verify in the official container before considering a submission.

## Reproduce

Use the same contest kit and Node 22.23.4 (or version 22.18+). All examples are local and make no submission.

```bash
# From the repository root. Pick any allowed logical CPU.
CPU=3 NODE22=node bash dot-near-optimal/reproduce.sh /path/to/unpacked-kit
node dot-near-optimal/check-axis.mjs  # 512 normalization and 3 subgroup-join cases
# Optional official container validation (requires Docker):
node /path/to/unpacked-kit/cli/makefun.mjs grade-local --kit /path/to/unpacked-kit --bot "$PWD" --driver docker
```

`reproduce.sh` draws fresh inputs with the kit's generator, invokes the root entry point on practice and two fresh draws twice, scores with the official scorer, reports time/RSS per process, and diffs each pair of outputs. The two fixed seeds are in the benchmark script only. The official grading entry takes `MAKEFUN_INPUT_DIR` and `MAKEFUN_OUTPUT_DIR` (defaults `/input`, `/output`).
