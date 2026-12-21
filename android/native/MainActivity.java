package com.royalbilliard8.app;

import android.Manifest;
import android.app.Activity;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.util.Log;
import android.view.Window;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebView;

import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.core.content.ContextCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebChromeClient;
import com.getcapacitor.WebViewListener;

import java.util.ArrayList;
import java.util.List;

// The game's only window. Besides starting the page it keeps the app OPEN (Dec 21, the owner: "the game closes by itself ... I press one button in the menu and it is gone"):
//  - Back (the key or the swipe from the screen's edge) belongs to the page: window.__rbBack() closes a window / leaves a screen / asks before leaving a match and answers "stay", or "exit" for the second Back on the
//    home screen. Without this Android closed the app at the first Back, anywhere (Capacitor handles Back only in its separate App plugin, which the game does not have). "exit" sends the app to the background, it is not killed.
//  - The page's process (the WebView's renderer) can be killed by Android when the memory is short, or fall over in an ad's page: Android then closes the WHOLE app unless somebody answers onRenderProcessGone. The game's page is started
//    again instead (at most 3 times a minute, so a page that always falls over cannot loop).
//  - The microphone question: Capacitor keeps only ONE waiting request; two at once (the room's voice and the match's) answered the same request twice, which throws and closes the app. Here every request is answered once.
//  - RbAppPlugin.guard(): an error on a background thread of Google's ads library ends that thread, not the game; what closed the app the last time is kept on this phone (RbApp.diag, shown after 5 taps on the line with the ID at the end of Settings).
public class MainActivity extends BridgeActivity {
    private static final String TAG = "RbMain";
    private static final long[] goneAt = new long[3];
    private static int goneN = 0;
    private final Handler main = new Handler(Looper.getMainLooper());
    private int backSeq = 0;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        RbAppPlugin.guard(getApplicationContext());
        registerPlugin(RbAdsPlugin.class);   // the Google AdMob ads (android/native/RbAdsPlugin.java), must be registered before super.onCreate
        registerPlugin(RbAgePlugin.class);   // Play Age Signals (android/native/RbAgePlugin.java)
        registerPlugin(RbGamesPlugin.class);   // Google Play Games: achievements + leaderboards (android/native/RbGamesPlugin.java)
        registerPlugin(RbAppPlugin.class);   // the share sheet, what closed the app the last time (android/native/RbAppPlugin.java)
        bridgeBuilder.addWebViewListener(new WebViewListener() {
            @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { return pageGone(v, d); }
        });
        super.onCreate(savedInstanceState);
        try { if (getBridge() != null && getBridge().getWebView() != null) getBridge().getWebView().setWebChromeClient(new MicChrome(getBridge(), this)); } catch (Throwable t) { Log.w(TAG, "chrome client", t); }
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override public void handleOnBackPressed() { askPage(); }
        });
    }

    // ---- Back
    private void askPage() {
        final int my = ++backSeq;
        final boolean[] done = {false};
        try {
            getBridge().getWebView().evaluateJavascript("(function(){try{return window.__rbBack?String(window.__rbBack()):'none'}catch(e){return 'stay'}})()", v -> {
                done[0] = true;
                if (v != null && (v.contains("exit") || v.contains("none"))) leave();   // "none": the page is not running yet (the loading screen)
            });
        } catch (Throwable t) { leave(); return; }
        main.postDelayed(() -> { if (!done[0] && my == backSeq) leave(); }, 2500);   // the page does not answer at all: the player is not locked in
    }

    private void leave() { try { if (!moveTaskToBack(true)) finish(); } catch (Throwable t) { finish(); } }

    // ---- the page's process is gone
    static boolean mayRestart(long now) {   // at most 3 restarts of the page in one minute
        long oldest = goneAt[goneN % goneAt.length];
        if (goneN >= goneAt.length && now - oldest < 60000L) return false;
        goneAt[goneN++ % goneAt.length] = now;
        return true;
    }

    private boolean pageGone(WebView v, RenderProcessGoneDetail d) {
        boolean crash = d != null && d.didCrash();
        RbAppPlugin.note(getApplicationContext(), crash ? "the page's process crashed" : "the page's process was closed by Android (memory)");
        final Bridge b = getBridge();
        if (b == null || v != b.getWebView()) return true;   // not the game's page
        final boolean again = mayRestart(SystemClock.elapsedRealtime());
        main.post(() -> {
            if (isFinishing() || isDestroyed()) return;
            if (again) recreate(); else finish();
        });
        return true;
    }

    // ---- the microphone (voice chat)
    static class MicChrome extends BridgeWebChromeClient {
        private final Activity act;
        private final ActivityResultLauncher<String[]> ask;
        private final List<PermissionRequest> waiting = new ArrayList<>();

        MicChrome(Bridge bridge, BridgeActivity a) {
            super(bridge);
            act = a;
            ask = a.registerForActivityResult(new ActivityResultContracts.RequestMultiplePermissions(), got -> {
                boolean ok = granted();
                List<PermissionRequest> l = new ArrayList<>(waiting); waiting.clear();
                for (PermissionRequest r : l) answer(r, ok);
            });
        }

        private boolean granted() { return ContextCompat.checkSelfPermission(act, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED; }

        private static void answer(PermissionRequest r, boolean ok) {
            try { if (ok) r.grant(r.getResources()); else r.deny(); } catch (Throwable t) { Log.w(TAG, "permission", t); }
        }

        @Override
        public void onPermissionRequest(final PermissionRequest r) {
            boolean audio = false, other = false;
            for (String s : r.getResources()) if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(s)) audio = true; else other = true;
            if (!audio || other) { try { super.onPermissionRequest(r); } catch (Throwable t) { answer(r, false); } return; }
            if (granted()) { answer(r, true); return; }
            waiting.add(r);
            if (waiting.size() > 1) return;   // the question is on the screen already
            try { ask.launch(new String[]{Manifest.permission.RECORD_AUDIO, Manifest.permission.MODIFY_AUDIO_SETTINGS}); }
            catch (Throwable t) { waiting.remove(r); answer(r, false); }
        }

        @Override
        public void onPermissionRequestCanceled(PermissionRequest r) { waiting.remove(r); }
    }

    // ---- full screen: the bars STAY hidden (Capacitor hides them once at start, but a swipe from the edge, a dialog or the microphone question brought the navigation bar back and it stayed)
    private void hideBars() {
        try {
            Window w = getWindow();
            WindowInsetsControllerCompat c = WindowCompat.getInsetsController(w, w.getDecorView());
            c.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            c.hide(WindowInsetsCompat.Type.systemBars());
        } catch (Throwable t) { Log.w(TAG, "bars", t); }
    }

    @Override
    public void onResume() { super.onResume(); hideBars(); }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) { super.onWindowFocusChanged(hasFocus); if (hasFocus) hideBars(); }
}
