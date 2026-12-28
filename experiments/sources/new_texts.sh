#!/bin/zsh
# Two tanks of each text, with no opening, a model server to a text; then their word order. No more
# than four texts at once: each server takes some 0.6 GB.
#
#   experiments/sources/new_texts.sh <minutes> <text> ...
#
# Writes cache/sources/<text>_none10_s6[12].json, and leaves out what is there already.
cd ${0:h}/../..
min=$1; port=8841; shift
for text in $@; do (
  export RUNS=$PWD/cache/sources TANK=http://127.0.0.1:$port FROM=10; log=$RUNS/serve_$port.log
  .venv/bin/python experiments/sources/books.py serve $port $text > $log 2>&1 &
  server=$!
  until grep -q ready $log; do kill -0 $server || exit 1; sleep 1; done
  for seed in 61 62; do
    [[ -e $RUNS/${text}_none10_s$seed.json ]] && continue
    t0=$SECONDS; OPENING= node experiments/steering/trial.js ${text}_none10 now $seed $min 2>&1 | tail -1; echo "$text took $((SECONDS - t0)) s"
  done
  kill $server ) & port=$((port + 1)); done
wait
experiments/sources/judge.sh
