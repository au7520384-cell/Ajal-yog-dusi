#!/usr/bin/env bash
# run inside the emulator step of .github/workflows/notify-test.yml (apk/small.apk, apk/game.apk): prints which reminders reached the phone; fails if one that the app ships does not arrive.
set -u
P=com.royalbilliard8.app; O=notify-out; mkdir -p $O; BAD=0
shot() { adb exec-out screencap -p > $O/$1.png; python3 - "$O/$1.png" "$1" <<'PY'
import sys, io, base64
from PIL import Image
try:
    im = Image.open(sys.argv[1]).convert("RGB"); im.thumbnail((560, 560)); b = io.BytesIO(); im.save(b, "JPEG", quality=45); print("PIC", sys.argv[2], base64.b64encode(b.getvalue()).decode())
except Exception as e: print("PIC", sys.argv[2], "none", e)
PY
}
titles() { adb shell dumpsys notification --noredact | grep "pkg=$P\|android.title=" | grep -A1 "pkg=$P" | grep -o 'String (.*)' | sort -u; }
alarms() { adb shell dumpsys alarm | grep -c "TimedNotificationPublisher"; }
clock() { adb shell date "$1" > /dev/null; adb shell am broadcast -a android.intent.action.TIME_SET > /dev/null 2>&1; echo "clock: $(adb shell date)"; }   # MMDDhhmmYYYY.ss, the phone's own time zone
adb root; sleep 3; adb wait-for-device; adb logcat -G 16M
adb shell svc wifi disable; adb shell svc data disable; adb shell settings put global auto_time 0; adb shell settings put secure immersive_mode_confirmations confirmed; adb shell settings put global auto_time_zone 0   # offline: nothing reaches the game's live server
API=$(adb shell getprop ro.build.version.sdk); echo "==== Android API $API"

echo "==== 1. the small app"
adb install -r apk/small.apk > /dev/null; adb shell pm grant $P android.permission.POST_NOTIFICATIONS; adb logcat -c
adb shell am start -W -n $P/.MainActivity > /dev/null; sleep 12; adb shell input keyevent KEYCODE_HOME; sleep 2; adb shell am kill $P   # as Android does with an app that is not on the screen (not "force stop": that would delete the alarms)
for i in $(seq 1 20); do sleep 10; [ "$(titles | grep -c RB8TEST)" -ge 3 ] && break; done
titles; adb logcat -d | grep -iE "TransactionTooLarge|FAILED BINDER|RB8TEST (sched|err)" | grep -v Chimera | cut -c1-200 | head
A=$(titles | grep -c "RB8TEST plain"); B=$(titles | grep -c "RB8TEST old 256"); C=$(titles | grep -c "RB8TEST new")
echo "RESULT API $API small app: without a picture $A, the old 256 x 256 ball $B, the ball the app ships now $C"; [ "$A" -gt 0 ] && [ "$C" -gt 0 ] || BAD=1
adb uninstall $P > /dev/null

echo "==== 2. the game"
adb shell setprop persist.sys.timezone Asia/Tashkent; clock 011315002027.00; adb logcat -c
adb install -r apk/game.apk > /dev/null; adb shell am start -W -n $P/.MainActivity | grep -E "Status|TotalTime"
ASK=0; for i in $(seq 1 80); do sleep 4; adb get-state > /dev/null 2>&1 || { echo "RESULT API $API the emulator itself stopped (not the app): nothing said about the game"; exit 1; }; adb shell dumpsys activity activities | grep -E "ResumedActivity" | grep -q "GrantPermissions" && { ASK=1; break; }; done; echo "Android's question came after about $((i*4)) s: $ASK"; shot "$API-1-question"
if [ $ASK = 1 ]; then
  adb shell uiautomator dump /sdcard/u.xml > /dev/null 2>&1; XY=$(adb shell cat /sdcard/u.xml | tr '>' '\n' | grep "permission_allow_button" | grep -o 'bounds="[^"]*"' | grep -o '[0-9]*' | tr '\n' ' '); set -- $XY
  [ $# -ge 4 ] && adb shell input tap $((($1+$3)/2)) $((($2+$4)/2)) || adb shell pm grant $P android.permission.POST_NOTIFICATIONS
else adb shell pm grant $P android.permission.POST_NOTIFICATIONS; fi
sleep 15; shot "$API-2-game"; adb shell dumpsys package $P | grep "POST_NOTIFICATIONS: granted" | head -2
adb shell input keyevent KEYCODE_HOME; sleep 4; echo "waiting on the phone: $(alarms) alarm lines"
adb shell dumpsys alarm | grep -B1 -A6 "TimedNotificationPublisher" | grep -E "origWhen|when=|window=|Alarm\{" | cut -c1-170 | head -12
adb logcat -d | grep -E "methodName: (schedule|cancel|requestPermissions)" | grep LocalNotif | cut -c1-420 | tail -4
adb shell am kill $P; clock 011319002027.10
DAILY="Daily reward\|Kunlik sovg"; TABLE="table is waiting\|Stol sizni"   # (a phone in Tashkent: the game may speak Uzbek)
waitfor() { for i in $(seq 1 9); do sleep 10; titles | grep -q "$1" && { echo "arrived after about $((i*10)) s"; return 0; }; done; return 1; }
waitfor "$DAILY"; D=$?; [ $D = 0 ] || { clock 011320002027.10; waitfor "$DAILY"; D=$?; }; titles; adb shell cmd statusbar expand-notifications; sleep 3; shot "$API-3-arrived"; adb shell cmd statusbar collapse
echo "RESULT API $API the game, closed: the daily reminder of 19:00 arrived (Android may take up to an hour for one that is not exact): $([ $D = 0 ] && echo yes || echo NO)"; [ $D = 0 ] || BAD=1
# the game opened again, then swiped away from the list of open apps
adb shell am start -W -n $P/.MainActivity > /dev/null; sleep 45; shot "$API-4-again"; adb shell input keyevent KEYCODE_HOME; sleep 3; echo "opened again: shown now: $(titles | wc -l)"
adb shell input keyevent KEYCODE_APP_SWITCH; sleep 3; S=$(adb shell wm size | grep -o '[0-9]*x[0-9]*' | tail -1); X=${S%x*}; Y=${S#*x}; shot "$API-5-recents"; adb shell input swipe $((X/2)) $((Y/2)) $((X/2)) 20 180; sleep 3; adb shell input keyevent KEYCODE_HOME; sleep 2
echo "the game's process after the swipe: $(adb shell pidof $P || echo none); waiting: $(alarms) alarm lines"; adb shell am kill $P
clock 011411002027.10; waitfor "$DAILY"; D=$?; titles; adb shell cmd statusbar expand-notifications; sleep 3; shot "$API-6-next-day"; adb shell cmd statusbar collapse
echo "RESULT API $API the game, swiped away: the daily reminder of 10:00 the next day arrived: $([ $D = 0 ] && echo yes || echo NO)"; [ $D = 0 ] || BAD=1
clock 011519002027.10; waitfor "$TABLE"; echo "RESULT API $API two days later 'your table is waiting' arrived: $([ $? = 0 ] && echo yes || echo NO)"
adb shell dumpsys notification --noredact > $O/notifications.txt; adb logcat -d > $O/logcat.txt
grep -iE "TransactionTooLarge|FAILED BINDER|broadcast.*TimedNotif|TimedNotificationPublisher" $O/logcat.txt | grep -v Chimera | cut -c1-220 | head -12
exit $BAD
