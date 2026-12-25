#!/usr/bin/env python3
"""محاكاة headless 390x844: قائمة، لعب فردي (حركة/ضرب/عصا/خروج)، وأونلاين بقاعدة وهمية.
الاستخدام: python3 tools/sim.py <prefix>   مثال: screenshots/before
لا شبكة خارجية: كل طلب غير محلي يُحجب، وFirebase مستبدلة بوهمية (لا كتابة حقيقية)."""
import sys, os, threading, http.server, functools, json
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
prefix = sys.argv[1] if len(sys.argv) > 1 else "screenshots/sim"
os.makedirs(os.path.join(ROOT, os.path.dirname(prefix)), exist_ok=True)

handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT)
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
port = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()

INIT = r"""
// بذرة ثابتة لمواضع البداية والحيطان
let __s = 123456789;
Math.random = function(){ __s|=0; __s=(__s+0x6D2B79F5)|0; let t=Math.imul(__s^(__s>>>15),1|__s);
  t=(t+Math.imul(t^(t>>>7),61|t))^t; return ((t^(t>>>14))>>>0)/4294967296; };
// Firebase وهمية كاملة: تسجل الكتابات وتسمح بحقن لاعب/طلقة/حدث
window.__writes = []; window.__listeners = {};
function __ref(path){ return {
  child:(c)=>__ref(path+'/'+c),
  on:(e,f)=>{ (window.__listeners[path+'|'+e]=window.__listeners[path+'|'+e]||[]).push(f); },
  off:()=>{},
  set:(v)=>{ window.__writes.push(['set',path]); return Promise.resolve(); },
  update:(v)=>{ window.__writes.push(['update',path,v]); return Promise.resolve(); },
  remove:()=>{ window.__writes.push(['remove',path]); return Promise.resolve(); },
  push:(v)=>{ window.__writes.push(['push',path,v]); return {key:'k'+Math.floor(Math.random()*1e9)}; },
  once:()=>Promise.resolve({val:()=>7, forEach:()=>{}}),
  onDisconnect:()=>({remove:()=>{}, cancel:()=>{}}),
  orderByChild:()=>__ref(path), limitToLast:()=>__ref(path)
};}
window.firebase = { apps:[{}], initializeApp:()=>{},
  auth:()=>({ currentUser:null, signInAnonymously:()=>Promise.resolve({user:{uid:'sim-me'}}) }),
  database:()=>({ ref:(p)=>__ref(p||'') }) };
window.__emit = (path, evt, key, val) => {
  (window.__listeners[path+'|'+evt]||[]).forEach(f=>f({key, val:()=>val}));
};
try{ localStorage.setItem('arena-v2-nick','بطل'); }catch(e){}
"""

errs, blocked, checks = [], [], []
def check(name, ok, extra=""):
    checks.append((name, bool(ok), extra))
    print(("PASS " if ok else "FAIL ") + name + (f" {extra}" if extra else ""))

