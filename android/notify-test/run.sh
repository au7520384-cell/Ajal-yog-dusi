#!/usr/bin/env bash
# run inside the emulator step of .github/workflows/notify-test.yml: prints which of the three reminders reached the phone. Fails if the picture the app ships does not arrive.
set -u
P=com.royalbilliard8.app; O=notify-out; mkdir -p $O
adb install -r android/android/app/build/outputs/apk/debug/app-debug.apk
adb shell pm grant $P android.permission.POST_NOTIFICATIONS
adb logcat -G 16M; adb logcat -c
adb shell am start -W -n $P/.MainActivity; sleep 12
adb exec-out screencap -p > $O/1-app.png
adb shell dumpsys alarm | grep -A4 "$P" | head -40 > $O/alarms.txt
adb shell input keyevent KEYCODE_HOME; sleep 2
adb shell am kill $P   # as Android does with an app that is not on the screen (not "force stop": that would delete the alarms)
seen() { adb shell dumpsys notification --noredact | grep -c "android.title=String (RB8TEST $1)"; }
for i in $(seq 1 26); do sleep 10; [ "$(seen new)" -gt 0 ] && [ "$(seen plain)" -gt 0 ] && [ $i -gt 14 ] && break; done
adb shell cmd statusbar expand-notifications; sleep 3; adb exec-out screencap -p > $O/2-shade.png
adb shell dumpsys notification --noredact > $O/notifications.txt
adb logcat -d > $O/logcat.txt
echo "---- what Android said"; grep -iE "TransactionTooLarge|FAILED BINDER|deliver broadcast|TimedNotificationPublisher|RB8TEST" $O/logcat.txt | cut -c1-260 | head -40
A=$(seen plain); B=$(seen "old 256"); C=$(seen new)
echo "RESULT without a picture: $A   the old 256 x 256 ball: $B   the ball the app ships now: $C"
[ "$A" -gt 0 ] && [ "$C" -gt 0 ]
