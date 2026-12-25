#!/usr/bin/env python3
"""Runs the simulator build of the iPhone app and takes its pictures (on a Mac; .github/workflows/ios.yml):   python3 tools/ios_sim.py <App.app> <out dir>
Starts the repo's own server (port 8790, its own empty data folder), boots an iPhone simulator, installs and opens the app, follows the page's "RBTEST ..." lines (tools/ios_selftest.js), takes a picture after each
"RBTEST shot <name>". Writes console.txt (everything the app said), result.txt (the RBTEST lines), NN_<name>.png. Exit code 1: the game did not start, or the app was closed before the end."""
import glob, http.server, json, os, queue, re, shutil, subprocess, sys, tempfile, threading, time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); ID = "com.royalbilliard8.app"; LIMIT = 1700
sim = lambda *a, **k: subprocess.run(["xcrun", "simctl", *a], check=k.pop("check", True), text=True, capture_output=k.pop("cap", False), timeout=k.pop("timeout", 600), **k)


def pick(js):   # the newest iOS, an ordinary big iPhone if there is one
    best = None
    for rt, ds in js["devices"].items():
        m = re.search(r"SimRuntime\.iOS-(\d+)-(\d+)", rt)
        for d in ds if m else []:
            if d.get("isAvailable") and d["name"].startswith("iPhone"):
                k = (int(m[1]), int(m[2]), bool(re.fullmatch(r"iPhone \d+ Pro", d["name"])), d["name"])
                if not best or k > best[0]: best = (k, d["udid"])
    return best


def main(app, out):
    os.makedirs(out, exist_ok=True); tmp = tempfile.mkdtemp()
    srv = subprocess.Popen(["node", os.path.join(ROOT, "server", "server.js")], env={**os.environ, "PORT": "8790", "DATA_DIR": tmp}, stdout=open(os.path.join(out, "server.txt"), "w"), stderr=subprocess.STDOUT)
    (kk, dev) = pick(json.loads(sim("list", "devices", "available", "-j", cap=True).stdout)); print("simulator:", kk[3], "iOS %d.%d" % kk[:2], flush=True)
    t1 = time.time(); step = lambda w: print("%s: %.0f s" % (w, time.time() - t1), flush=True)   # (GitHub's Intel Mac: the first start of a simulator took 3 min 18 s, and a picture did not come in a minute)
    sim("boot", dev, check=False); step("boot asked"); sim("bootstatus", dev, "-b", timeout=1200, cap=True); step("booted"); sim("install", dev, app); step("installed")
    t0 = time.time(); pr = subprocess.Popen(["xcrun", "simctl", "launch", "--console-pty", "--terminate-running-process", dev, ID], stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    q = queue.Queue(); con = open(os.path.join(out, "console.txt"), "w", encoding="utf-8"); res = open(os.path.join(out, "result.txt"), "w", encoding="utf-8")
    def read():
        for b in pr.stdout: q.put(b.decode("utf-8", "replace").rstrip())
        q.put(None)
    threading.Thread(target=read, daemon=True).start(); n = 0; started = done = False
    def shot(name):   # a picture that does not come (a very slow Mac) must not end the test
        t = time.time()
        try: r = sim("io", dev, "screenshot", os.path.join(out, "%02d_%s.png" % (n, re.sub(r"\W", "_", name))), check=False, cap=True, timeout=100); why = "" if not r.returncode else (r.stderr or "").strip()[-200:]
        except subprocess.TimeoutExpired: why = "no picture in 100 s"
        print("  picture %s: %.0f s %s" % (name, time.time() - t, why), flush=True)
    class Done(http.server.BaseHTTPRequestHandler):   # the page asks how many of its pictures are done
        def do_GET(self): b = str(pics).encode(); self.send_response(200); self.send_header("Access-Control-Allow-Origin", "*"); self.send_header("Content-Length", str(len(b))); self.end_headers(); self.wfile.write(b)
        def log_message(self, *a): pass
    pics = 0; ack = http.server.ThreadingHTTPServer(("127.0.0.1", 8792), Done); threading.Thread(target=ack.serve_forever, daemon=True).start()
    first = time.time() + 20
    while time.time() - t0 < LIMIT and not done:
        try: ln = q.get(timeout=1)
        except queue.Empty: ln = ""
        if first and time.time() > first: shot("after_20s"); n += 1; first = 0   # (also when the page never speaks)
        if ln is None: print("the app's process ended"); break
        if not ln: continue
        con.write(ln + "\n"); con.flush(); m = re.search(r"RBTEST (\w+) (.*)", ln)
        if not m: continue
        print("%5.1f" % (time.time() - t0), m[1], m[2][:400], flush=True); res.write("%.1f %s %s\n" % (time.time() - t0, m[1], m[2])); res.flush()
        if m[1] == "start": started = '"ok":true' in m[2]
        if m[1] == "shot": time.sleep(1.5); shot(m[2].strip().strip('"')); n += 1; pics += 1
        if m[1] == "done": done = True
    if not done: shot("the_end")
    pr.terminate(); srv.terminate()
    for f in glob.glob(os.path.expanduser("~/Library/Logs/DiagnosticReports/App*")): shutil.copy(f, out)
    print("started:", started, "finished:", done); return 0 if started and done else 1


if __name__ == "__main__":
    sys.exit(main(os.path.abspath(sys.argv[1]), os.path.abspath(sys.argv[2])))
