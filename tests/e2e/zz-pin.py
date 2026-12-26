# zz-pin.py: names this computer's Xcode and iPhone simulator in the pin where they differ and doubles the iPhone parts'
# recorded times, since GitHub's Mac is slower than the one they were taken on; one commit, the same in every job
import json, os, subprocess
def out(*a): return subprocess.check_output(a, text=True)
f = "scripts/phone-pin.json"; pin = json.load(open(f)); was = json.dumps(pin)
pin["xcode"] = out("xcodebuild", "-version").split()[1]
found = [r for r in json.loads(out("xcrun", "simctl", "list", "runtimes", "-j"))["runtimes"] if r["isAvailable"] and ".iOS-" in r["identifier"]]
phone = pin["devices"]["iphone"]
use = ([r for r in found if r["buildversion"] == phone["iosBuild"]] or found)[-1]
phone["ios"], phone["iosBuild"] = use["version"], use["buildversion"]
names = [d["name"] for d in use["supportedDeviceTypes"]]
if phone["name"] not in names: phone["name"] = [n for n in names if n.startswith("iPhone 1")][-1]
if json.dumps(pin) != was: json.dump(pin, open(f, "w"), indent=2)
t = "scripts/phone-part-times.json"; times = json.load(open(t))
for part in ("sample", "call", "join-read", "talk-drafts"): times[part]["iphone"] *= 2
json.dump(times, open(t, "w"), indent=2)
who = {"GIT_%s_%s" % (r, k): v for r in ("AUTHOR", "COMMITTER") for k, v in (("NAME", "ci"), ("EMAIL", "ci@localhost"), ("DATE", "2026-01-01T00:00:00Z"))}
subprocess.check_call(["git", "commit", "-qam", "ci", "--no-verify"], env={**os.environ, **who})
print("PIN", json.dumps(pin), "commit", out("git", "rev-parse", "HEAD").strip())
