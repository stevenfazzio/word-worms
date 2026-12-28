#!/bin/zsh
# Tanks of one text with openings from shortlist.json, on a model server of their own:
#
#   experiments/sources/shortlist.sh <port> <minutes> <text> <key> ...
#
# Writes cache/sources/<text>_<key>10_s61.json (10: one word in ten leads; those without it are from
# before that rule), and leaves out what is there already.
cd ${0:h}/../..
port=$1; min=$2; text=$3; shift 3
export RUNS=$PWD/cache/sources TANK=http://127.0.0.1:$port FROM=10
PYTHONPATH=. .venv/bin/python experiments/prompt/serve.py $port $text > cache/sources/serve_$port.log 2>&1 &
server=$!
until grep -q ready cache/sources/serve_$port.log; do kill -0 $server || exit 1; sleep 1; done
for key in $@; do
  [[ -e $RUNS/${text}_${key}10_s61.json ]] && continue
  t0=$SECONDS
  OPENING=$(python3 -c "import json, sys; print(json.load(open('experiments/sources/shortlist.json'))[sys.argv[1]])" $key) \
    node experiments/steering/trial.js ${text}_${key}10 now 61 $min 2>/dev/null && echo "$(date +%T) $((SECONDS - t0)) s"
done
kill $server
