#!/bin/bash
# Opens .keyx files one at a time in a Keynote that somebody else has open, saves a PDF of each, and closes only that document.
# It never starts, quits or restarts Keynote. It stops at the first file Keynote does not open, because an alert may then be up.
# Usage: run-open.sh <folder with .keyx files> <new output folder>
set -u
IN=$(cd "$1" && pwd) || exit 2
mkdir "$2" || { echo "The output folder must be new."; exit 2; }
OUT=$(cd "$2" && pwd)
WAIT=${WAIT:-40}
PID=$(pgrep -f "/Keynote[^/]*\.app/Contents/MacOS/" | head -1)
[ -n "$PID" ] || { echo "STOP: Keynote is not running. Nothing was touched."; exit 3; }
APP=$(ps -o comm= -p "$PID"); APP=${APP%/Contents/MacOS/*}
echo "Keynote: $APP $(defaults read "$APP/Contents/Info" CFBundleShortVersionString), process $PID"
# A Keynote that does not know the format would only show an alert.
plutil -p "$APP/Contents/Info.plist" | grep -qi keyx || { echo "STOP: this Keynote does not list .keyx among its files. Nothing was opened."; exit 4; }
ask() { osascript -e "with timeout of ${LIMIT:-5} seconds" -e "tell application \"$APP\"" "$@" -e "end tell" -e "end timeout" 2>&1; }
names() { ask -e 'set text item delimiters to linefeed' -e '(name of every document) as text'; }
BEFORE=$(names) || { echo "STOP: Keynote does not answer ($BEFORE). Nothing was opened."; exit 5; }
echo "Open before: ${BEFORE:-nothing}"
BOX="$HOME/Library/Containers/$(defaults read "$APP/Contents/Info" CFBundleIdentifier)/Data/tmp"
RUN="opf-check-$$"

try() { # name, file: opened as a copy with a name of its own, so that no document of anybody else can be meant
  local own="$RUN-$1" doc= i n
  cp "$2" "$OUT/$own.keyx"
  open -g -a "$APP" "$OUT/$own.keyx" || { echo "$1: NOT HANDED OVER"; return 1; }
  for ((i = 0; i < WAIT; i += 2)); do sleep 2; doc=$(names | grep -F "$own" | head -1); [ -n "$doc" ] && break; done
  [ -n "$doc" ] || { echo "$1: NOT OPENED after ${WAIT}s. Open now: $(names | tr '\n' ',')"; return 1; }
  n=$(LIMIT=120 ask -e "set d to first document whose name is \"$doc\"" -e "set n to count slides of d" -e "export d to POSIX file \"$BOX/$own.pdf\" as PDF" -e "return n")
  if [ -f "$BOX/$own.pdf" ]; then mv "$BOX/$own.pdf" "$OUT/$1.pdf"; echo "$1: OPENED, $n slides"; else echo "$1: OPENED, export failed: $n"; fi
  ask -e "close (first document whose name is \"$doc\") saving no" >/dev/null
  names | grep -qF "$own" && { echo "$1: could not be closed"; return 1; }
  return 0
}

# First Apple's own smallest example. If Keynote does not open this, our files are not the cause.
T=$(mktemp -d "$OUT/first.XXXX")
cat > "$T/main.json" <<'J'
{"type_identifier":"com.apple.apps.content-language.presentation","theme":{"type_identifier":"com.apple.apps.content-language.keynote-theme","name":"White"},"slide_size":{"type_identifier":"com.apple.apps.content-language.size","width":1920,"height":1080},"slides":[{"type_identifier":"com.apple.apps.content-language.slide","identifier":"slide-1","contents":[]}]}
J
(cd "$T" && zip -q -X ../0-apple-example.zip main.json)
try 0-apple-example "$OUT/0-apple-example.zip" || { echo "STOP: Keynote did not open Apple's own example either."; exit 6; }
for f in "$IN"/*.keyx; do try "$(basename "$f" .keyx)" "$f" || { echo "STOP after $(basename "$f")."; exit 7; }; done
echo "Open after: $(names | tr '\n' ',')"
echo "DONE: every document of this run is closed. Keynote was left running."
