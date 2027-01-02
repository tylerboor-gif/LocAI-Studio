#!/bin/bash
# Puts TIA on your iPhone from this Mac. Double-click it. With a free Apple account the app works for 7 days; run this again to renew it, and the pairing stays.
set -uo pipefail; cd "$(dirname "$0")" || exit 1
stop() { printf '\n%s\n' "$@"; printf '\nNothing else was changed. You can close this window.\n'; exit 1; }
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT; LOG="$HOME/Library/Logs/TIA-install.log"; mkdir -p "$(dirname "$LOG")"
echo "Putting TIA on your iPhone."
DEV=$(xcode-select -p 2>/dev/null); case "$DEV" in *Xcode*.app/*) ;; *) X=$(ls -d /Applications/Xcode*.app 2>/dev/null | sort -V | tail -1); [ -n "$X" ] || stop "Xcode is not on this Mac. Install it from the App Store (it is free), open it once, then run this again."; export DEVELOPER_DIR="$X/Contents/Developer";; esac
V=$(xcodebuild -version 2>&1) || stop "Xcode is not ready yet. Open Xcode once, let it finish setting up, then run this again." "$V"
[ "$(echo "$V" | awk 'NR==1{print int($2)}')" -ge 26 ] || stop "TIA needs Xcode 26 or newer, and this is $(echo "$V" | head -1). Update it in the App Store."

# Your iPhone
xcrun devicectl list devices --json-output "$T/devices.json" > /dev/null 2>&1 || stop "Xcode could not look for your iPhone. Open Xcode once, then try again."
cat > "$T/find.py" <<'PY'
import json, sys
r = [d for d in json.load(open(sys.argv[1])).get("result", {}).get("devices", []) if d.get("hardwareProperties", {}).get("deviceType") == "iPhone"]
r = [d for d in r if d.get("connectionProperties", {}).get("tunnelState") != "unavailable"]
r.sort(key=lambda d: d.get("connectionProperties", {}).get("transportType") != "wired")
for d in r[:1]:
    print(d["identifier"], d["hardwareProperties"].get("udid", ""), d.get("connectionProperties", {}).get("pairingState", ""), d.get("deviceProperties", {}).get("developerModeStatus", ""))
PY
read -r DEVICE UDID PAIRED MODE < <(python3 -I "$T/find.py" "$T/devices.json" 2>/dev/null) || true
[ -n "${DEVICE:-}" ] && [ -n "${UDID:-}" ] || stop "No iPhone found. Connect it with a cable, unlock it, and tap Trust if it asks. Then run this again."
[ "${PAIRED:-}" = paired ] || stop "Your iPhone does not trust this Mac yet. Unlock it, tap Trust, then run this again."
[ "${MODE:-}" = disabled ] && stop "Turn on Developer Mode on the iPhone: Settings › Privacy & Security › Developer Mode. It restarts. Then run this again."

# Who signs it: your own Apple account in Xcode. It is kept in local.xcconfig, on this Mac only.
TEAM=$(sed -n 's/^DEVELOPMENT_TEAM *= *\([A-Z0-9]\{10\}\).*/\1/p' local.xcconfig 2>/dev/null | head -1)
if [ -z "$TEAM" ]; then
  defaults export com.apple.dt.Xcode - > "$T/xcode.plist" 2>/dev/null
  cat > "$T/team.py" <<'PY'
import plistlib, sys
def walk(x):
    if isinstance(x, dict):
        if isinstance(x.get("teamID"), str): yield x["teamID"]
        for v in x.values(): yield from walk(v)
    elif isinstance(x, list):
        for v in x: yield from walk(v)
p = plistlib.load(open(sys.argv[1], "rb")); seen = []
for k in ("IDEProvisioningTeamByIdentifier", "IDEProvisioningTeams"):
    for t in walk(p.get(k, {})):
        if t not in seen: seen.append(t)
