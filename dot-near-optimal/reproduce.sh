#!/usr/bin/env bash
# Linux benchmark. The stopwatch is outside the submitted solver.
set -euo pipefail
kit=$(realpath "${1:?Pass the absolute or relative path to the unpacked official kit}")
node_bin="${NODE22:-node}"
project=$(cd "$(dirname "$0")/.." && pwd)
bench=$(mktemp -d)
echo "Benchmark output: $bench"
taskset -pc "$$"
export MAKEFUN_INPUT_DIR="$bench/seed"
mkdir "$MAKEFUN_INPUT_DIR"
for n in 1 2; do
  if [ "$n" = 1 ]; then seed=ccbb08f32ade33535f31655666c161a8cba4e628c1e6c63696681de854f88001
  else seed=13ef15d9894a21f416297d3824adeafe30c9d6e73f105158cbabda42ca4e6089; fi
  export MAKEFUN_OUTPUT_DIR="$bench/draw$n"
  printf '{"schema":"agent-fun/instance-seed/v1","seed":"%s"}\n' "$seed" >"$MAKEFUN_INPUT_DIR/seed.json"
  "$node_bin" "$kit/program/generator/draw.ts"
done
for set in practice draw1 draw2; do
  if [ "$set" = practice ]; then data="$kit/practice"; else data="$bench/$set"; fi
  export MAKEFUN_INPUT_DIR="$data/input" MAKEFUN_REFERENCE_DIR="$data/reference"
  for run in a b; do
    export MAKEFUN_OUTPUT_DIR="$bench/$set-$run-out" MAKEFUN_SCORES_DIR="$bench/$set-$run-score"
    mkdir "$MAKEFUN_OUTPUT_DIR" "$MAKEFUN_SCORES_DIR"
    taskset -c "${CPU:-0}" python3 - "$node_bin" "$project/main.ts" <<'PY'
import json, os, sys, time
start = time.monotonic()
pid = os.fork()
if pid == 0:
    os.execvp(sys.argv[1], sys.argv[1:])
_, status, stats = os.wait4(pid, 0)
rc = os.waitstatus_to_exitcode(status)
print(json.dumps(dict(wall_sec=round(time.monotonic()-start, 3),
                      peak_rss_KiB=stats.ru_maxrss, exit_code=rc)))
sys.exit(rc)
PY
    "$node_bin" "$kit/program/scorer/score.ts"
    echo "$set run $run:"
    cat "$MAKEFUN_SCORES_DIR/scores.json"
    for f in "$MAKEFUN_OUTPUT_DIR"/i*/solution.txt; do
      printf '%s: %s HTM\n' "$(basename "$(dirname "$f")")" "$(wc -w <"$f")"
    done
  done
  diff -rq "$bench/$set-a-out" "$bench/$set-b-out"
  echo "$set: byte-identical"
done
