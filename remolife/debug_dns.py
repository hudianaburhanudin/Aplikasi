import json, socket, subprocess, threading, time, urllib.request, re, sys
import tunnel

def doh(base, name, kind="A"):
    r = urllib.request.Request(f"{base}?name={name}&type={kind}", headers={"accept": "application/dns-json"})
    d = json.load(urllib.request.urlopen(r, timeout=10))
    return d.get("Status"), [a["data"] for a in d.get("Answer", [])]

ns = doh("https://cloudflare-dns.com/dns-query", "trycloudflare.com", "NS")
print("NS", ns, flush=True)
ip = socket.gethostbyname(ns[1][0].rstrip("."))
p = subprocess.Popen([tunnel.find(), "tunnel", "--no-autoupdate", "--url", "http://127.0.0.1:8765"], stderr=subprocess.PIPE)
start, url = time.monotonic(), None
for raw in p.stderr:
    line = raw.decode("utf-8", "replace")
    print("  cf:", line.rstrip()[:200], flush=True)
    m = tunnel.ADDRESS.search(line)
    url = m.group(0) if m else url
    if url and "Registered tunnel connection" in line:
        break
threading.Thread(target=lambda: [None for _ in p.stderr], daemon=True).start()
name = url.split("//")[1]
for _ in range(12):
    time.sleep(10)
    try:
        auth = tunnel.ask(ip, name)
    except OSError as e:
        auth = repr(e)
    try:
        public = doh("https://dns.google/resolve", name)
    except OSError as e:
        public = repr(e)
    print(f"DNS t={time.monotonic()-start:.0f}s asal={auth} google={public}", flush=True)
p.terminate()
