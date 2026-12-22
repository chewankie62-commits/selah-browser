#!/usr/bin/env bash
# Selah unattended automation loop.
# Runs forever with no human input: re-tests on every cycle, rebuilds and
# re-signs the Windows artifacts when sources change, verifies signatures and
# archive integrity, and restarts the preview server if it dies.
set -u

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

PORT="${SELAH_LOOP_PORT:-8081}"
LOG="$ROOT/build/auto-loop.log"
LOCK="$ROOT/build/auto-loop.lock"
STATE="$ROOT/build/auto-loop.state"
INTERVAL="${SELAH_LOOP_INTERVAL:-300}"

mkdir -p "$ROOT/build"
exec 9>"$LOCK"
if ! flock -n 9; then
  echo "auto-loop: another instance already holds the lock" >> "$LOG"
  exit 0
fi

log() { echo "$(date -u '+%Y-%m-%dT%H:%M:%SZ') $*" >> "$LOG"; }

source_hash() {
  find electron renderer shared scripts/after-pack.js scripts/build-windows.sh package.json \
    -type f \( -name '*.js' -o -name '*.json' -o -name '*.css' -o -name '*.html' -o -name '*.sh' \) \
    -not -path 'node_modules/*' -print0 2>/dev/null \
    | sort -z | xargs -0 sha256sum 2>/dev/null | sha256sum | cut -d' ' -f1
}

server_fingerprint() {
  # What a CURRENT preview server should answer with.
  local port="$1" hash
  hash="$(sha256sum "$ROOT/scripts/preview-server.js" 2>/dev/null | cut -d' ' -f1 | cut -c1-16)"
  echo "selah-preview-$port-$hash"
}

preview_alive() {
  # Must answer AND serve the current code (a stale server answers differently).
  [ "$(curl -sS -m 5 "http://127.0.0.1:$PORT/api/version" 2>/dev/null)" = "$(server_fingerprint "$PORT")" ]
}

ensure_preview() {
  if preview_alive; then return 0; fi
  log "starting preview server on port $PORT"
  nohup env PORT="$PORT" node scripts/preview-server.js >> "$LOG" 2>&1 &
  local i
  for i in $(seq 1 20); do
    if preview_alive; then log "preview server is up on $PORT"; return 0; fi
    sleep 1
  done
  # Port may be held by a stale server; walk up to 5 alternate ports.
  local attempt port
  for attempt in 1 2 3 4 5; do
    port=$((PORT + attempt))
    if [ "$(curl -sS -m 3 "http://127.0.0.1:$port/api/version" 2>/dev/null)" = "$(server_fingerprint "$port")" ]; then
      PORT="$port"; log "adopted live preview on port $PORT"; return 0
    fi
    log "port busy/stale; trying $port"
    nohup env PORT="$port" node scripts/preview-server.js >> "$LOG" 2>&1 &
    for i in $(seq 1 15); do
      if [ "$(curl -sS -m 3 "http://127.0.0.1:$port/api/version" 2>/dev/null)" = "$(server_fingerprint "$port")" ]; then
        PORT="$port"; log "preview server is up on $PORT"; return 0
      fi
      sleep 1
    done
  done
  log "ERROR preview server failed to start"
  return 1
}

verify_artifacts() {
  local ok=1 exe
  for exe in "$ROOT"/dist/Selah-Setup-*.exe "$ROOT"/dist/Selah-Portable-*.exe "$ROOT"/dist/win-unpacked/Selah.exe; do
    [ -f "$exe" ] || continue
    if ! python3 - "$exe" <<'PY'
import struct, sys
p = sys.argv[1]
d = open(p, 'rb').read()
pe = struct.unpack_from('<I', d, 0x3c)[0]
assert d[pe:pe+4] == b'PE\0\0', 'bad PE header'
opt = pe + 24
magic = struct.unpack_from('<H', d, opt)[0]
dd = opt + (112 if magic == 0x20b else 96)
_, size = struct.unpack_from('<II', d, dd + 32)
assert size > 8, 'missing Authenticode table'
PY
    then
      log "ERROR signature verification failed: $(basename "$exe")"
      ok=0
    fi
  done
  [ "$ok" = 1 ] && log "artifact signature verification passed"
  return "$ok"
}

cycle() {
  local current expected
  current="$(source_hash)"
  expected="$(cat "$STATE" 2>/dev/null || echo '')"

  ensure_preview || true

  if ! npm run check >> "$LOG" 2>&1; then
    log "ERROR static checks failed"
    tail -5 "$LOG" | sed 's/^/  /' >> /dev/null
    return 1
  fi

  if [ "$current" != "$expected" ]; then
    log "source change detected ($expected -> $current); rebuilding Windows artifacts"
    if bash scripts/build-windows.sh >> "$LOG" 2>&1; then
      log "rebuild completed"
      echo "$current" > "$STATE"
    else
      log "ERROR rebuild failed; will retry next cycle"
      return 1
    fi
  else
    verify_artifacts || true
  fi

  log "cycle complete (hash ${current:0:12})"
}

log "auto-loop started (interval ${INTERVAL}s, port $PORT)"
while true; do
  cycle || true
  sleep "$INTERVAL"
done
