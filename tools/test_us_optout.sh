#!/usr/bin/env bash
# A US player's "do not sell or share my data" reaches Unity Ads:  bash tools/test_us_optout.sh   (a few seconds, needs only a JDK)
# Google's form leaves the answer on the phone as IAB's GPP string; Google's library obeys it by itself, Unity's does not read it (nothing in its library names IABGPP), so android/native/RbAdsPlugin.java reads it
# (usOptOut) and calls UnityAds.setUserOptOut. This runs the REAL code (the part between the <US_OPT_OUT> marks) on strings made by IAB's own library (@iabgpp/cmpapi 3.2.0): every US law it knows x every answer, and on
# broken ones. NOT proven here: which law's part Google's form really writes (that needs a US phone); every one of them is read.
set -eo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; J="$ROOT/android/native/RbAdsPlugin.java"
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT
{ echo 'public class T {'; sed -n '/<US_OPT_OUT>/,/<\/US_OPT_OUT>/p' "$J"; cat <<'JAVA'
  public static void main(String[] a) throws Exception {
    int ok = 0, bad = 0;
    for (String l : java.nio.file.Files.readAllLines(java.nio.file.Paths.get(a[0]))) {
      String[] c = l.split("\\|", -1); String got = String.valueOf(usOptOut(c[1], c[2])).toUpperCase();
      if (got.equals(c[0].toUpperCase())) ok++; else { bad++; System.out.println("FAIL: " + c[3] + ": " + got + ", wanted " + c[0] + "   " + c[1] + " " + c[2]); }
    }
    System.out.println("us opt-out: pass " + ok + ", fail " + bad); if (bad > 0 || ok < 70) System.exit(1);
  }
}
JAVA
} > "$W/T.java"
cat > "$W/cases" <<'CASES'
FALSE|DBABBg~BUoAAABA.QA||usca (8) none
TRUE|DBABBg~BUYAAABA.QA||usca (8) SaleOptOut
TRUE|DBABBg~BUkAAABA.QA||usca (8) SharingOptOut
FALSE|DBABJg~BFoAAEA.QA||usco (10) none
TRUE|DBABJg~BFYAAEA.QA||usco (10) SaleOptOut
TRUE|DBABJg~BFkAAEA.QA||usco (10) TargetedAdvertisingOptOut
FALSE|DBABVg~BFoAAAEA.QA||usct (12) none
TRUE|DBABVg~BFYAAAEA.QA||usct (12) SaleOptOut
TRUE|DBABVg~BFkAAAEA.QA||usct (12) TargetedAdvertisingOptOut
FALSE|DBABUw~BFoAAAABAA.QA||usde (17) none
TRUE|DBABUw~BFYAAAABAA.QA||usde (17) SaleOptOut
TRUE|DBABUw~BFkAAAABAA.QA||usde (17) TargetedAdvertisingOptOut
FALSE|DBABAw~BFoAAABA||usfl (13) none
TRUE|DBABAw~BFYAAABA||usfl (13) SaleOptOut
TRUE|DBABAw~BFkAAABA||usfl (13) TargetedAdvertisingOptOut
FALSE|DBABCw~BFKAAAQA.QA||usia (18) none
TRUE|DBABCw~BFGAAAQA.QA||usia (18) SaleOptOut
TRUE|DBABCw~BFJAAAQA.QA||usia (18) TargetedAdvertisingOptOut
FALSE|DBABUYA~BQWg.AAA||usin (25) none
TRUE|DBABUYA~BQVg.AAA||usin (25) SaleOptOut
TRUE|DBABUYA~BQWQ.AAA||usin (25) TargetedAdvertisingOptOut
FALSE|DBABCYA~BQWg.AAA||usky (26) none
TRUE|DBABCYA~BQVg.AAA||usky (26) SaleOptOut
TRUE|DBABCYA~BQWQ.AAA||usky (26) TargetedAdvertisingOptOut
FALSE|DBABEYA~BQWg.QA||usmd (24) none
TRUE|DBABEYA~BQVg.QA||usmd (24) SaleOptOut
TRUE|DBABEYA~BQWQ.QA||usmd (24) TargetedAdvertisingOptOut
FALSE|DBABIYA~BFoAAAQA.QA||usmn (23) none
TRUE|DBABIYA~BFYAAAQA.QA||usmn (23) SaleOptOut
TRUE|DBABIYA~BFkAAAQA.QA||usmn (23) TargetedAdvertisingOptOut
FALSE|DBABQw~BFoAAABA.QA||usmt (14) none
TRUE|DBABQw~BFYAAABA.QA||usmt (14) SaleOptOut
TRUE|DBABQw~BFkAAABA.QA||usmt (14) TargetedAdvertisingOptOut
FALSE|DBABLA~CFQqAAAAAABA.QA||usnat (7) none
TRUE|DBABLA~CFQaAAAAAABA.QA||usnat (7) SaleOptOut
TRUE|DBABLA~CFQmAAAAAABA.QA||usnat (7) SharingOptOut
TRUE|DBABLA~CFQpAAAAAABA.QA||usnat (7) TargetedAdvertisingOptOut
FALSE|DBABSw~BFoAAAQA.QA||usne (19) none
TRUE|DBABSw~BFYAAAQA.QA||usne (19) SaleOptOut
TRUE|DBABSw~BFkAAAQA.QA||usne (19) TargetedAdvertisingOptOut
FALSE|DBABKw~BFoAAABA.QA||usnh (20) none
TRUE|DBABKw~BFYAAABA.QA||usnh (20) SaleOptOut
TRUE|DBABKw~BFkAAABA.QA||usnh (20) TargetedAdvertisingOptOut
FALSE|DBABAYA~BFoAAAAAQA.QA||usnj (21) none
TRUE|DBABAYA~BFYAAAAAQA.QA||usnj (21) SaleOptOut
TRUE|DBABAYA~BFkAAAAAQA.QA||usnj (21) TargetedAdvertisingOptOut
FALSE|DBABIw~BFoAAAABAA.QA||usor (15) none
TRUE|DBABIw~BFYAAAABAA.QA||usor (15) SaleOptOut
TRUE|DBABIw~BFkAAAABAA.QA||usor (15) TargetedAdvertisingOptOut
FALSE|DBABSYA~BQWg.AAA||usri (27) none
TRUE|DBABSYA~BQVg.AAA||usri (27) SaleOptOut
TRUE|DBABSYA~BQWQ.AAA||usri (27) TargetedAdvertisingOptOut
FALSE|DBABQYA~BFoAAAQA.QA||ustn (22) none
TRUE|DBABQYA~BFYAAAQA.QA||ustn (22) SaleOptOut
TRUE|DBABQYA~BFkAAAQA.QA||ustn (22) TargetedAdvertisingOptOut
FALSE|DBABEw~BFoAAAQA.QA||ustx (16) none
TRUE|DBABEw~BFYAAAQA.QA||ustx (16) SaleOptOut
TRUE|DBABEw~BFkAAAQA.QA||ustx (16) TargetedAdvertisingOptOut
FALSE|DBABFg~BFKAAAQA||usut (11) none
TRUE|DBABFg~BFGAAAQA||usut (11) SaleOptOut
TRUE|DBABFg~BFJAAAQA||usut (11) TargetedAdvertisingOptOut
FALSE|DBABRg~BFoAABA||usva (9) none
TRUE|DBABRg~BFYAABA||usva (9) SaleOptOut
TRUE|DBABRg~BFkAABA||usva (9) TargetedAdvertisingOptOut
TRUE|DBABTA~1YYN||uspv1 inside gpp
TRUE|DBABrYA~CEAgAAAAAABA.QA~BUoAAABA.QA~BEQAABA||three laws, one opted out (a range in the header)
null|DBAA||an empty string (no law)
TRUE||1YYN|the old US Privacy string: opted out
FALSE||1YNN|the old US Privacy string: not opted out
null||1---|the old US Privacy string: does not apply
null|||nothing on the phone (outside the US)
TRUE|DBABBg~BUoAAABA.QA|1YYN|two texts, one says opted out
TRUE|DBABLA~DEAgAAAAAABA.QA||a newer version of the all-states part: the careful side
TRUE|DBABLA~C||a part cut short
TRUE|DBABLA||the part is missing
TRUE|%%%||not a GPP string at all
CASES
cd "$W"; javac -nowarn T.java 2>&1 | grep -v "^Picked up" || true
java -cp . T cases 2>&1 | grep -v "^Picked up"
# the choice is told before the ads start, and again when the player changes it in Settings
python3 -I - "$J" <<'PY'
import sys
s = open(sys.argv[1], encoding="utf8").read()
def need(c, m):
    if not c: print("FAIL:", m); sys.exit(1)
g = s[s.index("private void go("):]; need(0 < g.find("usChoice();") < g.index("MobileAds.initialize("), "told before MobileAds.initialize")
p = s[s.index("public void privacy("):]; need(0 < p.find("usChoice();") < p.index("private "), "told after the form in Settings is closed")
need(s.count("UnityAds.setUserOptOut(usOptOut(") == 1, "UnityAds.setUserOptOut"); print("told before the ads start and after a change: ok")
PY
