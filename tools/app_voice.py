#!/usr/bin/env python3
"""Mute / block / report in the voice chat of the Android app (tools/build_android.sh calls apply() on the built page; tools/build_ios.sh does not).
The app had these for the world chat only; the voice of a match had just the switch "hear the others" (Jan 1: Google Play asks an app whose players talk to each other to let them block and report).
The window, the texts in 16 languages and the server part are the Y8 package's (tools/y8_voice.py, server.js "VOICE SAFETY"). Y8's question "Are you 16 or older?" is Y8's own demand and is NOT asked here.
The website's page does not change. Every replacement checks how many times its text is in the page, as in y8_page.py."""
import y8_voice

# the app's own small part: the row in Settings, the Back key of the phone (window.__rbBack) and what the Y8 code expects from the rest of the Y8 package
APP_JS = r'''var y8Held = false;   // (the Y8 package's pause screen, which the app does not have: the window's Escape key looks at it)
function appVoiceRow() {   // Settings: the same window after a match (the players talked with in the last hours, the block list)
  const at = $("setKey") && $("setKey").closest(".setrow");
  if (!at || $("setVoice")) return;
  const d = document.createElement("div"); d.className = "setrow"; d.id = "setVoice";
  d.innerHTML = `<b>${esc(y8vT("ttl"))}</b><button class="btn blue" style="padding:6px 14px">${esc(y8vT("mute"))} · ${esc(y8vT("block"))} · ${esc(y8vT("rep"))}</button>`;
  d.querySelector("button").onclick = () => { try { Snd.click(); } catch (e) {} y8vOpen(); };
  at.parentNode.insertBefore(d, at);
}
'''
NO_AGE = "function y8vAge() {"   # in the app the answer is always "yes": nothing is asked


def apply(html):
    def sub(old, new, n=1):
        nonlocal html
        have = html.count(old)
        if have != n: raise SystemExit(f"tools/app_voice.py: {have} (not {n}) times in the page, the voice change does not fit any more: {old[:110]!r}")
        html = html.replace(old, new)

    sub("audioEl.muted = MicHub.spkOff();", "audioEl.muted = MicHub.spkOff() || !!window.__B8_MUTE;", 2)   # (y8_voice.apply looks for this form; __B8_MUTE is never set in the app)
    y8_voice.apply(sub)
    js = y8_voice.script()
    if js.count(NO_AGE) != 1: raise SystemExit("tools/app_voice.py: y8vAge() moved in tools/y8_voice.py")
    js = js.replace(NO_AGE, NO_AGE + ' return "yes";')
    sub("$(\"setRecover\").onclick = recoverAccount;\n}", "$(\"setRecover\").onclick = recoverAccount;\nappVoiceRow();\n}")
    sub("const backStep = () => {\n", "const backStep = () => {\nif (Y8V.view) { y8vDo(\"x\"); return \"stay\"; }   // the voice chat's window is on top of everything: Back closes it first\n")
    sub("function y8LoadCloud() {", js + APP_JS + "function y8LoadCloud() {")
    if html.count("</head>") < 1: raise SystemExit("tools/app_voice.py: no </head>")
    return html.replace("</head>", y8_voice.CSS + "</head>", 1)
