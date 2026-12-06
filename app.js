/* ساحة الأبطال v2 — منطق اللعبة
   أونلاين: Firebase Realtime Database + Anonymous Auth (لو الإعدادات متظبطة)
   لوحدك: بوتات محلية (لو الإعدادات لسه مش متظبطة أو مفيش نت) */
(function () {
  'use strict';

  // ===== ثوابت =====
  const WORLD_W = 1000;
  const WORLD_H = 600;
  const PLAYER_R = 16;
  const SPEED = 210;            // وحدة في الثانية
  const BOT_SPEED = 150;
  const SHOT_SPEED = 650;
  const SHOT_TTL = 1.1;         // ثانية عمر الطلقة
  const SHOT_DMG = 25;          // 4 ضربات = قتيل
  const FIRE_GAP = 300;         // مللي ثانية بين كل طلقة
  const RESPAWN_MS = 3000;
  const HEARTBEAT_MS = 1500;
  const COLORS = ['#ef476f', '#06d6a0', '#ffd166', '#118ab2', '#c77dff', '#f8961e', '#43aa8b', '#f72585'];
  const BOT_NAMES = ['بوت الصعيدي', 'بوت الإسكندراني', 'بوت القاهري', 'بوت النوبي'];
  const ROOM_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const NICK_KEY = 'arena-v2-nick';
  const SOLO_UID_KEY = 'arena-v2-solo-uid';
  const SOLO_BOARD_KEY = 'arena-v2-solo-board';

  const $ = (id) => document.getElementById(id);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // ===== تخزين آمن: لو المتصفح مانع localStorage نشتغل من الذاكرة =====
  const store = (() => {
    const mem = {};
    let ls = null;
    try { ls = window.localStorage; ls.setItem('__arena_t', '1'); ls.removeItem('__arena_t'); } catch (e) { ls = null; }
    return {
      get(k) { try { const v = ls ? ls.getItem(k) : null; return v !== null && v !== undefined ? v : (k in mem ? mem[k] : null); } catch (e) { return k in mem ? mem[k] : null; } },
      set(k, v) { mem[k] = String(v); try { if (ls) ls.setItem(k, v); } catch (e) { /* الذاكرة كفاية */ } }
    };
  })();

  // ===== الحالة =====
  const S = {
    screen: 'menu',
    fbReady: false,       // هل Firebase اتوصل
    uid: null,            // uid بتاع Firebase
    solo: true,           // وضع اللعب: لوحدك ولا أونلاين
    name: '',
    room: '',
    roomRef: null,
    playerRef: null,
    me: null,
    peers: new Map(),     // لاعبين تانيين (أونلاين)
    bots: [],             // بوتات (لوحدك)
    shots: [],
    walls: [],
    listeners: [],
    joinedAt: 0,
    base: 0,              // قتلى محفوظة قبل الجلسة (أونلاين)
    kills: 0,             // قتلى الجلسة
    deaths: 0,
    dirty: false,
    lastSent: '',
    lastSentAt: 0,
    lastFire: -1e9,
    fireHeld: false,
    mouseAim: false,
    keys: {},
    joyL: { x: 0, y: 0 },
    joyR: { x: 0, y: 0, on: false },
    ctx: null,
    dpr: 1, scale: 1, offX: 0, offY: 0,
    last: 0,
    hudCount: -1
  };

  // ===== Firebase =====
  let db = null;
  let auth = null;

  function cfgReady() {
    const c = window.FIREBASE_CONFIG || {};
    return ['apiKey', 'authDomain', 'databaseURL', 'projectId', 'appId'].every(
      (k) => c[k] && !String(c[k]).includes('ضع_هنا')
    );
  }

  async function initOnline() {
    if (!cfgReady()) return 'no-config';
    if (typeof firebase === 'undefined') return 'no-sdk';
    try {
      if (!firebase.apps.length) firebase.initializeApp(window.FIREBASE_CONFIG);
      auth = firebase.auth();
      db = firebase.database();
      if (auth.currentUser) { S.uid = auth.currentUser.uid; return 'ok'; }
      const cred = await auth.signInAnonymously();
      S.uid = cred.user.uid;
      return 'ok';
    } catch (e) {
      console.warn('[arena] Firebase connect failed:', e && e.code ? e.code : e);
      return 'error';
    }
  }

  const MSG = {
    'no-config': 'لسه ما اتحطتش إعدادات Firebase في ملف firebase-config.js. تقدر تلعب لوحدك دلوقتي، والأونلاين هيشتغل بعد ما تحط الإعدادات.',
    'no-sdk': 'مقدرناش نحمّل مكتبة الأونلاين، غالبًا النت بيقطع. تقدر تلعب لوحدك دلوقتي.',
    'error': 'ماقدرناش نوصل للسيرفر. اتأكد إن Anonymous Auth متفعّل في Firebase وإن الإعدادات صح. تقدر تلعب لوحدك دلوقتي.',
    'timeout': 'الاتصال بالسيرفر اتأخر. تقدر تلعب لوحدك دلوقتي.'
  };

  // ===== أدوات =====
  function hashStr(s) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h;
  }
  function seeded(seed) {
    let s = (seed >>> 0) || 1;
    return function () {
      s = (s ^ (s << 13)) >>> 0;
      s = (s ^ (s >>> 17)) >>> 0;
      s = (s ^ (s << 5)) >>> 0;
      return s / 4294967296;
    };
  }
  function colorFor(id) { return COLORS[hashStr(id) % COLORS.length]; }
  function cleanCode(s) { return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12); }
  function newCode() {
    let c = '';
    for (let i = 0; i < 5; i++) c += ROOM_CHARS[Math.floor(Math.random() * ROOM_CHARS.length)];
    return c;
  }
  function readName() {
    let n = ($('nick').value || '').trim().slice(0, 14);
    if (!n) n = store.get(NICK_KEY) || ('لاعب' + Math.floor(100 + Math.random() * 900));
    store.set(NICK_KEY, n);
    return n;
  }
  function localUid() {
    let id = store.get(SOLO_UID_KEY);
    if (!id) { id = 'solo-' + Math.random().toString(36).slice(2, 10); store.set(SOLO_UID_KEY, id); }
    return id;
  }
  function setStatus(text, kind) {
    const el = $('status');
    el.textContent = text;
    el.className = 'status' + (kind ? ' ' + kind : '');
  }
  function listen(ref, evt, fn) {
    ref.on(evt, fn);
    S.listeners.push(() => ref.off(evt, fn));
  }
  function detachAll() {
    S.listeners.forEach((f) => { try { f(); } catch (e) { /* ignore */ } });
    S.listeners = [];
  }

  // ===== الخريطة والحيطان =====
  function makeWalls(seedStr) {
    const r = seeded(hashStr(seedStr));
    const out = [];
    for (let i = 0; i < 7; i++) {
      const horiz = r() < 0.5;
      const w = horiz ? 110 + r() * 110 : 22 + r() * 18;
      const h = horiz ? 22 + r() * 18 : 100 + r() * 90;
      const x = 90 + r() * (WORLD_W - 180 - w);
      const y = 70 + r() * (WORLD_H - 140 - h);
      // نسيب نص الخريطة فاضي عشان البداية
      if (Math.hypot(x + w / 2 - WORLD_W / 2, y + h / 2 - WORLD_H / 2) < 120) continue;
      out.push({ x, y, w, h });
    }
    return out;
  }
  function resolveWall(e, w) {
    const cx = clamp(e.x, w.x, w.x + w.w);
    const cy = clamp(e.y, w.y, w.y + w.h);
    const dx = e.x - cx, dy = e.y - cy;
    const d2 = dx * dx + dy * dy;
    if (d2 >= PLAYER_R * PLAYER_R) return;
    if (d2 < 1e-9) {
      const l = e.x - w.x, r = w.x + w.w - e.x, t = e.y - w.y, b = w.y + w.h - e.y;
      const m = Math.min(l, r, t, b);
      if (m === l) e.x = w.x - PLAYER_R;
      else if (m === r) e.x = w.x + w.w + PLAYER_R;
      else if (m === t) e.y = w.y - PLAYER_R;
      else e.y = w.y + w.h + PLAYER_R;
      return;
    }
    const d = Math.sqrt(d2), k = (PLAYER_R - d) / d;
    e.x += dx * k;
    e.y += dy * k;
  }
  function moveEnt(e, mx, my) {
    e.x = clamp(e.x + mx, PLAYER_R, WORLD_W - PLAYER_R);
    for (const w of S.walls) resolveWall(e, w);
    e.y = clamp(e.y + my, PLAYER_R, WORLD_H - PLAYER_R);
    for (const w of S.walls) resolveWall(e, w);
  }
  function inWall(x, y) {
    return S.walls.some((w) => x >= w.x && x <= w.x + w.w && y >= w.y && y <= w.y + w.h);
  }
  function freeSpot(x, y, r) {
    return !S.walls.some((w) => {
      const cx = clamp(x, w.x, w.x + w.w), cy = clamp(y, w.y, w.y + w.h);
      return Math.hypot(x - cx, y - cy) < r;
    });
  }
  function pickSpawn(others) {
    for (let i = 0; i < 80; i++) {
      const x = 60 + Math.random() * (WORLD_W - 120);
      const y = 60 + Math.random() * (WORLD_H - 120);
      if (!freeSpot(x, y, PLAYER_R + 24)) continue;
      if (others.some((o) => !o.dead && Math.hypot(o.x - x, o.y - y) < 160)) continue;
      return { x, y };
    }
    for (let i = 0; i < 200; i++) {
      const x = 60 + Math.random() * (WORLD_W - 120);
      const y = 60 + Math.random() * (WORLD_H - 120);
      if (freeSpot(x, y, PLAYER_R + 10)) return { x, y };
    }
    return { x: 100, y: 100 };
  }
  function others() {
    return S.solo ? S.bots.concat([S.me]) : Array.from(S.peers.values()).concat([S.me]);
  }

  // ===== اللاعبين =====
  function newMe(uid, name) {
    return { uid, name, x: 0, y: 0, rx: 0, ry: 0, a: 0, hp: 100, dead: false, respawnAt: 0, color: colorFor(uid) };
  }
  function respawn(p, list) {
    const sp = pickSpawn(list);
    p.x = sp.x; p.y = sp.y; p.rx = sp.x; p.ry = sp.y;
    p.hp = 100; p.dead = false;
    S.dirty = true;
  }
  function makeBot(i, list) {
    const sp = pickSpawn(list);
    return {
      uid: 'bot' + i, name: BOT_NAMES[i], x: sp.x, y: sp.y, rx: sp.x, ry: sp.y, a: 0,
      hp: 100, dead: false, respawnAt: 0, color: COLORS[(i + 3) % COLORS.length],
      bot: true, t: 0, ang: Math.random() * Math.PI * 2, fireCd: 1 + Math.random()
    };
  }
  function peerFrom(uid, v) {
    return {
      uid, name: v.name || 'لاعب',
      x: v.x ?? 500, y: v.y ?? 300, rx: v.x ?? 500, ry: v.y ?? 300,
      a: v.a || 0, hp: v.hp ?? 100, dead: !!v.dead, color: v.color || colorFor(uid)
    };
  }
  function applyPeer(p, v) {
    p.name = v.name || p.name;
    p.x = v.x ?? p.x; p.y = v.y ?? p.y;
    p.a = v.a ?? p.a; p.hp = v.hp ?? p.hp;
    p.dead = !!v.dead;
    p.color = v.color || p.color;
  }

  // ===== الطلقات =====
  function fire(src, ang, isMine) {
    const c = Math.cos(ang), s = Math.sin(ang);
    const sh = {
      x: src.x + c * (PLAYER_R + 6), y: src.y + s * (PLAYER_R + 6),
      vx: c * SHOT_SPEED, vy: s * SHOT_SPEED,
      o: src.uid, n: src.name, mine: isMine, age: 0, dead: false
    };
    S.shots.push(sh);
    if (isMine && !S.solo && S.roomRef) {
      const rr = S.roomRef;
      const ref = rr.child('shots').push({
        x: Math.round(sh.x), y: Math.round(sh.y),
        vx: Math.round(sh.vx), vy: Math.round(sh.vy),
        o: src.uid, n: src.name, t: Date.now()
      });
      const key = ref.key;
      setTimeout(() => rr.child('shots/' + key).remove(), 2000);
    }
  }

  // ===== الموت والقتل =====
  function feedAdd(text) {
    const box = $('feed');
    const d = document.createElement('div');
    d.className = 'feed-item';
    d.textContent = text;
    box.prepend(d);
    while (box.children.length > 4) box.lastChild.remove();
    setTimeout(() => d.remove(), 6000);
  }
  function hurt(t, sh) {
    t.hp = Math.max(0, t.hp - SHOT_DMG);
    if (t === S.me) S.dirty = true;
    if (t.hp > 0) return;
    t.dead = true;
    t.respawnAt = performance.now() + RESPAWN_MS;
    if (t === S.me) {
      S.deaths++;
      if (S.solo) feedAdd(sh.n + ' قتل ' + t.name);
      else pushEvent(sh.o, sh.n);
    } else if (S.solo) {
      feedAdd(sh.n + ' قتل ' + t.name);
      if (sh.o === S.me.uid) { S.kills++; saveSoloKill(S.name); }
    }
  }
  function pushEvent(killerUid, killerName) {
    const ref = S.roomRef.child('events').push({
      killer: killerUid, killerName, victim: S.me.uid, victimName: S.name, t: Date.now()
    });
    setTimeout(() => ref.remove(), 15000);
  }
  function saveOnlineBoard() {
    if (!db || !S.roomRef || !S.uid) return;
    db.ref('arena/leaderboard/' + S.uid).set({ name: S.name, kills: S.base + S.kills, t: Date.now() })
      .catch((e) => console.warn('[arena] leaderboard save failed', e && e.code));
  }
  function loadSolo() {
    try { return JSON.parse(store.get(SOLO_BOARD_KEY)) || {}; } catch (e) { return {}; }
  }
  function saveSoloKill(name) {
    const b = loadSolo();
    b[name] = (b[name] || 0) + 1;
    store.set(SOLO_BOARD_KEY, JSON.stringify(b));
  }

  // ===== البوتات (لوحدك) =====
  function updateBot(b, dt) {
    const me = S.me;
    b.t -= dt; b.fireCd -= dt;
    if (b.t <= 0) { b.t = 0.7 + Math.random() * 1.2; b.ang = Math.random() * Math.PI * 2; }
    const dx = me.x - b.x, dy = me.y - b.y;
    const d = Math.hypot(dx, dy) || 1;
    const seeMe = !me.dead && d < 450;
    let mx = Math.cos(b.ang), my = Math.sin(b.ang);
    if (seeMe) {
      if (d > 230) { mx = dx / d; my = dy / d; }
      else if (d < 140) { mx = -dx / d; my = -dy / d; }
      b.a = Math.atan2(dy, dx);
    } else {
      b.a = b.ang;
    }
    moveEnt(b, mx * BOT_SPEED * dt, my * BOT_SPEED * dt);
    if (seeMe && d < 420 && b.fireCd <= 0) {
      b.fireCd = 1.1 + Math.random() * 0.9;
      fire(b, Math.atan2(dy, dx) + (Math.random() - 0.5) * 0.35, false);
    }
  }

  // ===== تحديث الحالة كل إطار =====
  function update(dt) {
    const me = S.me;
    const t = performance.now();
    const k = S.keys;

    // الحركة
    let mx = ((k.d || k.arrowright) ? 1 : 0) - ((k.a || k.arrowleft) ? 1 : 0);
    let my = ((k.s || k.arrowdown) ? 1 : 0) - ((k.w || k.arrowup) ? 1 : 0);
    mx += S.joyL.x; my += S.joyL.y;
    const len = Math.hypot(mx, my);
    if (len > 1) { mx /= len; my /= len; }
    if (!me.dead && (mx || my)) {
      moveEnt(me, mx * SPEED * dt, my * SPEED * dt);
      if (!S.mouseAim && !S.joyR.on) me.a = Math.atan2(my, mx);
    }

    // التصويب والضرب
    let wantFire = S.fireHeld || !!k[' '];
    if (S.joyR.on && Math.hypot(S.joyR.x, S.joyR.y) > 0.3) {
      me.a = Math.atan2(S.joyR.y, S.joyR.x);
      wantFire = true;
    }
    if (!me.dead && wantFire && t - S.lastFire >= FIRE_GAP) {
      S.lastFire = t;
      fire(me, me.a, true);
    }

    // الطلقات
    const targets = S.solo ? [me].concat(S.bots) : [me];
    for (const s of S.shots) {
      if (s.dead) continue;
      s.x += s.vx * dt; s.y += s.vy * dt; s.age += dt;
      if (s.age > SHOT_TTL || s.x < 0 || s.x > WORLD_W || s.y < 0 || s.y > WORLD_H || inWall(s.x, s.y)) {
        s.dead = true; continue;
      }
      for (const tg of targets) {
        if (tg.dead || tg.uid === s.o) continue;
        if (Math.hypot(tg.x - s.x, tg.y - s.y) < PLAYER_R + 3) {
          s.dead = true;
          hurt(tg, s);
          break;
        }
      }
    }
    S.shots = S.shots.filter((s) => !s.dead);

    // البوتات والرجوع
    if (S.solo) {
      for (const b of S.bots) {
        if (b.dead) { if (t >= b.respawnAt) respawn(b, others()); }
        else updateBot(b, dt);
      }
    }
    if (me.dead && t >= me.respawnAt) respawn(me, others());

    // تنعيم حركة اللاعبين التانيين
    const f = Math.min(1, dt * 12);
    for (const p of S.peers.values()) { p.rx += (p.x - p.rx) * f; p.ry += (p.y - p.ry) * f; }
    for (const b of S.bots) { b.rx = b.x; b.ry = b.y; }
    me.rx = me.x; me.ry = me.y;

    // إرسال الحالة للسيرفر (لما تتغير أو كل ثانية ونص)
    if (!S.solo && S.playerRef) {
      const key = [Math.round(me.x), Math.round(me.y), Math.round(me.a * 50), me.hp, me.dead].join(',');
      if (S.dirty || key !== S.lastSent || t - S.lastSentAt > HEARTBEAT_MS) {
        S.dirty = false;
        S.lastSent = key;
        S.lastSentAt = t;
        S.playerRef.update(playerData());
      }
    }
  }

  function playerData() {
    const p = S.me;
    return {
      name: S.name, x: Math.round(p.x), y: Math.round(p.y), a: Math.round(p.a * 100) / 100,
      hp: p.hp, dead: p.dead, color: p.color, t: Date.now()
    };
  }

  // ===== الرسم =====
  function resize() {
    const cv = $('cv');
    const w = window.innerWidth, h = window.innerHeight;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.floor(w * dpr);
    cv.height = Math.floor(h * dpr);
    cv.style.width = w + 'px';
    cv.style.height = h + 'px';
    S.dpr = dpr;
    S.scale = Math.min(w / WORLD_W, h / WORLD_H);
    S.offX = (w - WORLD_W * S.scale) / 2;
    S.offY = (h - WORLD_H * S.scale) / 2;
  }
  function render() {
    const ctx = S.ctx;
    const cv = $('cv');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#0b0e1a';
    ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.setTransform(S.dpr * S.scale, 0, 0, S.dpr * S.scale, S.dpr * S.offX, S.dpr * S.offY);

    ctx.fillStyle = '#131a33';
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= WORLD_W; x += 50) { ctx.moveTo(x, 0); ctx.lineTo(x, WORLD_H); }
    for (let y = 0; y <= WORLD_H; y += 50) { ctx.moveTo(0, y); ctx.lineTo(WORLD_W, y); }
    ctx.stroke();

    for (const w of S.walls) {
      ctx.fillStyle = '#c89b5a';
      ctx.fillRect(w.x, w.y, w.w, w.h);
      ctx.strokeStyle = '#7a5530';
      ctx.lineWidth = 3;
      ctx.strokeRect(w.x, w.y, w.w, w.h);
    }

    ctx.strokeStyle = '#3a3f63';
    ctx.lineWidth = 4;
    ctx.strokeRect(0, 0, WORLD_W, WORLD_H);

    for (const p of S.peers.values()) drawPlayer(ctx, p, false);
    for (const b of S.bots) drawPlayer(ctx, b, false);
    if (!S.me.dead) drawPlayer(ctx, S.me, true);

    for (const s of S.shots) {
      ctx.beginPath();
      ctx.arc(s.x, s.y, 4, 0, Math.PI * 2);
      ctx.fillStyle = s.mine ? '#ffd166' : '#ef476f';
      ctx.shadowColor = ctx.fillStyle;
      ctx.shadowBlur = 10;
      ctx.fill();
    }
    ctx.shadowBlur = 0;
  }
  function drawPlayer(ctx, p, isMe) {
    ctx.globalAlpha = p.dead ? 0.25 : 1;
    ctx.beginPath();
    ctx.arc(p.rx, p.ry, PLAYER_R, 0, Math.PI * 2);
    ctx.fillStyle = p.color;
    ctx.fill();
    ctx.lineWidth = isMe ? 3 : 2;
    ctx.strokeStyle = isMe ? '#ffffff' : 'rgba(0,0,0,0.5)';
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(p.rx, p.ry);
    ctx.lineTo(p.rx + Math.cos(p.a) * (PLAYER_R + 8), p.ry + Math.sin(p.a) * (PLAYER_R + 8));
    ctx.stroke();
    ctx.font = '700 13px Cairo, Tahoma, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(p.name, p.rx, p.ry - PLAYER_R - 14);
    if (p.dead) {
      ctx.fillText('خارج الجولة', p.rx, p.ry + PLAYER_R + 16);
    } else {
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(p.rx - 18, p.ry - PLAYER_R - 8, 36, 5);
      ctx.fillStyle = '#06d6a0';
      ctx.fillRect(p.rx - 18, p.ry - PLAYER_R - 8, 36 * p.hp / 100, 5);
    }
    ctx.globalAlpha = 1;
  }
  function hudUpdate() {
    const me = S.me;
    const t = performance.now();
    $('hp-fill').style.width = me.hp + '%';
    $('hud-kills').textContent = S.kills;
    $('hud-deaths').textContent = S.deaths;
    const count = (S.solo ? S.bots.length : S.peers.size) + 1;
    if (count !== S.hudCount) { S.hudCount = count; $('hud-count').textContent = count; }
    const dead = me.dead;
    $('respawn').hidden = !dead;
    if (dead) $('respawn-sec').textContent = Math.max(1, Math.ceil((me.respawnAt - t) / 1000));
  }

  function loop(ts) {
    const dt = Math.min(0.05, Math.max(0, (ts - S.last) / 1000));
    S.last = ts;
    if (S.screen === 'game' && S.me) {
      update(dt);
      render();
      hudUpdate();
    }
    requestAnimationFrame(loop);
  }

  // ===== الدخول والخروج =====
  function enterGame(roomLabel) {
    S.screen = 'game';
    $('hud-room').textContent = roomLabel;
    $('btn-share').hidden = S.solo;
    $('feed').textContent = '';
    $('menu').classList.remove('active');
    $('game').classList.add('active');
    resize();
    S.ctx = $('cv').getContext('2d');
    S.last = performance.now();
    S.hudCount = -1;
  }
  function startSolo() {
    S.name = readName();
    S.solo = true;
    S.room = 'SOLO';
    S.roomRef = null;
    S.playerRef = null;
    S.uid = localUid();
    S.walls = makeWalls('solo-' + Math.floor(Math.random() * 1e6));
    S.peers = new Map();
    S.shots = [];
    S.kills = 0; S.deaths = 0; S.base = 0;
    S.me = newMe(S.uid, S.name);
    const sp = pickSpawn([]);
    S.me.x = sp.x; S.me.y = sp.y; S.me.rx = sp.x; S.me.ry = sp.y;
    S.bots = [0, 1, 2, 3].map((i) => makeBot(i, [S.me].concat(S.bots)));
    enterGame('لوحدك ضد بوتات');
  }
  async function startOnline(code) {
    S.name = readName();
    S.solo = false;
    S.room = code;
    S.walls = makeWalls(code);
    S.peers = new Map();
    S.bots = [];
    S.shots = [];
    S.kills = 0; S.deaths = 0; S.base = 0;
    S.me = newMe(S.uid, S.name);
    const sp = pickSpawn([]);
    S.me.x = sp.x; S.me.y = sp.y; S.me.rx = sp.x; S.me.ry = sp.y;
    S.roomRef = db.ref('arena/rooms/' + code);
    S.playerRef = S.roomRef.child('players/' + S.uid);
    S.joinedAt = Date.now();
    try {
      const snap = await db.ref('arena/leaderboard/' + S.uid + '/kills').once('value');
      S.base = snap.val() || 0;
    } catch (e) { S.base = 0; }

    const rr = S.roomRef;
    S.playerRef.onDisconnect().remove();
    S.playerRef.set(playerData()).catch((e) => console.warn('[arena] player set failed', e && e.code));
    S.dirty = false;
    S.lastSent = '';
    S.lastSentAt = 0;

    const pr = rr.child('players');
    listen(pr, 'child_added', (s) => {
      if (s.key === S.uid) return;
      const v = s.val();
      if (v) S.peers.set(s.key, peerFrom(s.key, v));
    });
    listen(pr, 'child_changed', (s) => {
      if (s.key === S.uid) return;
      const v = s.val();
      if (!v) return;
      const p = S.peers.get(s.key);
      if (p) applyPeer(p, v); else S.peers.set(s.key, peerFrom(s.key, v));
    });
    listen(pr, 'child_removed', (s) => S.peers.delete(s.key));

    listen(rr.child('shots'), 'child_added', (s) => {
      const v = s.val();
      if (!v || v.o === S.uid || !v.t) return;
      const age = (Date.now() - v.t) / 1000;
      if (age >= SHOT_TTL || age < -2) return;
      const a = clamp(age, 0, SHOT_TTL);
      S.shots.push({
        x: v.x + v.vx * a, y: v.y + v.vy * a, vx: v.vx, vy: v.vy,
        o: s.val().o, n: v.n || 'لاعب', mine: false, age: a, dead: false
      });
    });

    listen(rr.child('events'), 'child_added', (s) => {
      const v = s.val();
      if (!v || Math.abs(Date.now() - v.t) > 5000) return;
      feedAdd(v.killerName + ' قتل ' + v.victimName);
      if (v.killer === S.uid && v.victim !== S.uid) {
        S.kills++;
        saveOnlineBoard();
      }
    });

    enterGame('غرفة ' + code);
  }
  function leaveGame() {
    if (!S.solo && S.playerRef) {
      S.playerRef.onDisconnect().cancel();
      S.playerRef.remove();
    }
    detachAll();
    S.roomRef = null;
    S.playerRef = null;
    S.peers = new Map();
    S.bots = [];
    S.shots = [];
    S.me = null;
    S.screen = 'menu';
    $('game').classList.remove('active');
    $('menu').classList.add('active');
    loadBoards();
  }
  function showLinkBox(link) {
    const o = document.createElement('div'); o.className = 'muse-link-overlay';
    o.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;z-index:99999;padding:16px;box-sizing:border-box';
    const b = document.createElement('div'); b.setAttribute('role', 'dialog');
    b.style.cssText = 'background:#fff;color:#111827;border-radius:16px;padding:20px;max-width:360px;width:100%;text-align:center;box-shadow:0 12px 32px rgba(0,0,0,.35);box-sizing:border-box';
    const p = document.createElement('p'); p.textContent = 'انسخ الرابط ده وابعته لصحابك';
    p.style.cssText = 'margin:0 0 12px;font-size:16px;line-height:1.6';
    const inp = document.createElement('input'); inp.readOnly = true; inp.value = link; inp.dir = 'ltr';
    inp.style.cssText = 'width:100%;box-sizing:border-box;padding:10px;border:1px solid #cbd5e1;border-radius:10px;font:inherit;font-size:14px;margin-bottom:12px';
    inp.onclick = () => inp.select();
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;gap:10px;justify-content:center;flex-wrap:wrap';
    const cp = document.createElement('button'); cp.textContent = 'نسخ الرابط';
    cp.style.cssText = 'min-height:44px;min-width:110px;border:0;border-radius:10px;background:#16a34a;color:#fff;font:inherit;font-weight:700;cursor:pointer;padding:10px 18px';
    cp.onclick = () => { inp.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (e) {} if (ok) { feedAdd('اتنسخ الرابط'); o.remove(); } };
    const cl = document.createElement('button'); cl.textContent = 'تمام';
    cl.style.cssText = 'min-height:44px;min-width:110px;border:1px solid #cbd5e1;border-radius:10px;background:#fff;color:#111827;font:inherit;font-weight:700;cursor:pointer;padding:10px 18px';
    cl.onclick = () => o.remove();
    o.onclick = (e) => { if (e.target === o) o.remove(); };
    row.appendChild(cp); row.appendChild(cl); b.appendChild(p); b.appendChild(inp); b.appendChild(row); o.appendChild(b);
    document.body.appendChild(o); inp.focus(); inp.select();
  }
  function shareLink() {
    const link = location.origin + location.pathname + '?room=' + S.room;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(link).then(
        () => feedAdd('اتنسخ الرابط'),
        () => showLinkBox(link)
      );
    } else {
      showLinkBox(link);
    }
  }

  // ===== المتصدرين =====
  function renderBoard(rows, note) {
    $('board-note').textContent = note;
    const tb = $('board').querySelector('tbody');
    tb.textContent = '';
    if (!rows.length) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 3;
      td.textContent = 'مفيش نتايج لسه — ابدأ العب!';
      tr.appendChild(td);
      tb.appendChild(tr);
      return;
    }
    rows.slice(0, 10).forEach((r, i) => {
      const tr = document.createElement('tr');
      [String(i + 1), r.name, String(r.kills)].forEach((v) => {
        const td = document.createElement('td');
        td.textContent = v;
        tr.appendChild(td);
      });
      tb.appendChild(tr);
    });
  }
  function soloRows() {
    const b = loadSolo();
    return Object.keys(b).map((k) => ({ name: k, kills: b[k] })).sort((a, c) => c.kills - a.kills);
  }
  let boardRef = null;
  let boardFn = null;
  function loadBoards() {
    if (S.fbReady && db) {
      if (!boardRef) {
        boardRef = db.ref('arena/leaderboard').orderByChild('kills').limitToLast(10);
        boardFn = (snap) => {
          const rows = [];
          snap.forEach((c) => {
            const v = c.val() || {};
            rows.push({ name: v.name || 'لاعب', kills: v.kills || 0 });
          });
          rows.sort((a, c) => c.kills - a.kills);
          if (S.screen === 'menu') renderBoard(rows, 'لوحة السيرفر (أونلاين)');
        };
        boardRef.on('value', boardFn);
      }
    } else {
      renderBoard(soloRows(), 'لوحة الجهاز (لوحدك)');
    }
  }

  // ===== أزرار =====
  let onlinePromise = null;
  function connectOnline() {
    if (S.fbReady && db) return Promise.resolve('ok');
    if (!onlinePromise) {
      onlinePromise = Promise.race([
        initOnline(),
        new Promise((res) => setTimeout(() => res('timeout'), 10000))
      ]).then((r) => {
        if (r === 'ok') { S.fbReady = true; loadBoards(); }
        else onlinePromise = null; // اسمح بإعادة المحاولة
        return r;
      });
    }
    return onlinePromise;
  }
  async function guardOnline(fn) {
    if (!S.fbReady || !db) {
      setStatus('جاري الاتصال بالسيرفر…');
      const r = await connectOnline();
      if (r !== 'ok') { setStatus(MSG[r] || MSG.error, 'bad'); return; }
      setStatus('متصل بالسيرفر.', 'good');
    }
    fn().catch((e) => {
      console.warn('[arena] join failed', e && e.code);
      setStatus('ماقدرناش ندخل الغرفة دي. جرب تاني، أو العب لوحدك.', 'bad');
      S.screen = 'menu';
    });
  }
  function bindUI() {
    $('btn-online').onclick = () => guardOnline(() => startOnline('MAIN'));
    $('btn-join').onclick = () => {
      const c = cleanCode($('room-code').value);
      if (c.length < 3) { setStatus('الكود لازم يكون 3 حروف أو أرقام على الأقل، بحروف إنجليزي.', 'bad'); return; }
      $('room-code').value = c;
      guardOnline(() => startOnline(c));
    };
    $('btn-new').onclick = () => {
      const c = newCode();
      $('room-code').value = c;
      guardOnline(() => startOnline(c));
    };
    $('btn-solo').onclick = () => startSolo();
    $('btn-leave').onclick = () => leaveGame();
    $('btn-share').onclick = shareLink;
  }

  // ===== أدوات الإدخال =====
  function toWorld(e) {
    return { x: (e.clientX - S.offX) / S.scale, y: (e.clientY - S.offY) / S.scale };
  }
  function makeJoy(el, onMove) {
    const knob = el.querySelector('.knob');
    const R = 50;
    let id = null, cx = 0, cy = 0;
    function apply(e) {
      const dx = e.clientX - cx, dy = e.clientY - cy;
      const d = Math.hypot(dx, dy);
      const k = d > 0 ? Math.min(d, R) / d : 0;
      const vx = dx * k / R, vy = dy * k / R;
      knob.style.transform = 'translate(' + (vx * R) + 'px,' + (vy * R) + 'px)';
      onMove(vx, vy, true);
    }
    function end() {
      id = null;
      knob.style.transform = 'translate(0px,0px)';
      onMove(0, 0, false);
    }
    el.addEventListener('pointerdown', (e) => {
      id = e.pointerId;
      el.setPointerCapture(id);
      const r = el.getBoundingClientRect();
      cx = r.left + r.width / 2;
      cy = r.top + r.height / 2;
      apply(e);
    });
    el.addEventListener('pointermove', (e) => { if (e.pointerId === id) apply(e); });
    el.addEventListener('pointerup', (e) => { if (e.pointerId === id) end(); });
    el.addEventListener('pointercancel', end);
  }
  function setupInput() {
    const handled = ['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '];
    window.addEventListener('keydown', (e) => {
      if (S.screen !== 'game') return;
      const k = e.key.toLowerCase();
      if (handled.includes(k)) e.preventDefault();
      S.keys[k] = true;
    });
    window.addEventListener('keyup', (e) => { S.keys[e.key.toLowerCase()] = false; });
    window.addEventListener('blur', () => { S.keys = {}; S.fireHeld = false; });

    const cv = $('cv');
    cv.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch' || S.screen !== 'game' || !S.me) return;
      S.mouseAim = true;
      const p = toWorld(e);
      if (!S.me.dead) S.me.a = Math.atan2(p.y - S.me.y, p.x - S.me.x);
    });
    cv.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch' || S.screen !== 'game') return;
      S.fireHeld = true;
    });
    window.addEventListener('pointerup', (e) => { if (e.pointerType !== 'touch') S.fireHeld = false; });
    window.addEventListener('pointercancel', () => { S.fireHeld = false; });

    makeJoy($('joy-left'), (x, y) => { S.joyL = { x, y }; });
    makeJoy($('joy-right'), (x, y, on) => { S.joyR = { x, y, on }; });
  }

  // ===== بداية التشغيل =====
  async function boot() {
    $('nick').value = store.get(NICK_KEY) || '';
    const room = new URLSearchParams(location.search).get('room');
    if (room) $('room-code').value = cleanCode(room);
    if (window.matchMedia && matchMedia('(pointer: coarse)').matches) document.body.classList.add('touch');

    bindUI();
    setupInput();
    window.addEventListener('resize', () => { if (S.screen === 'game') resize(); });
    loadBoards();
    requestAnimationFrame(loop);

    // تسجيل الدخول مؤجل: مفيش حساب مجهول بيتعمل عند فتح الصفحة.
    // الاتصال (Anonymous Auth) بيحصل أول مرة المستخدم يختار اللعب أونلاين.
    if (!cfgReady()) {
      setStatus(MSG['no-config']);
    } else if (typeof firebase === 'undefined') {
      setStatus(MSG['no-sdk']);
    } else {
      ['btn-online', 'btn-join', 'btn-new'].forEach((id) => { $(id).disabled = false; });
      setStatus('الأونلاين جاهز — دوس أي زر أونلاين عشان نتصل بالسيرفر، أو العب لوحدك ضد بوتات من غير حساب.');
    }
  }

  boot();
})();
