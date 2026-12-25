  // ===== الرسم =====
  // ترقية بصرية: كاميرا متابعة بزووم على الموبايل (الحلبة كانت شريطًا صغيرًا وسط فراغ)،
  // شخصيات مفصلية من أعلى (ساقان بخطوات، ذراعان على بندقية، خوذة/قبعة)، أرض وحواجز
  // مرسومة مسبقًا في Canvas ثابت، إضاءة كشافات، جزيئات، وخريطة مصغرة عند الزووم.
  // لا تغيير في منطق اللعب أو الحفظ أو بيانات الأونلاين: كل الحالة البصرية محلية (_flash إلخ).
  function shade(hex, f) {
    const n = parseInt(String(hex).slice(1), 16);
    if (isNaN(n)) return hex;
    const r = clamp(Math.round(((n >> 16) & 255) * f), 0, 255);
    const g = clamp(Math.round(((n >> 8) & 255) * f), 0, 255);
    const b = clamp(Math.round((n & 255) * f), 0, 255);
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }
  function rr(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function limb(ctx, x1, y1, x2, y2, x3, y3, w, col) {
    ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.stroke();
  }
  function spawnP(x, y, n, col, spd, life, size) {
    for (let i = 0; i < n && S.particles.length < 140; i++) {
      const a = Math.random() * Math.PI * 2, v = spd * (0.3 + Math.random() * 0.9);
      S.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
        t: 0, life: life * (0.6 + Math.random() * 0.7), size: size * (0.6 + Math.random() * 0.8), col });
    }
  }

  // ---- أرض الحلبة والحواجز: تُرسم مرة واحدة لكل خريطة ----
  function buildGround() {
    const key = S.walls.map((w) => [w.x, w.y, w.w, w.h].map(Math.round).join(',')).join('|');
    if (S.ground && S.groundKey === key) return;
    S.groundKey = key;
    const SS = 1.5;
    const cv = document.createElement('canvas');
    cv.width = WORLD_W * SS; cv.height = WORLD_H * SS;
    const g = cv.getContext('2d');
    g.scale(SS, SS);
    const r = seeded(hashStr('ground-' + key));
    // أسفلت بدرجات
    const base = g.createLinearGradient(0, 0, WORLD_W, WORLD_H);
    base.addColorStop(0, '#232c4e'); base.addColorStop(0.5, '#1b2342'); base.addColorStop(1, '#161d38');
    g.fillStyle = base; g.fillRect(0, 0, WORLD_W, WORLD_H);
    for (let ty = 0; ty < WORLD_H / 100; ty++) for (let tx = 0; tx < WORLD_W / 100; tx++) {
      if ((tx + ty) % 2 === 0) { g.fillStyle = 'rgba(255,255,255,0.028)'; g.fillRect(tx * 100, ty * 100, 100, 100); }
    }
    // بقع وزيت
    for (let i = 0; i < 26; i++) {
      const x = r() * WORLD_W, y = r() * WORLD_H, rad = 26 + r() * 90;
      const gr = g.createRadialGradient(x, y, 2, x, y, rad);
      gr.addColorStop(0, r() < 0.5 ? 'rgba(0,0,0,0.20)' : 'rgba(120,150,255,0.07)');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
    }
    // حبيبات
    for (let i = 0; i < 2600; i++) {
      g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.16)';
      g.fillRect(r() * WORLD_W, r() * WORLD_H, 1.6, 1.6);
    }
    // شقوق
    g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 1.2;
    for (let i = 0; i < 22; i++) {
      let x = r() * WORLD_W, y = r() * WORLD_H;
      g.beginPath(); g.moveTo(x, y);
      for (let j = 0; j < 6; j++) { x += (r() - 0.5) * 56; y += (r() - 0.5) * 56; g.lineTo(x, y); }
      g.stroke();
    }
    // خطوط البلاط
    g.strokeStyle = 'rgba(160,180,255,0.09)'; g.lineWidth = 1;
    g.beginPath();
    for (let x = 0; x <= WORLD_W; x += 50) { g.moveTo(x, 0); g.lineTo(x, WORLD_H); }
    for (let y = 0; y <= WORLD_H; y += 50) { g.moveTo(0, y); g.lineTo(WORLD_W, y); }
    g.stroke();
    // علامات ملعب: دائرة مركز وشعار وخطوط
    g.strokeStyle = 'rgba(76,201,240,0.30)'; g.lineWidth = 3;
    g.beginPath(); g.arc(500, 300, 92, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = 'rgba(239,71,111,0.28)';
    g.beginPath(); g.arc(500, 300, 64, 0, Math.PI * 2); g.stroke();
    g.fillStyle = 'rgba(255,209,102,0.20)';
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 5, rad = i % 2 ? 17 : 40;
      const px = 500 + Math.cos(a) * rad, py = 300 + Math.sin(a) * rad;
      if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
    }
    g.closePath(); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.10)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(500, 24); g.lineTo(500, 576); g.stroke();
    // آثار إطارات مسطحة (زخرفة لا تعيق)
    g.strokeStyle = 'rgba(0,0,0,0.28)'; g.lineWidth = 7; g.lineCap = 'round';
    for (let i = 0; i < 7; i++) {
      const x = 80 + r() * 840, y = 70 + r() * 460, a = r() * Math.PI * 2;
      g.beginPath(); g.arc(x, y, 42 + r() * 60, a, a + 0.9 + r()); g.stroke();
    }
    // شريط خطر حول الحافة الداخلية
    g.save();
    g.beginPath(); g.rect(0, 0, WORLD_W, WORLD_H); g.rect(16, 16, WORLD_W - 32, WORLD_H - 32);
    g.clip('evenodd');
    for (let x = -40; x < WORLD_W + 40; x += 36) {
      g.fillStyle = ((x / 36) | 0) % 2 ? '#c9932b' : '#20263f';
      g.beginPath();
      g.moveTo(x, WORLD_H); g.lineTo(x + 18, WORLD_H); g.lineTo(x + 18 + WORLD_H, 0); g.lineTo(x + WORLD_H, 0);
      g.closePath(); g.fill();
    }
    g.restore();
    g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = 2; g.strokeRect(16, 16, WORLD_W - 32, WORLD_H - 32);

    // الحواجز: ثلاث هويات بالتناوب (حاوية / أكياس رمل / خرسانة) مع وجه علوي وظل
    S.walls.forEach((w, idx) => {
      const kind = idx % 3;
      g.fillStyle = 'rgba(0,0,0,0.38)';
      rr(g, w.x + 7, w.y + 10, w.w, w.h, 7); g.fill();
      const topY = w.y - 7;
      const cols = kind === 0 ? ['#b3543f', '#8f3f2e', '#d97b5f']
        : kind === 1 ? ['#a98a56', '#86703f', '#c9ab72'] : ['#5d6a8c', '#454f6b', '#7d8cae'];
      // وجه جانبي
      g.fillStyle = cols[1]; rr(g, w.x, topY, w.w, w.h + 7, 6); g.fill();
      // وجه علوي
      const tg = g.createLinearGradient(w.x, topY, w.x, topY + w.h);
      tg.addColorStop(0, cols[2]); tg.addColorStop(0.35, cols[0]); tg.addColorStop(1, shade(cols[0].length === 7 ? cols[0] : '#888888', 0.82));
      g.fillStyle = tg; rr(g, w.x, topY, w.w, w.h, 6); g.fill();
      g.save(); rr(g, w.x, topY, w.w, w.h, 6); g.clip();
      if (kind === 0) { // أضلاع حاوية
        g.strokeStyle = 'rgba(0,0,0,0.28)'; g.lineWidth = 3;
        const horiz = w.w >= w.h;
        for (let d = 12; d < (horiz ? w.w : w.h); d += 20) {
          g.beginPath();
          if (horiz) { g.moveTo(w.x + d, topY + 2); g.lineTo(w.x + d, topY + w.h - 2); }
          else { g.moveTo(w.x + 2, topY + d); g.lineTo(w.x + w.w - 2, topY + d); }
          g.stroke();
        }
        g.fillStyle = 'rgba(255,255,255,0.55)';
        g.font = '900 13px Cairo, Tahoma, sans-serif'; g.textAlign = 'center';
        if (w.w > 90) g.fillText('ساحة الأبطال', w.x + w.w / 2, topY + w.h / 2 + 5);
      } else if (kind === 1) { // أكياس رمل
        const bw = 26, bh = 15;
        for (let yy = topY + 3, row = 0; yy < topY + w.h - 4; yy += bh - 3, row++) {
          for (let xx = w.x + 3 + (row % 2) * 12; xx < w.x + w.w - 8; xx += bw - 3) {
            g.fillStyle = (row + ((xx / bw) | 0)) % 2 ? '#b89a63' : '#9c7f4c';
            rr(g, xx, yy, Math.min(bw, w.x + w.w - xx - 2), bh, 7); g.fill();
            g.strokeStyle = 'rgba(60,45,20,0.45)'; g.lineWidth = 1; g.stroke();
          }
        }
      } else { // خرسانة: فواصل وشقوق وبراغي
        g.strokeStyle = 'rgba(0,0,0,0.30)'; g.lineWidth = 2;
        const horiz = w.w >= w.h;
        for (let d = 34; d < (horiz ? w.w : w.h); d += 34) {
          g.beginPath();
          if (horiz) { g.moveTo(w.x + d, topY + 2); g.lineTo(w.x + d, topY + w.h - 2); }
          else { g.moveTo(w.x + 2, topY + d); g.lineTo(w.x + w.w - 2, topY + d); }
          g.stroke();
        }
        g.fillStyle = 'rgba(20,26,44,0.8)';
        [[8, 8], [w.w - 8, 8], [8, w.h - 8], [w.w - 8, w.h - 8]].forEach((pt) => {
          g.beginPath(); g.arc(w.x + pt[0], topY + pt[1], 3, 0, Math.PI * 2); g.fill();
        });
      }
      // لمعة حافة علوية
      g.fillStyle = 'rgba(255,255,255,0.28)'; g.fillRect(w.x + 3, topY + 2, w.w - 6, 3);
      g.restore();
      g.strokeStyle = 'rgba(8,10,22,0.65)'; g.lineWidth = 2;
      rr(g, w.x, topY, w.w, w.h, 6); g.stroke();
    });
    S.ground = cv;
  }

  // نمط مدرجات الجمهور حول الحلبة
  function crowdPattern(ctx) {
    if (S.crowdPat) return S.crowdPat;
    const c = document.createElement('canvas'); c.width = 144; c.height = 72;
    const g = c.getContext('2d');
    g.fillStyle = '#11162c'; g.fillRect(0, 0, 144, 72);
    const r = seeded(987654);
    const cols = ['#3d4a7a', '#5a4a7a', '#7a4a5a', '#4a6a7a', '#8a7a4a', '#54608c'];
    for (let row = 0; row < 4; row++) {
      g.fillStyle = 'rgba(255,255,255,0.05)'; g.fillRect(0, row * 18 + 15, 144, 2);
      for (let x = 4; x < 144; x += 12) {
        const jx = x + (r() - 0.5) * 4, jy = row * 18 + 9 + (r() - 0.5) * 3;
        g.fillStyle = cols[(r() * cols.length) | 0];
        g.beginPath(); g.arc(jx, jy + 3, 4.4, Math.PI, 0); g.fill();      // كتفان
        g.fillStyle = ['#c9a07a', '#a87a52', '#e0b98f', '#8a5f3d'][(r() * 4) | 0];
        g.beginPath(); g.arc(jx, jy - 2, 3.1, 0, Math.PI * 2); g.fill();  // رأس
      }
    }
    S.crowdPat = ctx.createPattern(c, 'repeat');
    return S.crowdPat;
  }

  function resize() {
    const cv = $('cv');
    const w = window.innerWidth, h = window.innerHeight;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.floor(w * dpr);
    cv.height = Math.floor(h * dpr);
    cv.style.width = w + 'px';
    cv.style.height = h + 'px';
    S.dpr = dpr;
    S.viewCssW = w; S.viewCssH = h;
    S.fitScale = Math.min(w / WORLD_W, h / WORLD_H);
    // زووم موبايل: عرض مرئي ~560 وحدة بدل 1000، وشاشات واسعة ترى الحلبة كلها
    S.scale = Math.max(S.fitScale, Math.min(0.85, w / 560));
    S.viewW = w / S.scale;
    S.viewH = h / S.scale;
    // فينييت ثابت يُعاد بناؤه مع تغيير الحجم فقط
    const vg = document.createElement('canvas');
    vg.width = Math.max(2, w >> 1); vg.height = Math.max(2, h >> 1);
    const vctx = vg.getContext('2d');
    const grad = vctx.createRadialGradient(vg.width / 2, vg.height / 2, Math.min(vg.width, vg.height) * 0.42,
      vg.width / 2, vg.height / 2, Math.max(vg.width, vg.height) * 0.72);
    grad.addColorStop(0, 'rgba(4,6,16,0)'); grad.addColorStop(1, 'rgba(4,6,16,0.5)');
    vctx.fillStyle = grad; vctx.fillRect(0, 0, vg.width, vg.height);
    S.vignette = vg;
  }

  function render() {
    const ctx = S.ctx;
    const cv = $('cv');
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - (S.lastRender || now)) / 1000));
    S.lastRender = now;
    buildGround();

    // كاميرا تتبعني بسلاسة وتُحصر قرب حدود الحلبة
    const me = S.me;
    if (!S.camInit) { S.camX = me.rx; S.camY = me.ry; S.camInit = true; }
    const kf = Math.min(1, dt * 7);
    S.camX += (me.rx - S.camX) * kf;
    S.camY += (me.ry - S.camY) * kf;
    const halfW = S.viewW / 2, halfH = S.viewH / 2;
    const camX = S.viewW >= WORLD_W + 160 ? WORLD_W / 2
      : clamp(S.camX, halfW - 90, WORLD_W - halfW + 90);
    const camY = S.viewH >= WORLD_H + 160 ? WORLD_H / 2
      : clamp(S.camY, halfH - 90, WORLD_H - halfH + 90);
    S.offX = S.viewCssW / 2 - camX * S.scale;
    S.offY = S.viewCssH / 2 - camY * S.scale;
    let shX = 0, shY = 0;
    if (S.shake > 0.2) {
      shX = (Math.random() - 0.5) * S.shake; shY = (Math.random() - 0.5) * S.shake;
      S.shake *= Math.pow(0.001, dt); // يخفت بسرعة
    } else S.shake = 0;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#070a18';
    ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.setTransform(S.dpr * S.scale, 0, 0, S.dpr * S.scale,
      S.dpr * (S.offX + shX), S.dpr * (S.offY + shY));
    const vx = camX - halfW - 20, vy = camY - halfH - 20, vw = S.viewW + 40, vh = S.viewH + 40;

    // محيط الاستاد: مدرجات فوق/تحت وأرض داكنة حول الحلبة
    ctx.fillStyle = '#0d1226'; ctx.fillRect(vx, vy, vw, vh);
    ctx.fillStyle = crowdPattern(ctx);
    ctx.fillRect(vx, -320, vw, 292);
    ctx.fillRect(vx, WORLD_H + 28, vw, 320);
    ctx.fillStyle = 'rgba(6,8,20,0.45)';
    ctx.fillRect(vx, -320, vw, 292); ctx.fillRect(vx, WORLD_H + 28, vw, 320);
    // لافتات على المدرجات
    ctx.font = '900 30px Cairo, Tahoma, sans-serif'; ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,209,102,0.20)';
    ctx.fillText('ساحة الأبطال', 500, -64);
    ctx.fillStyle = 'rgba(76,201,240,0.16)';
    ctx.fillText('ساحة الأبطال', 500, WORLD_H + 92);
    // ممر حول الحلبة وسياج
    ctx.strokeStyle = 'rgba(120,140,200,0.20)'; ctx.lineWidth = 26;
    ctx.strokeRect(-14, -14, WORLD_W + 28, WORLD_H + 28);
    ctx.strokeStyle = 'rgba(170,190,240,0.5)'; ctx.lineWidth = 2;
    ctx.setLineDash([10, 8]); ctx.strokeRect(-27, -27, WORLD_W + 54, WORLD_H + 54); ctx.setLineDash([]);

    // الأرض والحواجز (صورة ثابتة)
    if (S.ground) ctx.drawImage(S.ground, 0, 0, WORLD_W, WORLD_H);
    ctx.strokeStyle = 'rgba(76,201,240,0.55)'; ctx.lineWidth = 3;
    ctx.strokeRect(0, 0, WORLD_W, WORLD_H);

    // مخاريط كشافات الزوايا
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    [[-30, -30], [WORLD_W + 30, -30], [-30, WORLD_H + 30], [WORLD_W + 30, WORLD_H + 30]].forEach((pt) => {
      const gr = ctx.createRadialGradient(pt[0], pt[1], 10, pt[0], pt[1], 560);
      gr.addColorStop(0, 'rgba(255,240,200,0.13)'); gr.addColorStop(1, 'rgba(255,240,200,0)');
      ctx.fillStyle = gr;
      ctx.beginPath(); ctx.arc(pt[0], pt[1], 560, 0, Math.PI * 2); ctx.fill();
    });
    ctx.restore();
    // أعمدة الكشافات
    [[-30, -30], [WORLD_W + 30, -30], [-30, WORLD_H + 30], [WORLD_W + 30, WORLD_H + 30]].forEach((pt) => {
      ctx.fillStyle = '#2a3358'; ctx.fillRect(pt[0] - 4, pt[1] - 4, 8, 8);
      ctx.fillStyle = '#fff3c4';
      ctx.beginPath(); ctx.arc(pt[0], pt[1], 7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,243,196,0.35)';
      ctx.beginPath(); ctx.arc(pt[0], pt[1], 15, 0, Math.PI * 2); ctx.fill();
    });

    // خط تصويب خفيف لي
    if (!me.dead) {
      const gx = me.rx + Math.cos(me.a) * 86, gy = me.ry + Math.sin(me.a) * 86;
      ctx.strokeStyle = 'rgba(255,255,255,0.20)'; ctx.lineWidth = 2; ctx.setLineDash([4, 7]);
      ctx.beginPath();
      ctx.moveTo(me.rx + Math.cos(me.a) * 44, me.ry + Math.sin(me.a) * 44);
      ctx.lineTo(gx, gy); ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(255,209,102,0.65)'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(gx, gy, 6, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(gx - 9, gy); ctx.lineTo(gx - 3, gy); ctx.moveTo(gx + 3, gy); ctx.lineTo(gx + 9, gy);
      ctx.moveTo(gx, gy - 9); ctx.lineTo(gx, gy - 3); ctx.moveTo(gx, gy + 3); ctx.lineTo(gx, gy + 9);
      ctx.stroke();
    }

    // اللاعبون مرتبين بالعمق
    const all = [];
    for (const p of S.peers.values()) all.push([p, false]);
    for (const b of S.bots) all.push([b, false]);
    all.push([me, true]);
    all.sort((a, b) => a[0].ry - b[0].ry);
    for (const [p, isMe] of all) drawPlayer(ctx, p, isMe, now, dt);

    // الطلقات: خط تتبع ورأس متوهج
    for (const s of S.shots) {
      const sp = Math.hypot(s.vx, s.vy) || 1;
      const tx = s.x - s.vx / sp * 26, ty = s.y - s.vy / sp * 26;
      const col = s.mine ? '#ffd166' : '#ff5d7a';
      ctx.strokeStyle = col; ctx.globalAlpha = 0.35; ctx.lineWidth = 5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(s.x, s.y); ctx.stroke();
      ctx.globalAlpha = 1; ctx.lineWidth = 2.4; ctx.strokeStyle = '#fff7e0';
      ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(s.x, s.y); ctx.stroke();
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(s.x, s.y, 3.6, 0, Math.PI * 2); ctx.fill();
    }

    // الجزيئات
    for (let i = S.particles.length - 1; i >= 0; i--) {
      const pt = S.particles[i];
      pt.t += dt;
      if (pt.t >= pt.life) { S.particles.splice(i, 1); continue; }
      pt.x += pt.vx * dt; pt.y += pt.vy * dt;
      pt.vx *= 0.92; pt.vy *= 0.92;
      ctx.globalAlpha = 0.75 * (1 - pt.t / pt.life);
      ctx.fillStyle = pt.col;
      ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;

    // فينييت + خريطة مصغرة + مؤشرات خارج الشاشة (مساحة الشاشة)
    ctx.setTransform(S.dpr, 0, 0, S.dpr, 0, 0);
    if (S.vignette) ctx.drawImage(S.vignette, 0, 0, S.viewCssW, S.viewCssH);
    if (S.scale > S.fitScale * 1.08) {
      drawMinimap(ctx, camX, camY);
      drawEdgeMarks(ctx, camX, camY);
    }
  }

  function drawMinimap(ctx, camX, camY) {
    const mw = 118, mh = 71, mx = 10, my = 104;
    ctx.fillStyle = 'rgba(7,10,24,0.72)'; rr(ctx, mx, my, mw, mh, 9); ctx.fill();
    ctx.strokeStyle = 'rgba(140,160,220,0.55)'; ctx.lineWidth = 1.4; ctx.stroke();
    const sx = mw / WORLD_W, sy = mh / WORLD_H;
    ctx.fillStyle = 'rgba(200,155,90,0.85)';
    for (const w of S.walls) ctx.fillRect(mx + w.x * sx, my + w.y * sy, Math.max(2, w.w * sx), Math.max(2, w.h * sy));
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1;
    ctx.strokeRect(mx + (camX - S.viewW / 2) * sx, my + (camY - S.viewH / 2) * sy, S.viewW * sx, S.viewH * sy);
    const dot = (p, col, rad) => {
      if (p.dead) return;
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(mx + p.rx * sx, my + p.ry * sy, rad, 0, Math.PI * 2); ctx.fill();
    };
    for (const p of S.peers.values()) dot(p, p.color, 3);
    for (const b of S.bots) dot(b, b.color, 3);
    dot(S.me, '#ffffff', 3.6);
  }
  function drawEdgeMarks(ctx, camX, camY) {
    const foes = S.solo ? S.bots : Array.from(S.peers.values());
    for (const p of foes) {
      if (p.dead) continue;
      const dx = p.rx - camX, dy = p.ry - camY;
      if (Math.abs(dx) < S.viewW / 2 - 24 && Math.abs(dy) < S.viewH / 2 - 24) continue;
      if (Math.hypot(dx, dy) > 560) continue;
      const px = clamp(S.viewCssW / 2 + dx * S.scale, 24, S.viewCssW - 24);
      const py = clamp(S.viewCssH / 2 + dy * S.scale, 186, S.viewCssH - 170);
      const a = Math.atan2(dy, dx);
      ctx.save(); ctx.translate(px, py); ctx.rotate(a);
      ctx.fillStyle = p.color; ctx.globalAlpha = 0.9;
      ctx.beginPath(); ctx.moveTo(11, 0); ctx.lineTo(-7, -7); ctx.lineTo(-3, 0); ctx.lineTo(-7, 7);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 1.4; ctx.stroke();
      ctx.restore(); ctx.globalAlpha = 1;
    }
  }

  const SKIN = ['#e8b98a', '#c98d5f', '#a06a42', '#f0cba3'];
  function drawPlayer(ctx, p, isMe, now, dt) {
    // حالة حركة بصرية من تغير الموضع (لا تُرسل للسيرفر)
    if (p._px === undefined) { p._px = p.rx; p._py = p.ry; p._phase = Math.random() * 6; p._amp = 0; }
    const mdx = p.rx - p._px, mdy = p.ry - p._py;
    const dist = Math.hypot(mdx, mdy);
    p._px = p.rx; p._py = p.ry;
    if (dist > 0.01 && dist < 60) p._phase += dist * 0.11;
    const targetAmp = clamp(dist / Math.max(dt, 0.001) / 190, 0, 1);
    p._amp += (targetAmp - p._amp) * Math.min(1, dt * 10);
    const amp = p.dead ? 0 : p._amp;
    const hsh = hashStr(String(p.uid || p.name || 'x'));
    const skin = SKIN[hsh % SKIN.length];
    const variant = hsh % 4; // 0 خوذة، 1 قبعة، 2 غطاء، 3 عصابة
    const col = p.dead ? '#6b7280' : p.color;
    const dark = shade(p.color, 0.55), mid = shade(p.color, 0.8), light = shade(p.color, 1.25);
    const flash = p._flash && now - p._flash < 70;
    const recoil = p._flash ? Math.max(0, 1 - (now - p._flash) / 160) * 3.2 : 0;
    const bob = Math.sin(now / 320 + (hsh % 10)) * 0.7 * (1 - amp) + Math.abs(Math.sin(p._phase)) * 1.6 * amp;

    // ظل وحلقة تمييز
    ctx.fillStyle = 'rgba(0,0,0,0.40)';
    ctx.beginPath(); ctx.ellipse(p.rx + 5, p.ry + 9, 19, 10, 0, 0, Math.PI * 2); ctx.fill();
    if (isMe && !p.dead) {
      ctx.strokeStyle = 'rgba(76,201,240,0.85)'; ctx.lineWidth = 2.4;
      ctx.setLineDash([7, 6]); ctx.lineDashOffset = -now / 40;
      ctx.beginPath(); ctx.ellipse(p.rx, p.ry + 5, 24, 14, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
    } else if (!p.dead) {
      ctx.strokeStyle = p.color; ctx.globalAlpha = 0.35; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(p.rx, p.ry + 5, 21, 12, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = 1;
    }

    ctx.save();
    ctx.translate(p.rx, p.ry);
    ctx.rotate(p.a + (p.dead ? 1.35 : 0));
    ctx.globalAlpha = p.dead ? 0.6 : 1;
    ctx.translate(-recoil, 0);
    const lean = amp * 2.2;
    ctx.translate(lean, 0);

    // ساقان: فخذ+ساق+حذاء، خطوات متقابلة الطور
    for (let s = -1; s <= 1; s += 2) {
      const ph = p._phase + (s > 0 ? Math.PI : 0);
      const step = Math.sin(ph) * 10 * amp;
      const lift = Math.max(0, Math.cos(ph)) * amp;
      const hipX = -5, hipY = s * 7;
      const footX = -13 + step, footY = s * (9 + lift * 2.5);
      const kneeX = (hipX + footX) / 2 + 4 + lift * 3, kneeY = (hipY + footY) / 2 + s * 2;
      limb(ctx, hipX, hipY, kneeX, kneeY, footX, footY, 7.5, p.dead ? '#4b5563' : '#2c3350');
      limb(ctx, kneeX, kneeY, footX, footY, footX, footY, 6, p.dead ? '#374151' : '#232a44');
      // حذاء
      ctx.save(); ctx.translate(footX, footY); ctx.rotate(step * 0.02);
      ctx.fillStyle = '#141824'; rr(ctx, -3, -3.4, 11, 6.8, 3); ctx.fill();
      ctx.fillStyle = col; ctx.fillRect(4.5, -3.4, 3, 6.8);
      ctx.restore();
    }
    // حقيبة ظهر
    ctx.fillStyle = dark; rr(ctx, -19, -9, 11, 18, 4); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.fillStyle = light; rr(ctx, -17.5, -5, 4, 10, 2); ctx.fill();
    // جذع مدرع (إهليجي) مع صدر وحزام
    const tg = ctx.createLinearGradient(-14, -14, 14, 14);
    tg.addColorStop(0, light); tg.addColorStop(0.5, col); tg.addColorStop(1, dark);
    ctx.fillStyle = tg;
    ctx.beginPath(); ctx.ellipse(0, bob * 0.3, 15.5, 13.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.fillStyle = 'rgba(10,14,28,0.55)';
    ctx.beginPath(); ctx.ellipse(5, bob * 0.3, 8.5, 9.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.ellipse(6.5, bob * 0.3, 5.5, 6.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath(); ctx.arc(6.5, bob * 0.3, 2.2, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-9, -11); ctx.lineTo(-9, 11); ctx.stroke();
    // واقيا كتف
    for (let s = -1; s <= 1; s += 2) {
      ctx.fillStyle = mid;
      ctx.beginPath(); ctx.arc(4, s * 13, 6.4, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 1.4; ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath(); ctx.arc(2.5, s * 11.5, 2.4, 0, Math.PI * 2); ctx.fill();
    }
    // ذراعان: عضد+ساعد+يد على البندقية
    const sway = Math.sin(p._phase * 2) * 1.1 * amp;
    limb(ctx, 5, -12, 15, -15 + sway, 25, -4, 6.4, mid);          // ذراع أمامية للمقبض
    limb(ctx, 5, 12, 12, 15 - sway, 16, 4.5, 6.4, mid);           // ذراع الزناد
    ctx.fillStyle = skin;
    ctx.beginPath(); ctx.arc(25, -4, 3.6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(16, 4.5, 3.6, 0, Math.PI * 2); ctx.fill();
    // بندقية
    ctx.fillStyle = '#1c2130'; rr(ctx, 9, -3.2, 25, 6.4, 2.4); ctx.fill();
    ctx.fillStyle = '#39415e'; rr(ctx, 11, -2.2, 17, 2.2, 1); ctx.fill();
    ctx.fillStyle = '#11141f'; ctx.fillRect(33, -1.6, 9, 3.2);     // ماسورة
    ctx.fillRect(19, 3, 4.5, 7);                                    // مخزن
    ctx.fillRect(14, -6.4, 7, 3);                                   // منظار
    ctx.fillStyle = col; ctx.fillRect(27, -3.2, 3.4, 6.4);         // شريط لون اللاعب
    if (flash && !p.dead) {
      ctx.fillStyle = 'rgba(255,214,90,0.95)';
      ctx.beginPath();
      ctx.moveTo(42, 0); ctx.lineTo(56, -5); ctx.lineTo(51, 0); ctx.lineTo(56, 5);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,140,40,0.55)';
      ctx.beginPath(); ctx.arc(46, 0, 8, 0, Math.PI * 2); ctx.fill();
    }
    // رأس وغطاؤها حسب الشخصية
    const hx = 7, hy = bob * 0.3;
    ctx.fillStyle = skin;
    ctx.beginPath(); ctx.arc(hx, hy, 8.6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 1.2; ctx.stroke();
    if (variant === 0) { // خوذة
      ctx.fillStyle = dark;
      ctx.beginPath(); ctx.arc(hx - 1, hy, 9.2, Math.PI * 0.45, Math.PI * 1.55); ctx.closePath(); ctx.fill();
      ctx.fillStyle = col; ctx.fillRect(hx - 9.5, hy - 2, 11, 4);
      ctx.fillStyle = 'rgba(20,26,44,0.85)'; rr(ctx, hx + 3.5, hy - 5.5, 5, 11, 2.4); ctx.fill();
    } else if (variant === 1) { // قبعة بحافة أمامية
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(hx - 1, hy, 8.8, Math.PI * 0.4, Math.PI * 1.6); ctx.closePath(); ctx.fill();
      ctx.fillStyle = dark; rr(ctx, hx + 4, hy - 6, 8, 12, 3); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(hx - 3, hy, 2.4, 0, Math.PI * 2); ctx.fill();
    } else if (variant === 2) { // غطاء رأس
      ctx.strokeStyle = dark; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(hx, hy, 8.4, Math.PI * 0.35, Math.PI * 1.65); ctx.stroke();
      ctx.strokeStyle = col; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(hx, hy, 10.4, Math.PI * 0.5, Math.PI * 1.5); ctx.stroke();
    } else { // عصابة + شعر
      ctx.fillStyle = '#26202a';
      ctx.beginPath(); ctx.arc(hx - 2, hy, 8.4, Math.PI * 0.45, Math.PI * 1.55); ctx.closePath(); ctx.fill();
      ctx.fillStyle = col; ctx.fillRect(hx - 3, hy - 8.6, 4.6, 17.2);
      ctx.strokeStyle = col; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(hx - 4, hy + 8); ctx.lineTo(hx - 11, hy + 13); ctx.stroke();
    }
    // وميض إصابة
    if (p._hurtAt && now - p._hurtAt < 150) {
      ctx.fillStyle = 'rgba(255,60,80,' + (0.45 * (1 - (now - p._hurtAt) / 150)) + ')';
      ctx.beginPath(); ctx.ellipse(2, 0, 21, 17, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();

    // الاسم وشريط الصحة (بلا دوران)
    ctx.font = '700 13px Cairo, Tahoma, sans-serif';
    ctx.textAlign = 'center';
    const tw = ctx.measureText(p.name).width;
    ctx.fillStyle = 'rgba(5,8,20,0.58)';
    rr(ctx, p.rx - tw / 2 - 7, p.ry - 47, tw + 14, 19, 9); ctx.fill();
    if (isMe) { ctx.strokeStyle = 'rgba(76,201,240,0.8)'; ctx.lineWidth = 1.3; ctx.stroke(); }
    ctx.fillStyle = '#ffffff';
    ctx.fillText(p.name, p.rx, p.ry - 33.5);
    if (p.dead) {
      ctx.font = '700 12px Cairo, Tahoma, sans-serif';
      ctx.fillStyle = 'rgba(255,179,193,0.95)';
      ctx.fillText('خارج الجولة', p.rx, p.ry + 34);
    } else {
      const bw = 42;
      ctx.fillStyle = 'rgba(5,8,20,0.65)';
      rr(ctx, p.rx - bw / 2 - 1.5, p.ry - 27.5, bw + 3, 8, 4); ctx.fill();
      ctx.fillStyle = p.hp > 50 ? '#06d6a0' : p.hp > 25 ? '#ffd166' : '#ef476f';
      if (p.hp > 0) { rr(ctx, p.rx - bw / 2, p.ry - 26, bw * clamp(p.hp, 0, 100) / 100, 5, 2.5); ctx.fill(); }
    }
  }
