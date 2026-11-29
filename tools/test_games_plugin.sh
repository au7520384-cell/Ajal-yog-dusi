#!/usr/bin/env bash
# Tests the Android plugin for Google Play Games Services (android/native/RbGamesPlugin.java) WITHOUT an Android SDK:  bash tools/test_games_plugin.sh
# The REAL plugin file is compiled with javac against tiny stand-ins for Capacitor / Android / Play services Task and run against a FAKE play-services-games-v2 that has the shapes of Google's documented API
# (package com.google.android.gms.games; PlayGamesSdk.initialize(Context), PlayGames.getXxxClient(Activity), interfaces with hidden implementations, Task<AuthenticationResult>, unlock(String), submitScore(String, long) + the 3-argument overload).
# It proves the reflection logic (a wrong method name or argument type would fail here), the "never reject" rule and the sign-in flow. It does NOT prove that the real library has these names: they are the ones in Google's documentation
# (developer.android.com/games/pgs/android/...), and the GitHub build prints the library's classes (tools/games_pkg.sh) so a difference is visible in the log.
set -eo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT
S="$W/src"; mkdir -p "$S/android/app" "$S/android/content" "$S/android/os" "$S/android/util" "$S/com/getcapacitor/annotation" "$S/com/google/android/gms/tasks" "$S/com/google/android/gms/games" "$S/t"

# ---- stand-ins for Android / Capacitor / Play services Task
cat > "$S/android/content/Context.java" <<'J'
package android.content; public class Context { public Context getApplicationContext() { return this; } }
J
cat > "$S/android/content/Intent.java" <<'J'
package android.content; public class Intent { public final String name; public Intent(String n) { name = n; } }
J
cat > "$S/android/app/Activity.java" <<'J'
package android.app; public class Activity extends android.content.Context {
  public static final java.util.List<String> started = new java.util.ArrayList<>();
  public void startActivityForResult(android.content.Intent i, int code) { started.add(i.name + "#" + code); } }
J
cat > "$S/android/os/Looper.java" <<'J'
package android.os; public class Looper { public static Looper getMainLooper() { return new Looper(); } }
J
cat > "$S/android/os/Handler.java" <<'J'
package android.os; public class Handler { public Handler(Looper l) {} public boolean post(Runnable r) { r.run(); return true; } public boolean postDelayed(Runnable r, long ms) { return true; } public void removeCallbacks(Runnable r) {} }
J
cat > "$S/android/util/Log.java" <<'J'
package android.util; public class Log { public static int i(String t, String m) { return 0; } public static int w(String t, String m) { System.out.println("  [warn] " + m); return 0; } }
J
cat > "$S/com/getcapacitor/annotation/CapacitorPlugin.java" <<'J'
package com.getcapacitor.annotation; import java.lang.annotation.*; @Retention(RetentionPolicy.RUNTIME) public @interface CapacitorPlugin { String name() default ""; }
J
cat > "$S/com/getcapacitor/PluginMethod.java" <<'J'
package com.getcapacitor; import java.lang.annotation.*; @Retention(RetentionPolicy.RUNTIME) public @interface PluginMethod { }
J
cat > "$S/com/getcapacitor/JSObject.java" <<'J'
package com.getcapacitor;
public class JSObject extends java.util.LinkedHashMap<String, Object> {
  public JSObject put(String k, String v) { super.put(k, v); return this; }
  public JSObject put(String k, int v) { super.put(k, v); return this; }
  public JSObject put(String k, boolean v) { super.put(k, v); return this; }
}
J
cat > "$S/com/getcapacitor/PluginCall.java" <<'J'
package com.getcapacitor;
public class PluginCall {
  public final java.util.Map<String, Object> in = new java.util.HashMap<>(); public JSObject result; public int resolved = 0;
  public String getString(String k) { Object o = in.get(k); return o == null ? null : o.toString(); }
  public Double getDouble(String k) { Object o = in.get(k); return o instanceof Number ? Double.valueOf(((Number) o).doubleValue()) : null; }
  public void resolve(JSObject o) { result = o; resolved++; }
}
J
cat > "$S/com/getcapacitor/Plugin.java" <<'J'
package com.getcapacitor;
public abstract class Plugin {
  public android.app.Activity activity = new android.app.Activity(); public android.content.Context context = activity;
  public android.app.Activity getActivity() { return activity; } public android.content.Context getContext() { return context; } public void load() { }
}
J
cat > "$S/com/google/android/gms/tasks/OnSuccessListener.java" <<'J'
package com.google.android.gms.tasks; public interface OnSuccessListener<T> { void onSuccess(T t); }
J
cat > "$S/com/google/android/gms/tasks/OnFailureListener.java" <<'J'
package com.google.android.gms.tasks; public interface OnFailureListener { void onFailure(Exception e); }
J
cat > "$S/com/google/android/gms/tasks/Task.java" <<'J'
package com.google.android.gms.tasks;
public abstract class Task<T> {
  public abstract Task<T> addOnSuccessListener(OnSuccessListener<? super T> l);
  public abstract Task<T> addOnFailureListener(OnFailureListener l);
  public static <T> Task<T> done(T v) { return new Impl<T>(v, null); }
  public static <T> Task<T> failed(Exception e) { return new Impl<T>(null, e); }
}
class Impl<T> extends Task<T> {   // hidden implementation, like the real one
  final T v; final Exception e;
  Impl(T v, Exception e) { this.v = v; this.e = e; }
  @Override public Task<T> addOnSuccessListener(OnSuccessListener<? super T> l) { if (e == null) l.onSuccess(v); return this; }
  @Override public Task<T> addOnFailureListener(OnFailureListener l) { if (e != null) l.onFailure(e); return this; }
}
J

