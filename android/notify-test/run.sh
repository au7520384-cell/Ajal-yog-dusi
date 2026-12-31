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

case $API in 33) TZN=Asia/Tashkent;; 34) TZN=America/New_York;; *) TZN=Europe/Istanbul;; esac   # another country on every phone: 8:00, 12:30, 16:00 and 20:00 by its own clock
adb shell setprop persist.sys.timezone $TZN; echo "the phone's country: $TZN";
waitfor() { for i in $(seq 1 9); do sleep 8; titles | grep -q "$1" && { echo "arrived; the phone's clock: $(adb shell date +%H:%M:%S)"; return 0; }; done; return 1; }
due() {   # due <MMDD> <HHMM> <text> <what>: clears the phone's list and moves the clock to 9 min 40 s after the hour. A reminder has to be there within 10 minutes (tools/patch_notify_plugin.py), so it must come in the next minute.
  adb shell service call notification 1 > /dev/null; sleep 1; clock $1${2:0:2}$(printf %02d $((10#${2:2:2} + 9)))2027.40; waitfor "$3"; local D=$?; titles
  echo "RESULT API $API ($TZN) $4: $([ $D = 0 ] && echo "arrived within 10 minutes" || echo NO)"; [ $D = 0 ] || { BAD=1; adb shell am get-standby-bucket $P; adb shell dumpsys alarm | grep -A1 "Alarm{.*$P" | cut -c1-170 | head -24; }; }

echo "==== 1. the small app"
clock 011012002027.00
adb install -r apk/small.apk > /dev/null; adb shell pm grant $P android.permission.POST_NOTIFICATIONS; adb logcat -c
adb shell am start -W -n $P/.MainActivity > /dev/null; sleep 12; adb shell input keyevent KEYCODE_HOME; sleep 2; adb shell am kill $P   # as Android does with an app that is not on the screen (not "force stop": that would delete the alarms)
for i in $(seq 1 20); do sleep 10; [ "$(titles | grep -c RB8TEST)" -ge 3 ] && break; done
titles; adb logcat -d | grep -iE "TransactionTooLarge|FAILED BINDER|RB8TEST (sched|err)" | grep -v Chimera | cut -c1-200 | head
A=$(titles | grep -c "RB8TEST plain"); B=$(titles | grep -c "RB8TEST old 256"); C=$(titles | grep -c "RB8TEST new")
echo "RESULT API $API small app: without a picture $A, the old 256 x 256 ball $B, the ball the app ships now $C"; [ "$A" -gt 0 ] && [ "$C" -gt 0 ] || BAD=1
due 0111 0800 "RB8TEST daily" "small app, closed: every day at 8:00, the first day"
due 0112 0800 "RB8TEST daily" "small app, never opened again: every day at 8:00, the second day"
adb uninstall $P > /dev/null

echo "==== 2. the game"
clock 011315002027.00; adb logcat -c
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
T8="Daily reward\|Kunlik sovg"; T12="Free spin\|quick game\|Bepul aylan\|Tushlikda"; T16="table is waiting\|Stol sizni"; T20="Your rewards\|evening game\|Sovg.alaringiz\|Kechki"   # (the game speaks Uzbek or English here)
adb shell am kill $P
due 0113 1600 "$T16" "the game closed, 16:00"
due 0113 2000 "$T20" "20:00"; adb shell cmd statusbar expand-notifications; sleep 3; shot "$API-3-arrived"; adb shell cmd statusbar collapse
# never opened again: the phone repeats them by itself
due 0114 0800 "$T8" "the next day 8:00"
due 0114 1230 "$T12" "the next day 12:30"
due 0114 1600 "$T16" "the next day 16:00"
due 0114 2000 "$T20" "the next day 20:00"
due 0115 0800 "$T8" "two days later 8:00"
due 0115 1230 "$T12" "two days later 12:30"
due 0115 1600 "$T16" "two days later 16:00"
due 0115 2000 "$T20" "two days later 20:00"
echo "RESULT API $API ($TZN) the ten hours of three days, the game closed all the time: $([ $BAD = 0 ] && echo "ALL arrived" || echo "NOT all")"
adb logcat -d | grep -o "notification 81[0-9]* will next fire at .*" | tail -8
# at last the game opened again and swiped away from the list of open apps (the emulator itself may stop when the game's picture starts: said so, not taken for a missing reminder)
adb shell am start -W -n $P/.MainActivity > /dev/null; sleep 45; shot "$API-4-again"
adb get-state > /dev/null 2>&1 || { echo "RESULT API $API the emulator itself stopped when the game was opened again: nothing said about the swipe"; exit $BAD; }
adb shell input keyevent KEYCODE_HOME; sleep 3
adb shell input keyevent KEYCODE_APP_SWITCH; sleep 3; S=$(adb shell wm size | grep -o '[0-9]*x[0-9]*' | tail -1); X=${S%x*}; Y=${S#*x}; shot "$API-5-recents"; adb shell input swipe $((X/2)) $((Y/2)) $((X/2)) 20 180; sleep 3; adb shell input keyevent KEYCODE_HOME; sleep 2
echo "the game's process after the swipe: $(adb shell pidof $P || echo none); waiting: $(alarms) alarm lines"; adb shell am kill $P
due 0116 0800 "$T8" "swiped away, the next morning 8:00"
adb shell dumpsys notification --noredact > $O/notifications.txt; adb logcat -d > $O/logcat.txt
grep -iE "TransactionTooLarge|FAILED BINDER|broadcast.*TimedNotif|TimedNotificationPublisher" $O/logcat.txt | grep -v Chimera | cut -c1-220 | head -12
exit $BAD
