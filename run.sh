#!/bin/bash
# Opens .keyx files in Keynote one at a time and saves a PDF of each.
# Rule: no alert is ever left open. The script runs only when Keynote is NOT running, so every Keynote it sees is one it started.
# A file that Keynote refuses leaves an alert that blocks scripting: the script then ends that Keynote (its own, by process id).
# Usage: run.sh <folder with .keyx files> <new output folder>
set -u
IN=$(cd "$1" && pwd) || exit 2
mkdir "$2" || { echo "The output folder must be new."; exit 2; }
OUT=$(cd "$2" && pwd)
WAIT=${WAIT:-40}
APP=${APP:-$(mdfind 'kMDItemCFBundleIdentifier == "com.apple.Keynote" || kMDItemCFBundleIdentifier == "com.apple.iWork.Keynote"' | head -1)}
[ -d "$APP" ] || { echo "STOP: Keynote was not found."; exit 3; }
echo "Keynote: $APP $(defaults read "$APP/Contents/Info" CFBundleShortVersionString)"
keynotes() { pgrep -f "/Keynote[^/]*\.app/Contents/MacOS/"; }
busy() { echo "STOP: Keynote is already running, and this script did not start it. Nothing was touched."; exit 3; }
PID= STARTED=
# Ends the Keynote this script started, politely first. An open alert makes `quit` hang, so it has a time limit.
stop() {
  [ -n "$STARTED" ] || return 0
  [ -n "$PID" ] || PID=$(keynotes | head -1)
  STARTED=
  [ -n "$PID" ] || return 0
  osascript -e "with timeout of 5 seconds" -e "tell application \"$APP\" to quit saving no" -e "end timeout" >/dev/null 2>&1
  for _ in 1 2 3 4 5; do kill -0 "$PID" 2>/dev/null || break; sleep 1; done
  kill "$PID" 2>/dev/null && sleep 2
  kill -0 "$PID" 2>/dev/null && kill -9 "$PID" 2>/dev/null
  PID=
}
trap stop EXIT
trap 'exit 1' INT TERM HUP
count() { osascript -e "with timeout of 5 seconds" -e "tell application \"$APP\" to count documents" -e "end timeout" 2>/dev/null; }

try() { # name, file
  [ -z "$(keynotes)" ] || busy
  STARTED=1
  # LaunchServices hands the file over with the right to read it. A path written inside a script does not carry that right.
  open -F -g -a "$APP" "$2" || { echo "$1: NOT HANDED OVER"; stop; return 1; }
  local n= i
  for ((i = 0; i < WAIT; i += 2)); do sleep 2; [ -n "$PID" ] || PID=$(keynotes | head -1); n=$(count); [ "${n:-0}" -ge 1 ] 2>/dev/null && break; done
  if ! [ "${n:-0}" -ge 1 ] 2>/dev/null; then echo "$1: REFUSED (no document after ${WAIT}s)"; stop; return 1; fi
  # Exports go to Keynote's own folder first, which it may always write to.
  local box="$HOME/Library/Containers/$(defaults read "$APP/Contents/Info" CFBundleIdentifier)/Data/tmp"
  mkdir -p "$box"
  osascript -e "with timeout of 120 seconds" -e "tell application \"$APP\"" -e "set n to count slides of front document" \
    -e "export front document to POSIX file \"$box/opf-run-$1.pdf\" as PDF" -e "end tell" -e "end timeout" -e "return n" > "$OUT/$1.txt" 2>&1
  if [ -f "$box/opf-run-$1.pdf" ]; then mv "$box/opf-run-$1.pdf" "$OUT/$1.pdf"; echo "$1: OPENED, $(cat "$OUT/$1.txt") slides"; else echo "$1: OPENED, export failed: $(cat "$OUT/$1.txt")"; fi
  stop
}

# First Apple's own smallest example. If Keynote refuses this too, our files are not the cause, and the run ends here.
T=$(mktemp -d "$OUT/first.XXXX")
cat > "$T/main.json" <<'J'
{"type_identifier":"com.apple.apps.content-language.presentation","theme":{"type_identifier":"com.apple.apps.content-language.keynote-theme","name":"White"},"slide_size":{"type_identifier":"com.apple.apps.content-language.size","width":1920,"height":1080},"slides":[{"type_identifier":"com.apple.apps.content-language.slide","identifier":"slide-1","contents":[]}]}
J
(cd "$T" && zip -q -X ../0-apple-example.keyx main.json)
try 0-apple-example "$OUT/0-apple-example.keyx" || { echo "STOP: Keynote refuses Apple's own example too, so our files are not the cause."; exit 4; }
for f in "$IN"/*.keyx; do n=$(basename "$f" .keyx); [ "$n" = measure ] || try "$n" "$f"; done
[ ! -f "$IN/measure.keyx" ] || try measure "$IN/measure.keyx"
[ -z "$(keynotes)" ] && echo "DONE: Keynote is closed, no alert left."