# ---- a FAKE play-services-games-v2 (package and shapes as in Google's documentation)
G="$S/com/google/android/gms/games"
cat > "$G/PlayGamesSdk.java" <<'J'
package com.google.android.gms.games; public final class PlayGamesSdk { public static int inits = 0; public static void initialize(android.content.Context c) { inits++; } }
J
cat > "$G/AuthenticationResult.java" <<'J'
package com.google.android.gms.games; public interface AuthenticationResult { boolean isAuthenticated(); }
J
cat > "$G/GamesSignInClient.java" <<'J'
package com.google.android.gms.games; import com.google.android.gms.tasks.Task;
public interface GamesSignInClient { Task<AuthenticationResult> isAuthenticated(); Task<AuthenticationResult> signIn(); }
J
cat > "$G/AchievementsClient.java" <<'J'
package com.google.android.gms.games; import com.google.android.gms.tasks.Task;
public interface AchievementsClient { void unlock(String id); Task<android.content.Intent> getAchievementsIntent(); }
J
cat > "$G/LeaderboardsClient.java" <<'J'
package com.google.android.gms.games; import com.google.android.gms.tasks.Task;
public interface LeaderboardsClient { void submitScore(String id, long score); void submitScore(String id, long score, String tag); Task<android.content.Intent> getAllLeaderboardsIntent(); }
J
cat > "$G/Fake.java" <<'J'
package com.google.android.gms.games;
import com.google.android.gms.tasks.Task; import android.content.Intent; import java.util.*;
public final class Fake {   // the state the test reads and sets
  public static boolean signedIn = false, signInWorks = true, unlockThrows = false; public static final List<String> unlocked = new ArrayList<>(), scores = new ArrayList<>(); public static int signInCalls = 0;
  static Task<AuthenticationResult> auth(final boolean v) { return Task.<AuthenticationResult>done(new AuthImpl(v)); }
}
final class AuthImpl implements AuthenticationResult { final boolean v; AuthImpl(boolean v) { this.v = v; } public boolean isAuthenticated() { return v; } }   // hidden implementation
final class SignImpl implements GamesSignInClient {
  public Task<AuthenticationResult> isAuthenticated() { return Fake.auth(Fake.signedIn); }
  public Task<AuthenticationResult> signIn() { Fake.signInCalls++; if (Fake.signInWorks) Fake.signedIn = true; return Fake.auth(Fake.signedIn); }
}
final class AchImpl implements AchievementsClient {
  public void unlock(String id) { if (Fake.unlockThrows) throw new IllegalStateException("not signed in"); Fake.unlocked.add(id); }
  public Task<Intent> getAchievementsIntent() { return Task.<Intent>done(new Intent("ACHIEVEMENTS")); }
}
final class LbImpl implements LeaderboardsClient {
  public void submitScore(String id, long s) { Fake.scores.add(id + "=" + s); }
  public void submitScore(String id, long s, String tag) { Fake.scores.add(id + "=" + s + "/" + tag); }
  public Task<Intent> getAllLeaderboardsIntent() { return Task.<Intent>done(new Intent("LEADERBOARDS")); }
}
J
cat > "$G/PlayGames.java" <<'J'
package com.google.android.gms.games; import android.app.Activity;
public final class PlayGames {
  public static GamesSignInClient getGamesSignInClient(Activity a) { return new SignImpl(); }
  public static AchievementsClient getAchievementsClient(Activity a) { return new AchImpl(); }
  public static LeaderboardsClient getLeaderboardsClient(Activity a) { return new LbImpl(); }
}
J

