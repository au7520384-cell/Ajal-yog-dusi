// The "copy" keys (a room's code, my ID, an invite link): the word "Copied!" is shown only when the text is really in the clipboard.
// Y8 and Playgama show the game inside their own page, where the browser may refuse navigator.clipboard: then the old way (execCommand) is tried, and when that fails too the text itself is shown.
// NODE_PATH=/opt/node-tools/node_modules node tools/test_copy.js   (own server, headless Chromium, about 30 s)
const { chromium } = require("playwright"), { spawn } = require("child_process"), fs = require("fs"), os = require("os"), path = require("path"), ROOT = path.join(__dirname, ".."), PORT = 9391;
const sleep = ms => new Promise(r => setTimeout(r, ms)); let pass = 0, fail = 0;
const ok = (c, name, more) => { if (c) { pass++; console.log("  ok  " + name); } else { fail++; console.log("FAIL  " + name + (more === undefined ? "" : "  -> " + JSON.stringify(more).slice(0, 400))); } };
(async () => {
  const srv = spawn("node", [path.join(ROOT, "server/server.js")], { env: { ...process.env, PORT: String(PORT), DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), "b8copy-")) }, stdio: "ignore" });
  const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: 844, height: 390 } }), p = await ctx.newPage(), errs = [];
  try {
    p.on("pageerror", e => errs.push(e.message.slice(0, 200)));
    await p.route(u => !/localhost/.test(String(u)), r => r.abort());
    await p.addInitScript(() => { localStorage.setItem("billiard8v2", JSON.stringify({ name: "Alex", tutDone: true, games: 60, genderAsked: true, gender: "m", lang: "en", coins: 90000 })); Object.defineProperty(navigator, "share", { value: undefined, configurable: true }); });
    for (let i = 0; i < 40; i++) { try { await fetch(`http://localhost:${PORT}/api/health`); break; } catch (e) { await sleep(250); } }
    await p.goto(`http://localhost:${PORT}/`, { waitUntil: "commit" });
    await p.waitForFunction(() => typeof profile !== "undefined" && document.getElementById("home") && !document.getElementById("boot") && typeof Net !== "undefined" && Net.acct && Net.acct.code, null, { timeout: 90000 }); await sleep(800);
    await p.evaluate(() => {
      const e = document.getElementById("loginSplash"); if (e) e.remove(); document.getElementById("modal").classList.remove("on");
      window.__t = []; window.toast = (i, t, x) => { __t.push([String(t), String(x || "")]); };
      window.__mode = ""; window.__got = ""; window.__old = 0;
      Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: t => __mode === "new" ? (__got = t, Promise.resolve()) : Promise.reject(new DOMException("Write permission denied.", "NotAllowedError")) } });
      document.execCommand = c => { __old++; if (c !== "copy" || __mode !== "old") return false; __got = document.activeElement.value; return true; };
    });
    const id = await p.evaluate(() => Net.acct.code);
    const run = async (mode, fn) => { await p.evaluate(m => { __mode = m; __got = ""; __t.length = 0; }, mode); await p.evaluate(fn); await sleep(250); return p.evaluate(() => ({ got: __got, t: __t.slice() })); };
    const said = r => r.t.some(x => /copied/i.test(x.join(" ")));
    await p.evaluate(() => { go("profileScr"); }); await sleep(500);
    const L = [["the daily shot's Share", () => { shareDailyShot(12, 3); }, ""], ["copyText itself", () => { copyText("abc").then(x => toast("", x ? "Copied!" : "abc")); }, "abc"]];
    if (await p.evaluate(() => !!document.getElementById("pCopy"))) L.push(["my ID in the profile", () => { document.getElementById("pCopy").click(); }, id]); else ok(false, "the profile has its copy key");
    await p.evaluate(() => { document.getElementById("modal").classList.remove("on"); go("friendsScr"); }); await sleep(900);
    if (await p.evaluate(() => !!document.getElementById("copyCode"))) L.push(["my ID on the friends' page", () => { document.getElementById("copyCode").onclick(); }, id]); else ok(false, "the friends' page has its copy key");
    for (const [name, fn, want] of L) {
      if (name === "my ID in the profile") await p.evaluate(() => { document.getElementById("modal").classList.remove("on"); go("profileScr"); });
      if (name === "my ID on the friends' page") { await p.evaluate(() => { document.getElementById("modal").classList.remove("on"); go("friendsScr"); }); await sleep(700); }
      let r = await run("new", fn); ok(said(r) && r.got && r.got.includes(want), name + ": copied and said so", r);
      r = await run("old", fn); ok(said(r) && r.got && r.got.includes(want), name + ": the browser refuses (inside Y8 / Playgama), the old way copies it", r);
      r = await run("none", fn); ok(!said(r) && r.t.length === 1 && r.t[0].join("").length > 2 && r.t[0].join(" ").includes(want), name + ": nothing works: it does not say 'Copied!', it shows the text", r);
    }
    ok(await p.evaluate(async () => { const n = [...document.querySelectorAll("script")].map(s => s.textContent).join("\n"); return !/navigator\.clipboard\.writeText\([^)]*\); toast\(/.test(n); }), "no key says 'copied' without waiting for the clipboard");
    ok(!errs.length, "no page errors (a refused clipboard used to be one)", errs);
  } catch (e) { ok(false, "the test ran", String(e.stack || e).slice(0, 600)); }
  console.log(`pass ${pass}, fail ${fail}`); await b.close(); srv.kill(); process.exit(fail ? 1 : 0);
})();
