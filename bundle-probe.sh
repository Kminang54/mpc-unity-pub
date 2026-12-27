#!/usr/bin/env bash
set -u
BASE="https://app.globalmpc.tech"
UA="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
WORK="bundle-work"
mkdir -p "$WORK" logs
fetch() {
  url="$1"; out="$2"
  code=$(curl -sS -L --max-time 40 -A "$UA" -H "Accept: text/html,application/xhtml+xml,application/javascript,*/*;q=0.8" -H "Accept-Language: en-US,en;q=0.9" -o "$out" -w "%{http_code}" "$url" 2>/dev/null || echo "000")
  size=$(wc -c < "$out" 2>/dev/null | tr -d ' ')
  echo "HTTP $code size=${size:-0} $url"
}
scan() {
  f="$1"; label="$2"
  [ -f "$f" ] || return 0
  pid_count=$(grep -aoi "projectId" "$f" | wc -l | tr -d ' ')
  wc_count=$(grep -aoi "walletconnect" "$f" | wc -l | tr -d ' ')
  if [ "$pid_count" != "0" ] || [ "$wc_count" != "0" ]; then
    echo "SCAN $label projectId_occurrences=$pid_count walletConnect_occurrences=$wc_count"
    echo "-- projectId assignment 32-hex in $label --"
    grep -aoiE "projectId[\"' ]*[:=][\"' ]*[a-f0-9]{32}" "$f" | sort -u || true
    echo "-- 32-hex within 160 chars after projectId in $label --"
    perl -0777 -ne 'while(/projectId.{0,160}?\b([a-fA-F0-9]{32})\b/gis){print lc($1),"\n"}' "$f" | sort -u || true
    echo "-- 32-hex within 160 chars before projectId in $label --"
    perl -0777 -ne 'while(/\b([a-fA-F0-9]{32})\b.{0,160}?projectId/gis){print lc($1),"\n"}' "$f" | sort -u || true
  fi
}
echo "=== bundle-probe $(date -u +%FT%TZ) ==="
echo "Homepage: $BASE/"
fetch "$BASE/" "$WORK/homepage.html"
scan "$WORK/homepage.html" "homepage"
sed 's#\\/#/#g' "$WORK/homepage.html" > "$WORK/homepage.norm.html"
grep -aoE '/_next/static/[^"'"'"' )\\<>]+' "$WORK/homepage.norm.html" | sed 's/[?].*$//' | sort -u > "$WORK/chunks.txt" || true
echo "=== chunks found in homepage ($(wc -l < "$WORK/chunks.txt" | tr -d ' ')) ==="
cat "$WORK/chunks.txt"
: > "$WORK/downloaded.txt"
download_list() {
  list="$1"
  while IFS= read -r path; do
    [ -n "$path" ] || continue
    grep -qxF "$path" "$WORK/downloaded.txt" && continue
    echo "$path" >> "$WORK/downloaded.txt"
    safe=$(echo "$path" | tr '/' '_' | tr -cd 'A-Za-z0-9._-')
    fetch "$BASE$path" "$WORK/$safe"
    scan "$WORK/$safe" "$path"
  done < "$list"
}
download_list "$WORK/chunks.txt"
echo "=== second-level chunks referenced by downloaded chunks ==="
cat "$WORK"/_next_static_* 2>/dev/null | grep -aoE 'static/chunks/[^"'"'"' )\\]+\.js' | sed 's#^#/_next/#' | sort -u > "$WORK/chunks2.txt" || true
cat "$WORK/chunks2.txt"
download_list "$WORK/chunks2.txt"
echo "=== summary of all projectId 32-hex candidates ==="
for f in "$WORK/homepage.html" "$WORK"/_next_static_*; do
  [ -f "$f" ] || continue
  perl -0777 -ne 'while(/projectId.{0,160}?\b([a-fA-F0-9]{32})\b/gis){print lc($1),"\n"} while(/\b([a-fA-F0-9]{32})\b.{0,160}?projectId/gis){print lc($1),"\n"}' "$f"
done | sort -u
echo "=== done ==="
