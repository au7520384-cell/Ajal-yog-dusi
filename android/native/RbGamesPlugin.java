package com.royalbilliard8.app;

import android.app.Activity;
import android.content.Intent;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Method;
import java.lang.reflect.Modifier;
import java.lang.reflect.Proxy;

// Google Play Games Services v2 (library com.google.android.gms:play-services-games-v2): the achievements and the two leaderboards of the game (ids: android/native/games-ids.xml).
// The page (index.html: gpUnlock / gpScore / gpSyncAll) tells Google only what the player earned; nothing is read back and nothing in the game depends on the answer.
//   unlock({ids: "id1,id2,..."})   Play achievement ids, comma separated: AchievementsClient.unlock(id) for each (fire and forget; the library queues it when offline; unlocking an unlocked one does nothing)  -> {ok: n}
//   submit({id, score})            LeaderboardsClient.submitScore(id, score) (Play keeps only the best score)                                                                              -> {ok: 1}
//   show({what: "ach" | "lb"})     opens Google's own window (all achievements / all leaderboards); if the player is not signed in it asks him to sign in first                          -> {ok: true} or {ok: false, error}
//   status()                       -> {signedIn: bool}          signIn()  -> {signedIn: bool}
// Every call resolves (never rejects); "error" says why it did not work: "unavailable" = the library is not in the app. The library is used BY NAME (reflection) like RbAgePlugin, so a wrong class name can never break the Gradle build.
// Class names (package com.google.android.gms.games): PlayGamesSdk.initialize(Context); PlayGames.getGamesSignInClient / getAchievementsClient / getLeaderboardsClient(Activity); GamesSignInClient.isAuthenticated() / signIn()
// -> Task<AuthenticationResult> (isAuthenticated()); AchievementsClient.unlock(String), getAchievementsIntent() -> Task<Intent>; LeaderboardsClient.submitScore(String, long), getAllLeaderboardsIntent() -> Task<Intent>.
// The manifest needs <meta-data android:name="com.google.android.gms.games.APP_ID" android:value="@string/app_id"/> and res/values/games-ids.xml (the workflow adds both).
@CapacitorPlugin(name = "RbGames")
public class RbGamesPlugin extends Plugin {
    private static final String TAG = "RbGames";
    private static final String GAMES = "com.google.android.gms.games.";
    private static final String TASKS = "com.google.android.gms.tasks.";
    private static final int RC_UI = 9003;
    private final Handler main = new Handler(Looper.getMainLooper());
    private boolean inited;

    private interface Cb { void run(Object o) throws Exception; }

    private static Class<?> cls(String simple) throws ClassNotFoundException { return Class.forName(GAMES + simple); }

    private static Method find(Class<?> c, String name, int n) throws NoSuchMethodException {
        Method hit = null;
        for (Method m : c.getMethods()) {
            if (!m.getName().equals(name) || m.getParameterTypes().length != n) continue;
            if (hit == null || (Modifier.isPublic(m.getDeclaringClass().getModifiers()) && !Modifier.isPublic(hit.getDeclaringClass().getModifiers()))) hit = m;
        }
        if (hit == null) throw new NoSuchMethodException(c.getSimpleName() + "." + name);
        try { hit.setAccessible(true); } catch (Throwable t) { /* public anyway */ }
        return hit;
    }

    private static Object call(Object o, String name, Object... a) throws Exception { return find(o.getClass(), name, a.length).invoke(o, a); }

    private static Object callStatic(Class<?> c, String name, Object... a) throws Exception { return find(c, name, a.length).invoke(null, a); }

    private static Throwable root(Throwable t) {
        while (t instanceof InvocationTargetException && t.getCause() != null) t = t.getCause();
        return t;
    }

    private static String why(Throwable t) {
        t = root(t);
        String m = t.getClass().getSimpleName() + (t.getMessage() != null ? ": " + t.getMessage() : "");
        return m.length() > 160 ? m.substring(0, 160) : m;
    }

    // Task.addOnSuccessListener / addOnFailureListener without compiling against Play services (dynamic proxies)
    private void then(Object task, final Cb ok, final Cb bad) throws Exception {
        Class<?> taskC = Class.forName(TASKS + "Task"), sl = Class.forName(TASKS + "OnSuccessListener"), fl = Class.forName(TASKS + "OnFailureListener");
        ClassLoader loader = taskC.getClassLoader();
        Object s = Proxy.newProxyInstance(loader, new Class<?>[]{sl}, (proxy, m, args) -> {
            if (m.getDeclaringClass() == Object.class) return plain(proxy, m.getName(), args);
            try { ok.run(args == null || args.length == 0 ? null : args[0]); } catch (Throwable t) { bad.run(t); }
            return null;
        });
        Object f = Proxy.newProxyInstance(loader, new Class<?>[]{fl}, (proxy, m, args) -> {
            if (m.getDeclaringClass() == Object.class) return plain(proxy, m.getName(), args);
            try { bad.run(args == null || args.length == 0 ? null : args[0]); } catch (Throwable t) { /* nothing left to tell */ }
            return null;
        });
        taskC.getMethod("addOnSuccessListener", sl).invoke(task, s);
        taskC.getMethod("addOnFailureListener", fl).invoke(task, f);
    }

    private static Object plain(Object proxy, String name, Object[] args) {
        if (name.equals("hashCode")) return System.identityHashCode(proxy);
        if (name.equals("equals")) return args != null && args.length == 1 && proxy == args[0];
        return "RbGamesListener";
    }

