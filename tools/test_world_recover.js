#!/usr/bin/env node
// The world chat's first poll fails (a slow phone, a portal's iframe, the server's "slow down"): the log says "Can't reach the server". The NEXT good poll must put the room back (Dec 5: before, the text stayed
// until a new line was written, even though the lobby list beside it was alive - and on a young portal the room is often empty).
//   node tools/test_world_recover.js   (B8_ROOT=<repo copy>; TEST_PORT=<port>)
// Real server + real Chromium: the first GET /api/world is aborted (network failure), the second one answers 429 "slow down", then the server answers.
const { chromium } = require("playwright"), { spawn } = require("child_process"), path = require("path"), fs = require("fs"), os = require("os");
const sleep = ms => new Promise(r => setTimeout(r, ms)), ROOT = process.env.B8_ROOT || path.resolve(__dirname, "..");
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL:", m, x !== undefined ? JSON.stringify(x).slice(0, 600) : ""); } };
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "b8wr-")), P = +process.env.TEST_PORT || 8739, base = `http://localhost:${P}`, errs = [];
  const srv = spawn("node", [path.join(ROOT, "server", "server.js")], { env: { ...process.env, PORT: String(P), DATA_DIR: tmp }, stdio: "ignore" });
  const until = async (fn, to = 14000, step = 250) => { const t0 = Date.now(); while (Date.now() - t0 < to) { if (await fn()) return true; await sleep(step); } return false; };
  await until(() => fetch(base + "/api/health").then(r => r.ok).catch(() => false), 60000, 300);
  const b = await chromium.launch();
  try {
    const ctx = await b.newContext({ viewport: { width: 915, height: 412 }, hasTouch: true, isMobile: true, locale: "en-US" }), p = await ctx.newPage();
    p.on("pageerror", e => errs.push(e.message.slice(0, 200)));
    await p.addInitScript(() => { localStorage.setItem("b8_hd", "off"); localStorage.setItem("b8_assets", "x"); if (!localStorage.getItem("billiard8v2")) localStorage.setItem("billiard8v2", JSON.stringify({ name: "Aziz", tutDone: true, games: 60, lang: "en", genderAsked: true, gender: "m", coins: 50000 })); });
    await p.goto(base + "/", { waitUntil: "commit" });
    await p.waitForFunction(() => typeof profile !== "undefined" && document.getElementById("home") && !document.getElementById("boot"), null, { timeout: 120000 }); await sleep(800);
    const g = await p.$("#lsGuest"); if (g) await g.click().catch(() => {}); await sleep(500);
    await p.evaluate(() => { document.getElementById("modal").classList.remove("on"); try { checkAch(); } catch (e) {} }); await sleep(700);
    await p.evaluate(() => Net.ensure()); await sleep(500);
    let calls = 0, mode = "abort";   // abort = the network fails, slow = HTTP 429, pass = the server answers
    await p.route(/\/api\/world(\?|$)/, r => { if (r.request().method() !== "GET") return r.continue(); calls++; if (mode === "abort") return r.abort("failed"); if (mode === "slow") return r.fulfill({ status: 429, contentType: "application/json", body: JSON.stringify({ error: "slow" }) }); return r.continue(); });
    const log = () => p.evaluate(() => document.getElementById("wChatLog").textContent), lobT = () => p.evaluate(() => document.getElementById("wLobList").textContent);
    await p.evaluate(() => WorldChat.open());
    ok(await until(async () => /Can't reach the server/.test(await log()), 6000), "the first poll fails: the log says the server cannot be reached", await log());
    mode = "slow"; const n1 = calls;
    ok(await until(async () => calls > n1, 8000), "the window keeps asking (a second poll went out)", calls);
    ok(/Can't reach the server/.test(await log()), "a poll answered with 429 does not clear the text", await log());
    mode = "pass";
    ok(await until(async () => /No messages yet/.test(await log()), 9000), "the next good poll puts the room back: the empty room says 'No messages yet' (no new line was needed)", await log());
    ok(!/Can't reach the server/.test(await log()), "the error text is gone", await log());
    ok(/No open lobbies yet/.test(await lobT()), "the lobby list beside it is alive", await lobT());
    // and it still works the usual way: a line written now shows up, the log is not redrawn needlessly
    await p.evaluate(() => { const i = document.getElementById("wChatIn"); i.value = "salom"; document.getElementById("wChatGo").click(); });
    ok(await until(async () => /salom/.test(await log()), 6000), "a line written afterwards shows up", await log());
    ok(errs.length === 0, "no page errors", errs);
  } catch (e) { fail++; console.log("EXCEPTION:", e.message); }
  await b.close(); try { srv.kill(); } catch (e) {}
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
