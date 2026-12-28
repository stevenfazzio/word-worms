#!/bin/zsh
# Score the word order of every tank in cache/sources that has no score yet, a tank or two to a
# process: a judge's memory grows with use, and two judges at once put a 24 GB Mac into swap.
cd ${0:h}/../..
for f in cache/sources/*_s6[12].json(N); do
  [[ -e ${f:r}.order.qwen.json ]] && continue
  group=${${f:t:r}%_s6?}
  PYTHONPATH=. .venv/bin/python experiments/coherence/judge.py order $group --dir cache/sources 2>/dev/null | sed "s/^/$(date +%T) /"
done
echo "all scored"
