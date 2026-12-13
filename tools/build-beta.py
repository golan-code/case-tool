#!/usr/bin/env python3
"""Make beta/index.html: a try-out copy of the app that only the admin can open.

Usage: python3 tools/build-beta.py <merged index.html> <out: beta/index.html>

The copy:
- shows a "גרסת ניסיון" bar and closes itself for anyone who is not the admin
  (same admin check as the header button: Google admin, or the admin email's SHA-256);
- keeps its cases in its own browser store (case-tool-beta:<email>), so trying things
  never touches the real cases. On first open it COPIES the admin's real cases in
  (read only, the real store is not changed);
- "wipe this device" there wipes only the beta store;
- links to ../admin.html.
"""
import sys

src, out = sys.argv[1], sys.argv[2]
s = open(src, encoding="utf-8").read()

def rep(old, new, count=1):
    global s
    n = s.count(old)
    if n != count:
        sys.exit("build-beta: expected %d x %r, found %d" % (count, old[:60], n))
    s = s.replace(old, new)

# own store, and copy the real cases in once (read only)
rep('this.db = await this.open("case-tool:" + String(email || "").toLowerCase());',
    'this.db = await this.open("case-tool-beta:" + String(email || "").toLowerCase());')
rep('const old = await this.open("case-tool");',
    'const old = await this.open("case-tool:" + String(email || "").toLowerCase());   // beta: copy the real cases in, read only')
rep('if (all.length){',
    'const have = await new Promise(r=>{ const q = this.db.transaction("cases","readonly").objectStore("cases").count(); q.onsuccess = () => r(q.result); q.onerror = () => r(1); });\n      if (all.length && !have && !localStorage.getItem("case-tool-beta-copied:" + String(email || "").toLowerCase())){\n        localStorage.setItem("case-tool-beta-copied:" + String(email || "").toLowerCase(), "1");')
rep('await new Promise((res,rej)=>{ const r = tx("readwrite").clear(); r.onsuccess = res; r.onerror = () => rej(r.error); });\n', '')
# wipe only the beta store
rep('dropDB("case-tool:" + startedFor)', 'dropDB("case-tool-beta:" + startedFor)')
rep('r2 = await dropDB("case-tool");', 'r2 = "ok";')
rep('href="admin.html"', 'href="../admin.html"')
rep('<title>הצגת מקרה</title>', '<title>הצגת מקרה · ניסיון</title>\n<meta name="robots" content="noindex">')

lock = r'''
<!-- beta: admin only (in <head>, so it hears the sign-in even when it happens at once) -->
<style>
#betaBar{background:#8a3b12;color:#fff;font:600 13px/1.6 system-ui,sans-serif;text-align:center;padding:4px 8px}
#betaBar a{color:#fff}
#betaLock{position:fixed;inset:0;z-index:100000;background:#F1EAD6;display:flex;align-items:center;justify-content:center;text-align:center;font:18px/1.7 system-ui,sans-serif;color:#1F5A3D;padding:24px}
#betaLock a{color:#1F5A3D;font-weight:700}
</style>
<script>
(function(){
  var ADMIN = "55a7954be436152dd2ac92430294cf9a59ae1388d34c58c9f60a3d457ec87ebb";
  function lock(){
    if (document.getElementById("betaLock")) return;
    var d = document.createElement("div"); d.id = "betaLock";
    d.innerHTML = '<div>גרסת הניסיון פתוחה רק למנהל.<br><a href="../">לכניסה לכלי הרגיל</a></div>';
    document.body.appendChild(d); document.body.style.overflow = "hidden";
  }
  window.addEventListener("case-user", function(e){
    if (window.CASE_ADMIN) return;
    try{
      crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(e.detail || "").toLowerCase())).then(function(h){
        var hex = Array.prototype.map.call(new Uint8Array(h), function(x){ return ("0" + x.toString(16)).slice(-2); }).join("");
        if (hex !== ADMIN) lock();
      }, lock);
    }catch(err){ lock(); }
  });
})();
</script>
</head>'''
rep('</head>', lock)
rep('<body>', '<body>\n<div id="betaBar">גרסת ניסיון (רק למנהל) · התיקים כאן נפרדים מהגרסה הרגילה · <a href="../">לגרסה הרגילה</a></div>')
open(out, "w", encoding="utf-8").write(s)
print("beta written:", out)