    private static Throwable asThrowable(Object e, String dflt) { return e instanceof Throwable ? (Throwable) e : new RuntimeException(dflt); }

    private static void done(PluginCall c, boolean ok, String err, Integer n) {
        JSObject o = new JSObject();
        o.put("ok", ok);
        if (n != null) o.put("n", n.intValue());
        if (err != null) o.put("error", err);
        c.resolve(o);
    }

    private static boolean missing(Throwable t) { return root(t) instanceof ClassNotFoundException || root(t) instanceof NoClassDefFoundError; }

    // PlayGamesSdk.initialize(context) must run once before any other call (Google: in Application.onCreate; a plugin's load() runs when the Capacitor bridge starts, which is as early)
    private void init() {
        if (inited) return;
        try {
            callStatic(cls("PlayGamesSdk"), "initialize", getContext());
            inited = true;
        } catch (Throwable t) {
            Log.w(TAG, "init: " + why(t));
        }
    }

    @Override
    public void load() { init(); }

    private Object client(String getter) throws Exception {
        init();
        Activity act = getActivity();
        if (act == null) throw new IllegalStateException("no activity");
        return callStatic(cls("PlayGames"), getter, act);
    }

    @PluginMethod
    public void unlock(final PluginCall call) {
        final String ids = call.getString("ids");
        main.post(new Runnable() {
            @Override public void run() {
                int n = 0;
                try {
                    Object ac = client("getAchievementsClient");
                    if (ids != null) for (String id : ids.split(",")) {
                        id = id.trim();
                        if (id.length() == 0) continue;
                        try { call(ac, "unlock", id); n++; } catch (Throwable t) { Log.w(TAG, "unlock " + id + ": " + why(t)); }
                    }
                    done(call, true, null, n);
                } catch (Throwable t) {
                    done(call, false, missing(t) ? "unavailable" : why(t), n);
                }
            }
        });
    }

    @PluginMethod
    public void submit(final PluginCall call) {
        final String id = call.getString("id");
        final Double sc = call.getDouble("score");
        main.post(new Runnable() {
            @Override public void run() {
                try {
                    if (id == null || sc == null || sc.doubleValue() < 0) throw new IllegalArgumentException("id / score");
                    call(client("getLeaderboardsClient"), "submitScore", id, Long.valueOf(sc.longValue()));
                    done(call, true, null, 1);
                } catch (Throwable t) {
                    done(call, false, missing(t) ? "unavailable" : why(t), 0);
                }
            }
        });
    }

    private void signedIn(final Object signIn, final boolean ask, final PluginCall call, final Cb yes) {
        try {
            then(call(signIn, ask ? "signIn" : "isAuthenticated"), new Cb() {
                @Override public void run(Object r) throws Exception {
                    boolean ok = r != null && Boolean.TRUE.equals(call(r, "isAuthenticated"));
                    yes.run(ok ? Boolean.TRUE : Boolean.FALSE);
                }
            }, new Cb() {
                @Override public void run(Object e) throws Exception { yes.run(Boolean.FALSE); }
            });
        } catch (Throwable t) {
            try { yes.run(Boolean.FALSE); } catch (Throwable ignore) { /* the call is answered below */ }
        }
    }

    private void signedInCall(final boolean ask, final PluginCall call) {
        main.post(new Runnable() {
            @Override public void run() {
                try {
                    signedIn(client("getGamesSignInClient"), ask, call, new Cb() {
                        @Override public void run(Object ok) {
                            JSObject o = new JSObject();
                            o.put("signedIn", Boolean.TRUE.equals(ok));
                            call.resolve(o);
                        }
                    });
                } catch (Throwable t) {
                    JSObject o = new JSObject();
                    o.put("signedIn", false);
                    o.put("error", missing(t) ? "unavailable" : why(t));
                    call.resolve(o);
                }
            }
        });
    }

    @PluginMethod
    public void status(final PluginCall call) { signedInCall(false, call); }

    @PluginMethod
    public void signIn(final PluginCall call) { signedInCall(true, call); }

    // Google's own window: achievements or all leaderboards. Not signed in -> Play's sign-in sheet first, then the window
    @PluginMethod
    public void show(final PluginCall call) {
        final boolean lb = "lb".equals(call.getString("what"));
        main.post(new Runnable() {
            @Override public void run() {
                try {
                    final Object signIn = client("getGamesSignInClient");
                    signedIn(signIn, false, call, new Cb() {
                        @Override public void run(Object already) throws Exception {
                            if (Boolean.TRUE.equals(already)) { open(call, lb); return; }
                            signedIn(signIn, true, call, new Cb() {
                                @Override public void run(Object ok) throws Exception {
                                    if (Boolean.TRUE.equals(ok)) open(call, lb); else done(call, false, "not_signed_in", null);
                                }
                            });
                        }
                    });
                } catch (Throwable t) {
                    done(call, false, missing(t) ? "unavailable" : why(t), null);
                }
            }
        });
    }

    private void open(final PluginCall call, boolean lb) {
        try {
            Object c = lb ? client("getLeaderboardsClient") : client("getAchievementsClient");
            then(call(c, lb ? "getAllLeaderboardsIntent" : "getAchievementsIntent"), new Cb() {
                @Override public void run(Object intent) throws Exception {
                    getActivity().startActivityForResult((Intent) intent, RC_UI);
                    done(call, true, null, null);
                }
            }, new Cb() {
                @Override public void run(Object e) { done(call, false, why(asThrowable(e, "intent failed")), null); }
            });
        } catch (Throwable t) {
            done(call, false, missing(t) ? "unavailable" : why(t), null);
        }
    }
}
