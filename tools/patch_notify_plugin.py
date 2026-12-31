#!/usr/bin/env python3
"""The reminders' plugin (@capacitor/local-notifications 8.2.1) changed for the game, after `npm install` and before the app is built:
    python3 tools/patch_notify_plugin.py android/node_modules/@capacitor/local-notifications
Run by .github/workflows/android.yml and notify-test.yml.  A text that is not found stops the build (another version of the plugin: read its Java again, do not delete the step).

Why (Dec 31, the owner: the reminders come at 8:00, 12:30, 16:00 and 20:00; seen on the emulators of notify-test.yml):
 1. Without the exact-alarm permission (Play wants a declaration for it, we do not ask it) the plugin uses setAndAllowWhileIdle().  Android 12+ may hold such an alarm back for an HOUR, and a quiet phone really does (8:00 came at 9:00:04).
    A second alarm at the same moment with setWindow(10 minutes), the shortest window that needs no permission, wakes the phone in time; Android then hands out every alarm that is due, ours too.  It carries nothing and
    nobody listens to it.  The first alarm stays as it was: only that kind may ring while the phone lies in deep sleep (Doze).
 2. From the second day on the plugin set the next alarm with set(RTC): one that does not wake the phone, so a message waited until somebody picked it up.  Now the same two alarms as on the first day.
"""
import json, pathlib, sys
root = pathlib.Path(sys.argv[1]); ver = json.loads((root / "package.json").read_text(encoding="utf8"))["version"]
assert ver == "8.2.1", f"local-notifications {ver}: this patch was written for 8.2.1"
d = root / "android/src/main/java/com/capacitorjs/plugins/localnotifications"
def change(name, pairs):
    p = d / name; s = p.read_text(encoding="utf8")
    if "rb8Nudge" in s: print(name, "already changed"); return
    for a, b in pairs:
        assert s.count(a) == 1, f"{name}: {s.count(a)} x {a!r}"
        s = s.replace(a, b)
    p.write_text(s, encoding="utf8"); print(name, "changed:", len(pairs))
change("LocalNotificationManager.java", [
    ("                alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, trigger, pendingIntent);\n",
     "                alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, trigger, pendingIntent);\n                rb8Nudge(context, alarmManager, trigger);\n"),
    ("    private void setExactIfPossible(\n", """    /** Royal Billiard 8 (tools/patch_notify_plugin.py): wakes the phone within 10 minutes of the moment, so that the reminder due then is not held back for an hour. One for each minute of the day: the next day's takes its place. */
    static void rb8Nudge(Context context, AlarmManager alarmManager, long trigger) {
        Intent intent = new Intent("com.royalbilliard8.app.NUDGE").setPackage(context.getPackageName());
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        PendingIntent nudge = PendingIntent.getBroadcast(context, (int) ((trigger / 60000L) % 1440L), intent, flags);
        alarmManager.setWindow(AlarmManager.RTC_WAKEUP, trigger, 600000L, nudge);
    }

    private void setExactIfPossible(
"""),
])
change("TimedNotificationPublisher.java", [
    ("alarmManager.set(AlarmManager.RTC, trigger, pendingIntent);", "alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, trigger, pendingIntent);\n                LocalNotificationManager.rb8Nudge(context, alarmManager, trigger);"),
    ("alarmManager.setExact(AlarmManager.RTC, trigger, pendingIntent);", "alarmManager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, trigger, pendingIntent);"),
])
