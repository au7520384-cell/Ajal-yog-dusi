package com.royalbilliard8.app;

import android.app.Activity;
import android.app.ActivityManager;
import android.app.ApplicationExitInfo;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.util.Log;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

// The app's own small helpers for the page (index.html):
//   share({text, url, title})  the phone's own "send to" window (Telegram, WhatsApp, Instagram, SMS ...) -> {ok: true} or {ok: false, error}. The WebView has no navigator.share: the page makes one out of this
//                              (without it every Invite / Share key could only copy the text: the owner, Dec 21).
//   notifySettings()           opens the phone's own page with this app's notification switch (a player who refused the permission: Android does not show its question again) -> {ok}
//   diag()                     why the app was closed the last times: {exits: [text...], last: text}. Kept on this phone only, nothing is sent anywhere.
// guard() is called once by MainActivity: it writes down the error that closes the app, and an error on a BACKGROUND thread of Google's ads library ends only that thread, not the game.
@CapacitorPlugin(name = "RbApp")
public class RbAppPlugin extends Plugin {
    private static final String TAG = "RbApp", PREFS = "rbapp";
    private static boolean guarded = false;
    private final Handler main = new Handler(Looper.getMainLooper());

    static boolean fromAds(Throwable t) {   // an error that starts inside Google's ads / consent library
        for (int d = 0; t != null && d < 8; d++, t = t.getCause()) {
            StackTraceElement[] st = t.getStackTrace();
            for (int i = 0; i < Math.min(st.length, 12); i++) {
                String c = st[i].getClassName();
                if (c.startsWith("com.google.android.gms.ads") || c.startsWith("com.google.android.gms.internal.ads") || c.startsWith("com.google.android.ump") || c.startsWith("com.google.android.gms.internal.consent_sdk")) return true;
            }
        }
        return false;
    }

    static synchronized void guard(final Context ctx) {
        if (guarded) return;
        guarded = true;
        final Thread.UncaughtExceptionHandler was = Thread.getDefaultUncaughtExceptionHandler();
        Thread.setDefaultUncaughtExceptionHandler((th, e) -> {
            boolean keep = th != Looper.getMainLooper().getThread() && fromAds(e);
            try { note(ctx, (keep ? "(kept open) " : "") + th.getName() + ": " + Log.getStackTraceString(e)); } catch (Throwable ignore) { /* nothing more to do */ }
            if (keep) return;
            if (was != null) was.uncaughtException(th, e);
        });
    }

    static void note(Context ctx, String what) {
        String s = new SimpleDateFormat("yyyy-MM-dd HH:mm:ss", Locale.US).format(new Date()) + " " + what;
        SharedPreferences p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        p.edit().putString("last", s.length() > 3000 ? s.substring(0, 3000) : s).commit();   // commit, not apply: the app may be gone in a moment
        Log.w(TAG, s);
    }

    private static String why(int r) {
        switch (r) {
            case ApplicationExitInfo.REASON_ANR: return "ANR (the app did not answer)";
            case ApplicationExitInfo.REASON_CRASH: return "CRASH (app code)";
            case ApplicationExitInfo.REASON_CRASH_NATIVE: return "CRASH (native)";
            case ApplicationExitInfo.REASON_LOW_MEMORY: return "LOW MEMORY";
            case ApplicationExitInfo.REASON_SIGNALED: return "SIGNALED";
            case ApplicationExitInfo.REASON_EXCESSIVE_RESOURCE_USAGE: return "TOO MUCH CPU / MEMORY";
            case ApplicationExitInfo.REASON_USER_REQUESTED: return "closed by the player";
            case ApplicationExitInfo.REASON_EXIT_SELF: return "closed itself";
            default: return "reason " + r;
        }
    }

    @PluginMethod
    public void diag(PluginCall call) {
        JSObject o = new JSObject();
        StringBuilder b = new StringBuilder();
        try {
            if (Build.VERSION.SDK_INT >= 30) {
                ActivityManager am = (ActivityManager) getContext().getSystemService(Context.ACTIVITY_SERVICE);
                SimpleDateFormat f = new SimpleDateFormat("MM-dd HH:mm", Locale.US);
                for (ApplicationExitInfo x : am.getHistoricalProcessExitReasons(getContext().getPackageName(), 0, 8)) {
                    b.append(f.format(new Date(x.getTimestamp()))).append(' ').append(why(x.getReason())).append(", ").append(x.getRss() / 1024).append(" MB");
                    if (x.getDescription() != null) b.append(", ").append(x.getDescription());
                    b.append('\n');
                }
            }
            b.append("phone: ").append(Build.MANUFACTURER).append(' ').append(Build.MODEL).append(", Android ").append(Build.VERSION.RELEASE).append('\n');
            o.put("last", getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("last", ""));
        } catch (Throwable t) { b.append(t); }
        o.put("exits", b.toString());
        call.resolve(o);
    }

    @PluginMethod
    public void share(final PluginCall call) {
        final String text = call.getString("text", ""), url = call.getString("url", ""), title = call.getString("title", "");
        final String body = (text + (text.isEmpty() || url.isEmpty() ? "" : "\n") + url).trim();
        main.post(() -> {
            JSObject o = new JSObject();
            try {
                Activity a = getActivity();
                if (body.isEmpty() || a == null || a.isFinishing() || a.isDestroyed()) throw new IllegalStateException(body.isEmpty() ? "nothing to share" : "no activity");
                Intent i = new Intent(Intent.ACTION_SEND);
                i.setType("text/plain");
                i.putExtra(Intent.EXTRA_TEXT, body);
                if (!title.isEmpty()) i.putExtra(Intent.EXTRA_SUBJECT, title);
                a.startActivity(Intent.createChooser(i, null));
                o.put("ok", true);
            } catch (Throwable t) {
                o.put("ok", false);
                o.put("error", String.valueOf(t.getMessage()));
            }
            call.resolve(o);
        });
    }

    @PluginMethod
    public void notifySettings(final PluginCall call) {
        main.post(() -> {
            JSObject o = new JSObject();
            try {
                Activity a = getActivity();
                if (a == null || a.isFinishing() || a.isDestroyed()) throw new IllegalStateException("no activity");
                try {
                    if (Build.VERSION.SDK_INT < 26) throw new UnsupportedOperationException("Android 8+");
                    a.startActivity(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, a.getPackageName()));
                } catch (RuntimeException e) {   // Android 7, or a phone without that page: the app's own page in the settings (Notifications is one of its rows)
                    a.startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", a.getPackageName(), null)));
                }
                o.put("ok", true);
            } catch (Throwable t) {
                o.put("ok", false);
                o.put("error", String.valueOf(t.getMessage()));
            }
            call.resolve(o);
        });
    }
}
