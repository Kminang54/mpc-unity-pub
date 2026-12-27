#!/usr/bin/env bash
set -u
UA="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
WORK="bundle-work"
mkdir -p "$WORK" logs
echo "shard=${SHARD:-?} runner_os=${RUNNER_OS:-?}"
curl -s --max-time 10 https://api.ipify.org; echo " <- egress ip"
fetch() {
  url="$1"; out="$2"
  code=$(curl -sS -L --compressed --max-time 40 -c "$WORK/cookies.txt" -b "$WORK/cookies.txt" -A "$UA" -H "Accept: text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8" -H "Accept-Language: en-US,en;q=0.9,id;q=0.8" -H "Sec-Ch-Ua: \"Chromium\";v=\"131\", \"Google Chrome\";v=\"131\"" -H "Sec-Ch-Ua-Mobile: ?0" -H "Sec-Ch-Ua-Platform: \"Windows\"" -H "Sec-Fetch-Dest: document" -H "Sec-Fetch-Mode: navigate" -H "Sec-Fetch-Site: none" -H "Upgrade-Insecure-Requests: 1" -D "$out.headers" -o "$out" -w "%{http_code}" "$url" 2>/dev/null || echo "000")
  size=$(wc -c < "$out" 2>/dev/null | tr -d ' ')
  echo "HTTP $code size=${size:-0} $url"
  grep -iE "^(server|location|content-type):" "$out.headers" 2>/dev/null | tr -d '\r' | tail -3 || true
  grep -aoiE "<title>[^<]*</title>" "$out" 2>/dev/null | head -1 || true
}
scan() {
  f="$1"; label="$2"
  [ -f "$f" ] || return 0
  p=$(grep -aoi "projectId" "$f" | wc -l | tr -d ' ')
  w=$(grep -aoi "walletconnect" "$f" | wc -l | tr -d ' ')
  if [ "$p" != "0" ] || [ "$w" != "0" ]; then
    echo "SCAN $label projectId=$p walletConnect=$w"
    grep -aoiE "projectId[\"' ]*[:=][\"' ]*[a-f0-9]{32}" "$f" | sort -u || true
    perl -0777 -ne 'while(/projectId.{0,160}?\b([a-fA-F0-9]{32})\b/gis){print "after:",lc($1),"\n"} while(/\b([a-fA-F0-9]{32})\b.{0,160}?projectId/gis){print "before:",lc($1),"\n"}' "$f" | sort -u || true
  fi
}
echo "=== bundle-probe v3 $(date -u +%FT%TZ) ==="
BASE=""
: > "$WORK/all.html"
for host in "https://app.globalmpc.tech" "https://app.globalmpc.tech/login" "https://globalmpc.tech" "https://www.globalmpc.tech"; do
  safe=$(echo "$host" | tr -cd 'A-Za-z0-9' )
  fetch "$host" "$WORK/$safe.html"
  cat "$WORK/$safe.html" >> "$WORK/all.html" 2>/dev/null || true
  scan "$WORK/$safe.html" "$host"
  if grep -aq "_next/static" "$WORK/$safe.html" 2>/dev/null; then
    BASE=$(echo "$host" | sed -E 's#(https://[^/]+).*#\1#')
    echo "FOUND_CHUNKS host=$host base=$BASE"
    cp "$WORK/$safe.html" "$WORK/homepage.html"
    break
  fi
  sleep 3
done
if [ -z "$BASE" ]; then echo "NO_CHUNKS_FOUND"; echo "=== done ==="; exit 0; fi
sed 's#\\/#/#g' "$WORK/homepage.html" > "$WORK/homepage.norm.html"
grep -aoE '/_next/static/[^"'"'"' )\\<>]+' "$WORK/homepage.norm.html" | sed 's/[?].*$//' | sort -u > "$WORK/chunks.txt" || true
echo "=== chunks found ($(wc -l < "$WORK/chunks.txt" | tr -d ' ')) ==="
cat "$WORK/chunks.txt"
: > "$WORK/downloaded.txt"
download_list() {
  while IFS= read -r path; do
    [ -n "$path" ] || continue
    grep -qxF "$path" "$WORK/downloaded.txt" && continue
    echo "$path" >> "$WORK/downloaded.txt"
    safe=$(echo "$path" | tr '/' '_' | tr -cd 'A-Za-z0-9._-')
    fetch "$BASE$path" "$WORK/$safe"
    scan "$WORK/$safe" "$path"
  done < "$1"
}
download_list "$WORK/chunks.txt"
echo "=== second-level chunks ==="
cat "$WORK"/_next_static_* 2>/dev/null | grep -aoE 'static/chunks/[^"'"'"' )\\]+\.js' | sed 's#^#/_next/#' | sort -u > "$WORK/chunks2.txt" || true
cat "$WORK/chunks2.txt"
download_list "$WORK/chunks2.txt"
echo "=== summary projectId 32-hex candidates ==="
for f in "$WORK/homepage.html" "$WORK"/_next_static_*; do
  [ -f "$f" ] || continue
  perl -0777 -ne 'while(/projectId.{0,160}?\b([a-fA-F0-9]{32})\b/gis){print lc($1),"\n"} while(/\b([a-fA-F0-9]{32})\b.{0,160}?projectId/gis){print lc($1),"\n"}' "$f"
done | sort -u
echo "=== done ==="