print("\n".join(seen))
PY
  TEAMS=$(python3 -I "$T/team.py" "$T/xcode.plist" 2>/dev/null)
  [ -n "$TEAMS" ] || TEAMS=$(security find-certificate -a -c "Apple Development" -p 2>/dev/null | awk -v t="$T" '/BEGIN/{n++}{print > (t "/c" n ".pem")}'; for c in "$T"/c*.pem; do [ -f "$c" ] && openssl x509 -noout -subject -in "$c" 2>/dev/null; done | sed -n 's/.*OU *= *\([A-Z0-9]\{10\}\).*/\1/p' | sort -u)
  [ -n "$TEAMS" ] || stop "Xcode does not know your Apple account yet." "Open Xcode › Settings › Accounts (or Apple Accounts), press +, and sign in. A free account is enough. Then run this again."
  if [ "$(echo "$TEAMS" | wc -l)" -gt 1 ]; then echo "Xcode knows more than one team. Which one signs TIA?"; select TEAM in $TEAMS; do [ -n "$TEAM" ] && break; done < /dev/tty; else TEAM=$TEAMS; fi
  [ -n "$TEAM" ] || stop "No team was chosen."
  # Apple wants a name for the app that nobody else uses.
  printf '// Written by install.command. Git ignores it.\nDEVELOPMENT_TEAM = %s\nTIA_BUNDLE_ID = local.tia.phone.%s\n' "$TEAM" "$(echo "$TEAM" | tr 'A-Z' 'a-z')" > local.xcconfig
fi

echo "Building it. The first time takes a few minutes."
if ! xcodebuild build -project TIA.xcodeproj -scheme TIA -configuration Release -destination "id=$UDID" -derivedDataPath "$HOME/Library/Caches/TIA-build" -allowProvisioningUpdates -allowProvisioningDeviceRegistration > "$LOG" 2>&1; then
  grep -E "error:" "$LOG" | sort -u | head -5
  if grep -qiE "No Account for Team|No signing certificate|session has expired|Unable to log in" "$LOG"; then stop "Apple did not accept the account. Open Xcode › Settings › Accounts, sign in again, then run this again. If you use another account now, delete ios/local.xcconfig first."
  elif grep -qiE "maximum (App ID|number of apps)|App ID limit" "$LOG"; then stop "A free Apple account allows only a few new apps a week. Try again in some days."
  elif grep -qiE "is not (available|installed)|Unable to find a destination|not support.*iOS|developer disk image" "$LOG"; then stop "This Xcode does not know your iPhone’s iOS yet. Update Xcode in the App Store, and add iOS in Xcode › Settings › Components."
  else stop "It did not build. The whole report is in $LOG; give it to Claude."; fi
fi
APP="$HOME/Library/Caches/TIA-build/Build/Products/Release-iphoneos/TIA.app"; [ -d "$APP" ] || stop "It was built, but the app is not where it should be. The report is in $LOG."
echo "Sending it to the iPhone. Keep it unlocked."
if ! xcrun devicectl device install app --device "$DEVICE" "$APP" >> "$LOG" 2>&1; then
  if tail -40 "$LOG" | grep -qi "maximum number"; then stop "A free Apple account allows three such apps on one iPhone. Delete one of them, then run this again."; fi; stop "The iPhone did not take it. Unlock it, keep the cable in, and run this again. The report is in $LOG."
fi
ID=$(/usr/libexec/PlistBuddy -c 'Print CFBundleIdentifier' "$APP/Info.plist")
if xcrun devicectl device process launch --device "$DEVICE" "$ID" >> "$LOG" 2>&1; then echo; echo "TIA is on your iPhone, and open."; else echo; echo "TIA is on your iPhone. If it will not open, allow it once: Settings › General › VPN & Device Management › your Apple account › Trust."; fi
echo "Pair it with the code from LocAI on this Mac: TIA › Settings › System & Remote › Pair a phone."
echo "With a free Apple account, run this again within 7 days to renew it."