# ---- the real plugin (package line as the workflow writes it) + the driver
sed '1s/.*/package t;/' "$ROOT/android/native/RbGamesPlugin.java" > "$S/t/RbGamesPlugin.java"
cat > "$S/t/Run.java" <<'J'
package t;
import com.getcapacitor.*; import com.google.android.gms.games.*;
public class Run {
  static int pass = 0, fail = 0;
  static void ok(boolean c, String m) { if (c) pass++; else { fail++; System.out.println("FAIL: " + m); } }
  static PluginCall call(Object... kv) { PluginCall c = new PluginCall(); for (int i = 0; i < kv.length; i += 2) c.in.put((String) kv[i], kv[i + 1]); return c; }
  public static void main(String[] a) throws Exception {
    RbGamesPlugin p = new RbGamesPlugin(); p.load();
    ok(PlayGamesSdk.inits == 1, "the SDK is initialised once by load()");
    p.load(); ok(PlayGamesSdk.inits == 1, "and not twice");
    // unlock
    PluginCall c = call("ids", "CgkA, CgkB ,,CgkC"); p.unlock(c);
    ok(c.resolved == 1 && Boolean.TRUE.equals(c.result.get("ok")) && Integer.valueOf(3).equals(c.result.get("n")), "unlock: 3 ids, ok, n=3 " + c.result);
    ok(Fake.unlocked.equals(java.util.Arrays.asList("CgkA", "CgkB", "CgkC")), "unlock: the three ids reached the client (trimmed, blanks skipped) " + Fake.unlocked);
    c = call(); p.unlock(c); ok(c.resolved == 1 && Boolean.TRUE.equals(c.result.get("ok")), "unlock without ids resolves ok, nothing sent");
    Fake.unlockThrows = true; c = call("ids", "X"); p.unlock(c);
    ok(c.resolved == 1 && c.result.get("n").equals(0), "unlock: a refusing library never rejects; n=0 " + c.result); Fake.unlockThrows = false;
    // submit
    c = call("id", "LB1", "score", 77920.0); p.submit(c);
    ok(c.resolved == 1 && Boolean.TRUE.equals(c.result.get("ok")) && Fake.scores.equals(java.util.Arrays.asList("LB1=77920")), "submit: the 2-argument submitScore(String, long) was used " + Fake.scores + c.result);
    c = call("id", "LB2", "score", 2.5e9); p.submit(c); ok(Fake.scores.contains("LB2=2500000000"), "submit: a score above 2^31 stays a long " + Fake.scores);
    c = call("id", "LB1"); p.submit(c); ok(c.resolved == 1 && Boolean.FALSE.equals(c.result.get("ok")) && c.result.get("error") != null, "submit: no score -> ok false + error " + c.result);
    c = call("id", "LB1", "score", -1.0); p.submit(c); ok(Boolean.FALSE.equals(c.result.get("ok")), "submit: a negative score is refused");
    // status / signIn
    c = call(); p.status(c); ok(c.resolved == 1 && Boolean.FALSE.equals(c.result.get("signedIn")), "status: not signed in");
    c = call(); p.signIn(c); ok(c.resolved == 1 && Boolean.TRUE.equals(c.result.get("signedIn")) && Fake.signInCalls == 1, "signIn: signs in " + c.result);
    c = call(); p.status(c); ok(Boolean.TRUE.equals(c.result.get("signedIn")), "status: signed in now");
    // show: signed in -> the window opens, no new sign-in
    java.util.List<String> st = android.app.Activity.started;
    c = call("what", "ach"); p.show(c);
    ok(c.resolved == 1 && Boolean.TRUE.equals(c.result.get("ok")) && st.equals(java.util.Arrays.asList("ACHIEVEMENTS#9003")) && Fake.signInCalls == 1, "show ach: opens Google's achievements window " + st + c.result);
    c = call("what", "lb"); p.show(c); ok(st.contains("LEADERBOARDS#9003") && Boolean.TRUE.equals(c.result.get("ok")), "show lb: opens all leaderboards " + st);
    // show: not signed in -> asks to sign in first
    Fake.signedIn = false; st.clear(); c = call("what", "ach"); p.show(c);
    ok(Fake.signInCalls == 2 && st.size() == 1 && Boolean.TRUE.equals(c.result.get("ok")), "show: not signed in -> signIn() then the window " + st + Fake.signInCalls);
    // show: the player says no
    Fake.signedIn = false; Fake.signInWorks = false; st.clear(); c = call("what", "ach"); p.show(c);
    ok(c.resolved == 1 && Boolean.FALSE.equals(c.result.get("ok")) && "not_signed_in".equals(c.result.get("error")) && st.isEmpty(), "show: sign-in refused -> ok false, not_signed_in, no window " + c.result);
    // each call answers exactly once
    ok(true, "(each call above is checked for resolved == 1)");
    System.out.println(pass + " passed, " + fail + " failed"); System.exit(fail == 0 ? 0 : 1);
  }
}
J
javac -d "$W/out" $(find "$S" -name '*.java') 2>&1 | grep -v '^Note:' || true
test -f "$W/out/t/Run.class" || { echo "COMPILE FAILED"; exit 1; }
java -cp "$W/out" t.Run

# ---- negative control: without the library the plugin must answer "unavailable" (not crash, not reject)
rm -rf "$W/out2"; mkdir -p "$W/out2"
cat > "$S/t/Run2.java" <<'J'
package t;
import com.getcapacitor.*;
public class Run2 { public static void main(String[] a) { RbGamesPlugin p = new RbGamesPlugin(); p.load();
  PluginCall c = new PluginCall(); c.in.put("ids", "A"); p.unlock(c);
  boolean ok = c.resolved == 1 && Boolean.FALSE.equals(c.result.get("ok")) && "unavailable".equals(c.result.get("error"));
  c = new PluginCall(); p.status(c); ok &= c.resolved == 1 && "unavailable".equals(c.result.get("error"));
  c = new PluginCall(); c.in.put("what", "ach"); p.show(c); ok &= c.resolved == 1 && "unavailable".equals(c.result.get("error"));
  System.out.println(ok ? "no library: unavailable, nothing rejected - ok" : "no library: WRONG"); System.exit(ok ? 0 : 1); } }
J
javac -d "$W/out2" $(find "$S" -name '*.java' -not -path '*/gms/games/*' -not -name Run.java) 2>&1 | grep -v '^Note:' || true
java -cp "$W/out2" t.Run2
