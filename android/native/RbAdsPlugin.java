package com.royalbilliard8.app;

import android.os.Handler;
import android.os.Looper;

import androidx.annotation.NonNull;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.unity3d.mediation.LevelPlay;
import com.unity3d.mediation.LevelPlayAdError;
import com.unity3d.mediation.LevelPlayAdInfo;
import com.unity3d.mediation.LevelPlayConfiguration;
import com.unity3d.mediation.LevelPlayInitError;
import com.unity3d.mediation.LevelPlayInitListener;
import com.unity3d.mediation.LevelPlayInitRequest;
import com.unity3d.mediation.interstitial.LevelPlayInterstitialAd;
import com.unity3d.mediation.interstitial.LevelPlayInterstitialAdListener;
import com.unity3d.mediation.rewarded.LevelPlayReward;
import com.unity3d.mediation.rewarded.LevelPlayRewardedAd;
import com.unity3d.mediation.rewarded.LevelPlayRewardedAdListener;

// Unity LevelPlay (ironSource) for the game's page (our own small Capacitor plugin; the page talks to it exactly as it talked to the AppLovin / AdMob ones):
// init({appKey, rewardedId, interstitialId}), ready(), showRewarded(), showInterstitial().
// init() resolves {inited}; inited=false means "SDK not ready": the page shows no ads and asks again later.
// showRewarded() resolves {shown, rewarded, reason?}: rewarded is true only when the player watched the video to its end (onAdRewarded); showInterstitial() resolves {shown}.
// The app key and the ad unit ids come from the game server (LEVELPLAY_* env vars on Render), so the app needs no new build once the LevelPlay account exists.
// Consent: the plugin does NOT show its own consent screen. When the owner needs EEA / UK players, a consent step (Google UMP or LevelPlay's own) must be added first - see android/README.md.
@CapacitorPlugin(name = "RbAds")
public class RbAdsPlugin extends Plugin {
    private final Handler main = new Handler(Looper.getMainLooper());
    private boolean inited = false, started = false, earned = false, rLoading = false, iLoading = false;
    private String rid = "", iid = "";
    private LevelPlayRewardedAd rewarded;
    private LevelPlayInterstitialAd inter;
    private int rTry = 0, iTry = 0;
    private PluginCall rCall, iCall;

    private boolean rReady() { return rewarded != null && rewarded.isAdReady(); }
    private boolean iReady() { return inter != null && inter.isAdReady(); }

    private JSObject state() {
        JSObject o = new JSObject();
        o.put("inited", inited);
        o.put("rewarded", rReady());
        o.put("interstitial", iReady());
        return o;
    }

    @PluginMethod
    public void init(final PluginCall call) {
        final String key = call.getString("appKey", "");
        rid = call.getString("rewardedId", "");
        iid = call.getString("interstitialId", "");
        if (key.isEmpty() || rid.isEmpty()) { call.reject("ids missing"); return; }
        main.post(new Runnable() {
            @Override public void run() {
                if (getActivity() == null) { call.reject("no activity"); return; }
                if (inited || started) { call.resolve(state()); return; }   // a start that is still running: the page asks again later
                started = true;
                try {
                    LevelPlayInitRequest req = new LevelPlayInitRequest.Builder(key).build();
                    LevelPlay.init(getContext(), req, new LevelPlayInitListener() {
                        @Override public void onInitSuccess(@NonNull LevelPlayConfiguration configuration) {
                            inited = true;
                            makeAds();
                            call.resolve(state());
                        }
                        @Override public void onInitFailed(@NonNull LevelPlayInitError error) {
                            started = false;   // the page asks again when the player returns to the app
                            call.resolve(state());
                        }
                    });
                } catch (Throwable t) {
                    started = false;
                    call.reject("init failed: " + t.getMessage());
                }
            }
        });
    }

    @PluginMethod
    public void ready(PluginCall call) {
        if (inited) { if (!rReady()) loadR(); if (!iReady()) loadI(); }   // lost or expired: load again
        call.resolve(state());
    }