with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/home/hatch/.cache/ms-playwright/chromium-1260/chrome-linux64/chrome",
                          args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"])
    pg = b.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=1, is_mobile=True, has_touch=True,
                    user_agent="Mozilla/5.0 (Linux; Android 14; SM-A165F) AppleWebKit/537.36 Chrome/126 Mobile Safari/537.36")
    pg.add_init_script(INIT)
    pg.route("**/*", lambda r: r.continue_() if r.request.url.startswith("http://127.0.0.1")
             else (blocked.append(r.request.url.split("?")[0]), r.abort()))
    pg.on("console", lambda m: errs.append(f"{m.type}: {m.text}") if m.type == "error" and "Failed to load resource" not in m.text else None)
    pg.on("pageerror", lambda e: errs.append(f"pageerror: {e}"))
    pg.goto(f"http://127.0.0.1:{port}/index.html", wait_until="load", timeout=60000)
    pg.wait_for_timeout(1200)
    check("menu active", pg.evaluate("document.getElementById('menu').classList.contains('active')"))
    check("online buttons enabled (stub cfg)", pg.evaluate("!document.getElementById('btn-online').disabled"))
    pg.screenshot(timeout=120000, path=f"{ROOT}/{prefix}-menu.png")

    # ===== فردي ضد بوتات =====
    pg.tap("#btn-solo")
    pg.wait_for_timeout(900)
    check("solo game active", pg.evaluate("document.getElementById('game').classList.contains('active')"))
    check("hud count 5 (me+4 bots)", pg.evaluate("document.getElementById('hud-count').textContent") == "5")
    pg.screenshot(timeout=120000, path=f"{ROOT}/{prefix}-game.png")
    # حركة بالعصا اليسرى + تصويب/ضرب باليمنى (لمس حقيقي)
    pg.touchscreen.tap(195, 420)
    cdp = pg.context.new_cdp_session(pg)
    def touch(typ, pts):
        cdp.send("Input.dispatchTouchEvent", {"type": typ,
            "touchPoints": [{"x": x, "y": y, "id": i} for i, (x, y) in enumerate(pts)]})
    # عصا يسرى مركزها ~(83,749) ادفعها يمينًا، ويمنى ~(307,749) ادفعها لأعلى يمين (ضرب)
    touch("touchStart", [(83, 749), (307, 749)])
    for i in range(1, 11):
        touch("touchMove", [(83 + i * 4, 749 - i * 2), (307 + i * 3, 749 - i * 4)])
        pg.wait_for_timeout(90)
    pg.screenshot(timeout=120000, path=f"{ROOT}/{prefix}-action.png")
    touch("touchEnd", [])
    pg.wait_for_timeout(600)
    hp = pg.evaluate("document.getElementById('hp-fill').style.width")
    check("hp bar present", hp.endswith("%"), hp)
    # خروج ورجوع للقائمة
    pg.tap("#btn-leave")
    pg.wait_for_timeout(500)
    check("back to menu", pg.evaluate("document.getElementById('menu').classList.contains('active')"))

    # ===== أونلاين وهمي: دخول غرفة، لاعب آخر، طلقة واردة، حدث قتل =====
    pg.tap("#btn-online")
    pg.wait_for_timeout(1200)
    check("online game active", pg.evaluate("document.getElementById('game').classList.contains('active')"))
    check("player node written", pg.evaluate("window.__writes.some(w=>w[0]==='set'&&w[1].includes('players/sim-me'))"))
    pg.evaluate("""() => {
      window.__emit('arena/rooms/MAIN/players','child_added','peer1',
        {name:'سارة',x:560,y:300,a:3.14,hp:75,dead:false,color:'#06d6a0',t:Date.now()});
      window.__emit('arena/rooms/MAIN/players','child_added','peer2',
        {name:'كريم',x:430,y:210,a:0.6,hp:100,dead:false,color:'#ffd166',t:Date.now()});
    }""")
    try:
        pg.wait_for_function("document.getElementById('hud-count').textContent==='3'", timeout=45000)
    except Exception:
        pass
    check("hud count 3 online", pg.evaluate("document.getElementById('hud-count').textContent") == "3",
          pg.evaluate("document.getElementById('hud-count').textContent"))
    pg.screenshot(timeout=120000, path=f"{ROOT}/{prefix}-online.png")
    # ضرب بالماوس/مسافة يولّد طلقة تُكتب في shots
    pg.keyboard.down(" ")
    try:
        pg.wait_for_function("window.__writes.some(w=>w[0]==='push'&&w[1].endsWith('/shots'))", timeout=45000)
    except Exception:
        pass
    pg.keyboard.up(" ")
    check("shot pushed online", pg.evaluate("window.__writes.some(w=>w[0]==='push'&&w[1].endsWith('/shots'))"))
    # حدث قتل لصالحي يزوّد العداد ويحفظ اللوحة (base=7 من stub)
    pg.evaluate("""() => window.__emit('arena/rooms/MAIN/events','child_added','ev1',
      {killer:'sim-me',killerName:'بطل',victim:'peer1',victimName:'سارة',t:Date.now()})""")
    try:
        pg.wait_for_function("document.getElementById('hud-kills').textContent==='1'", timeout=45000)
    except Exception:
        pass
    check("kill counted", pg.evaluate("document.getElementById('hud-kills').textContent") == "1")
    check("feed shows kill", "قتل" in pg.evaluate("document.getElementById('feed').textContent"))
    check("leaderboard saved base+kills", pg.evaluate(
        "window.__writes.some(w=>w[0]==='set'&&w[1]==='arena/leaderboard/sim-me')"))
    pg.tap("#btn-leave")
    pg.wait_for_timeout(500)
    check("online leave removes player", pg.evaluate(
        "window.__writes.some(w=>w[0]==='remove'&&w[1].includes('players/sim-me'))"))

    # ===== أفقي (تدوير) =====
    pg.set_viewport_size({"width": 844, "height": 390})
    pg.tap("#btn-solo")
    pg.wait_for_timeout(800)
    pg.screenshot(timeout=120000, path=f"{ROOT}/{prefix}-landscape.png")
    check("landscape game active", pg.evaluate("document.getElementById('game').classList.contains('active')"))
    b.close()

print("BLOCKED_EXTERNAL", len(blocked))
print("ERRORS", json.dumps(errs, ensure_ascii=False))
failed = [c for c in checks if not c[1]]
print(f"RESULT {len(checks)-len(failed)}/{len(checks)} checks, {len(errs)} errors")
sys.exit(1 if failed or errs else 0)
