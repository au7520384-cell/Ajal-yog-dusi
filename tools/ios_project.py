#!/usr/bin/env python3
"""Turns Capacitor's fresh Xcode project into ours:   python3 tools/ios_project.py [version] [build number]   (after "npx cap add ios --packagemanager SPM" in ios/; the workflow .github/workflows/ios.yml runs it)
  - our icon and launch picture (ios/res, tools/make_ios_icons.py) over Capacitor's default ones; it stops if a default one is left or the name is not "Royal Billiard 8" (CLAUDE.md, section 5)
  - landscape only, full screen, no status bar; the royalbilliard8:// address (the way back from the sign-in browser)
  - the sentences iOS shows when the game asks for the microphone (voice chat) or the camera / photos (your own avatar): without them iOS closes the app at that moment
  - IOS_TEST=1: http://localhost is allowed (the simulator test's own server). Never in a build that ships."""
import glob, hashlib, os, plistlib, re, shutil, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = os.environ.get("IOS_APP_DIR") or os.path.join(ROOT, "ios", "ios", "App"); RES = os.path.join(ROOT, "ios", "res"); NAME = "Royal Billiard 8"; ID = "com.royalbilliard8.app"
sha = lambda p: hashlib.sha1(open(p, "rb").read()).hexdigest()


def main(ver="1.0.0", build="1"):
    assert re.fullmatch(r"\d+(\.\d+){1,2}", ver) and re.fullmatch(r"\d+", build), (ver, build)
    ast = os.path.join(APP, "App", "Assets.xcassets"); old = {}
    for d, src in (("AppIcon.appiconset", "AppIcon-1024.png"), ("Splash.imageset", "splash.png")):
        fs = glob.glob(os.path.join(ast, d, "*.png")); assert fs, d
        for f in fs: old[f] = sha(f); shutil.copyfile(os.path.join(RES, src), f)
    for f, h in old.items(): assert sha(f) != h or "--again" in sys.argv, "Capacitor's own picture is still there: " + f
    p = os.path.join(APP, "App", "Info.plist"); d = plistlib.load(open(p, "rb"))
    assert d["CFBundleDisplayName"] == NAME, d["CFBundleDisplayName"]
    land = ["UIInterfaceOrientationLandscapeRight", "UIInterfaceOrientationLandscapeLeft"]
    d.update({"UISupportedInterfaceOrientations": land, "UISupportedInterfaceOrientations~ipad": land, "UIRequiresFullScreen": True, "UIStatusBarHidden": True, "UIRequiredDeviceCapabilities": ["arm64"],
              "ITSAppUsesNonExemptEncryption": False,   # (only the phone's own HTTPS)
              "CFBundleURLTypes": [{"CFBundleURLName": ID, "CFBundleURLSchemes": ["royalbilliard8"]}],
              "NSMicrophoneUsageDescription": "The microphone is used only for voice chat with the players of your match, when you switch it on.",
              "NSCameraUsageDescription": "The camera is used only when you take a photo for your own profile picture.",
              "NSPhotoLibraryUsageDescription": "Your photos are used only when you choose a picture for your own profile."})
    if os.environ.get("IOS_TEST"): d["NSAppTransportSecurity"] = {"NSAllowsLocalNetworking": True}
    plistlib.dump(d, open(p, "wb"))
    q = os.path.join(APP, "App.xcodeproj", "project.pbxproj"); s = open(q, encoding="utf-8").read()
    assert s.count("PRODUCT_BUNDLE_IDENTIFIER = %s;" % ID) == 2, "bundle id"
    s, a = re.subn(r"MARKETING_VERSION = [^;]+;", "MARKETING_VERSION = %s;" % ver, s); s, b = re.subn(r"CURRENT_PROJECT_VERSION = [^;]+;", "CURRENT_PROJECT_VERSION = %s;" % build, s); assert a == b == 2, (a, b)
    open(q, "w", encoding="utf-8").write(s); print("the Xcode project is ours:", NAME, ID, ver, "(%s)" % build, "SIMULATOR TEST" if os.environ.get("IOS_TEST") else "")


if __name__ == "__main__":
    main(*[a for a in sys.argv[1:] if a != "--again"][:2])