    private void makeAds() {
        rewarded = new LevelPlayRewardedAd(rid);
        rewarded.setListener(new LevelPlayRewardedAdListener() {
            @Override public void onAdLoaded(@NonNull LevelPlayAdInfo info) { rLoading = false; rTry = 0; }
            @Override public void onAdLoadFailed(@NonNull LevelPlayAdError e) { rLoading = false; retry(true); }
            @Override public void onAdDisplayed(@NonNull LevelPlayAdInfo info) {}
            @Override public void onAdDisplayFailed(@NonNull LevelPlayAdError e, @NonNull LevelPlayAdInfo info) { finish(true, false); }
            @Override public void onAdClicked(@NonNull LevelPlayAdInfo info) {}
            @Override public void onAdClosed(@NonNull LevelPlayAdInfo info) { finish(true, true); }
            @Override public void onAdInfoChanged(@NonNull LevelPlayAdInfo info) {}
            @Override public void onAdRewarded(@NonNull LevelPlayReward reward, @NonNull LevelPlayAdInfo info) { earned = true; }
        });
        if (!iid.isEmpty()) {
            inter = new LevelPlayInterstitialAd(iid);
            inter.setListener(new LevelPlayInterstitialAdListener() {
                @Override public void onAdLoaded(@NonNull LevelPlayAdInfo info) { iLoading = false; iTry = 0; }
                @Override public void onAdLoadFailed(@NonNull LevelPlayAdError e) { iLoading = false; retry(false); }
                @Override public void onAdDisplayed(@NonNull LevelPlayAdInfo info) {}
                @Override public void onAdDisplayFailed(@NonNull LevelPlayAdError e, @NonNull LevelPlayAdInfo info) { finish(false, false); }
                @Override public void onAdClicked(@NonNull LevelPlayAdInfo info) {}
                @Override public void onAdClosed(@NonNull LevelPlayAdInfo info) { finish(false, true); }
                @Override public void onAdInfoChanged(@NonNull LevelPlayAdInfo info) {}
            });
        }
        loadR();
        loadI();
    }

    private void loadR() {
        if (!inited || rewarded == null || rLoading || rReady()) return;
        rLoading = true;
        rewarded.loadAd();
    }

    private void loadI() {
        if (!inited || inter == null || iLoading || iReady()) return;
        iLoading = true;
        inter.loadAd();
    }

    private void retry(final boolean rw) {   // no ad to show right now: ask again after 2, 4, 8 ... 64 seconds
        int n = rw ? ++rTry : ++iTry;
        long delay = (long) Math.pow(2, Math.min(6, n)) * 1000L;
        main.postDelayed(new Runnable() { @Override public void run() { if (rw) loadR(); else loadI(); } }, delay);
    }

    private void finish(boolean rw, boolean shown) {
        PluginCall c = rw ? rCall : iCall;
        if (rw) rCall = null; else iCall = null;
        boolean got = rw && shown && earned;
        if (rw) earned = false;
        if (c != null) {
            JSObject o = new JSObject();
            o.put("shown", shown);
            o.put("rewarded", got);
            if (!shown) o.put("reason", "display");
            c.resolve(o);
        }
        if (rw) loadR(); else loadI();   // the next one
    }

    private void no(PluginCall call, String why) {
        JSObject o = new JSObject();
        o.put("shown", false);
        o.put("rewarded", false);
        o.put("reason", why);
        call.resolve(o);
    }

    private void show(final PluginCall call, final boolean rw) {
        main.post(new Runnable() {
            @Override public void run() {
                if (!inited || getActivity() == null) { no(call, "not_ready"); return; }
                if ((rw ? rCall : iCall) != null) { no(call, "busy"); return; }
                if (!(rw ? rReady() : iReady())) {   // not loaded yet: say so (the page tells the player) and make sure it is loading
                    if (rw) loadR(); else loadI();
                    no(call, "not_ready");
                    return;
                }
                if (rw) { rCall = call; earned = false; rewarded.showAd(getActivity()); } else { iCall = call; inter.showAd(getActivity()); }
                main.postDelayed(new Runnable() {   // a show that never ends (the app went away ...) must not block the next ones
                    @Override public void run() { if ((rw ? rCall : iCall) == call) finish(rw, false); }
                }, 180000);
            }
        });
    }

    @PluginMethod
    public void showRewarded(PluginCall call) { show(call, true); }

    @PluginMethod
    public void showInterstitial(PluginCall call) { show(call, false); }
}
