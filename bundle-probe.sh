#!/usr/bin/env bash
set -u
BASE="https://app.globalmpc.tech"
UA="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
UA2="Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15"
WORK="bundle-work"
mkdir -p "$WORK" logs
HDRS=(-H "Accept: text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8" -H "Accept-Language: en-US,en;q=0.9,id;q=0.8" -H "Cache-Control: no-cache" -H "Pragma: no-cache" -H "Sec-Ch-Ua: \"Chromium\";v=\"131\", \"Google Chrome\";v=\"131\", \"Not_A Brand\";v=\"24\"" -H "Sec-Ch-Ua-Mobile: ?0" -H "Sec-Ch-Ua-Platform: \"Windows\"" -H "Sec-Fetch-Dest: document" -H "Sec-Fetch-Mode: navigate" -H "Sec-Fetch-Site: none" -H "Sec-Fetch-User: ?1" -H "Upgrade-Insecure-Requests: 1")
fetch() {
  url="$1"; out="$2"; ua="${3:-$UA}"; extra="${4:-}"
  code=$(curl -sS -L --compressed --max-time 40 $extra -c "$WORK/cookies.txt" -b "$WORK/cookies.txt" -A "$ua" "${HDRS[@]}" -D "$out.headers" -o "$out" -w "%{http_code}" "$url" 2>/dev/null || echo "000")
  size=$(wc -c < "$out" 2>/dev/null | tr -d ' ')
  echo "HTTP $code size=${size:-0} $url"
  grep -iE "^(server|cf-ray|retry-after|location|content-type|x-powered-by):" "$out.headers" 2>/dev/null | tr -d '\r' || true
  grep -aoiE "<title>[^<]*</title>" "$out" 2>/dev/null | head -1 || true
  echo "$code"
}
scan() {
  f="$1"; label="$2"
  [ -f "$f" ] || return 0
  pid_count=$(grep -aoi "projectId" "$f" | wc -l | tr -d ' ')
  wc_count=$(grep -aoi "walletconnect" "$f" | wc -l | tr -d ' ')
  if [ "$pid_count" != "0" ] || [ "$wc_count" != "0" ]; then
    echo "SCAN $label projectId_occurrences=$pid_count walletConnect_occurrences=$wc_count"
    grep -aoiE "projectId[\"' ]*[:=][\"' ]*[a-f0-9]{32}" "$f" | sort -u || true
    perl -0777 -ne 'while(/projectId.{0,160}?\b([a-fA-F0-9]{32})\b/gis){print "after:",lc($1),"\n"}' "$f" | sort -u || true
    perl -0777 -ne 'while(/\b([a-fA-F0-9]{32})\b.{0,160}?projectId/gis){print "before:",lc($1),"\n"}' "$f" | sort -u || true
  fi
}
echo "=== bundle-probe v2 $(date -u +%FT%TZ) ==="
: > "$WORK/all.html"
for path in "/robots.txt" "/favicon.ico" "/" "/login" "/auth/login" "/dashboard" "/" "/"; do
  safe=$(echo "page$path" | tr '/' '_' | tr -cd 'A-Za-z0-9._-')
  attempt=1
  for variant in "chrome" "http11" "safari"; do
    echo "-- attempt path=$path variant=$variant --"
    if [ "$variant" = "http11" ]; then out=$(fetch "$BASE$path" "$WORK/$safe.$variant.html" "$UA" "--http1.1");
    elif [ "$variant" = "safari" ]; then out=$(fetch "$BASE$path" "$WORK/$safe.$variant.html" "$UA2" "");
    else out=$(fetch "$BASE$path" "$WORK/$safe.$variant.html" "$UA" ""); fi
    echo "$out" | head -n -1
    code=$(echo "$out" | tail -1)
    cat "$WORK/$safe.$variant.html" >> "$WORK/all.html" 2>/dev/null || true
    scan "$WORK/$safe.$variant.html" "$path $variant"
    if grep -aq "_next/static" "$WORK/$safe.$variant.html" 2>/dev/null; then echo "FOUND_CHUNKS_IN $path $variant"; break 2; fi
    if [ "$code" = "200" ] && [ "$path" != "/robots.txt" ] && [ "$path" != "/favicon.ico" ]; then break; fi
    sleep 8
    attempt=$((attempt+1))
  done
  sleep 5
done
sed 's#\\/#/#g' "$WORK/all.html" > "$WORK/all.norm.html"
grep -aoE '/_next/static/[^"'"'"' )\\<>]+' "$WORK/all.norm.html" | sed 's/[?].*$//' | sort -u > "$WORK/chunks.txt" || true
echo "=== chunks found ($(wc -l < "$WORK/chunks.txt" | tr -d ' ')) ==="
cat "$WORK/chunks.txt"
: > "$WORK/downloaded.txt"
download_list() {
  while IFS= read -r path; do
    [ -n "$path" ] || continue
    grep -qxF "$path" "$WORK/downloaded.txt" && continue
    echo "$path" >> "$WORK/downloaded.txt"
    safe=$(echo "$path" | tr '/' '_' | tr -cd 'A-Za-z0-9._-')
    out=$(fetch "$BASE$path" "$WORK/$safe" "$UA" "")
    echo "$out" | head -n -1
    scan "$WORK/$safe" "$path"
  done < "$1"
}
download_list "$WORK/chunks.txt"
echo "=== second-level chunks ==="
cat "$WORK"/_next_static_* 2>/dev/null | grep -aoE 'static/chunks/[^"'"'"' )\\]+\.js' | sed 's#^#/_next/#' | sort -u > "$WORK/chunks2.txt" || true
cat "$WORK/chunks2.txt"
download_list "$WORK/chunks2.txt"
echo "=== summary projectId 32-hex candidates ==="
for f in "$WORK/all.html" "$WORK"/_next_static_*; do
  [ -f "$f" ] || continue
  perl -0777 -ne 'while(/projectId.{0,160}?\b([a-fA-F0-9]{32})\b/gis){print lc($1),"\n"} while(/\b([a-fA-F0-9]{32})\b.{0,160}?projectId/gis){print lc($1),"\n"}' "$f"
done | sort -u
echo "=== done ==="
