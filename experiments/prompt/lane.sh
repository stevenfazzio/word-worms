#!/bin/zsh
# One lane of tanks on one server: lane.sh <port> <minutes> <name:prompt:gain:tilt:heads:seed> ...
port=$1; min=$2; shift 2
for job in $@; do
  IFS=: read -r name prompt gain tilt heads seed <<< $job
  opt=$(python3 -c "import json,sys; p=json.load(open('experiments/prompt/prompts.json')); print(json.dumps({'prompt': p.get('$prompt',''), 'gain': $gain, 'tilt': $tilt, 'heads': bool($heads)}))")
  TANK=http://127.0.0.1:$port node experiments/prompt/run.js ${name}_$prompt $seed $min $opt
done
