#!/usr/bin/env bash
set -u
mkdir -p logs
OUT="logs/proxy-probe-result.txt"
: > "$OUT"
echo "probe_start $(date -Is)" | tee -a "$OUT"
curl -sL --max-time 30 https://raw.githubusercontent.com/TheSpeedX/PROXY-List/master/http.txt -o /tmp/http.txt || true
curl -sL --max-time 30 https://raw.githubusercontent.com/TheSpeedX/PROXY-List/master/socks5.txt -o /tmp/socks5.txt || true
curl -sL --max-time 30 https://raw.githubusercontent.com/monosans/proxy-list/main/proxies/http.txt -o /tmp/http2.txt || true
{
  sed 's#^#http://#' /tmp/http.txt 2>/dev/null
  sed 's#^#http://#' /tmp/http2.txt 2>/dev/null
  sed 's#^#socks5h://#' /tmp/socks5.txt 2>/dev/null
} | grep -E '^(http|socks5h)://[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+:[0-9]+$' | sort -u | shuf | head -100 > /tmp/candidates.txt
echo "candidates $(wc -l < /tmp/candidates.txt)" | tee -a "$OUT"
test_one() {
  local proxy="$1"
  local home api body
  home=$(curl -s -o /dev/null -w '%{http_code}' --max-time 8 -x "$proxy" https://app.globalmpc.tech/ 2>/dev/null || echo 000)
  if [ "$home" = "429" ] || [ "$home" = "000" ]; then
    echo "$proxy home=$home api=skip FAIL" >> "$OUT"
    return
  fi
  body=$(curl -s --max-time 8 -x "$proxy" https://app.globalmpc.tech/api/home 2>/dev/null | head -c 400)
  api=$(curl -s -o /dev/null -w '%{http_code}' --max-time 8 -x "$proxy" https://app.globalmpc.tech/api/home 2>/dev/null || echo 000)
  if echo "$body" | grep -qi "checkpoint\|verifying your browser"; then
    echo "$proxy home=$home api=$api CHECKPOINT FAIL" >> "$OUT"
  else
    echo "$proxy home=$home api=$api PASS body_head=$(echo "$body" | tr '\n' ' ' | cut -c1-120)" >> "$OUT"
  fi
}
export OUT
export -f test_one
xargs -a /tmp/candidates.txt -P 20 -I{} bash -c 'test_one "$@"' _ {}
echo "probe_done $(date -Is)" | tee -a "$OUT"
echo "PASS_COUNT $(grep -c ' PASS ' "$OUT" || true)" | tee -a "$OUT"
grep ' PASS ' "$OUT" || echo "NO_PASS"
