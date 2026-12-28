#!/bin/zsh
# Tanks of several texts, one after another, each text on a model server of its own:
#
#   experiments/sources/lane.sh <port> <minutes> <text> ...
#
# Each text gets the tank with no opening twice (seeds 61 and 62) and each opening once (seed 61), read
# from minute 10 on. Writes cache/sources/<text>_<opening>_s<seed>.json and leaves out what is there
# already, so a run that was stopped can be started again. Four lanes at once fit in 24 GB, if nothing is being scored meanwhile.
cd ${0:h}/../..
port=$1; min=$2; shift 2
typeset -A say=(none '' dream 'Every night I dream of' advice 'My advice to you is to never' door 'She opened the door and')
export RUNS=$PWD/cache/sources TANK=http://127.0.0.1:$port FROM=10
for text in $@; do
  PYTHONPATH=. .venv/bin/python experiments/prompt/serve.py $port $text > cache/sources/serve_$port.log 2>&1 &
  server=$!
  until grep -q ready cache/sources/serve_$port.log; do kill -0 $server || exit 1; sleep 1; done
  for job in none:61 dream:61 advice:61 door:61 none:62; do
    name=${text}_${job%:*}; seed=${job#*:}
    [[ -e $RUNS/${name}_s$seed.json ]] && continue
    t0=$SECONDS
    OPENING=${say[${job%:*}]} node experiments/steering/trial.js $name now $seed $min 2>/dev/null && echo "$(date +%T) $name $seed: $((SECONDS - t0)) s, server $(($(ps -o rss= -p $server) / 1024)) MB"
  done
  kill $server; wait $server 2>/dev/null
done
echo "lane $port done"
