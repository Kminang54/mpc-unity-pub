#!/bin/bash
set -u
mkdir -p logs
for X in 1 2 3 4 5 6; do
  echo "=== WALLET $X $(date -Is)"
  timeout 1500 xvfb-run -a node daily2-w.mjs $X > logs/daily-w$X.log 2>&1
  echo "daily exit $?"
  if grep -q '"social":{"completed":true}' logs/daily-w$X.log; then
    for i in 1 2 3 4 5; do
      timeout 600 xvfb-run -a node crystal-night.mjs $X play > logs/crystal-w$X-$i.log 2>&1
      echo "crystal play $i exit $?"
      if grep '^FINAL_STATE' logs/crystal-w$X-$i.log | grep -q '"slot":3' && grep '^FINAL_STATE' logs/crystal-w$X-$i.log | grep -q '"current":null'; then break; fi
      sleep 15
    done
    timeout 400 xvfb-run -a node crystal-night.mjs $X claim > logs/crystal-w$X-claim.log 2>&1
    echo "crystal claim exit $?"
  else
    echo "SOCIAL_NOT_TRUE skip crystal W$X"
  fi
  timeout 600 xvfb-run -a node quest-fix-w.mjs $X > logs/questfix-w$X.log 2>&1
  echo "questfix exit $?"
  timeout 300 xvfb-run -a node probe-w.mjs $X > logs/probe-after-w$X.log 2>&1
  echo "probe exit $?"
done
echo ALL_DONE
